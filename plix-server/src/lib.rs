pub mod auth;
pub mod cache;
pub mod cron;
pub mod db;
pub mod rate_limit;
pub mod redis_cache;
pub mod routes;
pub mod services;
pub mod state;
pub mod wasm_decrypt;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::{HeaderValue, header},
    middleware,
    routing::{any, get, post},
};
use reqwest::Client;
use tokio::net::TcpListener;
use tokio::sync::RwLock;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;
use tracing::info;

use crate::auth::{csrf_middleware, require_auth};
use crate::cache::TtlCache;
use crate::cron::start_cron;
use crate::db::DbConn;
use crate::rate_limit::LoginRateLimiter;
use crate::redis_cache::CacheBackend;
use crate::state::{AppState, load_providers_from_disk};

pub struct ServerConfig {
    pub port: u16,
    pub dev: bool,
    pub base_dir: PathBuf,
    desktop: bool,
    env: HashMap<String, String>,
}

impl ServerConfig {
    pub fn load(base_dir: PathBuf, config_dir: &Path, desktop: bool) -> Result<Self, String> {
        let path = config_dir.join(".env");
        let mut env = HashMap::new();
        if path.try_exists().map_err(|e| e.to_string())? {
            for entry in dotenvy::from_path_iter(&path).map_err(|_| "Cannot open .env")? {
                let (key, value) = entry.map_err(|_| "Invalid entry in .env")?;
                env.insert(key, value);
            }
        }
        env.extend(
            std::env::vars_os()
                .filter_map(|(k, v)| Some((k.into_string().ok()?, v.into_string().ok()?))),
        );
        let port = env
            .get("PORT")
            .map_or(Ok(3000), |p| p.parse::<u16>())
            .map_err(|_| "Invalid PORT")?;
        Ok(Self {
            base_dir,
            port,
            desktop,
            dev: false,
            env,
        })
    }
    fn value(&self, key: &str) -> Option<String> {
        self.env.get(key).filter(|s| !s.trim().is_empty()).cloned()
    }
}

pub async fn build_state(cfg: &ServerConfig) -> Result<AppState, String> {
    let base_dir = &cfg.base_dir;
    let auth_secret = match cfg.value("AUTH_SECRET") {
        Some(s) if s.len() >= 32 => s,
        None if cfg.desktop => hex::encode(rand::random::<[u8; 32]>()),
        _ => return Err("AUTH_SECRET is required and must be at least 32 characters long".into()),
    };

    let providers_path = [
        base_dir.join("server/providers.json"),
        base_dir.join("providers.json"),
    ]
    .into_iter()
    .find(|p| p.exists())
    .unwrap_or_else(|| base_dir.join("server/providers.json"));

    let dist_path = base_dir.join("dist");
    let providers = load_providers_from_disk(&providers_path)?;
    let (db, redis) = tokio::join!(
        async {
            match cfg.value("MONGODB_URI") {
                Some(uri) => DbConn::connect(&uri).await,
                None => DbConn::disconnected(),
            }
        },
        async {
            match cfg.value("REDIS_URL") {
                Some(url) => CacheBackend::connect(&url).await,
                None => CacheBackend::disconnected(),
            }
        }
    );

    let http = Client::builder()
        .pool_max_idle_per_host(16)
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| format!("reqwest init: {e}"))?;

    Ok(AppState {
        http,
        db,
        redis,
        auth_secret: auth_secret.into_bytes(),
        auth_user: cfg.value("AUTH_USER"),
        auth_pass_hash: cfg.value("AUTH_PASS_HASH"),
        tmdb_api_key: cfg.value("TMDB_API_KEY").unwrap_or_default(),
        opensubtitles_api_key: cfg.value("OPENSUBTITLES_API_KEY"),
        naver_client_id: cfg.value("NAVER_CLIENT_ID"),
        naver_client_secret: cfg.value("NAVER_CLIENT_SECRET"),
        is_prod: !cfg.desktop && cfg.value("NODE_ENV").as_deref() == Some("production"),
        started_at: Instant::now(),
        rate_limiter: LoginRateLimiter::default(),
        stream_cache: TtlCache::new(Duration::from_secs(5 * 60), 500),
        wasm_cache: TtlCache::new(Duration::from_secs(30 * 60), 50),
        subtitle_cache: TtlCache::new(Duration::from_secs(30 * 60), 100),
        translate_cache: TtlCache::new(Duration::from_secs(7 * 86400), 500),
        providers_path,
        dist_path,
        providers: Arc::new(RwLock::new(providers)),
    })
}

pub fn build_router(state: AppState) -> Router {
    let csp = HeaderValue::from_static(
        "default-src 'self' https: data: blob:; \
         script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; \
         style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
         img-src 'self' data: blob: https://image.tmdb.org https://via.placeholder.com https:; \
         media-src 'self' blob: https:; \
         connect-src 'self' https: http://localhost:* ws://localhost:*; \
         frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https:; \
         font-src 'self' data: https://fonts.gstatic.com;",
    );

    let protected_me = Router::new()
        .route("/api/auth/me", get(routes::me))
        .route("/api/admin/providers", get(routes::providers))
        .route(
            "/api/admin/reload-providers",
            post(routes::reload_providers),
        )
        .route_layer(middleware::from_fn_with_state(state.clone(), require_auth));

    let api_routes = Router::new()
        .route("/api/health", get(routes::health))
        .route("/api/auth/csrf", get(auth::csrf_cookie))
        .route("/api/auth/login", post(routes::login))
        .route("/api/auth/logout", post(routes::logout))
        .route("/api/auth/refresh", post(routes::refresh))
        .merge(protected_me)
        .route("/api/subtitles", get(routes::subtitles))
        .route("/api/media/{media_type}/{id}", get(routes::media_detail))
        .route("/api/stream-prewarm", post(routes::stream_prewarm))
        .route("/api/embed-sources", get(routes::embed_sources))
        .route("/api/stream-source", get(routes::stream_source))
        .route("/api/wasm", get(routes::wasm_proxy))
        .route("/api/events", post(routes::post_events))
        .route("/api/request-movie", post(routes::post_request_movie))
        .route(
            "/api/translate",
            post(routes::translate).layer(DefaultBodyLimit::max(64 * 1024)),
        )
        .route("/api/tm", get(routes::proxy))
        .route("/api/tm/{*rest}", get(routes::proxy))
        .route("/api/cdn/{*rest}", get(routes::proxy))
        .route("/api/torrent/{*rest}", get(routes::proxy))
        .route("/api/sub/{*rest}", get(routes::proxy))
        .route("/api/sc/{*rest}", get(routes::proxy))
        .route("/api", any(routes::api_not_found))
        .route("/api/{*rest}", any(routes::api_not_found))
        .layer(DefaultBodyLimit::max(16 * 1024))
        .layer(middleware::from_fn(csrf_middleware));

    let index_html = state.dist_path.join("index.html");
    let static_svc = ServeDir::new(&state.dist_path).fallback(ServeFile::new(index_html));

    Router::new()
        .route("/health", get(routes::health))
        .merge(api_routes)
        .fallback_service(static_svc)
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("SAMEORIGIN"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::CONTENT_SECURITY_POLICY,
            csp,
        ))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

pub async fn bind(cfg: &ServerConfig) -> Result<(TcpListener, Router), String> {
    let ip = if cfg.desktop || cfg.value("BIND_ALL").as_deref() == Some("0") {
        [127, 0, 0, 1]
    } else {
        [0, 0, 0, 0]
    };
    let addr = SocketAddr::from((ip, cfg.port));
    let listener = match TcpListener::bind(addr).await {
        Err(e) if (cfg.desktop || cfg.dev) && e.kind() == std::io::ErrorKind::AddrInUse => {
            TcpListener::bind(SocketAddr::from((ip, 0))).await
        }
        result => result,
    }
    .map_err(|e| format!("bind {addr}: {e}"))?;
    let state = build_state(cfg).await?;
    let bound = listener.local_addr().map_err(|e| e.to_string())?;
    let fallback = cfg.dev && cfg.port != 0 && bound.port() != cfg.port;
    if !cfg.desktop && !fallback && !state.tmdb_api_key.is_empty() && state.db.is_ready() {
        start_cron(state.clone()).await;
    }
    if cfg.dev {
        if fallback {
            eprintln!(
                "Port {} sedang dipakai. Server ini memakai port lain tanpa menjalankan cron.",
                cfg.port
            );
        }
        eprintln!("Buka Plix di http://localhost:{}", bound.port());
    } else {
        info!("Plix Rust server → http://{bound}");
    }
    Ok((listener, build_router(state)))
}

pub async fn serve(listener: TcpListener, app: Router) -> std::io::Result<()> {
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
}

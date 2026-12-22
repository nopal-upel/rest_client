use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use chrono::Duration;
use plix_server::auth::{create_token, hash_password, verify_password, verify_token};
use plix_server::build_router;
use plix_server::cache::TtlCache;
use plix_server::db::DbConn;
use plix_server::rate_limit::LoginRateLimiter;
use plix_server::redis_cache::CacheBackend;
use plix_server::state::AppState;
use reqwest::Client;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration as StdDuration, Instant};
use tokio::sync::RwLock;
use tower::ServiceExt;

#[test]
fn pbkdf2_hash_and_verify() {
    let hash = hash_password("super-secret-pass");
    assert!(verify_password("super-secret-pass", &hash));
    assert!(!verify_password("wrong-pass", &hash));
}

#[test]
fn jwt_roundtrip_and_type_check() {
    let secret = b"0123456789abcdef0123456789abcdef";
    let at = create_token(secret, "admin", "user", Duration::minutes(15), false).unwrap();
    let rt = create_token(secret, "admin", "user", Duration::days(7), true).unwrap();

    assert_eq!(verify_token(secret, &at, false).unwrap().sub, "admin");
    assert!(verify_token(secret, &at, true).is_err());
    assert_eq!(verify_token(secret, &rt, true).unwrap().sub, "admin");
    assert!(verify_token(secret, &rt, false).is_err());
}

fn state() -> AppState {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..");
    AppState {
        http: Client::new(),
        db: DbConn::disconnected(),
        redis: CacheBackend::disconnected(),
        auth_secret: b"0123456789abcdef0123456789abcdef".to_vec(),
        auth_user: Some("admin".into()),
        auth_pass_hash: None,
        tmdb_api_key: String::new(),
        opensubtitles_api_key: None,
        naver_client_id: None,
        naver_client_secret: None,
        is_prod: false,
        started_at: Instant::now(),
        rate_limiter: LoginRateLimiter::default(),
        stream_cache: TtlCache::new(StdDuration::from_secs(60), 10),
        wasm_cache: TtlCache::new(StdDuration::from_secs(60), 10),
        subtitle_cache: TtlCache::new(StdDuration::from_secs(60), 10),
        translate_cache: TtlCache::new(StdDuration::from_secs(60), 10),
        providers_path: root.join("server/providers.json"),
        dist_path: root,
        providers: Arc::new(RwLock::new(vec![])),
    }
}

#[tokio::test]
async fn router_health_and_csrf_protection() {
    let app = build_router(state());

    let health_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(health_res.status(), StatusCode::OK);

    // POST protected route without CSRF token should be rejected
    let csrf_res = app
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/request-movie")
                .header("content-type", "application/json")
                .body(Body::from(r#"{"tmdb_id":555}"#))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(csrf_res.status(), StatusCode::FORBIDDEN);
}

use axum::{Router, http::header, response::Response};
use serde_json::Value;

async fn request(
    app: &Router,
    path: &str,
    body: Option<&str>,
    cookie: &str,
    token: &str,
) -> Response {
    let req = Request::builder()
        .method(if body.is_some() { "POST" } else { "GET" })
        .uri(path)
        .header(header::COOKIE, cookie)
        .header("x-csrf-token", token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.unwrap_or("").to_owned()))
        .unwrap();
    app.clone().oneshot(req).await.unwrap()
}

async fn json_body(response: Response) -> Value {
    let bytes = axum::body::to_bytes(response.into_body(), 512 * 1024)
        .await
        .unwrap();
    serde_json::from_slice(&bytes).unwrap()
}

fn cookies(res: &Response) -> Vec<&str> {
    res.headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|v| v.to_str().unwrap())
        .collect()
}

#[test]
fn invalid_hash_is_rejected() {
    for raw in ["", "1::", "1:aa:", "0:aa:00", "bad:aa:bb", "1:aa:01"] {
        assert!(!verify_password("bad", raw));
    }
}

#[tokio::test]
async fn login_refresh_logout_and_admin() {
    let mut cfg = state();
    cfg.auth_pass_hash = Some(hash_password("pw"));
    cfg.is_prod = true;
    let app = build_router(cfg);
    let login = request(
        &app,
        "/api/auth/login",
        Some(r#"{"username":"admin","password":"pw"}"#),
        "",
        "",
    )
    .await;
    assert_eq!(login.status(), 200);
    let values = cookies(&login);
    assert_eq!(values.len(), 3);
    assert!(
        values
            .iter()
            .all(|s| s.contains("Secure") && s.contains("Path=/") && s.contains("SameSite=Lax"))
    );
    assert_eq!(values.iter().filter(|s| s.contains("HttpOnly")).count(), 2);
    let jar = values
        .iter()
        .map(|v| v.split(';').next().unwrap())
        .collect::<Vec<_>>()
        .join("; ");
    let csrf = jar
        .split("; ")
        .find_map(|s| s.strip_prefix("plix_csrf="))
        .unwrap();
    assert_eq!(
        json_body(request(&app, "/api/auth/me", None, &jar, "").await).await["user"]["id"],
        "admin"
    );
    let refresh = jar.split("; ").find(|s| s.starts_with("plix_rt=")).unwrap();
    for (path, body) in [("/api/auth/refresh", Some("{}")), ("/api/auth/me", None)] {
        let response = request(&app, path, body, refresh, "").await;
        assert_eq!(response.status(), 200);
        assert!(cookies(&response).iter().any(|s| s.starts_with("plix_at=")));
    }
    assert_eq!(
        request(&app, "/api/admin/providers", None, "", "")
            .await
            .status(),
        401
    );
    assert_eq!(
        request(
            &app,
            "/api/admin/reload-providers",
            Some("{}"),
            &jar,
            "wrong"
        )
        .await
        .status(),
        403
    );
    assert_eq!(
        request(&app, "/api/admin/reload-providers", Some("{}"), &jar, csrf)
            .await
            .status(),
        200
    );
    let providers = json_body(request(&app, "/api/admin/providers", None, &jar, "").await).await;
    assert!(!providers["providers"].as_array().unwrap().is_empty());
    let logout = request(&app, "/api/auth/logout", Some("{}"), &jar, "").await;
    assert_eq!(cookies(&logout).len(), 3);
    assert!(
        cookies(&logout)
            .iter()
            .all(|v| v.contains("Max-Age=0") && v.contains("Path=/"))
    );
}

#[tokio::test]
async fn login_limits_failed_attempts() {
    let mut cfg = state();
    cfg.auth_pass_hash = Some("unused".into());
    let app = build_router(cfg);
    for i in 0..6 {
        let res = request(
            &app,
            "/api/auth/login",
            Some(r#"{"username":"wrong"}"#),
            "",
            "",
        )
        .await;
        if i < 5 {
            assert_eq!(res.status(), 401);
        } else {
            assert_eq!(res.status(), 429);
            assert!(res.headers().contains_key(header::RETRY_AFTER));
        }
    }
}

#[tokio::test]
async fn guest_csrf_and_offline_persistence() {
    let app = build_router(state());
    let resp = request(&app, "/api/auth/csrf", None, "", "").await;
    assert_eq!(resp.headers()[header::CACHE_CONTROL], "no-store");
    let cookie = cookies(&resp)[0].split(';').next().unwrap().to_owned();
    let data = json_body(resp).await;
    let token = data["token"].as_str().unwrap();
    let report = request(
        &app,
        "/api/request-movie",
        Some(r#"{"tmdb_id":555}"#),
        &cookie,
        token,
    )
    .await;
    assert_eq!(report.status(), 200);
    assert_eq!(json_body(report).await["persisted"], false);
    let bad = request(
        &app,
        "/api/translate",
        Some(r#"{"texts":[]}"#),
        &cookie,
        token,
    )
    .await;
    assert_eq!(bad.status(), 400);
    let too_large = serde_json::json!({"type":"test","meta":"x".repeat(20_000)}).to_string();
    assert_eq!(
        request(&app, "/api/events", Some(&too_large), "", "")
            .await
            .status(),
        413
    );
    assert_eq!(
        request(&app, "/api/translate", Some(&too_large), &cookie, token)
            .await
            .status(),
        400
    );
}

#[tokio::test]
async fn spa_routes_api_errors_and_provider_templates() {
    let cfg = state();
    let providers = plix_server::state::load_providers_from_disk(&cfg.providers_path).unwrap();
    *cfg.providers.write().await = providers;
    let app = build_router(cfg);
    for (url, status) in [
        ("/api/health", 200),
        ("/health", 200),
        ("/movie/555", 200),
        ("/tv/1", 200),
        ("/api", 404),
        ("/api/nonexistent", 404),
        ("/api/auth/me", 401),
        ("/api/media/movie/abc", 400),
        ("/api/media/other/1", 400),
        ("/api/stream-source", 400),
        ("/api/stream-source?tmdb=0", 400),
        ("/api/wasm?u=https://fakevidsrcme.ru/file.wasm", 400),
        ("/api/subtitles", 503),
        ("/api/tm/genre/movie/list", 503),
    ] {
        let res = request(&app, url, None, "", "").await;
        assert_eq!(res.status(), status, "{url}");
        assert_eq!(res.headers()["x-content-type-options"], "nosniff");
    }
    let data = json_body(
        request(
            &app,
            "/api/embed-sources?type=tv&tmdb=555&s=2&e=3",
            None,
            "",
            "",
        )
        .await,
    )
    .await;
    let urls = data["_meta"]["allSources"].as_array().unwrap();
    assert!(
        urls.iter()
            .any(|u| u["embedUrl"].as_str().unwrap().contains("555?s=2&e=3"))
    );
    assert!(
        urls.iter()
            .all(|u| !u["embedUrl"].as_str().unwrap().contains('{'))
    );
}

#[tokio::test]
async fn cache_updates_preserve_other_entries() {
    let cache = TtlCache::new(StdDuration::from_secs(30), 2);
    cache.set("one".into(), 1).await;
    cache.set("two".into(), 2).await;
    cache.set("two".into(), 3).await;
    assert_eq!(cache.get("one").await, Some(1));
    assert_eq!(cache.get("two").await, Some(3));
    cache.clear().await;
    assert_eq!(cache.get("one").await, None);
}

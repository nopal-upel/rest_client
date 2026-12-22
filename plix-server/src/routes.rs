use std::net::SocketAddr;

use axum::{
    Json,
    body::Body,
    extract::{ConnectInfo, Extension, Path, Query, State},
    http::{HeaderMap, Method, StatusCode, header},
    response::{IntoResponse, Response},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use chrono::{Duration as ChronoDuration, Utc};
use regex::Regex;
use serde::Deserialize;
use serde_json::{Value, json};
use sha1::{Digest, Sha1};
use tracing::warn;

use crate::auth::{
    AuthUser, COOKIE_AT, COOKIE_RT, clear_auth_cookies, create_token, set_auth_cookies,
    verify_password, verify_token,
};
use crate::services::aggregator::get_aggregated_media;
use crate::services::stream_aggregator::{
    StreamQuery, get_aggregated_stream_sources, get_legacy_stream_source,
};
use crate::state::{AppState, UA, load_providers_from_disk};

fn client_ip(headers: &HeaderMap, addr: Option<&ConnectInfo<SocketAddr>>) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next_back())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .or_else(|| addr.map(|a| a.0.ip().to_string()))
        .unwrap_or_else(|| "unknown".to_string())
}

fn client_ip_ext(headers: &HeaderMap, addr: Option<&Extension<ConnectInfo<SocketAddr>>>) -> String {
    client_ip(headers, addr.map(|e| &e.0))
}

pub async fn health(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "timestamp": Utc::now().to_rfc3339(),
        "uptime": state.started_at.elapsed().as_secs_f64(),
        "mongodb": if state.db.is_ready() { "connected" } else { "disconnected" },
        "redis": if state.redis.is_ready() { "connected" } else { "disconnected" },
        "tmdb": if state.tmdb_api_key.is_empty() { "missing" } else { "configured" },
    }))
}

#[derive(Deserialize)]
pub struct LoginBody {
    username: Option<String>,
    password: Option<String>,
}

pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    addr: Option<Extension<ConnectInfo<SocketAddr>>>,
    Json(body): Json<LoginBody>,
) -> Response {
    let ip = client_ip_ext(&headers, addr.as_ref());
    if let Err(retry_after) = state.rate_limiter.check(&ip).await {
        return (
            StatusCode::TOO_MANY_REQUESTS,
            [(header::RETRY_AFTER, retry_after.to_string())],
            Json(json!({ "error": "Too many attempts, try again later" })),
        )
            .into_response();
    }

    let (Some(expected_user), Some(expected_hash)) = (&state.auth_user, &state.auth_pass_hash)
    else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Auth not configured on server" })),
        )
            .into_response();
    };

    let username = body.username.unwrap_or_default();
    let password = body.password.unwrap_or_default();

    let expected_hash = expected_hash.clone();
    let valid = &username == expected_user
        && tokio::task::spawn_blocking(move || verify_password(&password, &expected_hash))
            .await
            .unwrap_or(false);
    if !valid {
        state.rate_limiter.record_failure(&ip).await;
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Invalid credentials" })),
        )
            .into_response();
    }

    state.rate_limiter.clear(&ip).await;

    let Ok(at) = create_token(
        &state.auth_secret,
        &username,
        "user",
        ChronoDuration::minutes(15),
        false,
    ) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Token error" })),
        )
            .into_response();
    };
    let Ok(rt) = create_token(
        &state.auth_secret,
        &username,
        "user",
        ChronoDuration::days(7),
        true,
    ) else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Token error" })),
        )
            .into_response();
    };

    let (jar, _csrf) = set_auth_cookies(jar, at, rt, state.is_prod);
    (
        jar,
        Json(json!({ "ok": true, "user": { "username": username, "role": "user" } })),
    )
        .into_response()
}

pub async fn logout(jar: CookieJar) -> Response {
    (clear_auth_cookies(jar), Json(json!({ "ok": true }))).into_response()
}

pub async fn me(Extension(user): Extension<AuthUser>) -> Json<Value> {
    Json(json!({ "user": { "id": user.id, "role": user.role } }))
}

pub async fn refresh(State(state): State<AppState>, jar: CookieJar) -> Response {
    let Some(rt) = jar.get(COOKIE_RT).map(|c| c.value().to_string()) else {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "No refresh token" })),
        )
            .into_response();
    };
    match verify_token(&state.auth_secret, &rt, true) {
        Ok(claims) => {
            let Ok(at) = create_token(
                &state.auth_secret,
                &claims.sub,
                &claims.role,
                ChronoDuration::minutes(15),
                false,
            ) else {
                return (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": "Token error" })),
                )
                    .into_response();
            };
            let cookie = Cookie::build((COOKIE_AT, at))
                .path("/")
                .http_only(true)
                .secure(state.is_prod)
                .same_site(SameSite::Lax)
                .max_age(time::Duration::minutes(15))
                .build();
            (jar.add(cookie), Json(json!({ "ok": true }))).into_response()
        }
        Err(e) => (
            StatusCode::UNAUTHORIZED,
            clear_auth_cookies(jar),
            Json(json!({ "error": e })),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
pub struct SubtitleQuery {
    tmdb_id: Option<String>,
    languages: Option<String>,
    r#type: Option<String>,
    season: Option<String>,
    episode: Option<String>,
}

pub async fn subtitles(State(state): State<AppState>, Query(q): Query<SubtitleQuery>) -> Response {
    let Some(ref api_key) = state.opensubtitles_api_key else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "error": "OpenSubtitles belum dikonfigurasi" })),
        )
            .into_response();
    };
    let tmdb_id = q.tmdb_id.unwrap_or_default();
    let langs = q.languages.unwrap_or_default();
    let media_type = q.r#type.unwrap_or_default();

    let digits_re = Regex::new(r"^\d+$").unwrap();
    let lang_re = Regex::new(r"^[a-zA-Z]{2,3}$").unwrap();
    if !digits_re.is_match(&tmdb_id) || !lang_re.is_match(&langs) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Parameter subtitle tidak valid" })),
        )
            .into_response();
    }
    if media_type != "movie" && media_type != "tv" {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Tipe media tidak valid" })),
        )
            .into_response();
    }

    let mut params = vec![
        ("tmdb_id", tmdb_id.clone()),
        ("languages", langs.clone()),
        ("type", media_type.clone()),
    ];
    if media_type == "tv" {
        if let Some(ref s) = q.season
            && digits_re.is_match(s)
        {
            params.push(("season_number", s.clone()));
        }
        if let Some(ref e) = q.episode
            && digits_re.is_match(e)
        {
            params.push(("episode_number", e.clone()));
        }
    }
    let cache_key = params
        .iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("&");
    if let Some(cached) = state.subtitle_cache.get(&cache_key).await {
        return (
            [(header::CONTENT_TYPE, "text/plain; charset=utf-8")],
            cached,
        )
            .into_response();
    }

    let resp = match state
        .http
        .get("https://api.opensubtitles.com/api/v1/subtitles")
        .query(&params)
        .header("Api-Key", api_key)
        .header("User-Agent", "Plix/1.0")
        .header("Accept", "application/json")
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => r,
        Ok(r) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": format!("OpenSubtitles search gagal ({})", r.status()) })),
            )
                .into_response();
        }
        Err(e) => {
            warn!("OpenSubtitles search error: {e}");
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "error": "Tidak dapat terhubung ke OpenSubtitles" })),
            )
                .into_response();
        }
    };

    let Ok(search_data) = resp.json::<Value>().await else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Invalid OpenSubtitles JSON" })),
        )
            .into_response();
    };
    let file_id = search_data
        .pointer("/data/0/files")
        .and_then(|v| v.as_array())
        .and_then(|arr| {
            arr.iter()
                .find_map(|f| f.get("file_id").and_then(|x| x.as_i64()))
        });
    let Some(fid) = file_id else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Subtitle tidak ditemukan" })),
        )
            .into_response();
    };

    let Ok(dl_resp) = state
        .http
        .post("https://api.opensubtitles.com/api/v1/download")
        .header("Api-Key", api_key)
        .header("User-Agent", "Plix/1.0")
        .header("Accept", "application/json")
        .json(&json!({ "file_id": fid, "sub_format": "srt" }))
        .send()
        .await
    else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "OpenSubtitles download gagal" })),
        )
            .into_response();
    };
    if !dl_resp.status().is_success() {
        return (
            StatusCode::BAD_GATEWAY,
            Json(
                json!({ "error": format!("OpenSubtitles download gagal ({})", dl_resp.status()) }),
            ),
        )
            .into_response();
    }
    let Ok(dl_data) = dl_resp.json::<Value>().await else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Invalid download response" })),
        )
            .into_response();
    };
    let Some(link) = dl_data.get("link").and_then(|v| v.as_str()) else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Link download subtitle tidak tersedia" })),
        )
            .into_response();
    };

    let Ok(file_resp) = state
        .http
        .get(link)
        .header("User-Agent", "Plix/1.0")
        .send()
        .await
    else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "File subtitle tidak dapat diunduh" })),
        )
            .into_response();
    };
    if !file_resp.status().is_success() {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "File subtitle tidak dapat diunduh" })),
        )
            .into_response();
    }
    let text = file_resp.text().await.unwrap_or_default();
    if text.trim().is_empty() {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "File subtitle kosong" })),
        )
            .into_response();
    }
    state.subtitle_cache.set(cache_key, text.clone()).await;
    ([(header::CONTENT_TYPE, "text/plain; charset=utf-8")], text).into_response()
}

pub async fn media_detail(
    State(state): State<AppState>,
    Path((media_type, id)): Path<(String, String)>,
) -> Response {
    if !matches!(media_type.as_str(), "movie" | "tv") || id.parse::<u64>().unwrap_or_default() == 0
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"Parameter media tidak valid"})),
        )
            .into_response();
    }
    match get_aggregated_media(&state, &id, &media_type).await {
        Ok(data) => Json(data).into_response(),
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": format!("Aggregator gagal ({e})") })),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
pub struct PrewarmBody {
    r#type: Option<String>,
    imdb: Option<String>,
    tmdb: Option<Value>,
    s: Option<Value>,
    e: Option<Value>,
}

fn val_to_i64(v: &Option<Value>) -> Option<i64> {
    v.as_ref().and_then(|x| {
        x.as_i64()
            .or_else(|| x.as_str().and_then(|s| s.parse().ok()))
    })
}

pub async fn stream_prewarm(
    State(state): State<AppState>,
    Json(body): Json<PrewarmBody>,
) -> Json<Value> {
    if let Some(media_type) = body.r#type
        && (body.imdb.is_some() || body.tmdb.is_some())
    {
        let q = StreamQuery {
            media_type,
            imdb: body.imdb.filter(|s| !s.is_empty()),
            tmdb: val_to_i64(&body.tmdb),
            season: val_to_i64(&body.s),
            episode: val_to_i64(&body.e),
        };
        if !q.valid() {
            return Json(json!({"ok":false}));
        }
        tokio::spawn(async move {
            let _ = get_aggregated_stream_sources(&state, &q).await;
        });
    }
    Json(json!({ "ok": true }))
}

#[derive(Deserialize)]
pub struct StreamSourceQuery {
    r#type: Option<String>,
    imdb: Option<String>,
    tmdb: Option<String>,
    s: Option<String>,
    e: Option<String>,
}

impl From<StreamSourceQuery> for StreamQuery {
    fn from(q: StreamSourceQuery) -> Self {
        StreamQuery {
            media_type: q.r#type.unwrap_or_else(|| "movie".to_string()),
            imdb: q.imdb.filter(|s| !s.is_empty()),
            tmdb: q.tmdb.and_then(|v| v.parse().ok()),
            season: q.s.and_then(|v| v.parse().ok()),
            episode: q.e.and_then(|v| v.parse().ok()),
        }
    }
}

pub async fn embed_sources(
    State(state): State<AppState>,
    Query(q): Query<StreamSourceQuery>,
) -> Response {
    let query = StreamQuery::from(q);
    if !query.valid() || query.tmdb.is_none() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"Parameter stream tidak valid"})),
        )
            .into_response();
    }
    let providers = state.providers.read().await;
    let embeds:Vec<_>=providers.iter()
        .filter(|p|matches!(p.kind.as_str(),"embed-iframe"|"embed-query") && p.url.starts_with("https://"))
        .map(|p|json!({"provider":p.name,"embedUrl":crate::services::stream_aggregator::build_url(&p.url,&query)}))
        .collect();
    Json(json!({"_meta":{"allSources":embeds}})).into_response()
}

pub async fn stream_source(
    State(state): State<AppState>,
    Query(q): Query<StreamSourceQuery>,
) -> Response {
    let query = StreamQuery::from(q);
    if !query.valid() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"error":"Parameter stream tidak valid"})),
        )
            .into_response();
    }
    match get_legacy_stream_source(&state, &query).await {
        Ok(res) => Json(res).into_response(),
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": format!("Gagal ambil sumber stream ({e})") })),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
pub struct TranslateBody {
    texts: Option<Vec<String>>,
    from: Option<String>,
    to: Option<String>,
}

pub async fn translate(State(state): State<AppState>, Json(body): Json<TranslateBody>) -> Response {
    let Some(texts) = body.texts else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "texts wajib array 1–500" })),
        )
            .into_response();
    };
    if texts.is_empty() || texts.len() > 500 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "texts wajib array 1–500" })),
        )
            .into_response();
    }
    let from = body.from.unwrap_or_else(|| "en".to_string());
    let to = body.to.unwrap_or_else(|| "id".to_string());
    if [&from, &to].iter().any(|s| {
        s.is_empty() || s.len() > 8 || !s.bytes().all(|c| c.is_ascii_alphabetic() || c == b'-')
    }) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "from/to invalid" })),
        )
            .into_response();
    }

    let mut hasher = Sha1::new();
    hasher.update(texts.join("\0").as_bytes());
    let key = format!("tr:{from}:{to}:{}", hex::encode(hasher.finalize()));

    if let Some(hit) = state.translate_cache.get(&key).await {
        return Json(json!({ "translated": hit })).into_response();
    }
    if let Some(hit) = state.redis.get_json::<Vec<String>>(&key).await {
        return Json(json!({ "translated": hit })).into_response();
    }

    let joined = texts.join("\n");
    let q = urlencoding::encode(&joined);
    let url = format!(
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl={from}&tl={to}&dt=t&q={q}"
    );
    let Ok(resp) = state
        .http
        .get(&url)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
    else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Gagal terjemahkan" })),
        )
            .into_response();
    };
    if !resp.status().is_success() {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": format!("Gagal terjemahkan (upstream {})", resp.status()) })),
        )
            .into_response();
    }
    let Ok(j) = resp.json::<Value>().await else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": "Invalid translate response" })),
        )
            .into_response();
    };
    let parts: Vec<String> = j
        .get(0)
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .map(|x| x.get(0).and_then(|s| s.as_str()).unwrap_or("").to_string())
                .collect()
        })
        .unwrap_or_default();
    let translated: Vec<String> = texts
        .iter()
        .enumerate()
        .map(|(i, _)| {
            parts
                .get(i)
                .map(|s| s.trim().to_string())
                .unwrap_or_default()
        })
        .collect();

    state
        .translate_cache
        .set(key.clone(), translated.clone())
        .await;
    state.redis.set_json(key, &translated, 7 * 86400).await;
    Json(json!({ "translated": translated })).into_response()
}

#[derive(Deserialize)]
pub struct WasmQuery {
    u: Option<String>,
}

pub async fn wasm_proxy(State(state): State<AppState>, Query(q): Query<WasmQuery>) -> Response {
    let Some(u) = q.u else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Invalid wasm url" })),
        )
            .into_response();
    };
    let re =
        Regex::new(r"(?i)^https://([a-z0-9-]+\.)*vidsrcme\.ru/(wasm\.php\?\S+|.+\.wasm(\?\S*)?)$")
            .unwrap();
    if !re.is_match(&u) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Invalid wasm url" })),
        )
            .into_response();
    }
    match crate::wasm_decrypt::fetch_wasm_bytes(&state, &u).await {
        Ok(bytes) => (
            [
                (header::CONTENT_TYPE, "application/wasm"),
                (header::CACHE_CONTROL, "public, max-age=86400"),
            ],
            bytes.as_ref().clone(),
        )
            .into_response(),
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "error": format!("Gagal ambil wasm ({e})") })),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
pub struct EventBody {
    r#type: Option<String>,
    meta: Option<Value>,
}

pub async fn post_events(
    State(state): State<AppState>,
    headers: HeaderMap,
    addr: Option<Extension<ConnectInfo<SocketAddr>>>,
    Json(body): Json<EventBody>,
) -> Json<Value> {
    let ip = client_ip_ext(&headers, addr.as_ref());
    let ev_type = body.r#type.unwrap_or_else(|| "unknown".to_string());
    let meta = body.meta.unwrap_or_else(|| json!({}));
    let saved = state.db.log_event(&ev_type, meta, &ip).await;
    Json(json!({ "ok": true, "persisted": saved }))
}

#[derive(Deserialize)]
pub struct RequestMovieBody {
    tmdb_id: Option<i64>,
    r#type: Option<String>,
    imdb_id: Option<String>,
    title: Option<String>,
    year: Option<i64>,
}

pub async fn post_request_movie(
    State(state): State<AppState>,
    Json(body): Json<RequestMovieBody>,
) -> Response {
    let Some(tmdb_id) = body.tmdb_id.filter(|i| *i > 0) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "tmdb_id required" })),
        )
            .into_response();
    };
    let saved = state
        .db
        .upsert_requested_movie(
            tmdb_id,
            body.r#type.as_deref().unwrap_or("movie"),
            body.imdb_id.as_deref().unwrap_or(""),
            body.title.as_deref().unwrap_or(""),
            body.year,
        )
        .await;
    Json(json!({ "ok": true, "persisted": saved })).into_response()
}

pub async fn providers(State(state): State<AppState>) -> Json<Value> {
    Json(json!({"providers": &*state.providers.read().await}))
}

pub async fn reload_providers(State(state): State<AppState>) -> Response {
    let Ok(loaded) = load_providers_from_disk(&state.providers_path) else {
        return (
            StatusCode::UNPROCESSABLE_ENTITY,
            Json(json!({"error":"Konfigurasi provider tidak valid"})),
        )
            .into_response();
    };
    let count = loaded.len();
    *state.providers.write().await = loaded;
    state.stream_cache.clear().await;
    Json(json!({ "ok": true, "providers": count })).into_response()
}

pub async fn proxy(
    State(state): State<AppState>,
    method: Method,
    uri: axum::http::Uri,
    headers: HeaderMap,
) -> Response {
    let path = uri.path().trim_start_matches("/api/");
    let (service, rest) = path.split_once('/').unwrap_or((path, ""));
    let base = match service {
        "tm" if state.tmdb_api_key.is_empty() => {
            return (
                StatusCode::SERVICE_UNAVAILABLE,
                Json(json!({"error":"TMDB_API_KEY belum dikonfigurasi"})),
            )
                .into_response();
        }
        "tm" => "https://api.themoviedb.org/3",
        "cdn" => "https://opalescentoblivion.space",
        "torrent" => "https://apibay.org",
        "sub" => "https://yifysubtitles.ch",
        "sc" => "https://www.subtitlecat.com",
        _ => return api_not_found().await,
    };
    let mut target = format!("{base}/{rest}");
    if let Some(q) = uri.query() {
        target.push('?');
        target.push_str(q);
    }
    let mut req = state
        .http
        .request(method, target)
        .header(header::USER_AGENT, UA);
    if service == "tm" {
        req = req.query(&[("api_key", &state.tmdb_api_key)]);
    }
    if service == "sub" {
        req = req.header(header::REFERER, "https://yifysubtitles.ch/");
    }
    for key in [
        header::RANGE,
        header::IF_RANGE,
        header::IF_NONE_MATCH,
        header::IF_MODIFIED_SINCE,
    ] {
        if let Some(value) = headers.get(&key) {
            req = req.header(key, value);
        }
    }
    let Ok(resp) = req.send().await else {
        return (
            StatusCode::BAD_GATEWAY,
            Json(json!({"error":"Upstream proxy error"})),
        )
            .into_response();
    };
    let mut result = Response::builder().status(resp.status());
    for key in [
        header::CONTENT_TYPE,
        header::CONTENT_LENGTH,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
        header::RETRY_AFTER,
        header::ETAG,
        header::CACHE_CONTROL,
        header::LAST_MODIFIED,
        header::CONTENT_ENCODING,
    ] {
        if let Some(value) = resp.headers().get(&key) {
            result = result.header(key, value);
        }
    }
    result
        .body(Body::from_stream(resp.bytes_stream()))
        .unwrap_or_else(|_| StatusCode::BAD_GATEWAY.into_response())
}

pub async fn api_not_found() -> Response {
    (StatusCode::NOT_FOUND, Json(json!({ "error": "Not found" }))).into_response()
}

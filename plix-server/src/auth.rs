use axum::{
    Json,
    extract::{Request, State},
    http::{Method, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};

use chrono::{Duration, Utc};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use pbkdf2::pbkdf2_hmac;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::state::AppState;

pub const COOKIE_AT: &str = "plix_at";
pub const COOKIE_RT: &str = "plix_rt";
pub const COOKIE_CSRF: &str = "plix_csrf";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub role: String,
    pub iss: String,
    pub aud: String,
    pub iat: i64,
    pub exp: i64,
    #[serde(default)]
    pub r#type: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuthUser {
    pub id: String,
    pub role: String,
}

pub fn create_token(
    secret: &[u8],
    sub: &str,
    role: &str,
    ttl: Duration,
    is_refresh: bool,
) -> Result<String, jsonwebtoken::errors::Error> {
    let now = Utc::now();
    let claims = Claims {
        sub: sub.to_string(),
        role: role.to_string(),
        iss: "plix".to_string(),
        aud: "plix-client".to_string(),
        iat: now.timestamp(),
        exp: (now + ttl).timestamp(),
        r#type: if is_refresh {
            Some("refresh".to_string())
        } else {
            None
        },
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret),
    )
}

pub fn verify_token(secret: &[u8], token: &str, expect_refresh: bool) -> Result<Claims, String> {
    let mut val = Validation::new(Algorithm::HS256);
    val.leeway = 0;
    val.set_issuer(&["plix"]);
    val.set_audience(&["plix-client"]);
    let data = decode::<Claims>(token, &DecodingKey::from_secret(secret), &val)
        .map_err(|e| e.to_string())?;
    if expect_refresh && data.claims.r#type.as_deref() != Some("refresh") {
        return Err("Invalid token type".to_string());
    }
    if !expect_refresh && data.claims.r#type.as_deref() == Some("refresh") {
        return Err("Invalid token type".to_string());
    }
    Ok(data.claims)
}

pub fn verify_password(password: &str, stored_hash: &str) -> bool {
    let parts: Vec<&str> = stored_hash.split(':').collect();
    if parts.len() != 3 {
        return false;
    }
    let Ok(iterations) = parts[0].parse::<u32>() else {
        return false;
    };
    let Ok(salt) = hex::decode(parts[1]) else {
        return false;
    };
    let Ok(expected) = hex::decode(parts[2]) else {
        return false;
    };
    if iterations == 0 || salt.is_empty() || expected.len() != 32 {
        return false;
    }
    let mut derived = [0u8; 32];
    pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, iterations, &mut derived);
    expected.ct_eq(&derived).into()
}

pub fn hash_password(password: &str) -> String {
    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);
    let iterations = 100_000u32;
    let mut derived = [0u8; 32];
    pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, iterations, &mut derived);
    format!(
        "{}:{}:{}",
        iterations,
        hex::encode(salt),
        hex::encode(derived)
    )
}

fn build_cookie(
    name: &'static str,
    value: String,
    max_age_secs: i64,
    http_only: bool,
    secure: bool,
) -> Cookie<'static> {
    Cookie::build((name, value))
        .path("/")
        .http_only(http_only)
        .secure(secure)
        .same_site(SameSite::Lax)
        .max_age(cookie_duration(max_age_secs))
        .build()
}

fn cookie_duration(secs: i64) -> time::Duration {
    time::Duration::seconds(secs)
}

pub fn set_auth_cookies(
    mut jar: CookieJar,
    access: String,
    refresh: String,
    is_prod: bool,
) -> (CookieJar, String) {
    let mut csrf_bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut csrf_bytes);
    let csrf = hex::encode(csrf_bytes);
    jar = jar
        .add(build_cookie(COOKIE_AT, access, 15 * 60, true, is_prod))
        .add(build_cookie(
            COOKIE_RT,
            refresh,
            7 * 24 * 3600,
            true,
            is_prod,
        ))
        .add(build_cookie(
            COOKIE_CSRF,
            csrf.clone(),
            7 * 24 * 3600,
            false,
            is_prod,
        ));
    (jar, csrf)
}

pub fn clear_auth_cookies(jar: CookieJar) -> CookieJar {
    jar.remove(Cookie::build(COOKIE_AT).path("/").build())
        .remove(Cookie::build(COOKIE_RT).path("/").build())
        .remove(Cookie::build(COOKIE_CSRF).path("/").build())
}

pub async fn csrf_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path();
    if matches!(
        req.method(),
        &Method::GET | &Method::HEAD | &Method::OPTIONS
    ) || path.starts_with("/api/stream-prewarm")
        || path.starts_with("/api/events")
        || path.starts_with("/api/auth/")
    {
        return next.run(req).await;
    }

    let jar = CookieJar::from_headers(req.headers());
    let csrf_cookie = jar.get(COOKIE_CSRF).map(|c| c.value().to_string());
    let csrf_header = req
        .headers()
        .get("x-csrf-token")
        .or_else(|| req.headers().get("x-xsrf-token"))
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    match (csrf_cookie, csrf_header) {
        (Some(c), Some(h)) if !c.is_empty() && bool::from(c.as_bytes().ct_eq(h.as_bytes())) => {
            next.run(req).await
        }
        _ => (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({ "error": "Invalid CSRF token" })),
        )
            .into_response(),
    }
}

pub async fn require_auth(
    State(state): State<AppState>,
    jar: CookieJar,
    mut req: Request,
    next: Next,
) -> Response {
    let at = jar.get(COOKIE_AT).map(|c| c.value().to_string());
    if at.is_none() && jar.get(COOKIE_RT).is_none() {
        return (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Authentication required", "code": "NO_TOKEN" })),
        )
            .into_response();
    }
    if let Some(token) = at
        && let Ok(claims) = verify_token(&state.auth_secret, &token, false)
    {
        req.extensions_mut().insert(AuthUser {
            id: claims.sub,
            role: claims.role,
        });
        return next.run(req).await;
    }
    if let Some(rt) = jar.get(COOKIE_RT).map(|c| c.value().to_string())
        && let Ok(claims) = verify_token(&state.auth_secret, &rt, true)
        && let Ok(new_at) = create_token(
            &state.auth_secret,
            &claims.sub,
            &claims.role,
            Duration::minutes(15),
            false,
        )
    {
        let updated = jar.add(build_cookie(
            COOKIE_AT,
            new_at,
            15 * 60,
            true,
            state.is_prod,
        ));
        req.extensions_mut().insert(AuthUser {
            id: claims.sub,
            role: claims.role,
        });
        let resp = next.run(req).await;
        return (updated, resp).into_response();
    }
    (
        StatusCode::UNAUTHORIZED,
        Json(serde_json::json!({ "error": "Token expired", "code": "TOKEN_INVALID" })),
    )
        .into_response()
}

pub async fn csrf_cookie(State(state): State<AppState>, jar: CookieJar) -> Response {
    let token = jar
        .get(COOKIE_CSRF)
        .map(|c| c.value().to_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| hex::encode(rand::random::<[u8; 32]>()));
    let jar = jar.add(build_cookie(
        COOKIE_CSRF,
        token.clone(),
        7 * 24 * 3600,
        false,
        state.is_prod,
    ));
    (
        jar,
        [(header::CACHE_CONTROL, "no-store")],
        Json(serde_json::json!({"token": token})),
    )
        .into_response()
}

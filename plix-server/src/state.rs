use std::sync::Arc;
use std::time::Instant;

use reqwest::Client;

use crate::cache::TtlCache;
use crate::db::DbConn;
use crate::rate_limit::LoginRateLimiter;
use crate::redis_cache::CacheBackend;

pub const UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

#[derive(Clone)]
pub struct AppState {
    pub http: Client,
    pub db: DbConn,
    pub redis: CacheBackend,
    pub auth_secret: Vec<u8>,
    pub auth_user: Option<String>,
    pub auth_pass_hash: Option<String>,
    pub tmdb_api_key: String,
    pub opensubtitles_api_key: Option<String>,
    pub naver_client_id: Option<String>,
    pub naver_client_secret: Option<String>,
    pub is_prod: bool,
    pub started_at: Instant,
    pub rate_limiter: LoginRateLimiter,
    pub stream_cache: TtlCache<serde_json::Value>,
    pub wasm_cache: TtlCache<Arc<Vec<u8>>>,
    pub subtitle_cache: TtlCache<String>,
    pub translate_cache: TtlCache<Vec<String>>,
    pub providers_path: std::path::PathBuf,
    pub dist_path: std::path::PathBuf,
    pub providers: Arc<tokio::sync::RwLock<Vec<ProviderConfig>>>,
}

#[derive(Debug, Clone, serde::Deserialize, serde::Serialize)]
pub struct ProviderConfig {
    pub id: String,
    pub name: String,
    pub priority: i32,
    #[serde(default = "default_true")]
    pub enabled: bool,
    pub kind: String,
    #[serde(default)]
    pub url: String,
    #[serde(rename = "qualityHint")]
    pub quality_hint: Option<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, serde::Deserialize)]
struct ProvidersFile {
    providers: Vec<ProviderConfig>,
}

pub fn load_providers_from_disk(path: &std::path::Path) -> Result<Vec<ProviderConfig>, String> {
    let raw = std::fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let parsed: ProvidersFile =
        serde_json::from_str(&raw).map_err(|e| format!("providers.json: {e}"))?;
    let mut providers: Vec<_> = parsed.providers.into_iter().filter(|p| p.enabled).collect();
    providers.sort_by_key(|p| p.priority);
    Ok(providers)
}

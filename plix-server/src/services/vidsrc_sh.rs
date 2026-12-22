use regex::Regex;
use reqwest::Url;
use serde_json::Value;
use std::time::Duration;
use tracing::{debug, warn};

use crate::services::stream_aggregator::StreamSource;
use crate::state::{AppState, UA};
use crate::wasm_decrypt::{decrypt_with_wasm, fetch_wasm_bytes};

async fn fetch_json_ref(
    state: &AppState,
    url: &str,
    referer: Option<&str>,
) -> Result<Value, String> {
    let mut req = state
        .http
        .get(url)
        .header("User-Agent", UA)
        .header("Accept", "application/json")
        .timeout(Duration::from_secs(8));
    if let Some(r) = referer {
        req = req.header("Referer", r);
    }
    let resp = req.send().await.map_err(|e| format!("fetch_json {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("upstream {}", resp.status()));
    }
    resp.json::<Value>().await.map_err(|e| format!("json {e}"))
}

async fn fetch_text_ref(
    state: &AppState,
    url: &str,
    referer: Option<&str>,
) -> Result<String, String> {
    let mut req = state
        .http
        .get(url)
        .header("User-Agent", UA)
        .timeout(Duration::from_secs(8));
    if let Some(r) = referer {
        req = req.header("Referer", r);
    }
    let resp = req.send().await.map_err(|e| format!("fetch_text {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("upstream {}", resp.status()));
    }
    resp.text().await.map_err(|e| format!("text {e}"))
}

pub async fn fetch_vidsrc_sh(
    state: &AppState,
    media_type: &str,
    tmdb: Option<i64>,
    season: Option<i64>,
    episode: Option<i64>,
    priority: i32,
) -> Option<StreamSource> {
    let tmdb_id = tmdb?;
    let mut vs_src_url = format!("https://vidsrc.sh/vs_src.php?type={media_type}&id={tmdb_id}");
    if media_type == "tv"
        && let (Some(s), Some(e)) = (season, episode)
    {
        vs_src_url.push_str(&format!("&s={s}&e={e}"));
    }

    let j1 = fetch_json_ref(state, &vs_src_url, None).await.ok()?;
    let embed_url = j1.get("src").and_then(|v| v.as_str())?.to_string();

    let referer_embed = format!("https://vidsrc.sh/embed/{media_type}/{tmdb_id}");
    let embed_html = fetch_text_ref(state, &embed_url, Some(&referer_embed))
        .await
        .ok()?;

    let cfg_re = Regex::new(r"(?s)window\.CFG\s*=\s*(\{.*?\});").ok()?;
    let cfg_json = cfg_re.captures(&embed_html).map(|c| c[1].to_string())?;
    let cfg: Value = serde_json::from_str(&cfg_json).ok()?;

    let fallback_embed = StreamSource {
        urls: vec![embed_url.clone()],
        file_name: String::new(),
        imdb_id: String::new(),
        provider: "vidsrc-sh".to_string(),
        wasm_url: None,
        embed_url: Some(embed_url.clone()),
        quality_hint: Some("HD".to_string()),
        provider_priority: priority,
    };

    let player_rel = cfg.get("playerUrl").and_then(|v| v.as_str());
    let tv_index = cfg
        .get("tvIndex")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if player_rel.is_none() || tv_index {
        return Some(fallback_embed);
    }

    let base_url = Url::parse(&embed_url).ok()?;
    let player_url = base_url.join(player_rel?).ok()?.to_string();

    let Ok(player_html) = fetch_text_ref(state, &player_url, Some(&embed_url)).await else {
        return Some(fallback_embed);
    };
    let config_re = Regex::new(r"(?s)window\.CONFIG\s*=\s*(\{.*?\});").ok()?;
    let Some(config_cap) = config_re.captures(&player_html) else {
        return Some(fallback_embed);
    };
    let Ok(config) = serde_json::from_str::<Value>(&config_cap[1]) else {
        return Some(fallback_embed);
    };

    let Some(api_base) = config.get("api").and_then(|v| v.as_str()) else {
        return Some(fallback_embed);
    };
    let api_token = config
        .get("apiToken")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let stream_api = format!("{api_base}&api_token={}", urlencoding::encode(api_token));

    debug!("[vidsrc-sh] Fetching stream API {}", stream_api);
    let j4 = fetch_json_ref(state, &stream_api, Some(&player_url))
        .await
        .ok()?;
    if j4.get("status_code").and_then(|v| v.as_str()) != Some("200") {
        warn!("[vidsrc-sh] Stream API non-200");
        return None;
    }
    let data = j4.get("data")?;
    let file_name = data
        .get("title")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let imdb_id = data
        .get("imdb_id")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    if let Some(arr) = data.get("stream_urls").and_then(|v| v.as_array()) {
        let urls: Vec<String> = arr
            .iter()
            .filter_map(|v| v.as_str().map(ToString::to_string))
            .collect();
        return Some(StreamSource {
            urls,
            file_name,
            imdb_id,
            provider: "vidsrc-sh".to_string(),
            wasm_url: None,
            embed_url: Some(embed_url),
            quality_hint: Some("HD".to_string()),
            provider_priority: priority,
        });
    }

    if let Some(enc) = data.get("stream_urls").and_then(|v| v.as_str())
        && let Some(wasm_url) = j4.pointer("/vs/wasm_url").and_then(|v| v.as_str())
    {
        let wasm_bytes = fetch_wasm_bytes(state, wasm_url).await.ok()?;
        let urls = decrypt_with_wasm(&wasm_bytes, enc).ok()?;
        if urls.is_empty() {
            return None;
        }
        return Some(StreamSource {
            urls,
            file_name,
            imdb_id,
            provider: "vidsrc-sh".to_string(),
            wasm_url: Some(wasm_url.to_string()),
            embed_url: Some(embed_url),
            quality_hint: Some("HD".to_string()),
            provider_priority: priority,
        });
    }

    None
}

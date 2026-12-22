use std::time::Duration;

use futures::future::join_all;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tracing::{debug, info, warn};

use crate::services::vidsrc_sh::fetch_vidsrc_sh;
use crate::state::{AppState, ProviderConfig, UA};
use crate::wasm_decrypt::{decrypt_with_wasm, fetch_wasm_bytes};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QualityInfo {
    pub code: String,
    pub label: String,
    pub color: String,
    #[serde(rename = "qualityScore")]
    pub quality_score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamSource {
    pub urls: Vec<String>,
    #[serde(rename = "fileName")]
    pub file_name: String,
    #[serde(rename = "imdbId")]
    pub imdb_id: String,
    pub provider: String,
    #[serde(rename = "wasmUrl", skip_serializing_if = "Option::is_none")]
    pub wasm_url: Option<String>,
    #[serde(rename = "embedUrl", skip_serializing_if = "Option::is_none")]
    pub embed_url: Option<String>,
    #[serde(rename = "qualityHint", skip_serializing_if = "Option::is_none")]
    pub quality_hint: Option<String>,
    #[serde(rename = "providerPriority")]
    pub provider_priority: i32,
}

#[derive(Debug, Clone)]
pub struct StreamQuery {
    pub media_type: String,
    pub imdb: Option<String>,
    pub tmdb: Option<i64>,
    pub season: Option<i64>,
    pub episode: Option<i64>,
}

impl StreamQuery {
    pub fn valid(&self) -> bool {
        matches!(self.media_type.as_str(), "movie" | "tv")
            && (self.tmdb.is_some() || self.imdb.is_some())
            && self.tmdb.is_none_or(|i| i > 0)
            && self.season.is_none_or(|i| i > 0)
            && self.episode.is_none_or(|i| i > 0)
            && self.imdb.as_deref().is_none_or(|s| {
                s.strip_prefix("tt")
                    .is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()))
            })
    }
}

fn cache_key(q: &StreamQuery) -> String {
    format!(
        "{}:{:?}:{:?}:{:?}:{:?}",
        q.media_type, q.tmdb, q.imdb, q.season, q.episode
    )
}

pub(crate) fn build_url(tmpl: &str, q: &StreamQuery) -> String {
    let s = q.season.map(|v| v.to_string()).unwrap_or_default();
    let e = q.episode.map(|v| v.to_string()).unwrap_or_default();
    let has_se = !s.is_empty() && !e.is_empty();
    let tmdb = q.tmdb.map(|v| v.to_string()).unwrap_or_default();

    let se_amp = if has_se {
        format!("&s={s}&e={e}")
    } else {
        String::new()
    };
    let se_q = if has_se {
        format!("?s={s}&e={e}")
    } else {
        String::new()
    };

    tmpl.replace("{type}", &q.media_type)
        .replace("{tmdb}", &tmdb)
        .replace("{season}", &s)
        .replace("{episode}", &e)
        .replace("{&season,episode}", &se_amp)
        .replace("{?season,episode}", &se_q)
}

async fn fetch_provider(
    state: &AppState,
    p: &ProviderConfig,
    q: &StreamQuery,
) -> Option<StreamSource> {
    let imdb = q.imdb.clone().unwrap_or_default();
    match p.kind.as_str() {
        "vidsrcme-api" => {
            let mut params = vec![
                ("type", q.media_type.clone()),
                ("stream_urls", "1".to_string()),
            ];
            if let Some(ref im) = q.imdb
                && !im.is_empty()
            {
                params.push(("imdb", im.clone()));
            }
            if let Some(tm) = q.tmdb {
                params.push(("tmdb", tm.to_string()));
            }
            if let Some(s) = q.season {
                params.push(("s", s.to_string()));
            }
            if let Some(e) = q.episode {
                params.push(("e", e.to_string()));
            }
            let resp = state
                .http
                .get("https://data.vidsrcme.ru/api.php")
                .query(&params)
                .header("User-Agent", UA)
                .header("Accept", "application/json")
                .timeout(Duration::from_secs(8))
                .send()
                .await
                .ok()?;
            if !resp.status().is_success() {
                return None;
            }
            let j: Value = resp.json().await.ok()?;
            let enc = j.pointer("/data/stream_urls").and_then(|v| v.as_str())?;
            let wasm_url = j.pointer("/vs/wasm_url").and_then(|v| v.as_str())?;
            let wasm_bytes = fetch_wasm_bytes(state, wasm_url).await.ok()?;
            let urls = decrypt_with_wasm(&wasm_bytes, enc).ok()?;
            let tmdb_id = q.tmdb.unwrap_or(0);
            let embed_url = if q.media_type == "movie" {
                format!("https://vidsrc.me/embed/movie?tmdb={tmdb_id}")
            } else {
                format!(
                    "https://vidsrc.me/embed/tv?tmdb={tmdb_id}&season={}&episode={}",
                    q.season.unwrap_or(1),
                    q.episode.unwrap_or(1)
                )
            };
            Some(StreamSource {
                urls,
                file_name: j
                    .pointer("/data/file_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                imdb_id: j
                    .pointer("/data/imdb_id")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&imdb)
                    .to_string(),
                provider: "vidsrcme".to_string(),
                wasm_url: Some(wasm_url.to_string()),
                embed_url: Some(embed_url),
                quality_hint: None,
                provider_priority: p.priority,
            })
        }
        "vidsrc-sh" => {
            fetch_vidsrc_sh(
                state,
                &q.media_type,
                q.tmdb,
                q.season,
                q.episode,
                p.priority,
            )
            .await
        }
        "embed-query" => {
            let url = build_url(&p.url, q);
            Some(StreamSource {
                urls: vec![url.clone()],
                file_name: String::new(),
                imdb_id: imdb,
                provider: p.id.clone(),
                wasm_url: None,
                embed_url: Some(url),
                quality_hint: Some(p.quality_hint.clone().unwrap_or_else(|| "HD".to_string())),
                provider_priority: p.priority,
            })
        }
        "browser-render" => None,
        _ => {
            let url = build_url(&p.url, q);
            let html = state
                .http
                .get(&url)
                .header("User-Agent", UA)
                .timeout(Duration::from_secs(8))
                .send()
                .await
                .ok()?
                .text()
                .await
                .ok()?;
            let re = Regex::new(r#"(?i)<iframe[^>]+src=["']([^"']+)["']"#).ok()?;
            let embed_url = re.captures(&html)?.get(1)?.as_str().to_string();
            Some(StreamSource {
                urls: vec![embed_url.clone()],
                file_name: String::new(),
                imdb_id: imdb,
                provider: p.id.clone(),
                wasm_url: None,
                embed_url: Some(embed_url),
                quality_hint: Some(p.quality_hint.clone().unwrap_or_else(|| "HD".to_string())),
                provider_priority: p.priority,
            })
        }
    }
}

async fn check_embed_health(state: &AppState, url: &str) -> bool {
    match state
        .http
        .get(url)
        .header("User-Agent", UA)
        .timeout(Duration::from_secs(5))
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => true,
        Ok(r) => {
            warn!(
                "[streamAggregator] Embed health failed: {url} -> {}",
                r.status()
            );
            false
        }
        Err(e) => {
            warn!("[streamAggregator] Embed health error: {url} -> {e}");
            false
        }
    }
}

fn detect_source(file_name: &str, quality_hint: Option<&str>) -> QualityInfo {
    if quality_hint == Some("HD") {
        return QualityInfo {
            code: "HD".into(),
            label: "HD".into(),
            color: "#4ade80".into(),
            quality_score: 90,
        };
    }
    if quality_hint == Some("SD") {
        return QualityInfo {
            code: "SD".into(),
            label: "SD".into(),
            color: "#94a3b8".into(),
            quality_score: 40,
        };
    }
    let f = file_name.to_lowercase();
    let re_hdts = Regex::new(r"hdts|telesync").unwrap();
    let re_cam =
        Regex::new(r"camrip|hdcam|hd[-.]cam|cam\.|workprint|dvdscr|screener|r5\b").unwrap();
    let re_hdrip = Regex::new(r"hdrip").unwrap();
    let re_hd = Regex::new(r"bluray|bdrip|brrip|web-?dl|webrip|2160p|4k|1080p|720p").unwrap();
    let re_sd = Regex::new(r"dvdrip|hdtv|dvd|scr|screener").unwrap();

    if re_hdts.is_match(&f) {
        QualityInfo {
            code: "HDTS".into(),
            label: "HDTS".into(),
            color: "#fb923c".into(),
            quality_score: 70,
        }
    } else if re_cam.is_match(&f) {
        QualityInfo {
            code: "CAM".into(),
            label: "CAM".into(),
            color: "#f87171".into(),
            quality_score: 20,
        }
    } else if re_hdrip.is_match(&f) {
        QualityInfo {
            code: "HDTS".into(),
            label: "HDTS".into(),
            color: "#fb923c".into(),
            quality_score: 65,
        }
    } else if re_hd.is_match(&f) {
        QualityInfo {
            code: "HD".into(),
            label: "HD".into(),
            color: "#4ade80".into(),
            quality_score: 90,
        }
    } else if re_sd.is_match(&f) {
        QualityInfo {
            code: "SD".into(),
            label: "SD".into(),
            color: "#94a3b8".into(),
            quality_score: 40,
        }
    } else {
        QualityInfo {
            code: "UNKNOWN".into(),
            label: "Unknown".into(),
            color: "#6b7280".into(),
            quality_score: 30,
        }
    }
}

fn is_direct_stream_url(u: &str) -> bool {
    let re = Regex::new(r"(?i)\.(m3u8|mpd)(\?|$)").unwrap();
    re.is_match(u)
}

fn select_best_source(sources: &[StreamSource]) -> Option<(StreamSource, QualityInfo, i32)> {
    if sources.is_empty() {
        return None;
    }
    let mut best: Option<(StreamSource, QualityInfo, i32)> = None;
    for s in sources {
        let q = detect_source(&s.file_name, s.quality_hint.as_deref());
        let mut score = q.quality_score + (6 - s.provider_priority) * 3;
        if s.urls
            .iter()
            .any(|u| u.contains(".m3u8") || u.contains(".mpd"))
        {
            score += 15;
        }
        if s.urls.len() > 1 {
            score += 10;
        }
        if s.imdb_id.is_empty() {
            score -= 10;
        }
        if best.as_ref().is_none_or(|(_, _, bs)| score > *bs) {
            best = Some((s.clone(), q, score));
        }
    }
    best
}

pub async fn get_aggregated_stream_sources(state: &AppState, q: &StreamQuery) -> Value {
    let key = cache_key(q);
    if let Some(cached) = state.stream_cache.get(&key).await {
        return cached;
    }

    let providers = state.providers.read().await.clone();
    debug!(
        "[streamAggregator] Fetching {} providers for {:?}",
        providers.len(),
        q
    );

    let futs = providers.iter().map(|p| async {
        match tokio::time::timeout(Duration::from_secs(8), fetch_provider(state, p, q)).await {
            Ok(res) => res,
            Err(_) => {
                warn!("[streamAggregator] Provider {} timeout", p.name);
                None
            }
        }
    });

    let raw_sources: Vec<StreamSource> = join_all(futs).await.into_iter().flatten().collect();

    let mut with_embed = Vec::new();
    let mut without_embed = Vec::new();
    for s in raw_sources {
        let has_direct = s.urls.iter().any(|u| is_direct_stream_url(u));
        if s.embed_url.is_some() && !has_direct {
            with_embed.push(s);
        } else {
            without_embed.push(s);
        }
    }

    let checked_embed = if !with_embed.is_empty() {
        let health_futs = with_embed
            .iter()
            .map(|s| check_embed_health(state, s.embed_url.as_deref().unwrap_or("")));
        let health = join_all(health_futs).await;
        let filtered: Vec<StreamSource> = with_embed
            .into_iter()
            .zip(health)
            .filter_map(|(s, ok)| if ok { Some(s) } else { None })
            .collect();
        info!(
            "[streamAggregator] Healthy embed sources: {}",
            filtered.len()
        );
        filtered
    } else {
        Vec::new()
    };

    let mut sources = checked_embed;
    sources.extend(without_embed);

    let best = select_best_source(&sources);
    let best_json = best.as_ref().map(|(s, q_info, score)| {
        let mut v = serde_json::to_value(s).unwrap_or(Value::Null);
        if let Some(obj) = v.as_object_mut() {
            obj.insert("score".into(), json!(score));
            obj.insert(
                "quality".into(),
                serde_json::to_value(q_info).unwrap_or(Value::Null),
            );
        }
        v
    });

    let result = json!({
        "sources": sources,
        "best": best_json,
        "selectedProvider": best.as_ref().map(|(s, _, _)| s.provider.clone()),
        "selectedQuality": best.as_ref().map(|(_, q_info, _)| q_info),
        "timestamp": chrono::Utc::now().timestamp_millis(),
    });

    if !sources.is_empty() {
        state.stream_cache.set(key, result.clone()).await;
    }
    result
}

pub async fn get_legacy_stream_source(state: &AppState, q: &StreamQuery) -> Result<Value, String> {
    let agg = get_aggregated_stream_sources(state, q).await;
    let best = agg
        .get("best")
        .filter(|v| !v.is_null())
        .ok_or_else(|| "Tidak ada sumber stream tersedia".to_string())?;

    let urls = best
        .get("urls")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str())
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();
    let file_name = best.get("fileName").and_then(|v| v.as_str()).unwrap_or("");
    let imdb_id = best
        .get("imdbId")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .or(q.imdb.as_deref())
        .unwrap_or("");
    let wasm_url = best.get("wasmUrl").and_then(|v| v.as_str()).unwrap_or("");
    let provider = best.get("provider").and_then(|v| v.as_str()).unwrap_or("");
    let quality = best.get("quality").cloned().unwrap_or(Value::Null);
    let sources = agg.get("sources").cloned().unwrap_or_else(|| json!([]));

    Ok(json!({
        "data": {
            "stream_urls": urls,
            "file_name": file_name,
            "imdb_id": imdb_id,
        },
        "vs": {
            "wasm_url": wasm_url,
        },
        "_meta": {
            "provider": provider,
            "quality": quality,
            "allSources": sources,
        }
    }))
}

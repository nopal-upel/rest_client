use std::time::Duration;

use serde_json::Value;
use tokio_cron_scheduler::{Job, JobScheduler};
use tracing::{error, info, warn};

use crate::services::aggregator::refresh_media;
use crate::state::AppState;

const TMDB_BASE: &str = "https://api.themoviedb.org/3";
const SLEEP_SECS: u64 = 7;
const LIMIT: usize = 20;

async fn fetch_trending_korean(state: &AppState) -> Vec<(i64, String)> {
    if state.tmdb_api_key.is_empty() {
        warn!("[CRON] TMDB_API_KEY tidak diset — melewati fetch trending.");
        return Vec::new();
    }
    let url = format!(
        "{TMDB_BASE}/trending/tv/week?api_key={}&language=id-ID",
        state.tmdb_api_key
    );
    let Ok(resp) = state
        .http
        .get(&url)
        .timeout(Duration::from_secs(10))
        .send()
        .await
    else {
        error!("[CRON] Gagal fetch trending dari TMDB");
        return Vec::new();
    };
    if !resp.status().is_success() {
        warn!("[CRON] TMDB trending fetch non-ok: {}", resp.status());
        return Vec::new();
    }
    let Ok(data) = resp.json::<Value>().await else {
        return Vec::new();
    };
    data.get("results")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|t| {
                    t.get("origin_country")
                        .and_then(|v| v.as_array())
                        .is_some_and(|c| c.iter().any(|x| x.as_str() == Some("KR")))
                })
                .take(LIMIT)
                .filter_map(|t| {
                    let id = t.get("id").and_then(|v| v.as_i64())?;
                    let name = t
                        .get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    Some((id, name))
                })
                .collect()
        })
        .unwrap_or_default()
}

pub async fn sync_trending_drakor(state: &AppState) -> usize {
    info!("[CRON] Memulai sinkronisasi drakor...");
    let shows = fetch_trending_korean(state).await;
    info!("[CRON] {} drakor trending ditemukan (KR).", shows.len());
    let mut ok = 0;
    for (id, name) in shows {
        match refresh_media(state, &id.to_string(), "tv").await {
            Ok(res) => {
                ok += 1;
                let has_mdl = !res.get("mdl").is_none_or(|v| v.is_null());
                let news_len = res
                    .get("naver_news")
                    .and_then(|v| v.as_array())
                    .map(|a| a.len())
                    .unwrap_or(0);
                info!(
                    "[CRON] ✓ {name} ({id}) → mdl:{} naver:{news_len}",
                    if has_mdl { "yes" } else { "no" }
                );
            }
            Err(e) => {
                warn!("[CRON] ✗ {name} ({id}): {e}");
            }
        }
        tokio::time::sleep(Duration::from_secs(SLEEP_SECS)).await;
    }
    info!("[CRON] Berhasil sinkronisasi {ok} drakor.");
    ok
}

pub async fn start_cron(state: AppState) {
    let Ok(sched) = JobScheduler::new().await else {
        error!("[CRON] Gagal inisialisasi scheduler");
        return;
    };
    let job_state = state.clone();
    let job = Job::new_async_tz("0 0 2 * * *", chrono::Local, move |_uuid, _l| {
        let st = job_state.clone();
        Box::pin(async move {
            info!("[CRON] Jadwal 02:00 — mulai sinkronisasi...");
            sync_trending_drakor(&st).await;
        })
    });
    let Ok(j) = job else {
        error!("Invalid schedule");
        return;
    };
    if let Err(e) = sched.add(j).await {
        error!("Cannot add cron job: {e}");
        return;
    }
    if let Err(e) = sched.start().await {
        error!("Cannot start cron: {e}");
        return;
    }
    info!("[CRON] Terjadwal setiap hari 02:00 waktu lokal");
}

use std::time::Duration;

use regex::Regex;
use scraper::{Html, Selector};
use serde_json::{Value, json};
use tracing::warn;

use crate::state::AppState;

const TMDB_BASE: &str = "https://api.themoviedb.org/3";
const MDL_BASE: &str = "https://mydramalist.com";
const NAVER_BASE: &str = "https://openapi.naver.com/v1/search/news.json";
const GOOGLE_NEWS_BASE: &str = "https://news.google.com/rss/search";
const MDL_UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

async fn fetch_tmdb(state: &AppState, tmdb_id: &str, media_type: &str) -> Result<Value, String> {
    let url = format!(
        "{TMDB_BASE}/{media_type}/{tmdb_id}?api_key={}&language=id-ID&append_to_response=credits,videos,similar,external_ids",
        state.tmdb_api_key
    );
    let resp = state
        .http
        .get(&url)
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| format!("TMDB request failed: {}", e.without_url()))?;
    if !resp.status().is_success() {
        return Err(format!("TMDB {} for {media_type}/{tmdb_id}", resp.status()));
    }
    let mut data: Value = resp
        .json()
        .await
        .map_err(|e| format!("TMDB json: {}", e.without_url()))?;

    let orig_lang = data
        .get("original_language")
        .and_then(|v| v.as_str())
        .map(|l| format!("{l}-{}", l.to_uppercase()));
    let mut langs = vec!["en-US".to_string()];
    if let Some(ol) = orig_lang
        && ol != "id-ID"
        && ol != "en-US"
    {
        langs.push(ol);
    }

    let has_videos = !data
        .pointer("/videos/results")
        .and_then(|v| v.as_array())
        .map(|a| a.is_empty())
        .unwrap_or(true);
    let has_overview = !data
        .get("overview")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .is_empty();

    if !has_videos || !has_overview {
        for lang in langs {
            let furl = format!(
                "{TMDB_BASE}/{media_type}/{tmdb_id}?api_key={}&language={lang}&append_to_response=videos",
                state.tmdb_api_key
            );
            let Ok(eres) = state
                .http
                .get(&furl)
                .timeout(Duration::from_secs(8))
                .send()
                .await
            else {
                continue;
            };
            if !eres.status().is_success() {
                continue;
            }
            let Ok(ej) = eres.json::<Value>().await else {
                continue;
            };
            if data
                .get("overview")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .is_empty()
                && let Some(ov) = ej.get("overview").and_then(|v| v.as_str())
                && !ov.trim().is_empty()
            {
                data["overview"] = Value::String(ov.to_string());
            }
            if let Some(vids) = ej.pointer("/videos/results").and_then(|v| v.as_array())
                && !vids.is_empty()
            {
                data["videos"] = json!({ "results": vids });
            }
            let ok_ov = !data
                .get("overview")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .is_empty();
            let ok_vid = !data
                .pointer("/videos/results")
                .and_then(|v| v.as_array())
                .map(|a| a.is_empty())
                .unwrap_or(true);
            if ok_ov && ok_vid {
                break;
            }
        }
    }

    Ok(data)
}

fn norm_title(s: &str) -> String {
    let re = Regex::new(r"[^\p{L}\p{N}]+").unwrap();
    re.replace_all(&s.to_lowercase(), " ").trim().to_string()
}

pub async fn fetch_mdl_data(
    state: &AppState,
    original_title: &str,
    year: Option<&str>,
) -> Option<Value> {
    let query = format!("{original_title} {}", year.unwrap_or(""))
        .trim()
        .to_string();
    let search_url = format!("{MDL_BASE}/search?q={}", urlencoding::encode(&query));
    let search_html = match state
        .http
        .get(&search_url)
        .header("User-Agent", MDL_UA)
        .timeout(Duration::from_secs(6))
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => r.text().await.ok()?,
        Ok(r) => {
            warn!("[MDL] search HTTP {} for {original_title}", r.status());
            return None;
        }
        Err(e) => {
            warn!("[MDL] scrape failed for {original_title}: {e}");
            return None;
        }
    };

    let href_re = Regex::new(r"^/\d+-").unwrap();
    let pick_href = {
        let doc = Html::parse_document(&search_html);
        let a_sel = Selector::parse("a[href^='/']").ok()?;
        let mut results: Vec<(String, String)> = Vec::new();
        for el in doc.select(&a_sel) {
            if let Some(href) = el.value().attr("href")
                && href_re.is_match(href)
            {
                let title = el.text().collect::<Vec<_>>().join(" ").trim().to_string();
                if !title.is_empty() {
                    results.push((href.to_string(), title));
                }
            }
        }
        if results.is_empty() {
            warn!("[MDL] no search result for \"{original_title}\"");
            return None;
        }
        let target = norm_title(original_title);
        results
            .iter()
            .find(|(_, t)| norm_title(t) == target)
            .or_else(|| {
                results.iter().find(|(_, t)| {
                    let nt = norm_title(t);
                    nt.contains(&target) || target.contains(&nt)
                })
            })
            .unwrap_or(&results[0])
            .0
            .clone()
    };

    let detail_url = format!("{MDL_BASE}{pick_href}");
    let detail_html = match state
        .http
        .get(&detail_url)
        .header("User-Agent", MDL_UA)
        .timeout(Duration::from_secs(6))
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => r.text().await.ok()?,
        Ok(r) => {
            warn!("[MDL] detail HTTP {} for {detail_url}", r.status());
            return None;
        }
        Err(e) => {
            warn!("[MDL] detail failed for {detail_url}: {e}");
            return None;
        }
    };

    let doc = Html::parse_document(&detail_html);
    let score_pull_sel = Selector::parse("span.score.pull-right").ok()?;
    let score_sel = Selector::parse("span.score").ok()?;
    let mdl_score = doc
        .select(&score_pull_sel)
        .next()
        .map(|el| el.text().collect::<String>().trim().to_string())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            doc.select(&score_sel)
                .next()
                .map(|el| {
                    el.text()
                        .collect::<String>()
                        .trim()
                        .split('/')
                        .next()
                        .unwrap_or("")
                        .to_string()
                })
                .filter(|s| !s.is_empty())
        });

    let li_sel = Selector::parse("li.list-item").ok()?;
    let b_sel = Selector::parse("b").ok()?;
    let tag_sel = Selector::parse("a.text-primary").ok()?;
    let mut mdl_tags = Vec::new();
    for li in doc.select(&li_sel) {
        let label = li
            .select(&b_sel)
            .next()
            .map(|b| b.text().collect::<String>().trim().to_string())
            .unwrap_or_default();
        if label == "Tags:" {
            for a in li.select(&tag_sel) {
                let t = a.text().collect::<String>().trim().to_string();
                if !t.is_empty() {
                    mdl_tags.push(t);
                }
            }
        }
    }

    Some(json!({
        "mdl_score": mdl_score,
        "mdl_tags": mdl_tags,
        "mydramalist_url": detail_url,
    }))
}

fn parse_google_news(xml: &str) -> Vec<Value> {
    let item_re = Regex::new(r"(?s)<item>(.*?)</item>").unwrap();
    let title_re = Regex::new(r"(?s)<title>(.*?)</title>").unwrap();
    let link_re = Regex::new(r"(?s)<link>(.*?)</link>").unwrap();
    let desc_re = Regex::new(r"(?s)<description>(.*?)</description>").unwrap();
    let pub_re = Regex::new(r"(?s)<pubDate>(.*?)</pubDate>").unwrap();
    let tag_re = Regex::new(r"<[^>]+>").unwrap();

    let clean_cdata = |s: &str| {
        s.replace("<![CDATA[", "")
            .replace("]]>", "")
            .trim()
            .to_string()
    };
    let mut items = Vec::new();
    for cap in item_re.captures_iter(xml) {
        let block = &cap[1];
        let Some(t) = title_re.captures(block).map(|c| clean_cdata(&c[1])) else {
            continue;
        };
        let link = link_re
            .captures(block)
            .map(|c| c[1].trim().to_string())
            .unwrap_or_default();
        let desc = desc_re
            .captures(block)
            .map(|c| {
                let s = clean_cdata(&c[1]);
                tag_re
                    .replace_all(&s, "")
                    .chars()
                    .take(200)
                    .collect::<String>()
            })
            .unwrap_or_default();
        let pub_date = pub_re
            .captures(block)
            .map(|c| c[1].trim().to_string())
            .unwrap_or_default();
        items.push(json!({
            "title": t,
            "description": desc,
            "link": link,
            "pubDate": pub_date,
        }));
    }
    items
}

pub async fn fetch_naver_data(state: &AppState, original_title: &str) -> Option<Value> {
    if let (Some(cid), Some(csec)) = (&state.naver_client_id, &state.naver_client_secret) {
        let url = format!(
            "{NAVER_BASE}?query={}&display=3&sort=sim",
            urlencoding::encode(original_title)
        );
        if let Ok(resp) = state
            .http
            .get(&url)
            .header("X-Naver-Client-Id", cid)
            .header("X-Naver-Client-Secret", csec)
            .timeout(Duration::from_secs(6))
            .send()
            .await
            && resp.status().is_success()
            && let Ok(j) = resp.json::<Value>().await
        {
            let tag_re = Regex::new(r"<[^>]+>").unwrap();
            let items: Vec<Value> = j
                .get("items")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .take(3)
                        .map(|it| {
                            let t = it.get("title").and_then(|v| v.as_str()).unwrap_or("");
                            let d = it.get("description").and_then(|v| v.as_str()).unwrap_or("");
                            let l = it.get("link").and_then(|v| v.as_str()).unwrap_or("");
                            json!({
                                "title": tag_re.replace_all(t, ""),
                                "description": tag_re.replace_all(d, ""),
                                "link": l,
                            })
                        })
                        .collect()
                })
                .unwrap_or_default();
            return Some(Value::Array(items));
        }
    }

    let g_url = format!(
        "{GOOGLE_NEWS_BASE}?q={}&hl=ko&gl=KR&ceid=KR:ko",
        urlencoding::encode(original_title)
    );
    match state
        .http
        .get(&g_url)
        .timeout(Duration::from_secs(6))
        .send()
        .await
    {
        Ok(r) if r.status().is_success() => {
            let xml = r.text().await.ok()?;
            Some(Value::Array(
                parse_google_news(&xml).into_iter().take(3).collect(),
            ))
        }
        Ok(r) => {
            warn!(
                "[News] Google News HTTP {} for {original_title}",
                r.status()
            );
            None
        }
        Err(e) => {
            warn!("[News] Google News failed for {original_title}: {e}");
            None
        }
    }
}

fn is_korean(tmdb: &Value) -> bool {
    if let Some(arr) = tmdb.get("origin_country").and_then(|v| v.as_array())
        && arr.iter().any(|c| c.as_str() == Some("KR"))
    {
        return true;
    }
    if let Some(arr) = tmdb.get("production_countries").and_then(|v| v.as_array())
        && arr
            .iter()
            .any(|c| c.get("iso_3166_1").and_then(|v| v.as_str()) == Some("KR"))
    {
        return true;
    }
    false
}

pub async fn get_aggregated_media(
    state: &AppState,
    tmdb_id: &str,
    media_type: &str,
) -> Result<Value, String> {
    if let Some(mut hit) = state.db.find_media(tmdb_id, media_type).await {
        let has_videos = !hit
            .pointer("/tmdb/videos/results")
            .and_then(|v| v.as_array())
            .map(|a| a.is_empty())
            .unwrap_or(true);
        let has_overview = !hit
            .pointer("/tmdb/overview")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .is_empty();
        if has_videos && has_overview {
            if let Some(obj) = hit.as_object_mut() {
                obj.insert("_from".to_string(), Value::String("mongo".to_string()));
            }
            return Ok(hit);
        }
    }

    refresh_media(state, tmdb_id, media_type).await
}

pub async fn refresh_media(
    state: &AppState,
    tmdb_id: &str,
    media_type: &str,
) -> Result<Value, String> {
    if state.tmdb_api_key.is_empty() {
        return Err("TMDB_API_KEY belum dikonfigurasi".into());
    }
    let tmdb = fetch_tmdb(state, tmdb_id, media_type).await?;
    let (mdl, naver_news) = if is_korean(&tmdb) {
        let title = tmdb
            .get("original_title")
            .or_else(|| tmdb.get("original_name"))
            .or_else(|| tmdb.get("name"))
            .or_else(|| tmdb.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let year = tmdb
            .get("first_air_date")
            .or_else(|| tmdb.get("release_date"))
            .and_then(|v| v.as_str())
            .and_then(|s| s.get(..4));
        tokio::join!(
            fetch_mdl_data(state, title, year),
            fetch_naver_data(state, title)
        )
    } else {
        (None, None)
    };

    let aggregated = json!({
        "tmdb": tmdb,
        "mdl": mdl,
        "naver_news": naver_news,
    });

    let title_str = aggregated
        .pointer("/tmdb/title")
        .or_else(|| aggregated.pointer("/tmdb/name"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let orig_str = aggregated
        .pointer("/tmdb/original_title")
        .or_else(|| aggregated.pointer("/tmdb/original_name"))
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let year_num = aggregated
        .pointer("/tmdb/first_air_date")
        .or_else(|| aggregated.pointer("/tmdb/release_date"))
        .and_then(|v| v.as_str())
        .and_then(|s| s.get(..4))
        .and_then(|y| y.parse::<i64>().ok());

    state
        .db
        .upsert_media(
            tmdb_id,
            media_type,
            title_str,
            orig_str,
            year_num,
            &aggregated,
        )
        .await;

    Ok(json!({
        "tmdb": aggregated["tmdb"],
        "mdl": aggregated["mdl"],
        "naver_news": aggregated["naver_news"],
        "source": "live",
    }))
}

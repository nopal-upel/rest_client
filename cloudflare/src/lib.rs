//! Route and validate API requests in Rust. Network and platform bindings live in worker.js.
use serde_json::{Value, json};
use wasm_bindgen::prelude::*;

fn positive(s: &str) -> bool {
    s.bytes().all(|b| b.is_ascii_digit()) && s.parse::<u64>().is_ok_and(|id| id > 0)
}

fn catalog(path: &str) -> bool {
    match path.split('/').collect::<Vec<_>>().as_slice() {
        ["discover", "movie" | "tv"]
        | ["search", "multi" | "movie" | "tv" | "person"]
        | ["genre", "movie" | "tv", "list"]
        | ["trending", "movie" | "tv" | "all", "day" | "week"]
        | ["movie" | "tv", "top_rated" | "popular"]
        | ["movie", "upcoming" | "now_playing"]
        | ["tv", "on_the_air" | "airing_today"] => true,
        ["person" | "movie" | "tv", id] => positive(id),
        _ => false,
    }
}

fn invalid() -> Value {
    json!({"status":400,"error":"Parameter tidak valid"})
}

fn sources(q: &Value) -> Value {
    let field = |key: &str| q[key].as_str().unwrap_or_default();
    let (kind, id, s, e) = (field("type"), field("tmdb"), field("s"), field("e"));
    if !matches!(kind, "movie" | "tv")
        || !positive(id)
        || (!(s.is_empty() && e.is_empty()) && !(positive(s) && positive(e)))
    {
        return invalid();
    }
    let suffix = if s.is_empty() {
        String::new()
    } else {
        format!("s={s}&e={e}")
    };
    let extra = |prefix: &str| {
        if suffix.is_empty() {
            String::new()
        } else {
            format!("{prefix}{suffix}")
        }
    };
    let mut registry: Value =
        serde_json::from_str(include_str!("../../server/providers.json")).unwrap();
    let providers = registry["providers"].as_array_mut().unwrap();
    providers.sort_by_key(|p| p["priority"].as_u64().unwrap_or(u64::MAX));
    let rows: Vec<_> = providers
        .iter()
        .filter_map(|p| {
            if p["enabled"] != true
                || !matches!(p["kind"].as_str()?, "embed-query" | "embed-iframe")
            {
                return None;
            }
            let template = p["url"].as_str()?;
            if !template.starts_with("https://") {
                return None;
            }
            let url = template
                .replace("{type}", kind)
                .replace("{tmdb}", id)
                .replace("{season}", s)
                .replace("{episode}", e)
                .replace("{&season,episode}", &extra("&"))
                .replace("{?season,episode}", &extra("?"));
            Some(json!({"provider":p["name"],"embedUrl":url}))
        })
        .collect();
    json!({"body":{"_meta":{"allSources":rows}}})
}

fn route(method: &str, path: &str, q: &Value) -> Value {
    let post = matches!(
        path,
        "/api/events" | "/api/request-movie" | "/api/translate" | "/api/stream-prewarm"
    );
    if method != if post { "POST" } else { "GET" } {
        return json!({"status":405,"error":"Metode tidak didukung"});
    }
    match path {
        "/health" | "/api/health" => json!({"action":"health"}),
        "/api/auth/csrf" => json!({"action":"csrf"}),
        "/api/stream-source" | "/api/embed-sources" => sources(q),
        "/api/stream-prewarm" => json!({"body":{"ok":true,"prewarmed":false}}),
        "/api/events" | "/api/request-movie" | "/api/translate" => json!({"action":&path[5..]}),
        "/api/subtitles" => {
            let lang = q["languages"].as_str().unwrap_or_default();
            if !matches!(q["type"].as_str(), Some("movie" | "tv"))
                || !positive(q["tmdb_id"].as_str().unwrap_or_default())
                || !(2..=3).contains(&lang.len())
                || !lang.bytes().all(|b| b.is_ascii_alphabetic())
                || ["season", "episode"].iter().any(|k| {
                    q.get(k)
                        .is_some_and(|v| !positive(v.as_str().unwrap_or_default()))
                })
            {
                return invalid();
            }
            json!({"action":"subtitles"})
        }
        _ => {
            if let Some(rest) = path.strip_prefix("/api/tm/")
                && catalog(rest)
            {
                return json!({"action":"catalog","path":rest});
            }
            if let Some(rest) = path.strip_prefix("/api/media/") {
                return match rest.split_once('/') {
                    Some(("movie" | "tv", id)) if positive(id) => {
                        json!({"action":"media","path":rest})
                    }
                    _ => invalid(),
                };
            }
            json!({"status":404,"error":"Endpoint tidak tersedia"})
        }
    }
}

#[wasm_bindgen]
pub fn dispatch(method: &str, path: &str, query: &str) -> String {
    let params = serde_json::from_str(query).unwrap_or(Value::Null);
    route(method, path, &params).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn routes() {
        for path in [
            "trending/movie/week",
            "discover/tv",
            "genre/movie/list",
            "search/multi",
            "person/8",
            "movie/top_rated",
            "tv/on_the_air",
        ] {
            assert!(catalog(path));
        }
        for path in ["account/1", "person/0", "movie/3/../account", "movie/1%2F2"] {
            assert!(!catalog(path));
        }
        assert_eq!(
            route("GET", "/api/media/tv/9", &Value::Null)["action"],
            "media"
        );
        assert_eq!(
            route("GET", "/api/media/tv/-9", &Value::Null)["status"],
            400
        );
        assert_eq!(route("GET", "/api/events", &Value::Null)["status"], 405);
    }

    #[test]
    fn embeds() {
        let out = sources(&json!({"tmdb":"25","type":"tv","s":"2","e":"1"}));
        let rows = out["body"]["_meta"]["allSources"].as_array().unwrap();
        assert!(!rows.is_empty());
        assert!(
            rows.iter()
                .all(|v| !v["embedUrl"].as_str().unwrap().contains('{'))
        );
        assert!(
            rows.iter()
                .any(|v| v["embedUrl"].as_str().unwrap().contains("s=2&e=1"))
        );
        assert_eq!(
            sources(&json!({"tmdb":"2&x=1","type":"movie"}))["status"],
            400
        );
    }
}

use serde_json::{Value, json};
use std::collections::HashSet;

pub fn field<'a>(m: &'a Value, keys: &[&str]) -> &'a str {
    keys.iter()
        .find_map(|k| m[*k].as_str().filter(|s| !s.is_empty()))
        .unwrap_or_default()
}

pub fn name(m: &Value) -> &str {
    field(m, &["title", "name"])
}
pub fn number(m: &Value) -> u64 {
    m.as_u64()
        .or_else(|| m.as_str()?.parse().ok())
        .unwrap_or_default()
}
pub fn id(m: &Value) -> u64 {
    number(&m["id"])
}
pub fn items(v: &Value) -> &[Value] {
    v.as_array().map_or(&[], Vec::as_slice)
}
pub fn kind<'a>(m: &'a Value, default: &'a str) -> &'a str {
    match field(m, &["media_type", "kind", "type"]) {
        "tv" => "tv",
        "movie" => "movie",
        "person" => "person",
        _ => default,
    }
}
pub fn year(m: &Value) -> &str {
    field(m, &["release_date", "first_air_date", "year"])
        .get(..4)
        .unwrap_or_default()
}
pub fn poster(m: &Value) -> &str {
    field(m, &["poster_path", "profile_path", "poster"])
}

pub fn bookmark(m: &Value, media_type: &str) -> Value {
    json!({"id":id(m), "title":name(m), "kind":media_type, "poster_path":poster(m)})
}

pub fn same(a: &Value, b: &Value) -> bool {
    id(a) == id(b) && kind(a, "movie") == kind(b, "movie")
}

pub fn toggle(saved: &mut Vec<Value>, m: Value) -> bool {
    if saved.iter().any(|v| same(v, &m)) {
        saved.retain(|v| !same(v, &m));
        false
    } else {
        saved.push(m);
        true
    }
}

pub fn credits(person: &Value) -> Vec<Value> {
    let works = &person["combined_credits"];
    let mut seen = HashSet::new();
    let mut all: Vec<_> = items(&works["cast"])
        .iter()
        .chain(items(&works["crew"]))
        .filter(|m| id(m) > 0 && seen.insert((kind(m, "movie"), id(m))))
        .cloned()
        .collect();
    all.sort_by(|a, b| {
        field(b, &["release_date", "first_air_date"])
            .cmp(field(a, &["release_date", "first_air_date"]))
    });
    all.truncate(30);
    all
}

pub fn trailer(m: &Value) -> Option<&str> {
    items(&m["videos"]["results"])
        .iter()
        .filter(|v| v["site"] == "YouTube")
        .filter(|v| {
            v["key"].as_str().is_some_and(|k| {
                !k.is_empty()
                    && k.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
            })
        })
        .min_by_key(|v| v["type"] != "Trailer")
        .and_then(|v| v["key"].as_str())
}

#[derive(Debug, Clone, PartialEq)]
pub struct Source {
    pub name: String,
    pub url: String,
    pub direct: bool,
}

pub fn sources(data: &Value) -> Vec<Source> {
    let mut list = Vec::new();
    let mut seen = HashSet::new();
    let meta = &data["_meta"];
    let mut rows = items(&meta["allSources"]).iter().collect::<Vec<_>>();
    rows.sort_by_key(|s| s["provider"] != meta["provider"]);
    for s in rows {
        let label = field(s, &["provider", "name"]);
        for url in items(&s["urls"])
            .iter()
            .filter_map(Value::as_str)
            .chain(s["embedUrl"].as_str())
        {
            if !url.starts_with("https://") || !seen.insert(url) {
                continue;
            }
            let path = url
                .split(['?', '#'])
                .next()
                .unwrap_or("")
                .to_ascii_lowercase();
            let direct = [".m3u8", ".webm", ".mp4"]
                .iter()
                .any(|ext| path.ends_with(ext));
            if !direct && (path.ends_with(".mpd") || s["embedUrl"] != url) {
                continue;
            }
            list.push(Source {
                name: label.to_owned(),
                url: url.into(),
                direct,
            });
        }
    }
    list
}

#[derive(Debug, Clone)]
pub struct Cue {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

fn timestamp(s: &str) -> Option<f64> {
    let mut parts = s.split_whitespace().next()?.rsplit(':');
    let seconds: f64 = parts.next()?.replace(',', ".").parse().ok()?;
    let minutes: u32 = parts.next()?.parse().ok()?;
    let hours: u32 = parts.next().unwrap_or("0").parse().ok()?;
    if parts.next().is_some() || minutes >= 60 || !(0.0..60.0).contains(&seconds) {
        return None;
    }
    Some(hours as f64 * 3600. + minutes as f64 * 60. + seconds)
}

pub fn parse_cues(text: &str) -> Vec<Cue> {
    let mut result = Vec::new();
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let Some((a, b)) = line.split_once("-->") else {
            continue;
        };
        let (Some(start), Some(end)) = (timestamp(a), timestamp(b)) else {
            continue;
        };
        let raw = lines
            .by_ref()
            .take_while(|l| !l.trim().is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        let mut tag = false;
        let text: String = raw
            .chars()
            .filter(|ch| match ch {
                '<' => {
                    tag = true;
                    false
                }
                '>' => {
                    tag = false;
                    false
                }
                _ => !tag,
            })
            .collect();
        if end > start && !text.is_empty() {
            result.push(Cue { start, end, text });
        }
    }
    result.sort_by(|a, b| a.start.total_cmp(&b.start));
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn list_is_backward_compatible_and_distinguishes_tv() {
        let mut old = vec![json!({"id":"12","title":"Movie"})];
        let tv = json!({"id":12, "name":"Serial"});
        assert!(toggle(&mut old, bookmark(&tv, "tv")));
        assert_eq!(old[1]["title"], "Serial");
        assert!(!toggle(&mut old, bookmark(&tv, "movie")));
        assert_eq!(old.len(), 1);
    }
    #[test]
    fn srt_and_vtt() {
        let s = "1\r\n00:00:02,350 --> 00:00:04,0\r\n<i>Halo</i>\r\nDunia\r\n\r\n2\n00:00:09,0 --> 00:00:01,0\nx";
        let cues = parse_cues(s);
        assert_eq!(cues.len(), 1);
        assert_eq!(cues[0].text, "Halo\nDunia");
        assert_eq!(cues[0].start, 2.35);
        assert_eq!(
            parse_cues("WEBVTT\n\n00:01.5 --> 00:02.000 align:start\nA")[0].end,
            2.
        );
    }
    #[test]
    fn picks_server_choice_and_rejects_unsafe_frames() {
        let data = json!({"_meta":{"provider":"b","allSources":[
            {"provider":"a","embedUrl":"javascript:alert(0)"},
            {"provider":"b","urls":["https://example.org/a.m3u8?x=2"],"embedUrl":"https://example.org/embed"}
        ]}});
        let list = sources(&data);
        assert_eq!(list.len(), 2);
        assert!(list[0].direct);
        assert!(!list[1].direct);
    }
}

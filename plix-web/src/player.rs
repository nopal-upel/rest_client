use crate::{browser::*, media::*};
use maud::html;
use serde_json::{Value, json};
use wasm_bindgen::{JsCast, prelude::*};
use wasm_bindgen_futures::{JsFuture, spawn_local};
use web_sys::{Event, HtmlDialogElement, HtmlInputElement, HtmlVideoElement, KeyboardEvent};

// hls.js supplies MediaSource playback for browsers without native HLS.
#[wasm_bindgen]
extern "C" {
    type Hls;
    #[wasm_bindgen(constructor, catch)]
    fn new() -> Result<Hls, JsValue>;
    #[wasm_bindgen(method,js_name=loadSource)]
    fn load(this: &Hls, url: &str);
    #[wasm_bindgen(method,js_name=attachMedia)]
    fn attach(this: &Hls, video: &HtmlVideoElement);
    #[wasm_bindgen(method)]
    fn destroy(this: &Hls);
}

#[derive(Default)]
struct Player {
    session: u64,
    sub_request: u64,
    m: Value,
    kind: String,
    season: u64,
    episode: u64,
    sources: Vec<Source>,
    selected: usize,
    hls: Option<Hls>,
    cues: Vec<Cue>,
    time: f64,
    duration: f64,
    saved: u64,
    frame_clock: bool,
    ready: bool,
}

thread_local! {static PLAYER:RefCell<Player>=RefCell::new(Player::default());}
use std::cell::RefCell;

fn modal() -> Option<HtmlDialogElement> {
    el("modal")?.dyn_into().ok()
}
pub fn is_open() -> bool {
    modal().is_some_and(|m| m.open())
}
fn video() -> Option<HtmlVideoElement> {
    el("video")?.dyn_into().ok()
}
fn active(session: u64) -> bool {
    PLAYER.with_borrow(|p| p.session == session) && is_open()
}
fn imdb(m: &Value) -> &str {
    m["imdb_id"]
        .as_str()
        .or_else(|| m["external_ids"]["imdb_id"].as_str())
        .unwrap_or("")
}
fn source_key(p: &Player) -> String {
    format!("sourceIdx_{}_{}", id(&p.m), p.kind)
}
fn resume_key(p: &Player) -> String {
    let n = id(&p.m);
    if p.kind == "tv" {
        format!("upel:resume:tv:{n}:{}:{}", p.season, p.episode)
    } else if imdb(&p.m).is_empty() {
        format!("upel:resume:{n}")
    } else {
        format!("upel:resume:{}", imdb(&p.m))
    }
}

pub fn persist() {
    PLAYER.with_borrow(|p| {
        if id(&p.m) == 0 || !p.ready {
            return;
        }
        let mut history = list("upel:history");
        let mut entry = json!({"id":id(&p.m),"type":p.kind,"title":name(&p.m),"poster":poster(&p.m),
            "season":p.season,"episode":p.episode,"pos":p.time as u64,"dur":p.duration as u64});
        if p.duration > 0. && p.time.is_finite() {
            let pos = if p.time + 5. >= p.duration {
                0
            } else {
                p.time as u64
            };
            write(&resume_key(p), &pos.to_string());
            entry["pos"] = json!(pos);
        }
        history.retain(|v| !same(&entry, v));
        history.insert(0, entry);
        history.truncate(12);
        write("upel:history", &json!(history).to_string());
    });
}

pub fn close() {
    if !is_open() {
        return;
    }
    persist();
    PLAYER.with_borrow_mut(|p| {
        if let Some(h) = p.hls.take() {
            h.destroy();
        }
        *p = Player {
            session: p.session + 1,
            ..Player::default()
        };
    });
    if doc().fullscreen_element().is_some() {
        doc().exit_fullscreen();
    }
    if let Some(m) = modal() {
        m.close();
        m.set_inner_html("");
    }
}

fn show(title: &str, body: maud::Markup) {
    mount(
        "modal",
        html! {
            div.player-head {strong { (title) } button data-action="close" aria-label="Tutup pemutar" { "×" }}
            (body)
        },
    );
    if let Some(m) = modal() {
        let _ = m.show_modal();
    }
}

pub fn trailer(key: &str) {
    show(
        "Trailer",
        html! {
            div.screen { iframe src={"https://www.youtube-nocookie.com/embed/" (key) "?autoplay=1"} title="Trailer" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture" {} }
        },
    );
}

pub fn prewarm(m: &Value, k: &str) {
    if id(m) == 0 {
        return;
    }
    let mut body = json!({"type":k,"tmdb":id(m),"imdb":imdb(m)});
    if k == "tv" {
        body["s"] = json!(option_id("season"));
        body["e"] = json!(option_id("episode"));
    }
    fire("/api/stream-prewarm", body);
}

const LANGS: &[(&str, &str)] = &[
    ("id", "Indonesia"),
    ("en", "English"),
    ("zh", "中文"),
    ("ja", "日本語"),
    ("ko", "한국어"),
    ("es", "Español"),
    ("fr", "Français"),
    ("de", "Deutsch"),
    ("pt", "Português"),
    ("ar", "العربية"),
];

pub fn open(m: Value, k: String) {
    let season = option_id("season");
    let episode = option_id("episode");
    let n = id(&m);
    let mut query = format!("type={k}&tmdb={n}");
    if !imdb(&m).is_empty() {
        query.push_str(&format!("&imdb={}", urlencoding::encode(imdb(&m))));
    }
    if k == "tv" {
        query.push_str(&format!("&s={season}&e={episode}"));
    }
    let title = if k == "tv" {
        format!("{} · S{season} E{episode}", name(&m))
    } else {
        name(&m).into()
    };
    fire(
        "/api/events",
        json!({"type":"play","meta":{"tmdb_id":n,"type":k,"season":season,"episode":episode}}),
    );
    let session = PLAYER.with_borrow_mut(|p| {
        *p = Player {
            session: p.session + 1,
            m,
            kind: k,
            season,
            episode,
            ..Player::default()
        };
        p.session
    });
    show(
        &title,
        html! {
            div #stage {
                div.screen { div #media { "Menyiapkan pemutar…" } div #cue {} }
            }
            div.controls {
                select #source aria-label="Pilih sumber" {option { "Otomatis" }}
                button data-action="fallback" { "Sumber embed" }
                button data-action="full" { "Layar penuh" }
                button data-action="report" { "Laporkan film" }
            }
            p #feedback role="status" {}
            details.subs {
                summary { "Subtitle" }
                div.controls {
                    select #language aria-label="Bahasa subtitle" {
                        option value="off" { "Nonaktif" }
                        @for (code,label) in LANGS {option value=(code) selected[*code=="id"] { (label) }}
                        option value="custom" { "File / URL" }
                    }
                    label { "Jeda (detik) " input #offset type="number" step="0.5" value="0"; }
                    button data-action="translate" { "Terjemahkan ke Indonesia" }
                }
                div.controls {
                    input #file type="file" accept=".srt,.vtt" aria-label="Unggah subtitle";
                    input #sub-url type="url" placeholder="https://…/subtitle.vtt" aria-label="URL subtitle";
                    button data-action="url" { "Muat URL" }
                }
                small #sub-status role="status" {}
            }
        },
    );
    load_subtitles("id");
    spawn_local(async move {
        let data = get(&format!("/api/stream-source?{query}"))
            .await
            .unwrap_or_default();
        if !active(session) || PLAYER.with_borrow(|p| !p.sources.is_empty()) {
            return;
        }
        let list = sources(&data);
        if list.is_empty() {
            fallback();
        } else {
            set_sources(list);
        }
    });
}

fn fallback() {
    let (session, q) = PLAYER.with_borrow(|p| {
        let mut q = format!("type={}&tmdb={}", p.kind, id(&p.m));
        if p.kind == "tv" {
            q.push_str(&format!("&s={}&e={}", p.season, p.episode));
        }
        (p.session, q)
    });
    spawn_local(async move {
        let data = get(&format!("/api/embed-sources?{q}"))
            .await
            .unwrap_or_default();
        if !active(session) {
            return;
        }
        let list = sources(&data);
        if list.is_empty() {
            text(
                "feedback",
                "Sumber tidak tersedia. Coba lagi nanti atau laporkan film.",
            );
            if PLAYER.with_borrow(|p| p.sources.is_empty()) {
                text("media", "Tidak dapat memutar video.");
            }
        } else {
            set_sources(list);
        }
    });
}

fn set_sources(list: Vec<Source>) {
    let idx=PLAYER.with_borrow_mut(|p|{
        p.sources=list;
        let idx=read(&source_key(p)).and_then(|s|s.parse::<usize>().ok()).filter(|i|*i<p.sources.len()).unwrap_or_default();
        mount("source",html!{
            @for (i,src) in p.sources.iter().enumerate() {
                option value=(i) selected[i==idx] { (i+1) ". " (src.name) @if src.direct { " · Video" } @else { " · Embed" } }
            }
        });
        idx
    });
    select(idx);
}

fn select(idx: usize) {
    let src = PLAYER.with_borrow_mut(|p| {
        let src = p.sources.get(idx)?.clone();
        if let Some(h) = p.hls.take() {
            h.destroy();
        }
        p.selected = idx;
        p.frame_clock = false;
        p.time = 0.;
        p.duration = 0.;
        p.ready = false;
        write(&source_key(p), &idx.to_string());
        Some(src)
    });
    let Some(src) = src else { return };
    text("cue", "");
    text("feedback", "");
    if !src.direct {
        mount(
            "media",
            html! {
                iframe #frame title="Pemutar video" src=(src.url) allowfullscreen allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerpolicy="no-referrer" {}
            },
        );
        PLAYER.with_borrow_mut(|p| {
            p.frame_clock = true;
            p.ready = true;
        });
        persist();
        return;
    }
    mount(
        "media",
        html! {video #video controls playsinline autoplay {}},
    );
    let Some(v) = video() else { return };
    if src.url.to_lowercase().contains(".m3u8")
        && v.can_play_type("application/vnd.apple.mpegurl").is_empty()
    {
        match Hls::new() {
            Ok(h) => {
                h.attach(&v);
                h.load(&src.url);
                PLAYER.with_borrow_mut(|p| p.hls = Some(h));
            }
            Err(_) => text("feedback", "HLS tidak tersedia. Pilih sumber lain."),
        }
    } else {
        v.set_src(&src.url);
    }
}

fn load_subtitles(lang: &str) {
    let (session, seq, url) = PLAYER.with_borrow_mut(|p| {
        p.sub_request += 1;
        p.cues.clear();
        let mut url = format!(
            "/api/subtitles?type={}&tmdb_id={}&languages={lang}",
            p.kind,
            id(&p.m)
        );
        if p.kind == "tv" {
            url.push_str(&format!("&season={}&episode={}", p.season, p.episode));
        }
        (p.session, p.sub_request, url)
    });
    text("cue", "");
    if matches!(lang, "off" | "custom") {
        text("sub-status", "");
        return;
    }
    let lang = lang.to_owned();
    text("sub-status", "Memuat subtitle…");
    spawn_local(async move {
        let data = match lang.as_str() {
            "url" => {
                let url = value("sub-url");
                if url.starts_with("https://") {
                    fetch(&url, None, None).await
                } else {
                    Err("Gunakan URL HTTPS.".into())
                }
            }
            "file" => {
                let Some(file) = el("file")
                    .and_then(|i| i.dyn_into::<HtmlInputElement>().ok())
                    .and_then(|i| i.files())
                    .and_then(|fs| fs.get(0))
                else {
                    return;
                };
                JsFuture::from(file.text())
                    .await
                    .ok()
                    .and_then(|s| s.as_string())
                    .ok_or_else(|| "File gagal dibaca.".into())
            }
            _ => fetch(&url, None, None).await,
        };
        if !active(session) || PLAYER.with_borrow(|p| p.sub_request != seq) {
            return;
        }
        match data {
            Err(e) => text("sub-status", &e),
            Ok(raw) => {
                let cues = parse_cues(&raw);
                if cues.is_empty() {
                    text("sub-status", "Format subtitle tidak dikenali.");
                    return;
                }
                if matches!(lang.as_str(), "url" | "file")
                    && let Some(sel) = el("language")
                {
                    sel.unchecked_into::<web_sys::HtmlSelectElement>()
                        .set_value("custom");
                }
                text(
                    "sub-status",
                    &format!("{} baris subtitle dimuat.", cues.len()),
                );
                PLAYER.with_borrow_mut(|p| p.cues = cues);
            }
        }
    });
}

fn translate() {
    let (session, seq, mut cues) = PLAYER.with_borrow_mut(|p| {
        p.sub_request += 1;
        (p.session, p.sub_request, p.cues.clone())
    });
    if cues.is_empty() {
        text("sub-status", "Muat subtitle dahulu.");
        return;
    }
    let lang = value("language");
    let from = if lang == "custom" {
        "auto"
    } else {
        lang.as_str()
    }
    .to_owned();
    spawn_local(async move {
        for (i, group) in cues.chunks_mut(25).enumerate() {
            text("sub-status", &format!("Menerjemahkan bagian {}…", i + 1));
            let texts: Vec<_> = group.iter().map(|c| c.text.replace('\n', " ")).collect();
            let res = submit(
                "/api/translate",
                json!({"from":from,"to":"id","texts":texts}),
            )
            .await;
            if !active(session) || PLAYER.with_borrow(|p| p.sub_request != seq) {
                return;
            }
            let Ok(data) = res else {
                text(
                    "sub-status",
                    "Terjemahan gagal. Subtitle asli tetap tersedia.",
                );
                return;
            };
            for (cue, tr) in group.iter_mut().zip(items(&data["translated"])) {
                if let Some(s) = tr.as_str().filter(|s| !s.is_empty()) {
                    cue.text = s.into();
                }
            }
        }
        PLAYER.with_borrow_mut(|p| p.cues = cues);
        text("sub-status", "Terjemahan selesai.");
    });
}

pub fn change(id: &str) {
    match id {
        "source" => select(option_id(id) as usize),
        "language" => load_subtitles(&value(id)),
        "file" => load_subtitles("file"),
        _ => {}
    }
}

pub fn action(action: &str) {
    match action {
        "close" => close(),
        "fallback" => fallback(),
        "full" => {
            if doc().fullscreen_element().is_some() {
                doc().exit_fullscreen();
            } else if let Some(stage) = el("stage") {
                let _ = stage.request_fullscreen();
            }
        }
        "url" => load_subtitles("url"),
        "translate" => translate(),
        "report" => {
            let (session,body)=PLAYER.with_borrow(|p|(p.session,json!({"tmdb_id":id(&p.m),"type":p.kind,"title":name(&p.m),"imdb_id":imdb(&p.m),"year":year(&p.m).parse::<u64>().ok()})));
            spawn_local(async move {
                let data = submit("/api/request-movie", body).await;
                if active(session) {
                    text(
                        "feedback",
                        if data.is_ok_and(|v| v["persisted"] == true) {
                            "Laporan tersimpan."
                        } else {
                            "Laporan belum tersimpan. Coba kembali nanti."
                        },
                    );
                }
            });
        }
        _ => {}
    }
}

pub fn tick() {
    if !is_open() {
        return;
    }
    let save = PLAYER.with_borrow_mut(|p| {
        if let Some(v) = video() {
            p.time = v.current_time();
            p.duration = v.duration();
        } else if p.frame_clock && !doc().hidden() {
            p.time += 0.25;
        }
        let t = p.time - value("offset").parse::<f64>().unwrap_or_default();
        let idx = p.cues.partition_point(|c| c.start <= t);
        let cue = p.cues[..idx]
            .last()
            .filter(|c| t <= c.end)
            .map_or("", |c| c.text.as_str());
        if let Some(node) = el("cue")
            && node.text_content().as_deref() != Some(cue)
        {
            node.set_text_content(Some(cue));
        }
        let slot = (p.time as u64) / 10;
        if p.saved == slot {
            return false;
        }
        p.saved = slot;
        p.ready
    });
    if save {
        persist();
    }
}

pub fn keyboard(e: &KeyboardEvent) {
    let Some(v) = video() else { return };
    if e.target()
        .and_then(|t| t.dyn_into::<web_sys::Element>().ok())
        .is_some_and(|t| {
            matches!(
                t.tag_name().as_str(),
                "INPUT" | "SELECT" | "BUTTON" | "VIDEO"
            )
        })
    {
        return;
    }
    match e.key().as_str() {
        " " | "k" => {
            if v.paused() {
                let _ = v.play();
            } else {
                let _ = v.pause();
            }
        }
        "ArrowRight" | "l" => v.set_current_time(v.current_time() + 10.),
        "ArrowLeft" | "j" => v.set_current_time((v.current_time() - 10.).max(0.)),
        "ArrowUp" => v.set_volume((v.volume() + 0.1).min(1.)),
        "ArrowDown" => v.set_volume((v.volume() - 0.1).max(0.)),
        "m" => v.set_muted(!v.muted()),
        "f" => action("full"),
        _ => return,
    }
    e.prevent_default();
}

pub fn event(e: Event) {
    if !is_open() {
        return;
    }
    if e.type_() == "cancel" {
        close();
        return;
    }
    if let Some(msg) = e.dyn_ref::<web_sys::MessageEvent>() {
        let Some(frame) =
            el("frame").and_then(|node| node.dyn_into::<web_sys::HtmlIFrameElement>().ok())
        else {
            return;
        };
        let Some(window) = frame.content_window() else {
            return;
        };
        if msg
            .source()
            .is_none_or(|src| !js_sys::Object::is(&src, &window))
        {
            return;
        }
        let data = msg.data();
        let prop = |key: &str| js_sys::Reflect::get(&data, &key.into()).unwrap_or_default();
        PLAYER.with_borrow_mut(|p| {
            if let Some(t) = prop("currentTime")
                .as_f64()
                .filter(|t| t.is_finite() && *t >= 0.)
            {
                p.time = t;
            }
            if let Some(d) = prop("duration")
                .as_f64()
                .filter(|d| d.is_finite() && *d >= 0.)
            {
                p.duration = d;
            }
            match prop("type").as_string().as_deref() {
                Some("pause" | "ended") => p.frame_clock = false,
                Some("play") => p.frame_clock = true,
                _ => {}
            }
        });
        return;
    }
    let Some(v) = e
        .target()
        .and_then(|t| t.dyn_into::<HtmlVideoElement>().ok())
    else {
        return;
    };
    match e.type_().as_str() {
        "loadedmetadata" => {
            PLAYER.with_borrow_mut(|p| {
                let saved = read(&resume_key(p))
                    .and_then(|pos| pos.parse::<f64>().ok())
                    .unwrap_or_default();
                if saved > 0. && saved + 5. < v.duration() {
                    v.set_current_time(saved);
                }
                p.ready = true;
                p.duration = v.duration();
                p.time = v.current_time();
            });
            persist();
        }
        "error" => text("feedback", "Video gagal dimuat. Pilih sumber lain."),
        "ended" => {
            tick();
            persist();
        }
        _ => {}
    }
}

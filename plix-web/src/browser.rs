use crate::{
    catalog::{self, Page},
    media::*,
    player, view,
};
use js_sys::Date;
use maud::{Markup, PreEscaped, html};
use serde_json::{Value, json};
use std::{cell::RefCell, collections::HashSet};
use wasm_bindgen::{JsCast, prelude::*};
use wasm_bindgen_futures::{JsFuture, spawn_local};
use web_sys::{
    Document, Element, Event, HtmlInputElement, HtmlSelectElement, KeyboardEvent, Window,
};

#[derive(Default)]
struct App {
    generation: u64,
    suggestions: u64,
    hero: Vec<Value>,
    slide: usize,
    detail: Value,
    media_type: String,
    results: Vec<Value>,
    seen: HashSet<(String, u64)>,
    tab: String,
    page: u64,
    loading: bool,
    finished: bool,
}

thread_local! { static APP: RefCell<App> = RefCell::new(App::default()); }
pub fn win() -> Window {
    web_sys::window().expect("browser")
}
pub fn doc() -> Document {
    win().document().expect("document")
}
pub fn el(id: &str) -> Option<Element> {
    doc().get_element_by_id(id)
}
pub fn mount(id: &str, content: Markup) {
    if let Some(node) = el(id) {
        node.set_inner_html(&content.into_string());
    }
}
pub fn text(id: &str, value: &str) {
    if let Some(node) = el(id) {
        node.set_text_content(Some(value));
    }
}
pub fn value(id: &str) -> String {
    let Some(node) = el(id) else {
        return String::new();
    };
    if let Some(input) = node.dyn_ref::<HtmlInputElement>() {
        input.value()
    } else {
        node.dyn_ref::<HtmlSelectElement>()
            .map(|s| s.value())
            .unwrap_or_default()
    }
}
pub fn option_id(id: &str) -> u64 {
    value(id).parse().unwrap_or(1)
}
pub fn attr(node: &Element, name: &str) -> String {
    node.get_attribute(name).unwrap_or_default()
}
pub fn read(key: &str) -> Option<String> {
    win().local_storage().ok()??.get_item(key).ok()?
}
pub fn write(key: &str, data: &str) -> bool {
    win()
        .local_storage()
        .ok()
        .flatten()
        .is_some_and(|s| s.set_item(key, data).is_ok())
}
pub fn list(key: &str) -> Vec<Value> {
    read(key)
        .and_then(|raw| serde_json::from_str::<Vec<Value>>(&raw).ok())
        .unwrap_or_default()
}

pub fn later(ms: i32, f: impl FnOnce() + 'static) {
    let cb = Closure::once_into_js(f);
    let _ = win().set_timeout_with_callback_and_timeout_and_arguments_0(cb.unchecked_ref(), ms);
}

pub fn every(ms: i32, f: impl FnMut() + 'static) {
    let cb = Closure::<dyn FnMut()>::new(f);
    let _ = win()
        .set_interval_with_callback_and_timeout_and_arguments_0(cb.as_ref().unchecked_ref(), ms);
    cb.forget();
}

pub fn toast(msg: &str) {
    text("toast", msg);
    later(3500, || text("toast", ""));
}

pub async fn fetch(url: &str, body: Option<&Value>, csrf: Option<&str>) -> Result<String, String> {
    let init = web_sys::RequestInit::new();
    if let Some(body) = body {
        init.set_method("POST");
        let headers = web_sys::Headers::new().map_err(|_| "Header tidak tersedia")?;
        headers
            .set("content-type", "application/json")
            .map_err(|_| "Header tidak valid")?;
        if let Some(csrf) = csrf {
            headers
                .set("x-csrf-token", csrf)
                .map_err(|_| "Token tidak valid")?;
        }
        init.set_headers(&headers);
        init.set_body(&body.to_string().into());
    }
    let res = JsFuture::from(win().fetch_with_str_and_init(url, &init))
        .await
        .map_err(|_| "Tidak dapat terhubung ke server.")?
        .unchecked_into::<web_sys::Response>();
    let raw = JsFuture::from(res.text().map_err(|_| "Respons tidak valid")?)
        .await
        .map_err(|_| "Respons tidak terbaca")?
        .as_string()
        .unwrap_or_default();
    if !res.ok() {
        return Err(serde_json::from_str::<Value>(&raw)
            .ok()
            .and_then(|v| v["error"].as_str().map(String::from))
            .unwrap_or_else(|| format!("Gagal memuat data (HTTP {}).", res.status())));
    }
    Ok(raw)
}

pub async fn get(url: &str) -> Result<Value, String> {
    serde_json::from_str(&fetch(url, None, None).await?)
        .map_err(|_| "Respons API tidak valid.".into())
}

pub async fn submit(url: &str, body: Value) -> Result<Value, String> {
    let csrf = get("/api/auth/csrf").await?;
    let raw = fetch(url, Some(&body), csrf["token"].as_str()).await?;
    serde_json::from_str(&raw).map_err(|_| "Respons API tidak valid.".into())
}

pub fn fire(url: &'static str, body: Value) {
    spawn_local(async move {
        let _ = fetch(url, Some(&body), None).await;
    });
}

fn page() -> Page {
    let loc = win().location();
    let mut url = loc.pathname().unwrap_or_default();
    url.push_str(&loc.search().unwrap_or_default());
    url.push_str(&loc.hash().unwrap_or_default());
    catalog::route(&url)
}

fn current(generation: u64) -> bool {
    APP.with_borrow(|a| a.generation == generation)
}
fn today() -> String {
    Date::new_0()
        .to_iso_string()
        .as_string()
        .unwrap_or_default()
        .chars()
        .take(10)
        .collect()
}

fn slide(index: usize) {
    APP.with_borrow_mut(|a| {
        if a.hero.is_empty() {
            return;
        }
        a.slide = index % a.hero.len();
        a.detail = a.hero[a.slide].clone();
        a.media_type = "movie".into();
        mount("banner", view::hero(&a.hero, a.slide));
    });
}

fn home(generation: u64) {
    let hist = list("upel:history");
    mount("page", view::home(&hist));
    spawn_local(async move {
        let result = get("/api/tm/trending/movie/week?page=1").await;
        if !current(generation) {
            return;
        }
        let data = match result {
            Ok(data) => data,
            Err(e) => {
                mount("banner", view::error(&e));
                return;
            }
        };
        let films = items(&data["results"]);
        if films.is_empty() {
            mount("banner", view::error("Tidak ada film yang tersedia."));
            return;
        }
        APP.with_borrow_mut(|a| a.hero = films.iter().take(5).cloned().collect());
        slide(0);
        mount(
            "trending",
            view::row("Sedang Tren", films, "movie", "#/category/trending"),
        );
        if el("splash").is_some() {
            mount(
                "ambient",
                html! { @for m in films.iter().take(6) { img src=(view::img(poster(m),"w342")) alt=""; } },
            );
            mount(
                "posters",
                html! { @for m in films.iter().take(12).cycle().take(24) {
                    div.splash-marquee-card { img src=(view::img(poster(m),"w185")) alt=""; }
                } },
            );
        }
    });
    spawn_local(async move {
        if let Ok(data)=get("/api/tm/discover/movie?with_original_language=id&sort_by=popularity.desc&include_adult=false&page=1").await && current(generation) {
            mount("indonesia",view::row("Populer di Indonesia",items(&data["results"]),"movie","#/category/populer-id"));
        }
    });
    if let Some(last) = hist.first().cloned() {
        spawn_local(async move {
            let k = kind(&last, "movie");
            let Ok(data) = get(&format!("/api/media/{k}/{}", id(&last))).await else {
                return;
            };
            let genre = id(&data["tmdb"]["genres"][0]);
            if genre == 0 || !current(generation) {
                return;
            }
            if let Ok(data) = get(&format!(
                "/api/tm/discover/movie?with_genres={genre}&include_adult=false&page=1"
            ))
            .await
                && current(generation)
            {
                let films: Vec<_> = items(&data["results"])
                    .iter()
                    .filter(|m| !same(m, &last))
                    .take(12)
                    .cloned()
                    .collect();
                mount(
                    "recommend",
                    view::row("Rekomendasi untuk Kamu", &films, "movie", ""),
                );
            }
        });
    }
}

fn show_results(a: &App, search: bool) {
    if search {
        mount("tabs", view::tabs(&a.results, &a.tab));
    }
    let visible = |m: &&Value| !search || kind(m, "movie") == a.tab;
    mount(
        "results",
        html! {
            @for m in a.results.iter().filter(visible) { (view::card(m,&a.media_type,false)) }
            @if !a.results.iter().any(|m|visible(&m)) { p { "Tidak ada hasil." } }
        },
    );
    mount(
        "more",
        html! { @if !a.finished {button.btn-glass data-action="more" { "Muat lainnya" }} },
    );
}

fn more() {
    let Some((generation, next)) = APP.with_borrow_mut(|a| {
        if a.finished || a.loading {
            return None;
        }
        a.loading = true;
        Some((a.generation, a.page + 1))
    }) else {
        return;
    };
    let (url, search, media) = match page() {
        Page::Browse(mut c) => {
            c.sort = value("sort");
            (c.url(next, &today()), false, c.kind)
        }
        Page::Search(q) => (catalog::search_url(&q, next), true, "movie"),
        _ => return,
    };
    text("more", "Memuat…");
    spawn_local(async move {
        let result = get(&url).await;
        if !current(generation) {
            return;
        }
        APP.with_borrow_mut(|a| {
            a.loading = false;
            let data = match result {
                Ok(v) => v,
                Err(e) => {
                    mount(
                        "more",
                        html! { p { (e) } button.btn-glass data-action="more" { "Coba lagi" } },
                    );
                    return;
                }
            };
            let incoming = items(&data["results"]);
            a.media_type = media.into();
            for m in incoming {
                if id(m) > 0 && a.seen.insert((kind(m, media).into(), id(m))) {
                    a.results.push(m.clone());
                }
            }
            if search && a.tab.is_empty() {
                a.tab = ["movie", "tv", "person"]
                    .into_iter()
                    .find(|k| a.results.iter().any(|m| kind(m, "movie") == *k))
                    .unwrap_or("movie")
                    .into();
            }
            a.page = next;
            a.finished = incoming.is_empty() || next >= number(&data["total_pages"]).min(500);
            show_results(a, search);
        });
    });
}

fn navigate() {
    player::close();
    close_menu();
    dismiss_suggestions();
    win().scroll_to_with_x_and_y(0., 0.);
    let generation = APP.with_borrow_mut(|a| {
        *a = App {
            generation: a.generation + 1,
            suggestions: a.suggestions + 1,
            ..App::default()
        };
        a.generation
    });
    let route = page();
    if let Some(q) = el("query").and_then(|n| n.dyn_into::<HtmlInputElement>().ok()) {
        q.set_value(if let Page::Search(ref s) = route {
            s
        } else {
            ""
        });
    }
    doc().set_title("Plix — Nonton Film & Series");
    mount("page", view::busy());
    match route {
        Page::Home => home(generation),
        Page::List => mount("page", view::saved(&list("myList"))),
        Page::Browse(c) => {
            mount("page", view::catalog(&c));
            more();
        }
        Page::Search(q) if q.is_empty() => {
            text("page", "Masukkan judul film, serial, atau nama pemeran.")
        }
        Page::Search(q) => {
            mount("page", view::search(&q));
            more();
        }
        Page::Legal(s) => mount(
            "page",
            html! {article.legal.app-container.page { (PreEscaped(s)) }},
        ),
        Page::AgeGate => {
            let verified = read("plix_age_verified_at")
                .and_then(|s| s.parse::<f64>().ok())
                .unwrap_or_default();
            if read("plix_age_verified").as_deref() == Some("true")
                && (0.0..31_536_000_000.).contains(&(Date::now() - verified))
            {
                let _ = win().location().replace("#/");
            } else {
                mount("page", view::age_gate());
            }
        }
        Page::NotFound => mount(
            "page",
            html! {div.center {h1 { "404" } p { "Halaman tidak ditemukan." } a.btn-primary href="#/" { "Kembali ke beranda" } }},
        ),
        Page::Detail(k, n) => spawn_local(async move {
            let result = get(&format!("/api/media/{k}/{n}")).await;
            if !current(generation) {
                return;
            }
            match result {
                Ok(data) if id(&data["tmdb"]) == n => {
                    let m = &data["tmdb"];
                    doc().set_title(&format!("{} — Plix", name(m)));
                    let item = bookmark(m, &k);
                    let saved = list("myList").iter().any(|v| same(v, &item));
                    let hist = list("upel:history");
                    let last = hist.iter().find(|v| same(v, &item)).unwrap_or(&Value::Null);
                    mount("page", view::detail(&data, &k, saved, last));
                    APP.with_borrow_mut(|a| {
                        a.detail = m.clone();
                        a.media_type = k;
                    });
                }
                Ok(_) => mount("page", view::error("Data film tidak tersedia.")),
                Err(e) => mount("page", view::error(&e)),
            }
        }),
        Page::Person(n) => spawn_local(async move {
            let result = get(&format!(
                "/api/tm/person/{n}?append_to_response=combined_credits,external_ids"
            ))
            .await;
            if current(generation) {
                mount(
                    "page",
                    match result {
                        Ok(v) => view::person(&v),
                        Err(e) => view::error(&e),
                    },
                );
            }
        }),
    }
}

fn dismiss_suggestions() {
    APP.with_borrow_mut(|a| a.suggestions += 1);
    text("suggestions", "");
}

fn suggest() {
    dismiss_suggestions();
    let q = value("query").trim().to_string();
    if q.chars().count() < 2 {
        return;
    }
    let seq = APP.with_borrow(|a| a.suggestions);
    later(280, move || {
        spawn_local(async move {
            if APP.with_borrow(|a| a.suggestions) != seq {
                return;
            }
            if let Ok(data) = get(&catalog::search_url(&q, 1)).await
                && APP.with_borrow(|a| a.suggestions) == seq
            {
                mount("suggestions", view::suggestions(items(&data["results"])));
            }
        })
    });
}

fn close_menu() {
    if let Some(links) = el("links") {
        links.set_class_name("");
        if let Ok(Some(open)) = links.query_selector("details[open]") {
            let _ = open.remove_attribute("open");
        }
    }
    if let Some(menu) = el("menu") {
        let _ = menu.set_attribute("aria-expanded", "false");
    }
}

fn enter() {
    if let Some(s) = el("splash") {
        s.remove();
        if let Ok(Some(storage)) = win().session_storage() {
            let _ = storage.set_item("plix:splash:seen", "1");
        }
    }
}

fn target(e: &Event) -> Option<Element> {
    e.target()?.dyn_into().ok()
}

fn click(e: Event) {
    let Some(node) = target(&e) else { return };
    if node.closest("#search").ok().flatten().is_none() {
        dismiss_suggestions();
    }
    if node.closest("details, #menu").ok().flatten().is_none()
        || node.closest("a").ok().flatten().is_some()
    {
        close_menu();
    }
    let Ok(Some(btn)) = node.closest("[data-action]") else {
        return;
    };
    match attr(&btn, "data-action").as_str() {
        "enter" => enter(),
        "menu" => {
            if let Some(links) = el("links") {
                let open = links.class_list().toggle("open").unwrap_or_default();
                let _ = btn.set_attribute("aria-expanded", if open { "true" } else { "false" });
            }
        }
        "retry" => navigate(),
        "slide" => slide(attr(&btn, "data-idx").parse().unwrap_or_default()),
        "more" => more(),
        "tab" => APP.with_borrow_mut(|a| {
            a.tab = attr(&btn, "data-kind");
            show_results(a, true);
        }),
        "adult" => {
            write("plix_age_verified", "true");
            write("plix_age_verified_at", &Date::now().to_string());
            let _ = win().location().replace("#/");
        }
        "minor" => {
            text(
                "age-message",
                "Anda harus berusia 18+ untuk mengakses konten ini.",
            );
            later(3000, || {
                if page() == Page::AgeGate {
                    let _ = win().location().replace("#/");
                }
            });
        }
        "save" | "remove" => {
            let mut saved = list("myList");
            let remove = attr(&btn, "data-action") == "remove";
            let item = if remove {
                json!({"id":attr(&btn,"data-id"),"kind":attr(&btn,"data-kind")})
            } else {
                APP.with_borrow(|a| bookmark(&a.detail, &a.media_type))
            };
            let added = toggle(&mut saved, item);
            if !write("myList", &json!(saved).to_string()) {
                toast("Daftar tidak bisa disimpan di browser ini.");
                return;
            }
            if remove {
                mount("page", view::saved(&saved));
            } else {
                btn.set_text_content(Some(view::list_label(added)));
                let _ = btn.set_attribute("aria-pressed", &added.to_string());
            }
        }
        "play" => APP.with_borrow(|a| player::open(a.detail.clone(), a.media_type.clone())),
        "trailer" => APP.with_borrow(|a| {
            if let Some(key) = trailer(&a.detail) {
                player::trailer(key);
            }
        }),
        action => player::action(action),
    }
}

fn change(e: Event) {
    let Some(node) = target(&e) else { return };
    match node.id().as_str() {
        "season" => {
            APP.with_borrow(|a| mount("episode", view::episodes(&a.detail, option_id("season"), 1)))
        }
        "sort" => {
            APP.with_borrow_mut(|a| {
                a.generation += 1;
                a.results.clear();
                a.seen.clear();
                a.page = 0;
                a.loading = false;
                a.finished = false;
            });
            text("results", "");
            more();
        }
        id => player::change(id),
    }
}

fn scroll() {
    let Some(root) = doc().document_element() else {
        return;
    };
    let y = root.scroll_top();
    let height = root.client_height();
    if let Some(bar) = el("progress") {
        let _ = bar.set_attribute(
            "value",
            &(100. * y as f64 / (root.scroll_height() - height).max(1) as f64).to_string(),
        );
    }
    if let Some(header) = el("header") {
        let _ = header
            .class_list()
            .toggle_with_force("glass-nav-scrolled", y > 20);
    }
    if let Some(node) = el("more")
        && node.get_bounding_client_rect().top() < height as f64 + 180.
        && node.text_content().as_deref() == Some("Muat lainnya")
    {
        more();
    }
}

fn listen(event: &str, f: impl FnMut(Event) + 'static) -> Result<(), JsValue> {
    let cb = Closure::<dyn FnMut(Event)>::new(f);
    win().add_event_listener_with_callback_and_bool(event, cb.as_ref().unchecked_ref(), true)?;
    cb.forget();
    Ok(())
}

#[wasm_bindgen(start)]
pub fn start() -> Result<(), JsValue> {
    let splash = win()
        .session_storage()
        .ok()
        .flatten()
        .and_then(|s| s.get_item("plix:splash:seen").ok().flatten())
        .is_none()
        && page() == Page::Home;
    mount("root", view::shell(splash));
    if splash {
        later(10000, enter);
    }
    listen("hashchange", |_| {
        enter();
        navigate();
    })?;
    listen("click", click)?;
    listen("change", change)?;
    listen("input", |e| {
        if target(&e).is_some_and(|n| n.id() == "query") {
            suggest();
        }
    })?;
    listen("submit", |e| {
        e.prevent_default();
        let q = value("query");
        dismiss_suggestions();
        if !q.trim().is_empty() {
            let _ = win()
                .location()
                .set_hash(&format!("/search?q={}", urlencoding::encode(q.trim())));
        }
    })?;
    listen("keydown", |e| {
        let Some(key) = e.dyn_ref::<KeyboardEvent>() else {
            return;
        };
        if key.key() == "Escape" {
            dismiss_suggestions();
            close_menu();
            player::close();
        }
        if key.key() == "ArrowDown"
            && target(&e).is_some_and(|n| n.id() == "query")
            && let Ok(Some(link)) = doc().query_selector("#suggestions a")
        {
            e.prevent_default();
            let _ = link.unchecked_into::<web_sys::HtmlElement>().focus();
        }
        player::keyboard(key);
    })?;
    listen("scroll", |_| scroll())?;
    listen("storage", |_| {
        if matches!(page(), Page::List | Page::Home) && !player::is_open() {
            navigate();
        }
    })?;
    listen("pagehide", |_| player::persist())?;
    for event in ["loadedmetadata", "error", "ended", "message", "cancel"] {
        listen(event, player::event)?;
    }
    listen("mouseover", |e| {
        if target(&e).is_some_and(|n| attr(&n, "data-action") == "play") {
            later(400, || {
                if doc()
                    .query_selector("[data-action=play]:hover")
                    .ok()
                    .flatten()
                    .is_some()
                    && !player::is_open()
                {
                    APP.with_borrow(|a| player::prewarm(&a.detail, &a.media_type));
                }
            });
        }
    })?;
    every(7000, || {
        if player::is_open()
            || doc().hidden()
            || el("banner").is_none()
            || win()
                .match_media("(prefers-reduced-motion: reduce)")
                .ok()
                .flatten()
                .is_some_and(|mq| mq.matches())
        {
            return;
        }
        let idx = APP.with_borrow(|a| a.slide + 1);
        slide(idx);
    });
    every(250, player::tick);
    spawn_local(async {
        match get("/api/tm/genre/movie/list").await {
            Ok(data) => mount("genres", view::genres(&data)),
            Err(_) => text("genres", "Genre tidak tersedia."),
        }
    });
    if !cfg!(debug_assertions)
        && js_sys::Reflect::has(&win().navigator(), &"serviceWorker".into()).unwrap_or(false)
    {
        spawn_local(async {
            let _ = JsFuture::from(win().navigator().service_worker().register("/sw.js")).await;
        });
    }
    navigate();
    Ok(())
}

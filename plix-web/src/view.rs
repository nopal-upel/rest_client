use crate::{
    catalog::{Catalog, GENRES},
    media::*,
};
use maud::{Markup, html};
use serde_json::Value;
use urlencoding::encode;

const MENUS: &[(&str, &str)] = &[
    ("Series", "series"),
    ("Anime", "anime"),
    ("Drakor", "drakor"),
];
const SORTS: &[(&str, &str)] = &[
    ("popular", "Populer"),
    ("trending", "Trending"),
    ("top-rated", "Terbaik"),
    ("latest", "Terbaru"),
    ("upcoming", "Akan Datang"),
    ("on-the-air", "Sedang Tayang"),
];

pub fn shell(splash: bool) -> Markup {
    html! {
        div.film-grain aria-hidden="true" {}
        @if splash {
            div.splash-screen #splash {
                div.splash-ambient #ambient {}
                div.splash-veil {}
                div.splash-content.animate-fadeInUp {
                    div.splash-tagline { "Selamat Datang di" }
                    div.splash-title { "PLIX" }
                    p.splash-desc { "Platform Streaming Film & Series Indonesia" }
                    button.splash-cta data-action="enter" { "Mulai Menonton" }
                }
                div.splash-marquee { div.splash-marquee-track #posters {} }
            }
        }
        header.glass-nav #header {
            progress #progress max="100" value="0" {}
            nav.app-container {
                a.logo.gradient-text-gold href="#/" { "PLIX" }
                div #links {
                    a href="#/" { "Beranda" }
                    details name="menu" { summary { "Film" }
                        div.dropdown {
                            @for (slug,label) in &SORTS[1..5] { a href={"#/category/" (slug)} { (label) } }
                            @for (slug,label,_) in GENRES { a href={"#/category/" (slug)} { (label) } }
                            a href="#/category/populer-id" { "Indonesia" }
                        }
                    }
                    @for (label,group) in MENUS {
                        details name="menu" { summary { (label) }
                            div.dropdown {
                                a href={"#/series/" (group)} { "Semua " (label) }
                                @for (sort, text) in &SORTS[1..5] {
                                    a href={"#/category/" (group) "-" (sort)} { (text) }
                                }
                                @if *group=="anime" {
                                    a href="#/category/anime-film" { "Anime Film" }
                                }
                            }
                        }
                    }
                    details name="menu" { summary { "TV" }
                        div.dropdown {
                            a href="#/category/tv-trending" { "Serial Trending" }
                            a href="#/category/tv-top-rated" { "Serial Terbaik" }
                            a href="#/category/on-the-air" { "Sedang Tayang" }
                            a href="#/category/tv-variety" { "Variety Show" }
                            a href="#/category/tv-documentary" { "Dokumenter" }
                        }
                    }
                    details name="menu" { summary { "Genre" } div.dropdown #genres { "Memuat…" } }
                    a href="#/status/Upcoming" { "Akan Datang" }
                    a href="#/mylist" { "Daftar Saya" }
                }
                form #search role="search" {
                    input.input-glass #query type="search" placeholder="Cari film, serial, aktor…" autocomplete="off" aria-label="Cari film, serial, aktor";
                    div #suggestions {}
                }
                button #menu data-action="menu" aria-label="Menu navigasi" aria-expanded="false" aria-controls="links" { "☰" }
            }
        }
        main #page {}
        footer.app-container {
            a href="#/privacy" { "Privasi" } a href="#/terms" { "Ketentuan" }
            a href="#/cookies" { "Cookie" } a href="#/dmca" { "DMCA" } a href="#/age-gate" { "Verifikasi Usia" }
        }
        dialog #modal aria-label="Pemutar" {}
        div #toast role="status" {}
    }
}

pub fn busy() -> Markup {
    html! { div.center role="status" { div.loader-3d { div.ring {} div.ring.ring-2 {} div.ring.ring-3 {} } "Memuat…" } }
}

pub fn error(msg: &str) -> Markup {
    html! { div.center role="alert" { p { (msg) } button.btn-glass data-action="retry" { "Coba lagi" } } }
}

pub fn img(path: &str, size: &str) -> String {
    if path.starts_with('/') {
        format!("https://image.tmdb.org/t/p/{size}{path}")
    } else {
        "/plix.svg".into()
    }
}

pub fn genres(data: &Value) -> Markup {
    html! {
        @for g in items(&data["genres"]) {
            a href={"#/genre/" (id(g)) "/" (encode(name(g)))} { (name(g)) }
        }
    }
}

pub fn suggestions(list: &[Value]) -> Markup {
    html! {
        @for m in list.iter().take(7) {
            a href={"#/" (kind(m,"movie")) "/" (id(m))} {
                img src=(img(poster(m),"w92")) alt="";
                div { (name(m)) small { (kind(m,"movie")) " " (year(m)) } }
            }
        }
    }
}

fn rating(m: &Value) -> Markup {
    html! {
        @if let Some(v) = m["vote_average"].as_f64().filter(|v| *v>0.) {
            span.rating-badge-cinema { "★ " (format!("{v:.1}")) }
        }
    }
}

pub fn card(m: &Value, default: &str, removable: bool) -> Markup {
    let k = kind(m, default);
    html! {
        article.cinema-card-wrap {
            a href={"#/" (k) "/" (id(m))} {
                div.cinema-card {
                    img.card-poster src=(img(poster(m),"w342")) alt="" loading="lazy";
                    div.card-grain {}
                    (rating(m))
                    @if k!="person" { span.card-play-btn aria-hidden="true" { "▶" } }
                    @if number(&m["dur"])>0 {
                        progress max=(number(&m["dur"])) value=(number(&m["pos"])) {}
                    }
                }
                h3.card-title-below { (name(m)) }
                small {
                    @if k=="tv" && number(&m["episode"])>0 { "S" (number(&m["season"])) " E" (number(&m["episode"])) " · " }
                    @if k=="person" { (field(m,&["character","known_for_department"])) }
                    @else { (year(m)) }
                }
            }
            @if removable {
                button.remove data-action="remove" data-id=(id(m)) data-kind=(k) aria-label={"Hapus " (name(m))} { "×" }
            }
        }
    }
}

pub fn row(title: &str, list: &[Value], default: &str, more: &str) -> Markup {
    html! {
        @if !list.is_empty() {
            section.app-container.animate-fadeInUp {
                div.section-header-cinema {
                    h2 { (title) }
                    @if !more.is_empty() { a href=(more) { "Lihat semua →" } }
                }
                div.rail.scrollbar-hide { @for m in list { (card(m,default,false)) } }
            }
        }
    }
}

pub fn saved(list: &[Value]) -> Markup {
    html! { section.app-container.page {
        h1 { "Daftar Saya" }
        @if list.is_empty() { div.center { p { "Daftar kamu masih kosong." } a.btn-primary href="#/" { "Jelajahi film" } } }
        div.grid-poster.stagger-grid { @for m in list { (card(m,"movie",true)) } }
    } }
}

pub fn home(history: &[Value]) -> Markup {
    html! {
        div #banner { (busy()) }
        (row("Lanjut Tonton",history,"movie",""))
        div #recommend {}
        div #indonesia {}
        div #trending {}
    }
}

fn play() -> Markup {
    html! { button.play-btn data-action="play" { "▶  Putar" } }
}

fn backdrop(m: &Value) -> Markup {
    html! {
        img.cover src=(img(field(m,&["backdrop_path","poster_path"]),"original")) alt="" fetchpriority="high";
        div.hero-vignette-cinema {}
        div.hero-grain {}
    }
}

pub fn hero(list: &[Value], index: usize) -> Markup {
    let Some(m) = list.get(index) else {
        return error("Belum ada film yang bisa ditampilkan.");
    };
    html! {
        div.hero {
            (backdrop(m))
            div.app-container.hero-content {
                div.intro.animate-fadeInUp {
                    h1.typography-display { (name(m)) }
                    div.actions { (rating(m)) (year(m)) }
                    p.line-clamp-3 { (field(m,&["overview"])) }
                    div.actions { (play()) a.btn-glass href={"#/movie/" (id(m))} { "ⓘ  Info Lainnya" } }
                }
                div.dots {
                    @for i in 0..list.len() {
                        button data-action="slide" data-idx=(i) aria-label={"Slide " (i+1)} aria-pressed=(i==index) {}
                    }
                }
            }
        }
    }
}

pub fn catalog(c: &Catalog) -> Markup {
    html! { section.app-container.page {
        div.section-header-cinema {
            h1 { (c.title) }
            select #sort aria-label="Urutkan" {
                @for (sort,label) in SORTS {
                    @if c.kind=="tv" || *sort!="on-the-air" {
                        option value=(sort) selected[*sort==c.sort] { (label) }
                    }
                }
            }
        }
        div.grid-poster #results {}
        div #more {}
    } }
}

pub fn search(q: &str) -> Markup {
    html! { section.app-container.page {
        h1 { "Hasil pencarian “" (q) "”" }
        div.actions #tabs {}
        div.grid-poster #results {}
        div #more {}
    } }
}

pub fn tabs(results: &[Value], tab: &str) -> Markup {
    html! {
        @for (key,label) in [("movie","Film"), ("tv","Serial TV"), ("person","Pemeran & Kru")] {
            button.btn-glass data-action="tab" data-kind=(key) aria-pressed=(key==tab) {
                (label) " (" (results.iter().filter(|m| kind(m,"movie")==key).count()) ")"
            }
        }
    }
}

pub fn episodes(m: &Value, season: u64, current: u64) -> Markup {
    let total = items(&m["seasons"])
        .iter()
        .find(|s| number(&s["season_number"]) == season)
        .map_or(1, |s| number(&s["episode_count"]).clamp(1, 10_000));
    html! {
        @for e in 1..=total {
            option value=(e) selected[e==current] { "Episode " (e) }
        }
    }
}

pub fn list_label(in_list: bool) -> &'static str {
    if in_list {
        "✓ Di Daftar Saya"
    } else {
        "+ Daftar Saya"
    }
}

pub fn detail(data: &Value, k: &str, in_list: bool, history: &Value) -> Markup {
    let m = &data["tmdb"];
    let seasons: Vec<_> = items(&m["seasons"])
        .iter()
        .map(|s| number(&s["season_number"]))
        .filter(|s| *s > 0)
        .collect();
    let preferred = number(&history["season"]);
    let season = if seasons.contains(&preferred) {
        preferred
    } else {
        seasons.first().copied().unwrap_or(1)
    };
    let cast = items(&m["credits"]["cast"]);
    let news = items(&data["naver_news"]);
    let mdl = &data["mdl"];
    html! {
        div.hero.detail {
            (backdrop(m))
            div.app-container.hero-content {
                div.intro.animate-fadeInUp {
                    h1.typography-display { (name(m)) }
                    div.actions {
                        (rating(m)) (year(m))
                        @if let Some(minutes)=m["runtime"].as_u64() { span { (minutes) " menit" } }
                        @if k=="tv" { span { (number(&m["number_of_seasons"])) " musim · " (number(&m["number_of_episodes"])) " episode" } }
                        (field(m,&["status"]))
                    }
                    p { (field(m,&["tagline"])) }
                    @if k=="tv" && !seasons.is_empty() {
                        div.actions {
                            select #season aria-label="Musim" { @for s in seasons { option value=(s) selected[season==s] { "Musim " (s) } } }
                            select #episode aria-label="Episode" { (episodes(m, season, number(&history["episode"]))) }
                        }
                    }
                    div.actions {
                        (play())
                        @if trailer(m).is_some() { button.btn-glass data-action="trailer" { "Trailer" } }
                        button.btn-glass data-action="save" aria-pressed=(in_list) { (list_label(in_list)) }
                    }
                }
            }
        }
        section.app-container.info {
            div.section-header-cinema { h2 { "Sinopsis" } }
            p { (m["overview"].as_str().filter(|v|!v.is_empty()).unwrap_or("Sinopsis belum tersedia.")) }
            div.actions.genres { (genres(m)) }
            @if let Some(director)=items(&m["credits"]["crew"]).iter().find(|c|c["job"]=="Director") {
                p { "Sutradara  " a href={"#/person/" (id(director))} { (name(director)) } }
            }
            @if let Some(url)=mdl["mydramalist_url"].as_str().filter(|s|s.starts_with("https://mydramalist.com/")) {
                a href=(url) target="_blank" rel="noopener noreferrer" { "MyDramaList  " (field(mdl,&["mdl_score"])) }
                div.actions { @for tag in items(&mdl["mdl_tags"]) { span.genre-pill { (tag.as_str().unwrap_or("")) } } }
            }
            @if !news.is_empty() {
                h2 { "Berita Korea" }
                @for article in news {
                    @if let Some(url)=article["link"].as_str().filter(|l|l.starts_with("https://")) {
                        a.news href=(url) target="_blank" rel="noopener noreferrer" {
                            strong { (name(article)) } small { (field(article,&["description"])) }
                        }
                    }
                }
            }
        }
        (row("Pemeran",&cast[..cast.len().min(12)],"person",""))
        (row("Rekomendasi Serupa",items(&m["similar"]["results"]),k,""))
    }
}

pub fn person(data: &Value) -> Markup {
    html! { section.app-container.page {
        div.bio {
            img src=(img(poster(data),"w342")) alt=(name(data));
            div {
                h1 { (name(data)) }
                div.actions { (field(data,&["known_for_department"])) " · " (field(data,&["place_of_birth"])) " " (field(data,&["birthday"]))
                    @if let Some(d)=data["deathday"].as_str() { " – " (d) }
                }
                p { (field(data,&["biography"])) }
                @if let Some(imdb)=data["external_ids"]["imdb_id"].as_str().filter(|s|s.starts_with("nm")) {
                    a.btn-glass href={"https://www.imdb.com/name/" (encode(imdb)) "/"} target="_blank" rel="noopener noreferrer" { "IMDb ↗" }
                }
            }
        }
        h2 { "Film & Serial" }
        div.grid-poster { @for m in credits(data) { (card(&m,"movie",false)) } }
    } }
}

pub fn age_gate() -> Markup {
    html! { div.center {
        h1 { "Verifikasi Usia" }
        p { "Konten di platform ini mungkin mengandung materi dewasa. Anda harus berusia 18+ untuk melanjutkan." }
        button.btn-primary data-action="adult" { "Saya berusia 18 tahun atau lebih" }
        button.btn-glass data-action="minor" { "Saya di bawah 18 tahun" }
        p #age-message role="alert" {}
        p { "Dengan melanjutkan, Anda menyetujui " a href="#/terms" { "Syarat & Ketentuan" } " dan " a href="#/privacy" { "Kebijakan Privasi" } }
    } }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn renders_text_safely() {
        let item = serde_json::json!({"title":"<script>x</script>", "id":1, "poster_path":"/x\" onerror=\"alert(1)"});
        let html = card(&item, "movie", false).into_string();
        assert!(html.contains("&lt;script&gt;"));
        assert!(!html.contains(" onerror=\""));
        assert!(html.contains("#/movie/1"));
    }
}

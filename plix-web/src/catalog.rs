use urlencoding::{decode, encode};

#[derive(Clone, Debug, PartialEq)]
pub enum Page {
    Home,
    List,
    Search(String),
    Detail(String, u64),
    Person(u64),
    Browse(Catalog),
    Legal(&'static str),
    AgeGate,
    NotFound,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Catalog {
    pub title: String,
    pub kind: &'static str,
    pub genre: Option<u64>,
    pub language: Option<&'static str>,
    pub exclude_animation: bool,
    pub sort: String,
}

fn decoded(value: &str) -> String {
    decode(value).unwrap_or_default().into_owned()
}

pub fn route(url: &str) -> Page {
    let path = url.rsplit_once("#/").map_or(url, |(_, hash)| hash);
    let (path, query) = path.split_once('?').unwrap_or((path, ""));
    let path = path.trim_matches('/').split('/').collect::<Vec<_>>();
    let id = |s: &str| s.parse::<u64>().ok().filter(|v| *v > 0);
    match path.as_slice() {
        [""] => Page::Home,
        ["mylist"] => Page::List,
        ["search"] => Page::Search(
            query
                .split('&')
                .find_map(|q| q.strip_prefix("q="))
                .map(|s| decoded(&s.replace('+', " ")).trim().to_owned())
                .unwrap_or_default(),
        ),
        [kind @ ("movie" | "tv"), raw] => {
            id(raw).map_or(Page::NotFound, |n| Page::Detail(kind.to_string(), n))
        }
        ["person", raw] => id(raw).map_or(Page::NotFound, Page::Person),
        ["genre", raw, name] => id(raw).map_or(Page::NotFound, |genre| {
            let mut c = Catalog::movie(&decoded(name));
            c.genre = Some(genre);
            Page::Browse(c)
        }),
        ["series", group @ ("series" | "anime" | "drakor")] => {
            let mut c = Catalog::category(&format!("{group}-trending")).unwrap();
            c.title = format!("Semua {}", c.title.split_whitespace().next().unwrap_or(""));
            c.sort = "popular".into();
            Page::Browse(c)
        }
        ["category", slug] => Catalog::category(slug).map_or(Page::NotFound, Page::Browse),
        ["status", status] => {
            let mut c = Catalog::movie(&decoded(status));
            c.sort = if *status == "Upcoming" {
                "upcoming"
            } else {
                "top-rated"
            }
            .into();
            Page::Browse(c)
        }
        ["privacy"] => Page::Legal(include_str!("../legal/privacy.html")),
        ["terms"] => Page::Legal(include_str!("../legal/terms.html")),
        ["cookies"] => Page::Legal(include_str!("../legal/cookies.html")),
        ["dmca"] => Page::Legal(include_str!("../legal/dmca.html")),
        ["age-gate"] => Page::AgeGate,
        _ => Page::NotFound,
    }
}

pub const GENRES: &[(&str, &str, u64)] = &[
    ("action", "Aksi", 28),
    ("comedy", "Komedi", 35),
    ("horror", "Horor", 27),
    ("sci-fi", "Fiksi Ilmiah", 878),
    ("romance", "Romantis", 10749),
    ("thriller", "Thriller", 53),
];

impl Catalog {
    pub fn movie(title: &str) -> Self {
        Self {
            title: title.into(),
            kind: "movie",
            genre: None,
            language: None,
            exclude_animation: false,
            sort: "popular".into(),
        }
    }

    pub fn category(slug: &str) -> Option<Self> {
        let mut c = Self::movie("");
        if let Some((_, name, genre)) = GENRES.iter().find(|(s, _, _)| *s == slug) {
            c.title = name.to_string();
            c.genre = Some(*genre);
            return Some(c);
        }
        let (prefix, order) = if slug == "populer-id" {
            c.language = Some("id");
            ("Populer di Indonesia", "")
        } else if let Some(s) = slug.strip_prefix("anime-film") {
            c.language = Some("ja");
            c.genre = Some(16);
            ("Anime Film", s.trim_start_matches('-'))
        } else if slug.starts_with("anime-") || slug == "tv-anime" {
            c.language = Some("ja");
            c.genre = Some(16);
            c.kind = "tv";
            (
                "Anime",
                if matches!(slug, "tv-anime" | "anime-series") {
                    ""
                } else {
                    &slug[6..]
                },
            )
        } else if let Some(s) = slug.strip_prefix("drakor-") {
            c.language = Some("ko");
            c.kind = "tv";
            ("Drakor", s)
        } else if let Some(s) = slug.strip_prefix("series-") {
            c.exclude_animation = true;
            c.kind = "tv";
            ("Series", s)
        } else if let Some(s) = slug.strip_prefix("tv-") {
            c.kind = "tv";
            match s {
                "documentary" => {
                    c.genre = Some(99);
                    ("Dokumenter", "")
                }
                "variety" => {
                    c.genre = Some(10764);
                    ("Variety Show", "")
                }
                _ => ("Serial", s),
            }
        } else {
            if slug == "on-the-air" {
                c.kind = "tv";
            }
            ("", slug)
        };
        let label = match order {
            "trending" if prefix.is_empty() => "Sedang Tren",
            "trending" => "Trending",
            "top-rated" => "Terbaik",
            "upcoming" => "Akan Datang",
            "latest" => "Terbaru",
            "on-the-air" => "Sedang Tayang",
            "" => "",
            _ => return None,
        };
        c.title = format!("{prefix} {label}").trim().to_owned();
        if !order.is_empty() {
            c.sort = order.into();
        }
        Some(c)
    }

    pub fn url(&self, page: u64, today: &str) -> String {
        let kind = self.kind;
        let date = if kind == "tv" {
            "first_air_date"
        } else {
            "primary_release_date"
        };
        let mut path = format!("discover/{kind}");
        let mut params = format!("page={page}&include_adult=false");
        if let Some(g) = self.genre {
            params.push_str(&format!("&with_genres={g}"));
        }
        if let Some(l) = self.language {
            params.push_str(&format!("&with_original_language={l}"));
        }
        if self.exclude_animation {
            params.push_str("&without_genres=16");
        }
        let filtered = self.genre.is_some() || self.language.is_some() || self.exclude_animation;
        match self.sort.as_str() {
            "trending" if !filtered => path = format!("trending/{kind}/week"),
            "top-rated" if !filtered => path = format!("{kind}/top_rated"),
            "top-rated" => params.push_str("&sort_by=vote_average.desc&vote_count.gte=100"),
            "latest" => params.push_str(&format!("&sort_by={date}.desc&{date}.lte={today}")),
            "upcoming" => params.push_str(&format!("&sort_by={date}.asc&{date}.gte={today}")),
            "on-the-air" if kind == "tv" && !filtered => path = "tv/on_the_air".into(),
            "on-the-air" if kind == "tv" => {
                params.push_str("&with_status=0&sort_by=popularity.desc")
            }
            _ => params.push_str("&sort_by=popularity.desc"),
        }
        format!("/api/tm/{path}?{params}")
    }
}

pub fn search_url(q: &str, page: u64) -> String {
    format!(
        "/api/tm/search/multi?query={}&page={page}&include_adult=false",
        encode(q)
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preserves_old_hash_links_and_direct_urls() {
        assert_eq!(route("/#/movie/555"), route("/movie/555"));
        assert_eq!(route("/tv/-1"), Page::NotFound);
        assert_eq!(
            route("/#/search?q=A%26B+C%2B"),
            Page::Search("A&B C+".into())
        );
        assert_eq!(route("/#/series/drakor"), route("/series/drakor"));
        for path in [
            "/genre/28/Action",
            "/status/Upcoming",
            "/category/action",
            "/series/anime",
            "/series/series",
            "/series/drakor",
            "/person/1",
            "/mylist",
            "/privacy",
            "/terms",
            "/cookies",
            "/dmca",
            "/age-gate",
        ] {
            assert_ne!(route(path), Page::NotFound, "{path}");
        }
    }

    #[test]
    fn filters_survive_sort_and_pagination() {
        let Page::Browse(c) = route("/category/anime-film-upcoming") else {
            panic!()
        };
        let url = c.url(3, "2026-12-22");
        for term in [
            "/discover/movie?",
            "page=3",
            "with_genres=16",
            "with_original_language=ja",
            "primary_release_date.gte=2026-12-22",
        ] {
            assert!(url.contains(term), "{url}");
        }
        assert!(
            Catalog::category("series-top-rated")
                .unwrap()
                .url(1, "")
                .contains("without_genres=16")
        );
        assert!(
            Catalog::category("drakor-latest")
                .unwrap()
                .url(1, "")
                .contains("with_original_language=ko")
        );
    }
}

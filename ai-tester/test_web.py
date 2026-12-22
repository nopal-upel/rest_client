"""Exercise the compiled WASM bundle with Axum, Chromium and offline API fixtures."""
import os
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from urllib.request import urlopen

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
MOVIE = dict(id=555, title="Langit Senja", poster_path="/poster.jpg",
             backdrop_path="/back.jpg", vote_average=8.2, release_date="2025-06-30",
             overview="Sebuah perjalanan panjang menuju rumah.", media_type="movie",
             genres=[dict(id=28, name="Aksi")], credits=dict(cast=[
                 dict(id=31, name="Dina", character="Lina")]),
             videos=dict(results=[dict(type="Trailer", site="YouTube", key="film_key")]))
TV = dict(id=555, media_type="tv", name="Kota Hujan", first_air_date="2026-01-01",
          number_of_seasons=2, number_of_episodes=5,
          seasons=[dict(season_number=1, episode_count=2), dict(season_number=2, episode_count=3)])
ACTOR = dict(id=31, name="Dina", media_type="person", combined_credits=dict(cast=[TV, MOVIE]))


def wait_for(page, expression):
    # Keep the production CSP active. Playwright's wait_for_function uses eval.
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        if page.evaluate(expression):
            return
        page.wait_for_timeout(100)
    raise AssertionError(f"Timed out waiting for {expression}")


def exercise(browser, base):
    context = browser.new_context(service_workers="block", reduced_motion="reduce",
                                  viewport={"width": 1366, "height": 850})
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    requests = []
    sample = ROOT / "target" / "test-video.webm"
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
        "-i", "testsrc2=size=160x90:rate=12", "-t", "15", "-c:v", "libvpx",
        "-b:v", "80k", str(sample)
    ], check=True)

    def respond(route):
        url = urlparse(route.request.url)
        path = url.path
        params = parse_qs(url.query)
        if path == "/test-video.webm":
            data = sample.read_bytes()
            request_range = route.request.headers.get("range")
            headers = {"accept-ranges": "bytes"}
            if request_range:
                start, end = request_range.removeprefix("bytes=").split("-")
                start = int(start or 0)
                end = min(int(end or len(data) - 1), len(data) - 1)
                headers["content-range"] = f"bytes {start}-{end}/{len(data)}"
                data = data[start:end + 1]
            headers["content-length"] = str(len(data))
            return route.fulfill(body=data, content_type="video/webm", headers=headers,
                                 status=206 if request_range else 200)
        if not route.request.url.startswith(base):
            if url.netloc == "image.tmdb.org":
                return route.fulfill(path=ROOT / "public" / "icon-512.png")
            return route.fulfill(content_type="text/html", body="<title>Test frame</title>")
        requests.append((path, params))
        if path == "/api/tm/genre/movie/list":
            return route.fulfill(json={"genres": MOVIE["genres"]})
        if path == "/api/tm/search/multi":
            return route.fulfill(json={"results": [MOVIE, TV, ACTOR], "total_pages": 1})
        if path.startswith("/api/tm/person/"):
            return route.fulfill(json=ACTOR)
        if path.startswith("/api/tm/"):
            page_no = int(params.get("page", ["1"])[0])
            return route.fulfill(json={"results": [MOVIE, {**MOVIE, "id": 10+page_no,
                                  "title": f"Judul {page_no}"}], "total_pages": 2})
        if path.startswith("/api/media/"):
            return route.fulfill(json={"tmdb": MOVIE if "movie" in path else TV})
        if path == "/api/stream-prewarm":
            return route.fulfill(json={"ok": True})
        if path == "/api/stream-source":
            return route.fulfill(json={"_meta": {"provider": "contoh", "allSources": [
                {"provider": "contoh", "embedUrl": "https://example.org/frame"},
                {"provider": "video", "urls": ["https://example.org/test-video.webm"]}]}})
        if path == "/api/subtitles":
            return route.fulfill(body="1\n00:00:00,000 --> 00:01:00,000\nSelamat datang")
        if path == "/api/translate":
            if not route.request.headers.get("x-csrf-token"):
                errors.append("Missing CSRF token")
            return route.fulfill(json={"translated": ["Terjemahan"]})
        return route.continue_()

    page.route("**/*", respond)
    page.goto(base)
    page.locator(".splash-cta").click()
    expect(page.locator(".hero h1")).to_have_text(MOVIE["title"])
    page.screenshot(path=str(ROOT / "target" / "web-wide.png"))
    page.locator('[data-action="slide"]').nth(1).click()
    expect(page.locator(".hero h1")).to_have_text("Judul 1")
    page.locator('[data-action="slide"]').first.click()
    page.locator(".hero a").click()
    page.locator('[data-action="save"]').click()
    expect(page.locator('[data-action="save"]')).to_have_attribute("aria-pressed", "true")
    page.locator('[data-action="trailer"]').click()
    expect(page.locator("dialog iframe")).to_have_attribute(
        "src", "https://www.youtube-nocookie.com/embed/film_key?autoplay=1")
    page.locator('[data-action="close"]').click()
    page.locator('a[href="#/person/31"]').click()
    expect(page.locator(".bio h1")).to_have_text("Dina")
    expect(page.locator(".grid-poster article")).to_have_count(2)
    page.locator("#query").fill("Kota & Film")
    expect(page.locator("#suggestions a")).to_have_count(3)
    page.locator("#query").press("Enter")
    page.locator('#tabs [data-kind="tv"]').click()
    page.locator("#results article a").click()
    page.locator("#season").select_option("2")
    page.locator("#episode").select_option("3")
    page.locator('[data-action="save"]').click()
    page.locator('[data-action="play"]').click()
    expect(page.locator("#frame")).to_have_attribute("src", "https://example.org/frame")
    assert any(path == "/api/stream-source" and q.get("e") == ["3"] and q["s"] == ["2"]
               for path, q in requests)
    expect(page.locator("#cue")).to_have_text("Selamat datang")
    page.locator(".subs summary").click()
    page.locator("#file").set_input_files(dict(name="demo.vtt", mimeType="text/vtt",
        buffer=b"WEBVTT\n\n00:00.000 --> 01:00.000\nFile lokal"))
    expect(page.locator("#cue")).to_have_text("File lokal")
    page.locator('[data-action="translate"]').click()
    expect(page.locator("#cue")).to_have_text("Terjemahan")
    page.locator('[data-action="report"]').click()
    expect(page.locator("#feedback")).to_contain_text("belum tersimpan")
    page.locator("#source").select_option("1")
    wait_for(page, "document.querySelector('video')?.readyState >= 2")
    page.locator("#video").evaluate("v => { v.muted = true; return v.play() }")
    wait_for(page, "document.querySelector('video').currentTime > 0.2")
    page.locator("#video").evaluate("v => { v.currentTime = 5; }")
    wait_for(page, "document.querySelector('video').currentTime > 5.5")
    page.keyboard.press("Escape")
    expect(page.locator("#modal")).not_to_be_visible()
    assert int(page.evaluate("localStorage.getItem('upel:resume:tv:555:2:3')")) >= 5
    page.locator('a[href="#/mylist"]').click()
    expect(page.locator("main article")).to_have_count(2)
    page.locator('.remove[data-kind="movie"]').click()
    page.reload()
    expect(page.locator("main article")).to_have_count(1)
    page.locator("main article a").click()
    expect(page.locator("#episode")).to_have_value("3")
    page.goto(base + "/movie/555")
    expect(page.locator(".hero h1")).to_have_text(MOVIE["title"])
    page.set_viewport_size({"width": 390, "height": 844})
    page.screenshot(path=str(ROOT / "target" / "web-mobile.png"))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#menu").click()
    page.locator("summary").filter(has_text="Film").first.click()
    page.locator('a[href="#/category/action"]').first.click()
    expect(page.locator("#results article")).to_have_count(2)
    page.locator("#sort").select_option("top-rated")
    expect(page.locator("#results article")).to_have_count(2)
    assert any("vote_average.desc" in q.get("sort_by", []) and q.get("with_genres") == ["28"]
               for _, q in requests)
    page.locator('[data-action="more"]').click()
    expect(page.locator("#results article")).to_have_count(3)
    for route in ["privacy", "terms", "dmca", "cookies"]:
        page.goto(base + "/#/" + route)
        expect(page.locator(".legal h1")).to_be_visible()
    page.goto(base + "/#/age-gate")
    page.locator('[data-action="adult"]').click()
    expect(page.locator(".hero h1")).to_be_visible()
    assert not errors, errors
    context.close()

    # Confirm the service worker loads the application shell offline.
    context = browser.new_context()
    page = context.new_page()
    page.set_default_timeout(8000)
    page.route("**/api/**", lambda route: route.fulfill(json={}))
    page.goto(base + "/#/privacy")
    expect(page.locator(".legal h1")).to_be_visible()
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    wait_for(page, "navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload()
    expect(page.locator(".legal h1")).to_be_visible()
    context.close()


def test_web():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    env = dict(os.environ, PORT=str(port), BIND_ALL="0", MONGODB_URI="", REDIS_URL="",
               TMDB_API_KEY="", AUTH_SECRET="test-only-" * 4, NODE_ENV="test")
    binary = ROOT / "target" / os.environ.get("PLIX_TEST_PROFILE", "debug") / "plix-server"
    with subprocess.Popen([binary], cwd=ROOT, env=env) as server:
        try:
            for _ in range(80):
                if server.poll() is not None:
                    raise RuntimeError("Axum exited before serving requests")
                try:
                    with urlopen(base + "/health", timeout=1) as response:
                        assert response.status == 200
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise TimeoutError("Axum did not start")
            with sync_playwright() as p:
                browser = p.chromium.launch()
                exercise(browser, base)
                browser.close()
        finally:
            if server.poll() is None:
                server.terminate()


if __name__ == "__main__":
    test_web()
    print("Plix browser checks passed")

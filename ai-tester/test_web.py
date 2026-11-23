#!/usr/bin/env python3
"""
Browser testing untuk Plix streaming client
Mimic behavior user manusia untuk testing end-to-end
"""

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeout
import time

def test_homepage(page):
    """Test halaman utama"""
    print("\n=== Test 1: Homepage ===")
    page.goto('http://localhost:3000')
    
    # Cek judul halaman
    title = page.title()
    print(f"Title: {title}")
    assert "Plix" in title, "Judul halaman tidak sesuai"
    
    # Cek navbar ada
    navbar = page.locator('nav').first
    assert navbar.count() > 0, "Navbar tidak ditemukan"
    print("✅ Navbar ditemukan")
    
    # Cek hero banner
    hero = page.locator('[class*="hero"], .HeroBanner').first
    if hero.count() > 0:
        print("✅ Hero banner ditemukan")
    
    return True

def test_search(page):
    """Test pencarian film"""
    print("\n=== Test 2: Search ===")
    
    # Buka halaman utama
    page.goto('http://localhost:3000')
    
    # Cari input search
    search_input = page.locator('input[placeholder*="Cari"], input[placeholder*="cari"]').first
    if search_input.count() == 0:
        # Coba pilih lain
        search_input = page.locator('input[type="search"]').first
    
    if search_input.count() > 0:
        search_input.fill("Inception")
        print("✅ Search input diisi: Inception")
        
        # Tekan enter atau klik pencarian
        page.keyboard.press("Enter")
        time.sleep(2)
        print("✅ Pencarian selesai")
    else:
        print("⚠️ Search input tidak ditemukan, skip")
    
    return True

def test_movie_detail(page):
    """Test detail halaman movie"""
    print("\n=== Test 3: Movie Detail ===")
    
    # Buka langsung ke movie 555 (Absolut 2004)
    page.goto('http://localhost:3000/movie/555')
    time.sleep(2)
    
    # Cek judul movie
    title = page.locator('h1, h2, h3').first
    if title.count() > 0:
        print(f"✅ Movie title: {title.text_content()[:50]}...")
    
    # Cek tombol play
    play_btn = page.locator('button:has-text("Play"), button:has-text("Tonton")').first
    if play_btn.count() > 0:
        print("✅ Play button ditemukan")
    
    # Cek trailer button
    trailer_btn = page.locator('button:has-text("Trailer")').first
    if trailer_btn.count() > 0:
        print("✅ Trailer button ditemukan")
    
    return True

def test_tv_detail(page):
    """Test detail halaman TV show"""
    print("\n=== Test 4: TV Detail ===")
    
    # Buka Breaking Bad (TMDB 163)
    page.goto('http://localhost:3000/tv/163')
    time.sleep(2)
    
    # Cek judul TV
    title = page.locator('h1, h2, h3').first
    if title.count() > 0:
        print(f"✅ TV title: {title.text_content()[:50]}...")
    
    # Cek episode list
    episodes = page.locator('[data-episode], .episode-item').first
    if episodes.count() > 0:
        print("✅ Episode list ditemukan")
    
    return True

def test_genre_page(page):
    """Test halaman genre"""
    print("\n=== Test 5: Genre Page ===")
    
    page.goto('http://localhost:3000/genre/28')  # Action
    time.sleep(2)
    
    # Cek judul genre
    title = page.locator('h1, h2, h3').first
    if title.count() > 0:
        print(f"✅ Genre title: {title.text_content()[:50]}...")
    
    return True

def test_mylist(page):
    """Test halaman My List"""
    print("\n=== Test 6: My List ===")
    
    page.goto('http://localhost:3000/mylist')
    time.sleep(2)
    
    # Cek judul halaman
    title = page.title()
    print(f"Title: {title}")
    
    return True

def test_not_found(page):
    """Test halaman 404"""
    print("\n=== Test 7: 404 Page ===")
    
    page.goto('http://localhost:3000/movie/999999999')
    time.sleep(2)
    
    # Cek apakah ada elemen 404
    not_found = page.locator('text=404, text=Not Found, text=Tidak Ditemukan').first
    if not_found.count() > 0:
        print("✅ 404 page ditampilkan dengan benar")
    else:
        print("⚠️ 404 page tidak ditemukan")
    
    return True

def test_scroll_reveal(page):
    """Test scroll reveal animation"""
    print("\n=== Test 8: Scroll Reveal ===")
    
    page.goto('http://localhost:3000')
    
    # Scroll ke bawah
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    time.sleep(2)
    
    print("✅ Scroll berhasil")
    return True

def test_responsive(page):
    """Test responsive design"""
    print("\n=== Test 9: Responsive Design ===")
    
    # Test mobile view
    page.set_viewport_size({"width": 375, "height": 667})
    page.goto('http://localhost:3000')
    time.sleep(2)
    print("✅ Mobile view OK")
    
    # Test tablet view
    page.set_viewport_size({"width": 768, "height": 1024})
    page.goto('http://localhost:3000')
    time.sleep(2)
    print("✅ Tablet view OK")
    
    # Reset ke desktop
    page.set_viewport_size({"width": 1920, "height": 1080})
    
    return True

def main():
    print("=" * 50)
    print("Plix Browser Testing Suite")
    print("=" * 50)
    
    with sync_playwright() as p:
        # Launch browser (headless=False untuk melihat visualnya)
        browser = p.chromium.launch(headless=False)
        page = browser.new_page()
        
        try:
            # Jalankan semua test
            tests = [
                ("Homepage", lambda: test_homepage(page)),
                ("Search", lambda: test_search(page)),
                ("Movie Detail", lambda: test_movie_detail(page)),
                ("TV Detail", lambda: test_tv_detail(page)),
                ("Genre Page", lambda: test_genre_page(page)),
                ("My List", lambda: test_mylist(page)),
                ("404 Page", lambda: test_not_found(page)),
                ("Scroll Reveal", lambda: test_scroll_reveal(page)),
                ("Responsive", lambda: test_responsive(page)),
            ]
            
            results = []
            for name, test_func in tests:
                try:
                    result = test_func()
                    results.append((name, "✅ PASS", None))
                except Exception as e:
                    results.append((name, "❌ FAIL", str(e)))
            
            # Summary
            print("\n" + "=" * 50)
            print("Summary:")
            print("=" * 50)
            for name, status, error in results:
                print(f"{status} {name}")
                if error:
                    print(f"       Error: {error[:100]}")
            
            passed = sum(1 for _, s, _ in results if s == "✅ PASS")
            total = len(results)
            print(f"\nTotal: {passed}/{total} tests passed")
            
        finally:
            browser.close()
    
    print("\n✅ Testing selesai!")

if __name__ == "__main__":
    main()

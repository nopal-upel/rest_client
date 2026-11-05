#!/usr/bin/env node
// Test script untuk semua provider streaming
// Usage: node scripts/test-providers.js

import { fetchVidsrcSh } from '../server/services/vidsrc-sh.js';

const TEST_MOVIE_TMDB = 555; // Absolut 2004
const TEST_TV_TMDB = 163;    // Breaking Bad

async function testMovie() {
  console.log(`\n=== Testing vidsrc-sh for Movie (TMDB ${TEST_MOVIE_TMDB}) ===`);
  try {
    const result = await fetchVidsrcSh({ type: 'movie', tmdb: TEST_MOVIE_TMDB });
    if (result) {
      console.log(`✅ SUCCESS`);
      console.log(`   Title: ${result.title}`);
      console.log(`   Provider: ${result.provider}`);
      console.log(`   URLs: ${result.urls.length}`);
      result.urls.forEach((url, i) => {
        console.log(`   [${i+1}] ${url.substring(0, 80)}...`);
      });
      return true;
    } else {
      console.log(`❌ FAILED - No result returned`);
      return false;
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
    return false;
  }
}

async function testTv() {
  console.log(`\n=== Testing vidsrc-sh for TV (TMDB ${TEST_TV_TMDB}) ===`);
  try {
    const result = await fetchVidsrcSh({ type: 'tv', tmdb: TEST_TV_TMDB, season: 1, episode: 1 });
    if (result) {
      console.log(`✅ SUCCESS`);
      console.log(`   Title: ${result.title || 'N/A'}`);
      console.log(`   Provider: ${result.provider}`);
      console.log(`   URLs: ${result.urls.length}`);
      result.urls.forEach((url, i) => {
        console.log(`   [${i+1}] ${url.substring(0, 80)}...`);
      });
      if (result.embedUrl) {
        console.log(`   Embed URL: ${result.embedUrl}`);
      }
      return true;
    } else {
      console.log(`❌ FAILED - No result returned`);
      return false;
    }
  } catch (err) {
    console.log(`❌ ERROR: ${err.message}`);
    return false;
  }
}

async function main() {
  console.log('='.repeat(50));
  console.log('Provider Test Suite');
  console.log('='.repeat(50));

  const movieResult = await testMovie();
  const tvResult = await testTv();

  console.log('\n' + '='.repeat(50));
  console.log('Summary:');
  console.log(`  Movie:  ${movieResult ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`  TV:     ${tvResult ? '✅ PASS' : '❌ FAIL'}`);
  console.log('='.repeat(50));

  process.exit(movieResult && tvResult ? 0 : 1);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS, LANGS, DEFAULT_LANG, translate, normalizeLang, placeholders, LANG_LABELS } from '../js/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HANGUL = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/;

test('English is the fixed default language', () => {
  assert.equal(DEFAULT_LANG, 'en');
  assert.deepEqual(LANGS, ['en', 'ko', 'ja']);
  assert.equal(normalizeLang('ko'), 'ko');
  assert.equal(normalizeLang('fr'), 'en');
  assert.equal(normalizeLang(undefined), 'en');
  // Language labels stay in ASCII so the EN interface never shows Korean glyphs.
  for (const code of LANGS) assert.match(LANG_LABELS[code], /^[A-Za-z]+$/);
});

test('en / ko / ja dictionaries have exactly the same keys', () => {
  const enKeys = Object.keys(STRINGS.en).sort();
  assert.ok(enKeys.length > 100, `expected 100+ strings, got ${enKeys.length}`);
  for (const lang of ['ko', 'ja']) {
    assert.deepEqual(Object.keys(STRINGS[lang]).sort(), enKeys, `${lang} keys match en`);
  }
});

test('placeholders match across languages for every key', () => {
  for (const key of Object.keys(STRINGS.en)) {
    const expected = placeholders(STRINGS.en[key]);
    for (const lang of ['ko', 'ja']) {
      assert.deepEqual(placeholders(STRINGS[lang][key]), expected, `${lang}.${key} placeholders`);
    }
  }
});

test('every language string is non-empty and the English dictionary has zero Hangul', () => {
  for (const lang of LANGS) {
    for (const [key, value] of Object.entries(STRINGS[lang])) {
      assert.equal(typeof value, 'string', `${lang}.${key} is a string`);
      assert.ok(value.trim().length > 0, `${lang}.${key} is not empty`);
    }
  }
  for (const [key, value] of Object.entries(STRINGS.en)) {
    assert.ok(!HANGUL.test(value), `EN string "${key}" contains Hangul`);
  }
  // Korean and Japanese dictionaries actually carry their scripts.
  assert.ok(HANGUL.test(STRINGS.ko.hub_title));
  assert.match(STRINGS.ja.hub_title, /[\u3040-\u30FF\u4E00-\u9FFF]/);
});

test('translate() substitutes placeholders, falls back to English, and normalizes language', () => {
  assert.equal(translate('en', 'hub_progress_count', { n: 2 }), '2 of 3 solved');
  assert.equal(translate('ko', 'hub_progress_count', { n: 2 }), '3개 중 2개 완료');
  assert.equal(translate('ja', 'card_meta_huestep', { n: 8 }), 'タイル8枚 · 色');
  assert.equal(translate('xx', 'card_play'), 'Play');
  assert.equal(translate('en', 'missing_key_xyz'), 'missing_key_xyz');
  // Unknown placeholder names are left untouched.
  assert.equal(translate('en', 'hub_progress_count', { wrong: 1 }), '{n} of 3 solved');
});

test('static pages and English UI sources contain no Hangul at all', () => {
  const files = [
    'index.html', 'sumlock.html', 'swapword.html', 'huestep.html', 'archive.html', 'privacy.html',
    'config.js', 'manifest.json', 'sw.js',
    'js/core.js', 'js/home.js', 'js/archive.js', 'js/modals.js', 'js/sharecard.js', 'js/puzzle-page.js',
    'js/games/sumlock.js', 'js/games/swapword.js', 'js/games/huestep.js',
    'js/logic/rng.js', 'js/logic/sumlock.js', 'js/logic/swapword.js', 'js/logic/words.js',
    'js/logic/huestep.js', 'js/logic/progress.js', 'js/logic/share.js',
    'js/logic/archive.js', 'js/logic/license.js',
  ];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!HANGUL.test(text), `${rel} must not contain Hangul`);
  }
  // The <html lang> of every page starts as English.
  for (const page of ['index.html', 'sumlock.html', 'swapword.html', 'huestep.html', 'archive.html', 'privacy.html']) {
    const text = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.match(text, /<html lang="en"/, `${page} starts in English`);
  }
});

test('archive copy is live (no "coming soon") and archive/license strings exist in every language', () => {
  assert.ok(!/coming soon/i.test(STRINGS.en.plus_f2_t));
  assert.ok(!/coming soon/i.test(STRINGS.en.plus_f2_d));
  for (const key of [
    'page_title_archive', 'nav_archive', 'btn_archive', 'footer_archive', 'archive_kicker', 'archive_title',
    'archive_sub', 'archive_badge', 'archive_back', 'archive_result_note', 'archive_lock_title',
    'archive_status_active', 'archive_status_free_title', 'archive_badge_free', 'archive_badge_locked',
    'activate_title', 'activate_btn', 'license_deactivate', 'license_err_invalid', 'license_err_refunded',
    'license_err_subscription', 'license_err_network', 'plus_have_key',
  ]) {
    for (const lang of LANGS) assert.ok(STRINGS[lang][key], `${lang}.${key} missing`);
  }
});

test('no personal information, contact details or external CDN/tracker requests in the project', () => {
  const files = [
    'index.html', 'sumlock.html', 'swapword.html', 'huestep.html', 'privacy.html',
    'config.js', 'manifest.json', 'robots.txt', 'sitemap.xml', 'ads.txt', 'sw.js', 'vercel.json',
  ];
  const forbidden = [/jino/i, /designgage/i, /yunitop/i, /지노/, /@gmail\.com/i, /@naver\.com/i, /\+82\s?10/, /zalo/i];
  for (const rel of files) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const re of forbidden) assert.ok(!re.test(text), `${rel} must not match ${re}`);
  }
  // Zero external requests except the intentional Google AdSense loader (commit 1c5ac07).
  const pages = ['index.html', 'sumlock.html', 'swapword.html', 'huestep.html', 'archive.html', 'privacy.html'];
  const ADSENSE_SRC = /^https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-8178038610908076$/;
  for (const page of pages) {
    const text = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const externalScripts = [...text.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((m) => m[1]).filter((src) => /^https?:\/\//i.test(src));
    for (const src of externalScripts) {
      assert.match(src, ADSENSE_SRC, `${page} may only load the AdSense site script (found ${src})`);
    }
    assert.ok(!/<link[^>]+href="https?:\/\/[^"]*(fonts|cdn|googleapis|gstatic|analytics)/i.test(text), `${page} loads no external fonts or trackers`);
  }
  // ads.txt carries only the AdSense publisher line for this site.
  const adsTxt = fs.readFileSync(path.join(ROOT, 'ads.txt'), 'utf8');
  const adLines = adsTxt.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  assert.ok(adLines.length <= 1, 'ads.txt holds at most the AdSense publisher line');
  for (const line of adLines) assert.match(line.trim(), /^google\.com, pub-8178038610908076, DIRECT, f08c47fec0942fa0$/);
  const cfg = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8');
  assert.match(cfg, /enabled:\s*false/);
  assert.match(cfg, /CHECKOUT_URL:\s*'https:\/\/goodpicklab\.gumroad\.com\/l\/gridday-plus'/);
  assert.match(cfg, /PLUS_PRODUCT_ID:\s*'HH-2SVLxFDaqygRCjpiRow=='/);
  assert.match(cfg, /\$2\.99|2\.99/);
});

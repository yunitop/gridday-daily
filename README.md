# 🧩 GridDay — Three Tiny Daily Puzzles

**Live:** https://gridday-daily.vercel.app/
**Repo:** https://github.com/yunitop/gridday-daily

GridDay is a small, editorial-styled daily puzzle hub in the spirit of the newspaper games pages:
**three tiny puzzles, one new set every day**, generated from the UTC date so everyone in the world
gets the same board. Free, no account, no trackers — 100% static HTML / CSS / ES-module JavaScript
with no CDN, no web fonts and no analytics (the only third-party script is the Google AdSense loader).

| # | Puzzle | What it is | Language |
|---|--------|------------|----------|
| 01 | **SumLock** ➕ | Toggle number tiles on a 3×3 (Mon–Thu) or 4×4 (Fri–Sun) board so every row and column sum hits its target. Unique-solution generator, one free hint, timer & move count. | Numbers |
| 02 | **SwapWord** 🔤 | Two everyday English words (4 or 5 letters) have their tiles shuffled together. Tap-swap tiles to restore both words in as few swaps as possible. 521-word curated pool (183 four-letter + 338 five-letter) with clues; meanings shown on clear. | English words |
| 03 | **HueStep** 🎨 | Swap shuffled color tiles (6–8) until the gradient runs smoothly between the start and end anchor colors. Colors are interpolated in OKLab. Includes a **number assist** for color-vision accessibility. | Language-free |

## Daily ritual & virality

- **Daily Crown 👑** — finish all three puzzles to crown the day and grow your streak (localStorage).
- **Stats modal** — puzzles played, win rate, current/best streak, average solve time, per-game bests.
- **Share Result** — one-tap emoji grid (clipboard with `execCommand` fallback) plus **9:16 story / 1:1 square share card PNGs** drawn on a canvas.
- **Countdown** to the next puzzle at midnight UTC (`Next puzzle in HH:MM:SS`).
- **Practice Mode** — unlimited random boards (`?practice=1`); never touches the daily streak or stats.
- **Archive replay** — any past date plays at `/sumlock?date=YYYY-MM-DD` (same for `swapword` / `huestep`);
  free visitors can open the 3 most recent days, GridDay+ unlocks all 90. Locked dates show the
  unlock panel instead of the board.

```text
GridDay #2026-12-22 👑
SumLock 🟩🟩🟩 (42s)
SwapWord 🟨🟩🟩 (5 swaps)
HueStep 🟪🟦🟩 (3 moves)
https://gridday-daily.vercel.app
```

## Languages

- **English (`EN`) is the fixed default** — the first visit is always English, even on a Korean device,
  and the English UI contains zero Hangul.
- A compact selector switches the interface to **KO** or **JA** (remembered in localStorage).

## Design

Warm editorial paper look: cream `#FAF9F6`, deep ink `#141414`, serif headlines (system Georgia stack),
vivid tile accents (green `#16A34A`, amber `#D97706`, indigo `#4F46E5`), full **dark mode** (pre-paint
inline script, no flash). Mobile-first (390×844) with 44px+ touch targets; clean 3-card hub on desktop.

## Privacy

Zero personal information: no accounts, no cookies for tracking, no analytics, no external scripts.
Progress, stats and preferences live only in the visitor's browser (`localStorage`, keys `gridday.*`).
See `/privacy`.

## Monetization

- **GridDay+** — one-time **$2.99**: no ads + **Past Puzzle Archive** (`/archive`). Shown as a modal
  everywhere the `GridDay+` button appears. `CHECKOUT_URL` in `config.js` points to the live Gumroad
  product page (`https://goodpicklab.gumroad.com/l/gridday-plus`); if it is ever emptied, the button
  shows a `"Checkout opens soon"` toast instead. Checkout and receipts are handled by Gumroad.
- **Past Puzzle Archive** — the last **90 past UTC days** (yesterday backwards), each rebuilt with the
  same deterministic date-seed generator as the daily puzzles, so any date is 100% replayable.
  Free visitors get the **3 most recent days** and see the rest locked behind a clean upgrade CTA.
  Archive plays are stored in a separate `localStorage` store (`gridday.archive.v1`), so they never
  inflate the daily streak, Daily Crown or stats (`gridday.v1`).
- **License key activation** — GridDay+ is verified in the browser with Gumroad's
  `POST https://api.gumroad.com/v2/licenses/verify` (`product_id: HH-2SVLxFDaqygRCjpiRow==`,
  `increment_uses_count=false`). Refunded, chargebacked, disputed or ended/cancelled subscriptions
  are rejected. The verified state lives in `localStorage` (`gridday.plus.v1`) with a **Deactivate**
  button; plain `fetch`, no SDK.
- **Ads** — `ADS.enabled = false` by default; every `.ad-slot` shows a subtle “Reserved ad space”
  placeholder and no ad-unit script loads (the page head carries the Google AdSense site script).
  `ads.txt` holds the single AdSense publisher line.

## Project structure

```
gridday-daily/
├── index.html                 # Hub: crown bar, 3 puzzle cards, practice, GridDay+, how-it-works
├── sumlock.html · swapword.html · huestep.html
├── archive.html               # GridDay+ past puzzle archive + license activation
├── privacy.html
├── styles.css                 # Editorial design system, light + dark
├── config.js                  # siteUrl, CHECKOUT_URL (live Gumroad link), ADS switches (the only file to edit)
├── manifest.json · sw.js · favicon.svg · icon-192.png · icon-512.png · apple-touch-icon.png · og-image.png
├── robots.txt · sitemap.xml · ads.txt · vercel.json
├── js/
│   ├── core.js                # prefs, i18n binding, modals, toast, countdown, ads, clipboard, SW
│   ├── i18n.js                # en · ko · ja dictionaries
│   ├── home.js                # hub controller
│   ├── archive.js             # archive page controller (list, locks, license status)
│   ├── modals.js              # Share / Stats / GridDay+ / license activation dialogs
│   ├── sharecard.js           # 9:16 & 1:1 canvas share cards
│   ├── puzzle-page.js         # shared timer, result panel, progress commit
│   ├── games/                 # sumlock.js · swapword.js · huestep.js (page controllers)
│   └── logic/                 # pure, DOM-free, unit-tested logic
│       ├── rng.js             # UTC date keys + cyrb128/mulberry32 seeded PRNG
│       ├── sumlock.js         # generator + solver (unique-solution search) + state
│       ├── swapword.js · words.js  # 183 four-letter + 338 five-letter words with clues
│       ├── huestep.js         # OKLab gradients, permutation cycles, emoji signature
│       ├── progress.js        # results, streak, Daily Crown, stats
│       ├── share.js           # emoji grid text builder
│       ├── archive.js         # archive dates, free samples, separate archive store
│       └── license.js         # Gumroad license verify + local GridDay+ state
└── tests/                     # node --test (64 tests incl. 365-day solvability + archive/license)
```

## Local development

```bash
node --test tests/     # unit tests
python3 -m http.server 4173   # then open http://localhost:4173
```

No build step, no dependencies. Pushing to `main` auto-deploys on Vercel as a static site
(0 serverless functions, 0 Fluid CPU).

## Tests

- **Seeded determinism** — same UTC date → identical puzzles; seeds never collide across 400 days.
- **365-day solvability** — every day of 2026 is generated and solved through the real game state:
  SumLock (unique solution, 3×3/4×4 mix), SwapWord (optimal-swap replay, 4/5-letter mix),
  HueStep (optimal cycle swaps, 6/7/8-tile ramp).
- **Progress & share** — streak across month/year boundaries, crown on 3/3, stats math,
  exact emoji-grid format, no personal data, and zero Hangul in English sources.

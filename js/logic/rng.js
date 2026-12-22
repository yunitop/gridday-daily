// GridDay — deterministic date seeding & PRNG.
// Every player in the world gets the same puzzle for the same UTC date.

export const MS_PER_DAY = 86400000;

/** Return the UTC calendar date as YYYY-MM-DD. */
export function dateKeyUTC(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** UTC midnight of a date key, in ms. */
export function dateKeyToMs(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole-day index since 1970-01-01 (UTC). */
export function dayNumber(key) {
  return Math.round(dateKeyToMs(key) / MS_PER_DAY);
}

/** Add n days to a date key. */
export function addDays(key, n) {
  const dt = new Date(dateKeyToMs(key) + n * MS_PER_DAY);
  return dateKeyUTC(dt);
}

/** Day of week (0 = Sunday … 6 = Saturday) in UTC. */
export function weekdayUTC(key) {
  return new Date(dateKeyToMs(key)).getUTCDay();
}

/** ms from `now` until the next UTC midnight. */
export function msUntilNextUTC(now = Date.now()) {
  return MS_PER_DAY - (((now % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY);
}

// cyrb128: fast, well-mixed string → 4×32-bit seed.
export function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

/** mulberry32 PRNG: returns a function producing floats in [0, 1). */
export function mulberry32(a) {
  let state = a >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(gameId, dateKey) {
  return cyrb128(`gridday:v1:${gameId}:${dateKey}`)[0];
}

/** PRNG for a given game and UTC date key (or any arbitrary seed string). */
export function makeRng(gameId, dateKey) {
  return mulberry32(seedFor(gameId, dateKey));
}

export function rngInt(rng, n) {
  return Math.floor(rng() * n);
}

export function rngRange(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Fisher–Yates shuffle of a copy of arr. */
export function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

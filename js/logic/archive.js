// GridDay+ past puzzle archive — date list + separate archive progress store.
// Archive plays are saved apart from the daily store so streaks and stats stay fair.

import { addDays, isValidDateKey } from './rng.js';

export const ARCHIVE_STORAGE_KEY = 'gridday.archive.v1';
export const ARCHIVE_DAYS = 90;
export const FREE_SAMPLE_DAYS = 3;
export const ARCHIVE_GAME_IDS = ['sumlock', 'swapword', 'huestep'];

/** Past UTC dates, newest first: yesterday back `count` days (today is never in the archive). */
export function archiveDates(todayKey, count = ARCHIVE_DAYS) {
  const out = [];
  for (let i = 1; i <= count; i++) out.push(addDays(todayKey, -i));
  return out;
}

/** The most recent days that anyone can try for free. */
export function sampleDates(todayKey, count = FREE_SAMPLE_DAYS) {
  return archiveDates(todayKey, count);
}

export function isFreeSampleDate(dateKey, todayKey) {
  return sampleDates(todayKey).includes(dateKey);
}

/** A valid archive date is any real UTC date in the past. */
export function isArchiveDate(dateKey, todayKey) {
  return isValidDateKey(dateKey) && dateKey < todayKey;
}

/** Free: the 3 most recent sample days. GridDay+: any past date. */
export function canPlayArchiveDate(dateKey, todayKey, plusActive) {
  if (!isArchiveDate(dateKey, todayKey)) return false;
  if (plusActive) return true;
  return isFreeSampleDate(dateKey, todayKey);
}

export function archiveDayNumber(dateKey, todayKey) {
  // 1 = yesterday, 2 = two days ago …
  if (!isValidDateKey(dateKey) || !isValidDateKey(todayKey)) return null;
  const toMs = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((toMs(todayKey) - toMs(dateKey)) / 86400000);
}

export function emptyArchiveState() {
  return { version: 1, days: {} };
}

export function normalizeArchiveState(raw) {
  const base = emptyArchiveState();
  if (!raw || typeof raw !== 'object') return base;
  const days = {};
  if (raw.days && typeof raw.days === 'object') {
    for (const [date, day] of Object.entries(raw.days)) {
      if (!isValidDateKey(date) || !day || typeof day !== 'object') continue;
      const results = {};
      if (day.results && typeof day.results === 'object') {
        for (const g of ARCHIVE_GAME_IDS) {
          const r = day.results[g];
          if (!r || typeof r !== 'object') continue;
          results[g] = {
            ...r,
            timeSec: Math.max(0, Math.round(Number(r.timeSec) || 0)),
            emojis: Array.isArray(r.emojis) ? r.emojis.slice(0, 3) : [],
          };
        }
      }
      days[date] = { results };
    }
  }
  return { ...base, days };
}

export function loadArchiveState(storage) {
  try {
    const raw = storage?.getItem?.(ARCHIVE_STORAGE_KEY);
    if (!raw) return emptyArchiveState();
    return normalizeArchiveState(JSON.parse(raw));
  } catch {
    return emptyArchiveState();
  }
}

export function saveArchiveState(storage, state) {
  try {
    storage?.setItem?.(ARCHIVE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function getArchiveDay(state, dateKey) {
  return state?.days?.[dateKey] || { results: {} };
}

export function getArchiveResult(state, dateKey, gameId) {
  return getArchiveDay(state, dateKey).results[gameId] || null;
}

export function archiveSolvedCount(state, dateKey) {
  const { results } = getArchiveDay(state, dateKey);
  return ARCHIVE_GAME_IDS.filter((g) => Boolean(results[g])).length;
}

export function isArchiveDayComplete(state, dateKey) {
  return archiveSolvedCount(state, dateKey) === ARCHIVE_GAME_IDS.length;
}

export function recordArchiveSolve(state, dateKey, gameId, result) {
  if (!ARCHIVE_GAME_IDS.includes(gameId) || !isValidDateKey(dateKey)) {
    return { state, alreadySolved: false, allSolved: false };
  }
  const existing = getArchiveResult(state, dateKey, gameId);
  if (existing) {
    return { state, alreadySolved: true, allSolved: isArchiveDayComplete(state, dateKey) };
  }
  const next = JSON.parse(JSON.stringify(normalizeArchiveState(state)));
  if (!next.days[dateKey]) next.days[dateKey] = { results: {} };
  const clean = {
    ...result,
    timeSec: Math.max(0, Math.round(Number(result?.timeSec) || 0)),
    emojis: Array.isArray(result?.emojis) ? result.emojis.slice(0, 3) : [],
    solvedAt: new Date().toISOString(),
  };
  next.days[dateKey].results[gameId] = clean;
  return { state: next, alreadySolved: false, allSolved: isArchiveDayComplete(next, dateKey) };
}

/** Small summary for the archive header: puzzles solved and complete archive days. */
export function archiveSummary(state) {
  let puzzles = 0;
  let days = 0;
  let completeDays = 0;
  for (const [, day] of Object.entries(state?.days || {})) {
    const results = day?.results || {};
    const n = ARCHIVE_GAME_IDS.filter((g) => Boolean(results[g])).length;
    if (n > 0) days += 1;
    puzzles += n;
    if (n === ARCHIVE_GAME_IDS.length) completeDays += 1;
  }
  return { puzzles, days, completeDays };
}

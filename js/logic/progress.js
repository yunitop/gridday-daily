// GridDay progress — daily results, streaks, Daily Crown and lifetime stats.
// Pure functions over a plain JSON state; persistence is a tiny storage adapter.

import { addDays } from './rng.js';

export const STORAGE_KEY = 'gridday.v1';
export const GAME_IDS = ['sumlock', 'swapword', 'huestep'];

function emptyGameStats() {
  return { started: 0, solved: 0, bestTimeSec: null, totalTimeSec: 0 };
}

export function emptyState() {
  return {
    version: 1,
    days: {},
    streak: { current: 0, best: 0, lastCrown: '' },
    totals: { started: 0, solved: 0, totalTimeSec: 0 },
    perGame: {
      sumlock: emptyGameStats(),
      swapword: emptyGameStats(),
      huestep: emptyGameStats(),
    },
  };
}

/** Accept anything that came out of storage, returning a complete, valid state. */
export function normalizeState(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const state = {
    version: 1,
    days: raw.days && typeof raw.days === 'object' ? raw.days : {},
    streak: { ...base.streak, ...(raw.streak || {}) },
    totals: { ...base.totals, ...(raw.totals || {}) },
    perGame: {
      sumlock: { ...base.perGame.sumlock, ...(raw.perGame?.sumlock || {}) },
      swapword: { ...base.perGame.swapword, ...(raw.perGame?.swapword || {}) },
      huestep: { ...base.perGame.huestep, ...(raw.perGame?.huestep || {}) },
    },
  };
  for (const [date, day] of Object.entries(state.days)) {
    if (!day || typeof day !== 'object') {
      delete state.days[date];
      continue;
    }
    day.started = Array.isArray(day.started) ? day.started : [];
    day.results = day.results && typeof day.results === 'object' ? day.results : {};
  }
  return state;
}

export function loadState(storage) {
  try {
    const raw = storage?.getItem?.(STORAGE_KEY);
    if (!raw) return emptyState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return emptyState();
  }
}

export function saveState(storage, state) {
  try {
    storage?.setItem?.(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function ensureDay(state, dateKey) {
  if (!state.days[dateKey]) state.days[dateKey] = { started: [], results: {} };
  const day = state.days[dateKey];
  if (!Array.isArray(day.started)) day.started = [];
  if (!day.results || typeof day.results !== 'object') day.results = {};
  return day;
}

export function getDay(state, dateKey) {
  return state.days?.[dateKey] || { started: [], results: {} };
}

export function getResult(state, dateKey, gameId) {
  return getDay(state, dateKey).results[gameId] || null;
}

export function solvedCount(state, dateKey) {
  const { results } = getDay(state, dateKey);
  return GAME_IDS.filter((g) => Boolean(results[g])).length;
}

export function isDayComplete(state, dateKey) {
  return solvedCount(state, dateKey) === GAME_IDS.length;
}

/** Record that a daily puzzle was opened/started (once per date + game). */
export function recordStart(state, dateKey, gameId) {
  const next = cloneState(state);
  const day = ensureDay(next, dateKey);
  if (day.started.includes(gameId)) return next;
  day.started.push(gameId);
  next.totals.started += 1;
  if (next.perGame[gameId]) next.perGame[gameId].started += 1;
  return next;
}

/**
 * Record a solved daily puzzle.
 * Returns { state, alreadySolved, allSolved, crownedNow, streak }.
 */
export function recordSolve(state, dateKey, gameId, result) {
  const existing = getResult(state, dateKey, gameId);
  if (existing) {
    return {
      state,
      alreadySolved: true,
      allSolved: isDayComplete(state, dateKey),
      crownedNow: false,
      streak: { ...state.streak },
    };
  }

  const next = cloneState(state);
  const day = ensureDay(next, dateKey);
  if (!day.started.includes(gameId)) {
    day.started.push(gameId);
    next.totals.started += 1;
    if (next.perGame[gameId]) next.perGame[gameId].started += 1;
  }
  const clean = {
    timeSec: Math.max(0, Math.round(Number(result.timeSec) || 0)),
    emojis: Array.isArray(result.emojis) ? result.emojis.slice(0, 3) : [],
    ...result,
  };
  clean.emojis = Array.isArray(result.emojis) ? result.emojis.slice(0, 3) : [];
  clean.timeSec = Math.max(0, Math.round(Number(result.timeSec) || 0));
  day.results[gameId] = clean;

  next.totals.solved += 1;
  next.totals.totalTimeSec += clean.timeSec;
  const pg = next.perGame[gameId];
  if (pg) {
    pg.solved += 1;
    pg.totalTimeSec += clean.timeSec;
    if (pg.bestTimeSec === null || clean.timeSec < pg.bestTimeSec) pg.bestTimeSec = clean.timeSec;
  }

  let crownedNow = false;
  const allSolved = isDayComplete(next, dateKey);
  if (allSolved && next.streak.lastCrown !== dateKey) {
    const last = next.streak.lastCrown;
    if (last && last === addDays(dateKey, -1)) next.streak.current = (next.streak.current || 0) + 1;
    else next.streak.current = 1;
    next.streak.lastCrown = dateKey;
    next.streak.best = Math.max(next.streak.best || 0, next.streak.current);
    crownedNow = true;
  }

  return { state: next, alreadySolved: false, allSolved, crownedNow, streak: { ...next.streak } };
}

/** Current streak as shown to the player: alive only if the last crown is today or yesterday. */
export function effectiveStreak(state, todayKey) {
  const { lastCrown, current } = state.streak || {};
  if (!lastCrown) return 0;
  if (lastCrown === todayKey || lastCrown === addDays(todayKey, -1)) return current || 0;
  return 0;
}

export function getStats(state, todayKey) {
  const solved = state.totals.solved;
  const started = state.totals.started;
  const perGame = {};
  for (const g of GAME_IDS) {
    const pg = state.perGame[g];
    perGame[g] = {
      started: pg.started,
      solved: pg.solved,
      bestTimeSec: pg.bestTimeSec,
      avgTimeSec: pg.solved ? Math.round(pg.totalTimeSec / pg.solved) : null,
    };
  }
  return {
    played: started,
    solved,
    winRate: started ? Math.round((solved / started) * 100) : 0,
    currentStreak: effectiveStreak(state, todayKey),
    bestStreak: state.streak.best || 0,
    avgTimeSec: solved ? Math.round(state.totals.totalTimeSec / solved) : null,
    perGame,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyState, normalizeState, loadState, saveState, STORAGE_KEY, GAME_IDS,
  recordStart, recordSolve, getResult, solvedCount, isDayComplete,
  effectiveStreak, getStats,
} from '../js/logic/progress.js';

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const DAY = '2026-12-22';
const result = (timeSec, emojis = ['🟩', '🟩', '🟩'], extra = {}) => ({ timeSec, emojis, ...extra });

function solveDay(state, dateKey, overrides = {}) {
  let s = state;
  let last;
  const defaults = {
    sumlock: result(42, ['🟩', '🟩', '🟩'], { moves: 4, hintUsed: false }),
    swapword: result(50, ['🟨', '🟩', '🟩'], { swaps: 5, optimal: 4 }),
    huestep: result(30, ['🟪', '🟦', '🟩'], { moves: 3, optimal: 3 }),
  };
  for (const g of GAME_IDS) {
    last = recordSolve(s, dateKey, g, overrides[g] || defaults[g]);
    s = last.state;
  }
  return { state: s, last };
}

test('empty state is complete and survives a storage round trip', () => {
  const st = emptyState();
  assert.deepEqual(st.days, {});
  assert.deepEqual(st.streak, { current: 0, best: 0, lastCrown: '' });
  assert.equal(st.totals.solved, 0);
  const storage = fakeStorage();
  const { state } = solveDay(st, DAY);
  assert.equal(saveState(storage, state), true);
  assert.deepEqual(loadState(storage), state);
  assert.ok(storage.getItem(STORAGE_KEY).includes('"lastCrown":"2026-12-22"'));
});

test('corrupted or partial storage falls back to a sane state', () => {
  const storage = fakeStorage();
  storage.setItem(STORAGE_KEY, '{not json');
  assert.deepEqual(loadState(storage), emptyState());
  storage.setItem(STORAGE_KEY, JSON.stringify({ days: { [DAY]: { results: { sumlock: { timeSec: 10 } } } } }));
  const loaded = normalizeState(JSON.parse(storage.getItem(STORAGE_KEY)));
  assert.deepEqual(loaded.streak, { current: 0, best: 0, lastCrown: '' });
  assert.deepEqual(loaded.days[DAY].started, []);
  assert.equal(loaded.days[DAY].results.sumlock.timeSec, 10);
  assert.deepEqual(normalizeState(null), emptyState());
  assert.deepEqual(normalizeState('junk'), emptyState());
});

test('recordStart counts each daily game once', () => {
  let st = emptyState();
  st = recordStart(st, DAY, 'sumlock');
  st = recordStart(st, DAY, 'sumlock');
  st = recordStart(st, DAY, 'huestep');
  assert.equal(st.totals.started, 2);
  assert.equal(st.perGame.sumlock.started, 1);
  assert.deepEqual(st.days[DAY].started, ['sumlock', 'huestep']);
});

test('solving all three earns the Daily Crown; the third solve reports crownedNow', () => {
  const { state, last } = solveDay(emptyState(), DAY);
  assert.equal(last.crownedNow, true);
  assert.equal(last.allSolved, true);
  assert.deepEqual(last.streak, { current: 1, best: 1, lastCrown: DAY });
  assert.equal(isDayComplete(state, DAY), true);
  assert.equal(solvedCount(state, DAY), 3);
  assert.equal(state.totals.solved, 3);
  assert.equal(state.streak.current, 1);
  // Re-solving the same puzzle does not count again.
  const again = recordSolve(state, DAY, 'sumlock', result(5));
  assert.equal(again.alreadySolved, true);
  assert.equal(again.state, state);
  assert.equal(again.crownedNow, false);
  assert.equal(again.state.totals.solved, 3);
});

test('solving only one or two puzzles does not crown the day', () => {
  let st = recordSolve(emptyState(), DAY, 'sumlock', result(42)).state;
  let r = recordSolve(st, DAY, 'swapword', result(50));
  st = r.state;
  assert.equal(r.allSolved, false);
  assert.equal(r.crownedNow, false);
  assert.equal(st.streak.current, 0);
  assert.equal(st.streak.lastCrown, '');
  assert.equal(solvedCount(st, DAY), 2);
  assert.equal(getResult(st, DAY, 'sumlock').timeSec, 42);
  assert.equal(getResult(st, DAY, 'huestep'), null);
});

test('streak grows on consecutive days and resets after a missed day', () => {
  let st = emptyState();
  let out = solveDay(st, '2026-12-20');
  st = out.state;
  assert.equal(st.streak.current, 1);

  out = solveDay(st, '2026-12-21');
  st = out.state;
  assert.equal(st.streak.current, 2);
  assert.equal(st.streak.best, 2);

  // Miss 2026-12-22 entirely; on 2026-12-23 the streak starts over.
  out = solveDay(st, '2026-12-23');
  st = out.state;
  assert.equal(st.streak.current, 1);
  assert.equal(st.streak.best, 2);
  assert.equal(st.streak.lastCrown, '2026-12-23');

  out = solveDay(st, '2026-12-24');
  st = out.state;
  assert.equal(st.streak.current, 2);
  out = solveDay(st, '2026-12-25');
  st = out.state;
  assert.equal(st.streak.current, 3);
  assert.equal(st.streak.best, 3);
});

test('streak spans month and year boundaries', () => {
  let st = emptyState();
  st = solveDay(st, '2026-12-30').state;
  st = solveDay(st, '2026-12-31').state;
  st = solveDay(st, '2027-01-01').state;
  assert.equal(st.streak.current, 3);
  assert.equal(st.streak.lastCrown, '2027-01-01');
});

test('effectiveStreak is alive only on the crown day or the day after', () => {
  const { state } = solveDay(emptyState(), '2026-12-22');
  assert.equal(effectiveStreak(state, '2026-12-22'), 1);
  assert.equal(effectiveStreak(state, '2026-12-23'), 1); // still alive until today is missed
  assert.equal(effectiveStreak(state, '2026-12-24'), 0); // missed a whole day
  assert.equal(effectiveStreak(emptyState(), '2026-12-22'), 0);
});

test('stats aggregate plays, win rate, best streak and completion times', () => {
  let st = emptyState();
  st = recordStart(st, '2026-12-21', 'huestep'); // started but not solved → lowers win rate
  st = solveDay(st, '2026-12-22').state;
  st = solveDay(st, '2026-12-23', { sumlock: result(20), swapword: result(70), huestep: result(25) }).state;
  const stats = getStats(st, '2026-12-23');
  assert.equal(stats.played, 7); // 6 solved + 1 abandoned start
  assert.equal(stats.solved, 6);
  assert.equal(stats.winRate, Math.round((6 / 7) * 100)); // 86
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.avgTimeSec, Math.round((42 + 50 + 30 + 20 + 70 + 25) / 6)); // 40
  assert.equal(stats.perGame.sumlock.solved, 2);
  assert.equal(stats.perGame.sumlock.bestTimeSec, 20);
  assert.equal(stats.perGame.sumlock.avgTimeSec, 31);
  assert.equal(stats.perGame.swapword.bestTimeSec, 50);
  assert.equal(stats.perGame.huestep.bestTimeSec, 25);
});

test('empty stats are all zero, never NaN', () => {
  const stats = getStats(emptyState(), DAY);
  assert.equal(stats.played, 0);
  assert.equal(stats.winRate, 0);
  assert.equal(stats.avgTimeSec, null);
  assert.equal(stats.perGame.sumlock.avgTimeSec, null);
  assert.equal(stats.bestStreak, 0);
});

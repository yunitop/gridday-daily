import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dateKeyUTC, isValidDateKey, dayNumber, addDays, weekdayUTC,
  msUntilNextUTC, cyrb128, mulberry32, makeRng, seedFor, shuffle, rngInt,
} from '../js/logic/rng.js';

test('dateKeyUTC formats UTC date as YYYY-MM-DD', () => {
  assert.equal(dateKeyUTC(new Date('2026-12-22T15:11:36Z')), '2026-12-22');
  // 23:59 UTC is still the same UTC date…
  assert.equal(dateKeyUTC(new Date('2026-12-22T23:59:59Z')), '2026-12-22');
  // …and one second later rolls over to the next UTC day.
  assert.equal(dateKeyUTC(new Date('2026-12-23T00:00:00Z')), '2026-12-23');
});

test('isValidDateKey rejects impossible dates and junk', () => {
  assert.equal(isValidDateKey('2026-12-22'), true);
  assert.equal(isValidDateKey('2024-02-29'), true);
  assert.equal(isValidDateKey('2026-02-29'), false);
  assert.equal(isValidDateKey('2026-13-01'), false);
  assert.equal(isValidDateKey('2026-12-22T00:00:00Z'), false);
  assert.equal(isValidDateKey(''), false);
  assert.equal(isValidDateKey(null), false);
});

test('day arithmetic crosses month, year and leap boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(dayNumber(addDays('2026-12-22', 1)) - dayNumber('2026-12-22'), 1);
  assert.equal(weekdayUTC('2026-12-22'), 2); // Tuesday
  assert.equal(weekdayUTC('2026-12-20'), 0); // Sunday
});

test('msUntilNextUTC counts down to UTC midnight', () => {
  const now = Date.UTC(2026, 11, 22, 22, 0, 0);
  assert.equal(msUntilNextUTC(now), 2 * 60 * 60 * 1000);
  assert.equal(msUntilNextUTC(Date.UTC(2026, 11, 22, 0, 0, 0)), 86400000);
});

test('same date key always produces the same RNG stream', () => {
  const a = makeRng('sumlock', '2026-12-22');
  const b = makeRng('sumlock', '2026-12-22');
  const seqA = Array.from({ length: 20 }, () => a());
  const seqB = Array.from({ length: 20 }, () => b());
  assert.deepEqual(seqA, seqB);
  // values stay in [0, 1)
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
});

test('different dates and different games get different streams', () => {
  assert.notEqual(seedFor('sumlock', '2026-12-22'), seedFor('sumlock', '2026-12-23'));
  assert.notEqual(seedFor('sumlock', '2026-12-22'), seedFor('swapword', '2026-12-22'));
  assert.notEqual(seedFor('huestep', '2026-12-22'), seedFor('swapword', '2026-12-22'));
});

test('cyrb128 + mulberry32 are deterministic across 400 days with no collisions', () => {
  const seeds = new Set();
  for (let i = 0; i < 400; i++) {
    const key = addDays('2026-01-01', i);
    const s = seedFor('sumlock', key);
    assert.equal(s, seedFor('sumlock', key));
    seeds.add(s);
  }
  assert.equal(seeds.size, 400);
  const r1 = mulberry32(cyrb128('hello')[0]);
  const r2 = mulberry32(cyrb128('hello')[0]);
  assert.equal(r1(), r2());
});

test('shuffle is a deterministic permutation and rngInt stays in range', () => {
  const rng = makeRng('test', '2026-12-22');
  const arr = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const s1 = shuffle(rng, arr);
  const s2 = shuffle(makeRng('test', '2026-12-22'), arr);
  assert.deepEqual(s1, s2);
  assert.deepEqual(s1.slice().sort((a, b) => a - b), arr);
  assert.deepEqual(arr, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); // input untouched
  const r = makeRng('range', '2026-12-22');
  for (let i = 0; i < 200; i++) {
    const v = rngInt(r, 5);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 5);
  }
});

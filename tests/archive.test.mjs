import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHIVE_DAYS, FREE_SAMPLE_DAYS, archiveDates, sampleDates, isFreeSampleDate, isArchiveDate,
  canPlayArchiveDate, archiveDayNumber, emptyArchiveState, normalizeArchiveState,
  loadArchiveState, saveArchiveState, getArchiveResult, archiveSolvedCount, isArchiveDayComplete,
  recordArchiveSolve, archiveSummary, ARCHIVE_STORAGE_KEY,
} from '../js/logic/archive.js';
import { loadState, recordSolve, emptyState, STORAGE_KEY } from '../js/logic/progress.js';
import {
  PLUS_PRODUCT_ID, VERIFY_URL, LICENSE_KEY, emptyLicense, loadLicense, saveLicense, clearLicense,
  isPlusActive, maskLicenseKey, normalizeLicenseKey, purchaseInactiveReason,
  verifyGriddayPlusKey, licenseErrorKey,
} from '../js/logic/license.js';
import { generateSumlock, solveSumlock, boardSize } from '../js/logic/sumlock.js';import { generateSwapword, minSwaps, wordLengthForDate } from '../js/logic/swapword.js';
import { generateHuestep, optimalMoves, solveHuestep, isHueSorted, tileCountForDate } from '../js/logic/huestep.js';

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

const TODAY = '2026-12-24';

test('archive lists 90 past UTC dates newest first and never includes today', () => {
  const dates = archiveDates(TODAY);
  assert.equal(dates.length, ARCHIVE_DAYS);
  assert.equal(dates.length, 90);
  assert.equal(dates[0], '2026-12-23');
  assert.equal(dates[1], '2026-12-22');
  assert.equal(dates[89], '2026-09-25');
  assert.equal(new Set(dates).size, dates.length);
  assert.ok(!dates.includes(TODAY));
  assert.deepEqual(sampleDates(TODAY), ['2026-12-23', '2026-12-22', '2026-12-21']);
  assert.equal(sampleDates(TODAY).length, FREE_SAMPLE_DAYS);
  assert.ok(isFreeSampleDate('2026-12-23', TODAY));
  assert.ok(!isFreeSampleDate('2026-12-20', TODAY));
  assert.equal(archiveDayNumber('2026-12-23', TODAY), 1);
  assert.equal(archiveDayNumber('2026-12-20', TODAY), 4);
});

test('free tier unlocks the 3 most recent days; GridDay+ unlocks any past date', () => {
  assert.ok(canPlayArchiveDate('2026-12-23', TODAY, false));
  assert.ok(canPlayArchiveDate('2026-12-21', TODAY, false));
  assert.ok(!canPlayArchiveDate('2026-12-20', TODAY, false));
  assert.ok(canPlayArchiveDate('2026-12-20', TODAY, true));
  assert.ok(canPlayArchiveDate('2024-01-01', TODAY, true), 'plus can replay any past date');
  assert.ok(!canPlayArchiveDate(TODAY, TODAY, true), 'today is not an archive date');
  assert.ok(!canPlayArchiveDate('2027-01-01', TODAY, true), 'future dates are never archive dates');
  assert.ok(!canPlayArchiveDate('2026-02-31', TODAY, true), 'invalid dates are rejected');
  assert.ok(!isArchiveDate(TODAY, TODAY));
  assert.ok(isArchiveDate('2026-12-23', TODAY));
});

test('archive progress is stored separately and never touches the daily store', () => {
  const storage = memStorage();
  let state = emptyArchiveState();
  let out = recordArchiveSolve(state, '2026-12-23', 'sumlock', { timeSec: 42, moves: 7, hintUsed: false, emojis: ['🟩', '🟩', '🟩'] });
  state = out.state;
  assert.equal(out.alreadySolved, false);
  assert.equal(out.allSolved, false);
  saveArchiveState(storage, state);

  const loaded = loadArchiveState(storage);
  assert.equal(archiveSolvedCount(loaded, '2026-12-23'), 1);
  assert.equal(getArchiveResult(loaded, '2026-12-23', 'sumlock').timeSec, 42);
  assert.equal(getArchiveResult(loaded, '2026-12-23', 'swapword'), null);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY) || 'null'), null, 'daily store untouched');

  const again = recordArchiveSolve(state, '2026-12-23', 'sumlock', { timeSec: 99, moves: 1, emojis: [] });
  assert.equal(again.alreadySolved, true);
  assert.equal(getArchiveResult(again.state, '2026-12-23', 'sumlock').timeSec, 42, 'first result is kept');

  state = recordArchiveSolve(again.state, '2026-12-23', 'swapword', { timeSec: 20, swaps: 4, emojis: ['🟩', '🟩', '🟩'] }).state;
  out = recordArchiveSolve(state, '2026-12-23', 'huestep', { timeSec: 30, moves: 3, emojis: ['🟪', '🟦', '🟩'] });
  assert.equal(out.allSolved, true);
  assert.ok(isArchiveDayComplete(out.state, '2026-12-23'));

  const summary = archiveSummary(out.state);
  assert.deepEqual(summary, { puzzles: 3, days: 1, completeDays: 1 });
});

test('archive state survives broken storage and normalizes junk', () => {
  assert.deepEqual(normalizeArchiveState(null), { version: 1, days: {} });
  assert.deepEqual(normalizeArchiveState('nope'), { version: 1, days: {} });
  const dirty = { days: { 'bad-date': { results: {} }, '2026-12-22': { results: { sumlock: { timeSec: '12', emojis: ['🟩'] }, nope: { timeSec: 1 } } } } };
  const clean = normalizeArchiveState(dirty);
  assert.deepEqual(Object.keys(clean.days), ['2026-12-22']);
  assert.equal(clean.days['2026-12-22'].results.sumlock.timeSec, 12);
  assert.equal(clean.days['2026-12-22'].results.nope, undefined);
  const bad = memStorage();
  bad.setItem(ARCHIVE_STORAGE_KEY, '{not-json');
  assert.deepEqual(loadArchiveState(bad), emptyArchiveState());
  // Daily state is not affected by recording daily solves either.
  let daily = emptyState();
  daily = recordSolve(daily, TODAY, 'sumlock', { timeSec: 10, moves: 5, emojis: [] }).state;
  assert.equal(Object.keys(daily.days).length, 1);
  assert.equal(Object.keys(loadArchiveState(memStorage()).days).length, 0);
});

test('any past date is 100% replayable with the deterministic date generator', () => {
  const past = '2026-12-01';
  // SumLock
  const s1 = generateSumlock(past);
  const s2 = generateSumlock(past);
  assert.deepEqual(s1.values, s2.values);
  assert.deepEqual(s1.targetRows, s2.targetRows);
  assert.equal(s1.n, boardSize(past));
  assert.ok(solveSumlock(s1, 1).length >= 1, 'SumLock has a solution');
  // SwapWord
  const w1 = generateSwapword(past);
  const w2 = generateSwapword(past);
  assert.deepEqual(w1.initial, w2.initial);
  assert.deepEqual(w1.target, w2.target);
  assert.equal(w1.length, wordLengthForDate(past));
  assert.ok(Number.isFinite(minSwaps(w1.initial, w1.target)));
  // HueStep
  const h1 = generateHuestep(past);
  const h2 = generateHuestep(past);
  assert.deepEqual(h1.permutation, h2.permutation);
  assert.deepEqual(h1.colors, h2.colors);
  assert.equal(h1.n, tileCountForDate(past));
  assert.equal(h1.optimal, optimalMoves(h1.permutation));
  const order = h1.permutation.slice();
  for (const [i, j] of solveHuestep(order)) [order[i], order[j]] = [order[j], order[i]];
  assert.ok(isHueSorted(order), 'HueStep permutation is solvable');
});

test('license state round-trips through storage and can be deactivated', () => {
  const storage = memStorage();
  assert.deepEqual(loadLicense(storage), emptyLicense());
  assert.equal(isPlusActive(storage), false);
  const lic = { active: true, key: 'AAAA-BBBB-CCCC-DDDD', productId: PLUS_PRODUCT_ID, email: 'buyer@example.com', purchaseId: 'sale_1', verifiedAt: '2026-12-24T00:00:00.000Z' };
  saveLicense(storage, lic);
  assert.equal(isPlusActive(storage), true);
  assert.equal(loadLicense(storage).key, 'AAAA-BBBB-CCCC-DDDD');
  assert.equal(JSON.parse(storage.getItem(LICENSE_KEY)).active, true);
  clearLicense(storage);
  assert.equal(isPlusActive(storage), false);
  assert.equal(storage.getItem(LICENSE_KEY), null);
  assert.notEqual(LICENSE_KEY, STORAGE_KEY);

  assert.equal(maskLicenseKey('AAAA-BBBB-CCCC-DDDD'), 'AAAA…DDDD');
  assert.equal(normalizeLicenseKey('  AAAA-BBBB  '), 'AAAA-BBBB');
  assert.equal(normalizeLicenseKey('AAAA - BBBB'), 'AAAA-BBBB');
  assert.equal(loadLicense({ getItem: () => '{broken' }).active, false);
});

test('purchase flags decide whether a license is inactive', () => {
  assert.equal(purchaseInactiveReason({}), '');
  assert.equal(purchaseInactiveReason(null), '');
  assert.equal(purchaseInactiveReason({ refunded: true }), 'refunded');
  assert.equal(purchaseInactiveReason({ chargebacked: true }), 'chargebacked');
  assert.equal(purchaseInactiveReason({ disputed: true }), 'disputed');
  assert.equal(purchaseInactiveReason({ subscription_failed_at: '2026-12-01T00:00:00Z' }), 'subscription_failed');
  assert.equal(purchaseInactiveReason({ subscription_ended_at: '2026-12-01T00:00:00Z' }), 'subscription_ended');
  assert.equal(purchaseInactiveReason({ subscription_cancelled_at: '2026-12-01T00:00:00Z' }), 'subscription_cancelled');
  assert.equal(purchaseInactiveReason({ refunded: false, disputed: false, chargebacked: false, subscription_ended_at: null }), '');
});

function fakeFetch(payload, status = 200) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init });
    return { status, json: async () => payload };
  };
  impl.calls = calls;
  return impl;
}

test('verifyGriddayPlusKey sends the documented request and accepts an active purchase', async () => {
  const fetchImpl = fakeFetch({
    success: true,
    uses: 1,
    purchase: { product_id: PLUS_PRODUCT_ID, email: 'buyer@example.com', sale_id: 'sale_123', refunded: false, disputed: false, chargebacked: false, subscription_ended_at: null },
  });
  const out = await verifyGriddayPlusKey(' 1234-ABCD ', { fetchImpl });
  assert.equal(out.ok, true);
  assert.equal(out.code, 'ok');
  assert.equal(out.license.active, true);
  assert.equal(out.license.key, '1234-ABCD');
  assert.equal(out.license.productId, PLUS_PRODUCT_ID);
  assert.equal(out.license.purchaseId, 'sale_123');
  assert.equal(out.license.email, 'buyer@example.com');

  const call = fetchImpl.calls[0];
  assert.equal(call.url, VERIFY_URL);
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.body.get('product_id'), PLUS_PRODUCT_ID);
  assert.equal(call.init.body.get('license_key'), '1234-ABCD');
  assert.equal(call.init.body.get('increment_uses_count'), 'false');
});

test('verifyGriddayPlusKey rejects refunded, chargeback, disputed and ended subscriptions', async () => {
  const base = { product_id: PLUS_PRODUCT_ID, email: 'x@example.com', sale_id: 's' };
  const cases = [
    [{ ...base, refunded: true }, 'refunded'],
    [{ ...base, chargebacked: true }, 'chargebacked'],
    [{ ...base, disputed: true }, 'disputed'],
    [{ ...base, subscription_ended_at: '2026-12-01T00:00:00Z' }, 'subscription_ended'],
    [{ ...base, subscription_cancelled_at: '2026-12-01T00:00:00Z' }, 'subscription_cancelled'],
    [{ ...base, subscription_failed_at: '2026-12-01T00:00:00Z' }, 'subscription_failed'],
  ];
  for (const [purchase, code] of cases) {
    const out = await verifyGriddayPlusKey('KEY-1', { fetchImpl: fakeFetch({ success: true, purchase }) });
    assert.equal(out.ok, false, code);
    assert.equal(out.code, code);
    assert.ok(licenseErrorKey(code).startsWith('license_err_'));
  }
});

test('verifyGriddayPlusKey handles unknown keys, wrong products, network errors and empty input', async () => {
  const notFound = await verifyGriddayPlusKey('BOGUS', { fetchImpl: fakeFetch({ success: false, message: 'That license does not exist for the provided product.' }, 404) });
  assert.equal(notFound.ok, false);
  assert.equal(notFound.code, 'not_found');
  assert.equal(licenseErrorKey(notFound.code), 'license_err_invalid');

  const wrong = await verifyGriddayPlusKey('KEY', { fetchImpl: fakeFetch({ success: true, purchase: { product_id: 'OTHER', refunded: false } }) });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 'wrong_product');

  const boom = await verifyGriddayPlusKey('KEY', { fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(boom.ok, false);
  assert.equal(boom.code, 'network');
  assert.equal(licenseErrorKey('network'), 'license_err_network');

  let called = 0;
  const empty = await verifyGriddayPlusKey('   ', { fetchImpl: async () => { called += 1; return { json: async () => ({ success: true }) }; } });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, 'empty');
  assert.equal(called, 0);

  const badJson = await verifyGriddayPlusKey('KEY', { fetchImpl: async () => ({ status: 500, json: async () => { throw new Error('html'); } }) });
  assert.equal(badJson.ok, false);
  assert.equal(badJson.code, 'not_found');
});

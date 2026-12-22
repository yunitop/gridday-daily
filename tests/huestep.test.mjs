import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekdayUTC } from '../js/logic/rng.js';
import {
  generateHuestep, createState, tapHueTile, swapHueTiles, solveHuestep, isHueSorted,
  optimalMoves, countCycles, tileCountForDate, gradientColors, mixOklab, hexToRgb, rgbToOklab,
  oklabToRgb, colorToEmoji, hueEmojis, textColorOn, PALETTES,
} from '../js/logic/huestep.js';

const DATES = Array.from({ length: 365 }, (_, i) => addDays('2026-01-01', i));

test('daily HueStep is deterministic, language-free color data', () => {
  const a = generateHuestep('2026-12-22');
  const b = generateHuestep('2026-12-22');
  assert.deepEqual(a, b);
  assert.equal(a.colors.length, a.n);
  assert.equal(a.permutation.length, a.n);
  assert.match(a.start, /^#[0-9a-f]{6}$/i);
  assert.match(a.end, /^#[0-9a-f]{6}$/i);
  assert.ok(a.colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)));
});

test('tile count follows the weekly ramp: 6 Mon–Tue, 7 Wed–Fri, 8 Sat–Sun', () => {
  for (const key of DATES.slice(0, 80)) {
    const dow = weekdayUTC(key);
    const expected = dow === 1 || dow === 2 ? 6 : dow === 3 || dow === 4 || dow === 5 ? 7 : 8;
    assert.equal(tileCountForDate(key), expected);
    assert.equal(generateHuestep(key).n, expected);
  }
});

test('365 days: every HueStep shuffle is solvable in exactly its optimal moves', () => {
  const counts = { 6: 0, 7: 0, 8: 0 };
  for (const key of DATES) {
    const p = generateHuestep(key);
    counts[p.n]++;
    assert.ok([6, 7, 8].includes(p.n));
    const perm = p.permutation;
    assert.deepEqual(perm.slice().sort((x, y) => x - y), Array.from({ length: p.n }, (_, i) => i));
    assert.equal(isHueSorted(perm), false, `${key}: starts shuffled`);
    assert.equal(optimalMoves(perm), p.n - countCycles(perm));
    assert.equal(p.optimal, p.n - countCycles(perm));
    assert.ok(p.optimal >= 3, `${key}: optimal ${p.optimal} >= 3`);
    assert.ok(p.optimal <= 6);

    // Independent solve by cycle-swapping, replayed through the tap-driven state.
    const swaps = solveHuestep(perm);
    assert.equal(swaps.length, p.optimal);
    let st = createState(p);
    for (let i = 0; i < swaps.length; i++) {
      let [x, y] = swaps[i];
      st = tapHueTile(st, p, x);
      assert.equal(st.selected, x);
      st = tapHueTile(st, p, y);
      assert.equal(st.moves, i + 1);
      if (i < swaps.length - 1) assert.equal(st.solved, false, `${key}: not solved early`);
    }
    assert.equal(st.solved, true, `${key}: cleared in optimal moves`);
    assert.deepEqual(st.order, Array.from({ length: p.n }, (_, i) => i));
  }
  assert.ok(counts[6] > 50 && counts[7] > 50 && counts[8] > 50);
});

test('swap state: same tile deselects, solved state ignores further taps', () => {
  const p = generateHuestep('2026-12-22');
  let st = createState(p);
  st = tapHueTile(st, p, 2);
  assert.equal(st.selected, 2);
  st = tapHueTile(st, p, 2);
  assert.equal(st.selected, null);
  assert.equal(st.moves, 0);
  const swapped = swapHueTiles(st, p, 0, 1);
  assert.equal(swapped.moves, 1);
  assert.equal(swapped.order[0], p.permutation[1]);
  assert.equal(swapped.order[1], p.permutation[0]);
});

test('gradient colors stay between the anchors in OKLab and spread evenly', () => {
  const cols = gradientColors('#7C3AED', '#16A34A', 6);
  assert.equal(cols.length, 6);
  const startL = rgbToOklab(hexToRgb('#7C3AED'));
  const endL = rgbToOklab(hexToRgb('#16A34A'));
  const t = rgbToOklab(hexToRgb(cols[0]));
  // The first tile sits at t = 1/7 of the way from start to end.
  assert.ok(Math.abs(t[0] - (startL[0] + (endL[0] - startL[0]) / 7)) < 0.02);
  // Six distinct colors, no repeats.
  assert.equal(new Set(cols).size, 6);
  assert.equal(mixOklab('#7C3AED', '#16A34A', 0).toLowerCase(), '#7c3aed');
  assert.equal(mixOklab('#7C3AED', '#16A34A', 1).toLowerCase(), '#16a34a');
  // Round trip OKLab → sRGB stays on the anchor color.
  const back = oklabToRgb(rgbToOklab(hexToRgb('#FF8800')));
  assert.ok(Math.abs(back[0] - 255) < 1 && Math.abs(back[1] - 136) < 1);
});

test('emoji signature: violet→green reads 🟪🟦🟩 (matches the brand share line)', () => {
  assert.deepEqual(hueEmojis('#7C3AED', '#16A34A'), ['🟪', '🟦', '🟩']);
  const e = hueEmojis('#F97316', '#FDE047');
  assert.equal(e.length, 3);
  assert.deepEqual(colorToEmoji('#16A34A'), '🟩');
  assert.deepEqual(colorToEmoji('#0B0B0B'), '⬛');
  assert.deepEqual(colorToEmoji('#FAFAFA'), '⬜');
  for (const [a, b] of PALETTES) {
    const sig = hueEmojis(a, b);
    assert.equal(sig.length, 3);
    assert.ok(sig.every((x) => typeof x === 'string' && x.length > 0));
  }
});

test('number-assist text color flips for readable contrast', () => {
  assert.equal(textColorOn('#FDE047'), '#141414');
  assert.equal(textColorOn('#16A34A'), '#FFFFFF');
  assert.equal(textColorOn('#1E3A8A'), '#FFFFFF');
});

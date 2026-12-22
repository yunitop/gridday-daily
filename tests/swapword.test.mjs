import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/logic/rng.js';
import { WORDS4, WORDS5, ALL_WORDS, WORD_CLUES } from '../js/logic/words.js';
import {
  generateSwapword, createState, tapTile, swapTiles, revealClue, minSwaps, solveSwaps,
  isSolvedTiles, wordLengthForDate, swapwordEmojis, meaningLine, rowOf,
} from '../js/logic/swapword.js';

const DATES = Array.from({ length: 365 }, (_, i) => addDays('2026-01-01', i));

test('word pool: 180+ clean words, correct lengths, unique, with clues', () => {
  assert.ok(ALL_WORDS.length >= 180, `pool has ${ALL_WORDS.length} words`);
  assert.ok(WORDS4.length >= 60);
  assert.ok(WORDS5.length >= 100);
  const seen = new Set();
  for (const [word, clue] of ALL_WORDS) {
    assert.match(word, /^[A-Z]+$/, `${word} is A–Z`);
    assert.ok(word.length === 4 || word.length === 5, `${word} is 4 or 5 letters`);
    assert.ok(!seen.has(word), `${word} appears once`);
    seen.add(word);
    assert.equal(typeof clue, 'string');
    assert.ok(clue.length >= 8, `${word} has a clue`);
    assert.equal(WORD_CLUES[word], clue);
  }
  for (const [word] of WORDS4) assert.equal(word.length, 4);
  for (const [word] of WORDS5) assert.equal(word.length, 5);
});

test('daily SwapWord is deterministic and both words share one length', () => {
  const a = generateSwapword('2026-12-22');
  const b = generateSwapword('2026-12-22');
  assert.deepEqual(a, b);
  assert.equal(a.words.length, 2);
  assert.equal(a.words[0].length, a.words[1].length);
  assert.equal(a.length, a.words[0].length);
  assert.notEqual(a.words[0], a.words[1]);
  assert.equal(a.target.length, a.length * 2);
  assert.deepEqual(a.target.join(''), a.words[0] + a.words[1]);
  assert.equal(a.clues[0], WORD_CLUES[a.words[0]]);
  assert.equal(a.clues[1], WORD_CLUES[a.words[1]]);
});

test('365 days: every SwapWord scramble is solvable and not already solved', () => {
  for (const key of DATES) {
    const p = generateSwapword(key);
    assert.equal(p.initial.length, p.length * 2);
    assert.deepEqual(p.initial.slice().sort(), p.target.slice().sort(), `${key}: same letters`);
    assert.equal(isSolvedTiles(p, p.initial), false, `${key}: scrambled`);
    const swaps = solveSwaps(p.initial, p.target);
    assert.ok(Array.isArray(swaps), `${key}: has a swap path`);
    assert.equal(swaps.length, p.optimal, `${key}: greedy path length equals optimal`);
    assert.ok(p.optimal >= 4, `${key}: optimal ${p.optimal} is a real puzzle`);
    assert.equal(minSwaps(p.initial, p.target), p.optimal);

    // Replay the swaps through the real game state — must clear on the final swap.
    let st = createState(p);
    for (let i = 0; i < swaps.length; i++) {
      const [a, b] = swaps[i];
      st = swapTiles(st, p, a, b);
      assert.equal(st.moves, i + 1);
      if (i < swaps.length - 1) assert.equal(st.solved, false, `${key}: not solved early`);
    }
    assert.equal(st.solved, true, `${key}: solved after optimal swaps`);
    assert.deepEqual(st.tiles, p.target);
  }
});

test('tap interaction: select, deselect, then swap tiles and count a move', () => {
  const p = generateSwapword('2026-12-22');
  let st = createState(p);
  st = tapTile(st, p, 0);
  assert.equal(st.selected, 0);
  assert.equal(st.moves, 0);
  st = tapTile(st, p, 0);
  assert.equal(st.selected, null);
  st = tapTile(st, p, 0);
  st = tapTile(st, p, 3);
  assert.equal(st.selected, null);
  assert.equal(st.moves, 1);
  assert.equal(st.tiles[0], p.initial[3]);
  assert.equal(st.tiles[3], p.initial[0]);
  assert.equal(tapTile(st, p, 1).selected, 1);
});

test('minSwaps matches the cycle formula when every tile is distinct', () => {
  const base = [0, 1, 2, 3, 4, 5];
  const perm = [2, 3, 0, 5, 4, 1]; // cycles: (0 2)(1 3 5)(4) → 1 + 2 = 3 swaps
  assert.equal(minSwaps(perm, base), 3);
  assert.deepEqual(minSwaps([2, 1, 0], [0, 1, 2]), 1);
  assert.equal(minSwaps([0, 1, 2], [0, 1, 2]), 0);
  assert.equal(minSwaps([0, 1, 2], [0, 1, 3]), Infinity);
  const swaps = solveSwaps(perm, base);
  assert.equal(swaps.length, 3);
  const s = perm.slice();
  for (const [i, j] of swaps) [s[i], s[j]] = [s[j], s[i]];
  assert.deepEqual(s, base);
});

test('minSwaps handles duplicate letters correctly', () => {
  // Two words sharing letters: greedy still reaches the target in the same count.
  const target = ['S', 'T', 'O', 'N', 'E', 'N', 'O', 'T', 'E', 'S'];
  const cur = ['N', 'O', 'T', 'E', 'S', 'S', 'T', 'O', 'N', 'E'];
  const swaps = solveSwaps(cur, target);
  assert.ok(swaps);
  const s = cur.slice();
  for (const [i, j] of swaps) [s[i], s[j]] = [s[j], s[i]];
  assert.deepEqual(s, target);
  assert.equal(swaps.length, minSwaps(cur, target));
  assert.ok(swaps.length <= cur.length);
});

test('clue reveal is per-word and sticky; meanings read "WORD — clue"', () => {
  const p = generateSwapword('2026-12-22');
  let st = createState(p);
  assert.deepEqual(st.revealed, [false, false]);
  st = revealClue(st, 0);
  assert.deepEqual(st.revealed, [true, false]);
  assert.deepEqual(revealClue(st, 0).revealed, [true, false]);
  st = revealClue(st, 1);
  assert.deepEqual(st.revealed, [true, true]);
  assert.equal(meaningLine(p.words[0]), `${p.words[0]} — ${p.clues[0]}`);
  assert.equal(rowOf(0, p.length), 0);
  assert.equal(rowOf(p.length, p.length), 1);
  assert.equal(rowOf(p.length * 2 - 1, p.length), 1);
});

test('word length alternates by day and the emoji line follows the example', () => {
  assert.equal(wordLengthForDate('2026-12-22'), 4);
  assert.equal(wordLengthForDate('2026-12-23'), 5);
  const p = generateSwapword('2026-12-22');
  const atOpt = swapwordEmojis({ swaps: p.optimal, timeSec: 40 }, p);
  assert.deepEqual(atOpt, ['🟩', '🟩', '🟩']);
  const oneOver = swapwordEmojis({ swaps: p.optimal + 2, timeSec: 40 }, p);
  assert.deepEqual(oneOver, ['🟨', '🟩', '🟩']);
  const slow = swapwordEmojis({ swaps: p.optimal, timeSec: 75 }, p);
  assert.deepEqual(slow, ['🟩', '🟨', '🟩']);
});

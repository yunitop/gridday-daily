import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, recordSolve } from '../js/logic/progress.js';
import { buildShareText, GAME_META, EMPTY_SQUARES } from '../js/logic/share.js';

const DAY = '2026-12-22';
const URL = 'https://gridday-daily.vercel.app';

function stateWith(results) {
  let st = emptyState();
  for (const [game, r] of Object.entries(results)) st = recordSolve(st, DAY, game, r).state;
  return st;
}

test('share text matches the GridDay example line for line', () => {
  const st = stateWith({
    sumlock: { timeSec: 42, moves: 4, hintUsed: false, emojis: ['🟩', '🟩', '🟩'] },
    swapword: { timeSec: 55, swaps: 5, optimal: 4, emojis: ['🟨', '🟩', '🟩'] },
    huestep: { timeSec: 20, moves: 3, optimal: 3, emojis: ['🟪', '🟦', '🟩'] },
  });
  const text = buildShareText(st, DAY, URL);
  assert.equal(
    text,
    [
      'GridDay #2026-12-22 👑',
      'SumLock 🟩🟩🟩 (42s)',
      'SwapWord 🟨🟩🟩 (5 swaps)',
      'HueStep 🟪🟦🟩 (3 moves)',
      URL,
    ].join('\n'),
  );
  assert.equal(text.split('\n').length, 5);
});

test('the crown appears only when all three puzzles are solved', () => {
  const partial = stateWith({
    sumlock: { timeSec: 42, emojis: ['🟩', '🟩', '🟩'] },
    swapword: { timeSec: 55, swaps: 5, emojis: ['🟨', '🟩', '🟩'] },
  });
  const text = buildShareText(partial, DAY, '');
  assert.equal(text.split('\n')[0], 'GridDay #2026-12-22');
  assert.ok(!text.includes('👑'));
  // Unsolved games still take a line with blank squares.
  assert.equal(text.split('\n')[3], 'HueStep ⬜⬜⬜');
  assert.equal(text.includes('\n\n'), false);
});

test('a day with nothing solved still produces a valid grid', () => {
  const text = buildShareText(emptyState(), DAY, URL);
  assert.equal(
    text,
    [
      'GridDay #2026-12-22',
      'SumLock ⬜⬜⬜',
      'SwapWord ⬜⬜⬜',
      'HueStep ⬜⬜⬜',
      URL,
    ].join('\n'),
  );
});

test('share metrics use stored results and safe fallbacks', () => {
  const st = stateWith({
    sumlock: { timeSec: 61, emojis: ['🟩', '🟩', '🟨'] },
    swapword: { timeSec: 31, moves: 6, emojis: ['🟨', '🟩', '🟩'] },
    huestep: { timeSec: 12, moves: 4, emojis: ['🟦', '🟦', '🟦'] },
  });
  const lines = buildShareText(st, DAY, '').split('\n');
  assert.equal(lines[1], 'SumLock 🟩🟩🟨 (61s)');
  assert.equal(lines[2], 'SwapWord 🟨🟩🟩 (6 swaps)'); // falls back to moves when swaps is missing
  assert.equal(lines[3], 'HueStep 🟦🟦🟦 (4 moves)');
  assert.equal(GAME_META.sumlock.name, 'SumLock');
  assert.deepEqual(EMPTY_SQUARES, ['⬜', '⬜', '⬜']);
});

test('results with missing emoji data fall back to blank squares', () => {
  const st = stateWith({ sumlock: { timeSec: 10 } });
  const lines = buildShareText(st, DAY, '').split('\n');
  assert.equal(lines[1], 'SumLock ⬜⬜⬜ (10s)');
  // A different day has no results.
  assert.equal(buildShareText(st, '2026-12-23', '').split('\n')[0], 'GridDay #2026-12-23');
});

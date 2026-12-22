// SwapWord — two everyday words have their tiles shuffled together.
// Tap-swap tiles to restore both words in as few swaps as possible.

import { makeRng, rngInt, dayNumber } from './rng.js';
import { WORDS4, WORDS5, WORD_CLUES } from './words.js';

export const GAME_ID = 'swapword';

export function wordLengthForDate(dateKey) {
  return dayNumber(dateKey) % 2 === 0 ? 5 : 4;
}

function sortedLetters(word) {
  return word.split('').sort().join('');
}

/**
 * Minimum number of arbitrary swaps to turn `current` into `target`
 * (both same multiset of letters): greedily fix each mismatched position.
 */
export function minSwaps(current, target) {
  const s = current.slice();
  let swaps = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === target[i]) continue;
    let j = i + 1;
    while (j < s.length && s[j] !== target[i]) j++;
    if (j === s.length) return Infinity;
    [s[i], s[j]] = [s[j], s[i]];
    swaps++;
  }
  return swaps;
}

/** Greedy swap sequence that restores `current` into `target`. */
export function solveSwaps(current, target) {
  const s = current.slice();
  const swaps = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === target[i]) continue;
    let j = i + 1;
    while (j < s.length && s[j] !== target[i]) j++;
    if (j === s.length) return null;
    [s[i], s[j]] = [s[j], s[i]];
    swaps.push([i, j]);
  }
  return swaps;
}

function shuffledLetters(rng, letters) {
  const out = letters.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sameArray(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function generateSwapword(dateKey) {
  const rng = makeRng(GAME_ID, dateKey);
  const L = wordLengthForDate(dateKey);
  const pool = L === 4 ? WORDS4 : WORDS5;

  const a = pool[rngInt(rng, pool.length)][0];
  let b = pool[rngInt(rng, pool.length)][0];
  let guard = 0;
  while ((b === a || sortedLetters(b) === sortedLetters(a)) && guard++ < 50) {
    b = pool[rngInt(rng, pool.length)][0];
  }

  const target = [...a.split(''), ...b.split('')];
  const minRequired = L === 4 ? 4 : 5;
  const maxRequired = L === 4 ? 6 : 8;

  let chosen = null;
  let fallback = null;
  for (let attempt = 0; attempt < 600; attempt++) {
    const tiles = shuffledLetters(rng, target);
    if (sameArray(tiles, target)) continue;
    const sw = minSwaps(tiles, target);
    if (!Number.isFinite(sw) || sw < 2) continue;
    if (!fallback) fallback = tiles;
    if (sw >= minRequired && sw <= maxRequired) {
      chosen = tiles;
      break;
    }
  }
  const initial = chosen || fallback || shuffledLetters(rng, target);

  return {
    game: GAME_ID,
    date: dateKey,
    length: L,
    words: [a, b],
    clues: [WORD_CLUES[a], WORD_CLUES[b]],
    target,
    initial,
    optimal: minSwaps(initial, target),
  };
}

export function createState(puzzle) {
  return {
    tiles: puzzle.initial.slice(),
    selected: null,
    moves: 0,
    revealed: [false, false],
    solved: false,
  };
}

export function isSolvedTiles(puzzle, tiles) {
  for (let i = 0; i < puzzle.target.length; i++) if (tiles[i] !== puzzle.target[i]) return false;
  return true;
}

export function rowOf(index, length) {
  return index < length ? 0 : 1;
}

/** Swap two tiles by index (counts one move). Returns a new state. */
export function swapTiles(state, puzzle, i, j) {
  if (state.solved || i === j) return state;
  const tiles = state.tiles.slice();
  [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  return {
    ...state,
    tiles,
    selected: null,
    moves: state.moves + 1,
    solved: isSolvedTiles(puzzle, tiles),
  };
}

/** Tap interaction: first tap selects, second tap swaps (same tile deselects). */
export function tapTile(state, puzzle, index) {
  if (state.solved) return state;
  if (state.selected === null) return { ...state, selected: index };
  if (state.selected === index) return { ...state, selected: null };
  return swapTiles(state, puzzle, state.selected, index);
}

export function revealClue(state, idx) {
  if (state.revealed[idx]) return state;
  const revealed = state.revealed.slice();
  revealed[idx] = true;
  return { ...state, revealed };
}

export function meaningLine(word) {
  return `${word} — ${WORD_CLUES[word] || ''}`;
}

/**
 * Share-grid squares for SwapWord:
 *   [ swaps at the optimum, finished within 60s, always solved ]
 */
export function swapwordEmojis(result, puzzle) {
  const optimal = puzzle ? puzzle.optimal : result.optimal ?? 5;
  const swaps = result.swaps ?? result.moves;
  return [
    swaps <= optimal ? '🟩' : '🟨',
    result.timeSec <= 60 ? '🟩' : '🟨',
    '🟩',
  ];
}

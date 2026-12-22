// SumLock — toggle number tiles so every row sum and column sum hits its target.
// Generator guarantees at least one solution for every UTC date (tries for a unique one).

import { makeRng, rngInt, rngRange, weekdayUTC, shuffle } from './rng.js';

export const GAME_ID = 'sumlock';

/** Mon–Thu are 3×3 boards; Fri–Sun step up to 4×4. */
export function boardSize(dateKey) {
  return [1, 2, 3, 4].includes(weekdayUTC(dateKey)) ? 3 : 4;
}

function emptyMatrix(n, fill) {
  return Array.from({ length: n }, () => new Array(n).fill(fill));
}

function pickSolution(rng, n) {
  const sol = emptyMatrix(n, false);
  // One guaranteed cell per row and column (a permutation), then extra cells.
  const cols = shuffle(rng, Array.from({ length: n }, (_, i) => i));
  for (let r = 0; r < n; r++) sol[r][cols[r]] = true;
  const k = n === 3 ? rngRange(rng, 4, 5) : rngRange(rng, 6, 8);
  const rest = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!sol[r][c]) rest.push([r, c]);
  const picked = shuffle(rng, rest);
  for (let i = 0; i < k - n && i < picked.length; i++) {
    const [r, c] = picked[i];
    sol[r][c] = true;
  }
  return sol;
}

function targetsFromSolution(values, solution) {
  const n = values.length;
  const targetRows = new Array(n).fill(0);
  const targetCols = new Array(n).fill(0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (solution[r][c]) {
        targetRows[r] += values[r][c];
        targetCols[c] += values[r][c];
      }
    }
  }
  return { targetRows, targetCols };
}

export function generateSumlock(dateKey) {
  const rng = makeRng(GAME_ID, dateKey);
  const n = boardSize(dateKey);
  let fallback = null;

  for (let attempt = 0; attempt < 240; attempt++) {
    const values = emptyMatrix(n, 0).map((row) => row.map(() => rngInt(rng, 9) + 1));
    const solution = pickSolution(rng, n);
    const { targetRows, targetCols } = targetsFromSolution(values, solution);
    const candidate = { game: GAME_ID, date: dateKey, n, values, targetRows, targetCols, solution };
    const solutions = solveSumlock(candidate, 2);
    if (solutions.length === 0) continue; // should never happen; guards generator bugs
    if (solutions.length === 1) {
      return { ...candidate, solutionCount: 1 };
    }
    if (!fallback) fallback = { ...candidate, solutionCount: 2 };
  }
  if (!fallback) throw new Error(`SumLock generator failed for ${dateKey}`);
  return fallback;
}

/**
 * Find solutions matching every row and column target.
 * Row-by-row mask search with column pruning; returns up to `cap` solution masks.
 */
export function solveSumlock(puzzle, cap = 2) {
  const { n, values, targetRows, targetCols } = puzzle;
  const rowOptions = [];
  for (let r = 0; r < n; r++) {
    const opts = [];
    for (let mask = 0; mask < 1 << n; mask++) {
      let sum = 0;
      const cols = new Array(n).fill(0);
      for (let c = 0; c < n; c++) {
        if (mask & (1 << c)) {
          sum += values[r][c];
          cols[c] = values[r][c];
        }
      }
      if (sum === targetRows[r]) opts.push({ mask, cols });
    }
    rowOptions.push(opts);
  }

  // suffixSum[r][c] = largest sum rows r..n-1 can still contribute to column c.
  const suffixSum = Array.from({ length: n + 1 }, () => new Array(n).fill(0));
  for (let r = n - 1; r >= 0; r--) {
    for (let c = 0; c < n; c++) suffixSum[r][c] = suffixSum[r + 1][c] + values[r][c];
  }

  const solutions = [];
  const colSums = new Array(n).fill(0);
  const chosen = new Array(n).fill(0);

  function dfs(r) {
    if (solutions.length >= cap) return;
    if (r === n) {
      for (let c = 0; c < n; c++) if (colSums[c] !== targetCols[c]) return;
      solutions.push(chosen.slice());
      return;
    }
    for (const opt of rowOptions[r]) {
      let ok = true;
      for (let c = 0; c < n; c++) {
        const v = colSums[c] + opt.cols[c];
        if (v > targetCols[c] || v + suffixSum[r + 1][c] < targetCols[c]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (let c = 0; c < n; c++) colSums[c] += opt.cols[c];
      chosen[r] = opt.mask;
      dfs(r + 1);
      for (let c = 0; c < n; c++) colSums[c] -= opt.cols[c];
      if (solutions.length >= cap) return;
    }
  }

  dfs(0);
  return solutions;
}

export function masksToGrid(masks, n) {
  return masks.map((mask) => Array.from({ length: n }, (_, c) => Boolean(mask & (1 << c))));
}

export function createState(puzzle) {
  return { selected: emptyMatrix(puzzle.n, false), moves: 0, hintUsed: false, solved: false };
}

export function sumsOf(puzzle, selected) {
  const n = puzzle.n;
  const rows = new Array(n).fill(0);
  const cols = new Array(n).fill(0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (selected[r][c]) {
        rows[r] += puzzle.values[r][c];
        cols[c] += puzzle.values[r][c];
      }
    }
  }
  return { rows, cols };
}

export function isSolved(puzzle, selected) {
  const { rows, cols } = sumsOf(puzzle, selected);
  const n = puzzle.n;
  for (let i = 0; i < n; i++) {
    if (rows[i] !== puzzle.targetRows[i]) return false;
    if (cols[i] !== puzzle.targetCols[i]) return false;
  }
  return true;
}

/** Toggle one tile. Ignored once solved. Returns a new state. */
export function toggleTile(state, puzzle, r, c) {
  if (state.solved) return state;
  const selected = state.selected.map((row) => row.slice());
  selected[r][c] = !selected[r][c];
  return {
    ...state,
    selected,
    moves: state.moves + 1,
    solved: isSolved(puzzle, selected),
  };
}

/** Set a tile explicitly (used by solver replay / tests). */
export function setTile(state, puzzle, r, c, on) {
  if (state.solved) return state;
  const selected = state.selected.map((row) => row.slice());
  selected[r][c] = Boolean(on);
  return {
    ...state,
    selected,
    moves: state.moves + 1,
    solved: isSolved(puzzle, selected),
  };
}

/**
 * Free hint: flip the first tile that differs from the puzzle's solution.
 * Does not count as a player move; the hint flag is kept for the result panel.
 */
export function applyHint(state, puzzle) {
  if (state.solved || state.hintUsed) return state;
  const n = puzzle.n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (state.selected[r][c] !== puzzle.solution[r][c]) {
        const selected = state.selected.map((row) => row.slice());
        selected[r][c] = puzzle.solution[r][c];
        return { ...state, selected, hintUsed: true, solved: isSolved(puzzle, selected), hintAt: [r, c] };
      }
    }
  }
  return { ...state, hintUsed: true };
}

export function solutionGrid(puzzle) {
  const found = solveSumlock(puzzle, 1);
  return found.length ? masksToGrid(found[0], puzzle.n) : puzzle.solution.map((row) => row.slice());
}

export function parMoves(puzzle) {
  return puzzle.solution.flat().filter(Boolean).length;
}

export function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Share-grid squares for SumLock:
 *   [ no hint used, near-par moves, finished within 120s ]
 */
export function sumlockEmojis(result, puzzle) {
  const par = puzzle ? parMoves(puzzle) : result.par ?? 6;
  return [
    result.hintUsed ? '⬜' : '🟩',
    result.moves <= par * 2 ? '🟩' : '🟨',
    result.timeSec <= 120 ? '🟩' : '🟨',
  ];
}

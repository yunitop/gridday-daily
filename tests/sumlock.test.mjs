import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekdayUTC } from '../js/logic/rng.js';
import {
  generateSumlock, solveSumlock, masksToGrid, boardSize, createState, toggleTile, setTile,
  applyHint, sumsOf, isSolved, solutionGrid, parMoves, sumlockEmojis, formatClock,
} from '../js/logic/sumlock.js';

const DATES = Array.from({ length: 365 }, (_, i) => addDays('2026-01-01', i));

test('daily SumLock is deterministic for the same date', () => {
  const a = generateSumlock('2026-12-22');
  const b = generateSumlock('2026-12-22');
  assert.deepEqual(a, b);
  const c = generateSumlock('2026-12-23');
  assert.notDeepEqual({ v: a.values, t: a.targetRows }, { v: c.values, t: c.targetRows });
});

test('board size follows the weekday (Mon–Thu 3×3, Fri–Sun 4×4)', () => {
  for (const key of DATES.slice(0, 60)) {
    const expected = [1, 2, 3, 4].includes(weekdayUTC(key)) ? 3 : 4;
    assert.equal(boardSize(key), expected);
    const p = generateSumlock(key);
    assert.equal(p.n, expected);
    assert.equal(p.values.length, p.n);
    assert.ok(p.values.every((row) => row.length === p.n));
  }
});

test('365 days: every SumLock board has a valid solution that matches all targets', () => {
  let count3 = 0;
  let count4 = 0;
  for (const key of DATES) {
    const p = generateSumlock(key);
    if (p.n === 3) count3++;
    else count4++;
    // Hidden solution exists and produces the targets.
    const sol = p.solution;
    const { rows, cols } = sumsOf(p, sol);
    assert.deepEqual(rows, p.targetRows, `${key}: hidden solution row sums`);
    assert.deepEqual(cols, p.targetCols, `${key}: hidden solution column sums`);
    // Targets are all positive.
    assert.ok(p.targetRows.every((v) => v > 0), `${key}: positive row targets`);
    assert.ok(p.targetCols.every((v) => v > 0), `${key}: positive column targets`);
    // Values are 1..9.
    assert.ok(p.values.flat().every((v) => Number.isInteger(v) && v >= 1 && v <= 9));
    // Independently solved by the search, then replayed with real toggles.
    const found = solveSumlock(p, 1);
    assert.equal(found.length, 1, `${key}: solver finds a solution`);
    const grid = masksToGrid(found[0], p.n);
    let state = createState(p);
    assert.equal(state.solved, false);
    for (let r = 0; r < p.n; r++) {
      for (let c = 0; c < p.n; c++) {
        if (grid[r][c]) state = toggleTile(state, p, r, c);
      }
    }
    assert.equal(state.solved, true, `${key}: replaying the solution wins`);
    assert.equal(state.moves, grid.flat().filter(Boolean).length);
    assert.ok(state.moves >= p.n, `${key}: at least one solved tile per row`);
    // 365-day generator prefers unique solutions.
    assert.equal(p.solutionCount, 1, `${key}: unique solution`);
  }
  assert.ok(count3 > 150 && count4 > 100, `mix of 3×3 (${count3}) and 4×4 (${count4})`);
});

test('toggling flips a tile, counts a move, and ignores input after solving', () => {
  const p = generateSumlock('2026-12-22');
  let st = createState(p);
  st = toggleTile(st, p, 0, 0);
  assert.equal(st.selected[0][0], true);
  assert.equal(st.moves, 1);
  st = toggleTile(st, p, 0, 0);
  assert.equal(st.selected[0][0], false);
  assert.equal(st.moves, 2);

  const grid = solutionGrid(p);
  let solved = createState(p);
  for (let r = 0; r < p.n; r++) for (let c = 0; c < p.n; c++) if (grid[r][c]) solved = toggleTile(solved, p, r, c);
  assert.equal(solved.solved, true);
  const after = toggleTile(solved, p, 0, 0);
  assert.equal(after, solved);
  assert.equal(after.moves, solved.moves);
});

test('wrong configurations do not count as solved', () => {
  const p = generateSumlock('2026-12-22');
  const st = createState(p);
  assert.equal(isSolved(p, st.selected), false);
  // Selecting the entire board only matches if the solution is the full board (never generated).
  const all = st.selected.map((row) => row.map(() => true));
  assert.equal(isSolved(p, all), p.solution.flat().every(Boolean));
});

test('the free hint fixes one mismatched tile and can only be used once', () => {
  const p = generateSumlock('2026-12-22');
  let st = createState(p);
  assert.equal(st.hintUsed, false);
  const grid = solutionGrid(p);
  // Make one deliberate mistake on a cell that should be ON.
  let target = null;
  for (let r = 0; r < p.n && !target; r++) for (let c = 0; c < p.n && !target; c++) if (grid[r][c]) target = [r, c];
  const hinted = applyHint(st, p);
  assert.equal(hinted.hintUsed, true);
  assert.equal(hinted.moves, 0, 'hint is free — it is not a move');
  assert.deepEqual([hinted.selected[0][0]], [grid[0][0]]);
  assert.equal(applyHint(hinted, p), hinted, 'second hint is refused');

  // A hint on a nearly solved board can finish it.
  let near = createState(p);
  const cells = [];
  for (let r = 0; r < p.n; r++) for (let c = 0; c < p.n; c++) if (grid[r][c]) cells.push([r, c]);
  for (const [r, c] of cells.slice(0, -1)) near = toggleTile(near, p, r, c);
  assert.equal(near.solved, false);
  const done = applyHint(near, p);
  assert.equal(done.solved, true);
});

test('par moves equals the number of tiles in the solution', () => {
  for (const key of ['2026-12-22', '2026-12-25', '2026-12-27']) {
    const p = generateSumlock(key);
    assert.equal(parMoves(p), p.solution.flat().filter(Boolean).length);
    assert.ok(parMoves(p) >= p.n && parMoves(p) <= (p.n === 3 ? 5 : 8));
  }
});

test('SumLock share squares reflect hint, par moves and time', () => {
  const p = generateSumlock('2026-12-22');
  const par = parMoves(p);
  assert.deepEqual(sumlockEmojis({ hintUsed: false, moves: par, timeSec: 42 }, p), ['🟩', '🟩', '🟩']);
  assert.deepEqual(sumlockEmojis({ hintUsed: true, moves: par, timeSec: 42 }, p), ['⬜', '🟩', '🟩']);
  assert.deepEqual(sumlockEmojis({ hintUsed: false, moves: par * 2 + 1, timeSec: 200 }, p), ['🟩', '🟨', '🟨']);
  assert.equal(formatClock(42), '00:42');
  assert.equal(formatClock(125), '02:05');
});

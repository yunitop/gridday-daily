// SumLock page controller — toggle tiles to match every row & column target.

import { t, on, toast, formatDuration } from '../core.js';
import {
  setupGamePage, createTimer, markStarted, commitSolve, savedResult,
  commitArchiveSolve, savedArchiveResult,
  showResult, showAlready, randomPracticeDate, formatTimer,
} from '../puzzle-page.js';
import {
  generateSumlock, createState, toggleTile, applyHint, sumsOf, solutionGrid, parMoves, sumlockEmojis,
} from '../logic/sumlock.js';

const { gameId, practice, archive, dateKey: todayDateKey, locked } = setupGamePage('sumlock');

const boardEl = document.querySelector('[data-board]');
const panel = document.querySelector('[data-result]');
const timerEl = document.querySelector('[data-timer]');
const movesEl = document.querySelector('[data-moves]');
const hintBtn = document.querySelector('[data-hint]');
const sizeEl = document.querySelector('[data-size-label]');

const timer = createTimer(timerEl);

let current = null; // { dateKey, puzzle, state, finished, preview: bool, lastResult }

function renderBoard() {
  const { puzzle, state, preview } = current;
  const n = puzzle.n;
  const { rows, cols } = sumsOf(puzzle, state.selected);

  boardEl.innerHTML = '';
  boardEl.hidden = false;
  boardEl.setAttribute('aria-label', t('sumlock_board_aria'));

  const grid = document.createElement('div');
  grid.className = 'sumlock-grid';
  grid.style.setProperty('--n', String(n));
  grid.dataset.n = String(n);

  const corner = document.createElement('div');
  corner.className = 'sumlock-corner';
  corner.setAttribute('aria-hidden', 'true');
  corner.textContent = 'Σ';
  grid.appendChild(corner);

  const colTargets = [];
  for (let c = 0; c < n; c++) {
    const cell = document.createElement('div');
    cell.className = 'sumlock-target sumlock-target--col';
    cell.dataset.colTarget = String(c);
    cell.setAttribute('role', 'group');
    cell.innerHTML = `<span class="target-value">${puzzle.targetCols[c]}</span><span class="target-cur">${cols[c]}</span>`;
    colTargets.push(cell);
    grid.appendChild(cell);
  }

  const rowTargets = [];
  const tiles = [];
  for (let r = 0; r < n; r++) {
    const rowCell = document.createElement('div');
    rowCell.className = 'sumlock-target sumlock-target--row';
    rowCell.dataset.rowTarget = String(r);
    rowCell.innerHTML = `<span class="target-value">${puzzle.targetRows[r]}</span><span class="target-cur">${rows[r]}</span>`;
    rowTargets.push(rowCell);
    grid.appendChild(rowCell);

    const rowTiles = [];
    for (let c = 0; c < n; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile sumlock-tile';
      btn.dataset.r = String(r);
      btn.dataset.c = String(c);
      btn.dataset.value = String(puzzle.values[r][c]);
      btn.innerHTML = `<span class="tile-value">${puzzle.values[r][c]}</span>`;
      if (preview) {
        btn.disabled = true;
        btn.classList.add('is-locked');
      } else {
        btn.addEventListener('click', () => onTile(r, c));
      }
      rowTiles.push(btn);
      grid.appendChild(btn);
    }
    tiles.push(rowTiles);
  }

  boardEl.appendChild(grid);

  current.el = { grid, colTargets, rowTargets, tiles };
  updateBoard();
}

function updateBoard() {
  const { puzzle, state, preview } = current;
  const n = puzzle.n;
  const { rows, cols } = sumsOf(puzzle, state.selected);
  const { colTargets, rowTargets, tiles } = current.el || {};
  if (!tiles) return;

  for (let r = 0; r < n; r++) {
    const rowOk = rows[r] === puzzle.targetRows[r];
    const rowOver = rows[r] > puzzle.targetRows[r];
    const rt = rowTargets[r];
    rt.classList.toggle('is-ok', rowOk);
    rt.classList.toggle('is-over', !rowOk && rowOver);
    rt.querySelector('.target-cur').textContent = String(rows[r]);
    rt.setAttribute('aria-label', t('sumlock_row_aria', { i: r + 1, t: puzzle.targetRows[r], c: rows[r] }));

    for (let c = 0; c < n; c++) {
      const btn = tiles[r][c];
      const on = Boolean(state.selected[r][c]);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', t('sumlock_tile_aria', { r: r + 1, c: c + 1, v: puzzle.values[r][c] }));
      btn.disabled = preview || state.solved;
      if (state.hintAt && state.hintAt[0] === r && state.hintAt[1] === c) btn.classList.add('is-hinted');
    }
  }
  for (let c = 0; c < n; c++) {
    const colOk = cols[c] === puzzle.targetCols[c];
    const colOver = cols[c] > puzzle.targetCols[c];
    const ct = colTargets[c];
    ct.classList.toggle('is-ok', colOk);
    ct.classList.toggle('is-over', !colOk && colOver);
    ct.querySelector('.target-cur').textContent = String(cols[c]);
    ct.setAttribute('aria-label', t('sumlock_col_aria', { i: c + 1, t: puzzle.targetCols[c], c: cols[c] }));
  }

  if (movesEl) movesEl.textContent = String(state.moves);
  if (sizeEl) sizeEl.textContent = t(n === 3 ? 'sumlock_size_3' : 'sumlock_size_4');
  if (hintBtn) {
    hintBtn.textContent = state.hintUsed ? t('hint_used') : t('hint_button');
    hintBtn.disabled = state.hintUsed || state.solved || preview;
  }
}

function onTile(r, c) {
  if (!current || current.finished || current.preview) return;
  timer.start();
  if (!current.startedMarked) {
    current.startedMarked = true;
    if (!practice && !archive) markStarted(gameId, current.dateKey);
  }
  current.state = toggleTile(current.state, current.puzzle, r, c);
  updateBoard();
  if (current.state.solved) finish(false);
}

function onHint() {
  if (!current || current.finished || current.preview || current.state.hintUsed) return;
  timer.start();
  if (!current.startedMarked) {
    current.startedMarked = true;
    if (!practice && !archive) markStarted(gameId, current.dateKey);
  }
  current.state = applyHint(current.state, current.puzzle);
  toast(t('sumlock_hint_toast'));
  updateBoard();
  if (current.state.solved) finish(false);
}

function finish(fromPreview) {
  const { puzzle, state } = current;
  const timeSec = fromPreview ? 0 : timer.stop();
  const emojis = sumlockEmojis({ hintUsed: state.hintUsed, moves: state.moves, timeSec }, puzzle);
  const par = parMoves(puzzle);
  let out = null;
  let result = { timeSec, moves: state.moves, hintUsed: state.hintUsed, emojis, par };

  if (current.preview) {
    result = current.saved;
    out = null;
  } else if (archive) {
    out = commitArchiveSolve(gameId, current.dateKey, result);
  } else if (!practice) {
    out = commitSolve(gameId, current.dateKey, result);
  }
  current.finished = true;
  current.lastResult = { result, out };
  updateBoard();
  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  if (current.preview && !archive) {
    showAlready(panel, {
      gameId,
      result,
      onPractice: () => { window.location.href = '/sumlock?practice=1'; },
    });
  } else {
    showResult(panel, {
      gameId,
      practice,
      archive,
      dateKey: current.dateKey,
      result,
      sub: t('sumlock_solved_sub'),
      stats: [
        [t('time_label'), formatDuration(result.timeSec)],
        [t('moves_label'), String(result.moves)],
        [t('optimal_label'), String(par)],
        [t('hint_label'), result.hintUsed ? t('hint_yes') : t('hint_none')],
      ],
      crown: archive ? null : out,
    });
  }
}

function loadDaily() {
  const saved = savedResult(gameId, todayDateKey);
  const puzzle = generateSumlock(todayDateKey);
  if (saved) {
    const grid = solutionGrid(puzzle);
    current = { dateKey: todayDateKey, puzzle, state: { selected: grid, moves: saved.moves, hintUsed: saved.hintUsed, solved: true }, finished: true, preview: true, saved };
    if (movesEl) movesEl.textContent = String(saved.moves);
    if (timerEl) timerEl.textContent = formatTimer(saved.timeSec);
    renderBoard();
    finish(true);
    return;
  }
  current = { dateKey: todayDateKey, puzzle, state: createState(puzzle) };
  renderBoard();
}

function loadArchive() {
  const saved = savedArchiveResult(gameId, todayDateKey);
  const puzzle = generateSumlock(todayDateKey);
  maybeShowArchiveSaved(saved, puzzle);
}

function maybeShowArchiveSaved(saved, puzzle) {
  if (!saved) {
    panel.hidden = true;
    panel.innerHTML = '';
    timer.reset();
    current = { dateKey: todayDateKey, puzzle, state: createState(puzzle) };
    if (movesEl) movesEl.textContent = '0';
    if (timerEl) timerEl.textContent = '00:00';
    renderBoard();
    return;
  }
  const grid = solutionGrid(puzzle);
  current = { dateKey: todayDateKey, puzzle, state: { selected: grid, moves: saved.moves, hintUsed: saved.hintUsed, solved: true }, finished: true, preview: true, saved };
  if (movesEl) movesEl.textContent = String(saved.moves);
  if (timerEl) timerEl.textContent = formatTimer(saved.timeSec);
  renderBoard();
  finish(true);
}

function loadPractice() {
  const practiceKey = randomPracticeDate();
  const puzzle = generateSumlock(practiceKey);
  panel.hidden = true;
  panel.innerHTML = '';
  timer.reset();
  current = { dateKey: practiceKey, puzzle, state: createState(puzzle), practice: true };
  if (movesEl) movesEl.textContent = '0';
  if (timerEl) timerEl.textContent = '00:00';
  renderBoard();
}

if (hintBtn) hintBtn.addEventListener('click', onHint);
document.querySelectorAll('[data-new-practice]').forEach((b) => {
  b.addEventListener('click', (e) => {
    e.preventDefault();
    loadPractice();
  });
});

if (locked) {
  // setupGamePage() already shows the archive lock panel with the unlock buttons.
} else if (practice) loadPractice();
else if (archive) loadArchive();
else loadDaily();

on('gridday:lang', () => {
  if (!current) return;
  updateBoard();
  if (current.finished && current.lastResult) {
    // Re-render the result panel text in the new language.
    const { result, out } = current.lastResult;
    if (current.preview && !archive) {
      showAlready(panel, { gameId, result, onPractice: () => { window.location.href = '/sumlock?practice=1'; } });
    } else {
      showResult(panel, {
        gameId,
        practice,
        archive,
        dateKey: current.dateKey,
        result,
        sub: t('sumlock_solved_sub'),
        stats: [
          [t('time_label'), formatDuration(result.timeSec)],
          [t('moves_label'), String(result.moves)],
          [t('optimal_label'), String(parMoves(current.puzzle))],
          [t('hint_label'), result.hintUsed ? t('hint_yes') : t('hint_none')],
        ],
        crown: archive ? null : out,
      });
    }
  }
});

// QA / E2E hook (no secrets — today's board is public in the bundle anyway).
window.__griddaySumlock = {
  get current() { return current; },
  solve() {
    if (!current) return;
    // click the tiles of the solver's solution through the real handlers
    const grid = solutionGrid(current.puzzle);
    const n = current.puzzle.n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (grid[r][c] && !current.state.selected[r][c]) onTile(r, c);
      }
    }
  },
};

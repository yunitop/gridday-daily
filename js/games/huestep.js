// HueStep page controller — tap-swap color tiles into a smooth gradient.

import { t, on, toast, formatDuration } from '../core.js';
import {
  setupGamePage, createTimer, markStarted, commitSolve, savedResult,
  commitArchiveSolve, savedArchiveResult,
  showResult, showAlready, randomPracticeDate, formatTimer,
} from '../puzzle-page.js';
import {
  generateHuestep, createState, tapHueTile, hueEmojis, textColorOn,
} from '../logic/huestep.js';

const { gameId, practice, archive, dateKey: todayDateKey, locked } = setupGamePage('huestep');

const boardEl = document.querySelector('[data-board]');
const panel = document.querySelector('[data-result]');
const timerEl = document.querySelector('[data-timer]');
const movesEl = document.querySelector('[data-moves]');
const sizeEl = document.querySelector('[data-size-label]');
const assistBtn = document.querySelector('[data-assist]');

const timer = createTimer(timerEl);
let current = null;
let assist = false;

function renderBoard() {
  const { puzzle, state, preview } = current;
  boardEl.innerHTML = '';
  boardEl.hidden = false;

  const wrap = document.createElement('div');
  wrap.className = 'hue-wrap';
  wrap.dataset.n = String(puzzle.n);
  if (state.solved) wrap.classList.add('is-complete');

  // Anchors
  const anchors = document.createElement('div');
  anchors.className = 'hue-anchors';
  const mkAnchor = (hex, labelKey, ariaKey, side) => {
    const a = document.createElement('div');
    a.className = `hue-anchor hue-anchor--${side}`;
    const sw = document.createElement('span');
    sw.className = 'hue-anchor-swatch';
    sw.style.background = hex;
    sw.setAttribute('aria-label', t(ariaKey, { hex }));
    const lb = document.createElement('span');
    lb.className = 'hue-anchor-label';
    lb.textContent = t(labelKey);
    a.append(sw, lb);
    return a;
  };
  anchors.append(
    mkAnchor(puzzle.start, 'huestep_start', 'huestep_anchor_start_aria', 'start'),
    mkAnchor(puzzle.end, 'huestep_end', 'huestep_anchor_end_aria', 'end'),
  );
  wrap.appendChild(anchors);

  // Tiles
  const row = document.createElement('div');
  row.className = 'hue-row';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', t('huestep_tiles_aria'));
  const tileEls = [];
  for (let pos = 0; pos < puzzle.n; pos++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile hue-tile';
    btn.dataset.pos = String(pos);
    if (preview) {
      btn.disabled = true;
      btn.classList.add('is-locked');
    } else {
      btn.addEventListener('click', () => onTile(pos));
    }
    tileEls.push(btn);
    row.appendChild(btn);
  }
  wrap.appendChild(row);
  boardEl.appendChild(wrap);

  current.el = { wrap, row, tileEls };
  updateBoard();
}

function updateBoard() {
  const { puzzle, state } = current;
  const { wrap, tileEls } = current.el || {};
  if (!tileEls) return;

  wrap.classList.toggle('is-complete', Boolean(state.solved));
  for (let pos = 0; pos < puzzle.n; pos++) {
    const id = state.order[pos];
    const color = puzzle.colors[id];
    const btn = tileEls[pos];
    btn.style.background = color;
    btn.dataset.id = String(id);
    btn.dataset.pos = String(pos);
    btn.classList.toggle('is-selected', state.selected === pos);
    btn.setAttribute('aria-pressed', state.selected === pos ? 'true' : 'false');
    btn.setAttribute('aria-label', t('huestep_tile_aria', { p: pos + 1 }));
    btn.disabled = current.preview || state.solved;

    let num = btn.querySelector('.hue-num');
    if (assist && !state.solved) {
      if (!num) {
        num = document.createElement('span');
        num.className = 'hue-num';
        num.setAttribute('aria-hidden', 'true');
        btn.appendChild(num);
      }
      num.textContent = String(id + 1);
      num.style.color = textColorOn(color);
    } else if (num) {
      num.remove();
    }
  }
  if (movesEl) movesEl.textContent = String(state.moves);
  if (sizeEl) sizeEl.textContent = `${puzzle.n} · ${puzzle.paletteName}`;
  if (assistBtn) assistBtn.setAttribute('aria-checked', assist ? 'true' : 'false');
}

function onTile(pos) {
  if (!current || current.finished || current.preview) return;
  timer.start();
  if (!current.startedMarked) {
    current.startedMarked = true;
    if (!practice && !archive) markStarted(gameId, current.dateKey);
  }
  current.state = tapHueTile(current.state, current.puzzle, pos);
  updateBoard();
  if (current.state.solved) finish(false);
}

function onAssist() {
  if (!current) return;
  assist = !assist;
  toast(t(assist ? 'huestep_assist_toast_on' : 'huestep_assist_toast_off'));
  updateBoard();
}

function finish(fromPreview) {
  const { puzzle, state } = current;
  const timeSec = fromPreview ? 0 : timer.stop();
  let result = {
    timeSec,
    moves: state.moves,
    optimal: puzzle.optimal,
    emojis: hueEmojis(puzzle.start, puzzle.end),
  };
  let out = null;
  if (current.preview) {
    result = current.saved;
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
    showAlready(panel, { gameId, result, onPractice: () => { window.location.href = '/huestep?practice=1'; } });
  } else {
    showResult(panel, {
      gameId,
      practice,
      archive,
      dateKey: current.dateKey,
      result,
      sub: t('huestep_solved_sub'),
      stats: [
        [t('time_label'), formatDuration(result.timeSec)],
        [t('moves_label'), String(result.moves)],
        [t('optimal_label'), String(puzzle.optimal)],
      ],
      crown: archive ? null : out,
      onNewPractice: practice ? () => loadPractice() : undefined,
    });
  }
}

function loadDaily() {
  const saved = savedResult(gameId, todayDateKey);
  const puzzle = generateHuestep(todayDateKey);
  if (saved) {
    current = {
      dateKey: todayDateKey, puzzle,
      state: { order: Array.from({ length: puzzle.n }, (_, i) => i), selected: null, moves: saved.moves, solved: true },
      finished: true, preview: true, saved,
    };
    if (movesEl) movesEl.textContent = String(saved.moves);
    if (timerEl) timerEl.textContent = formatTimer(saved.timeSec);
    renderBoard();
    finish(true);
    return;
  }
  current = { dateKey: todayDateKey, puzzle, state: createState(puzzle) };
  renderBoard();
}

function loadPractice() {
  const practiceKey = randomPracticeDate();
  const puzzle = generateHuestep(practiceKey);
  panel.hidden = true;
  panel.innerHTML = '';
  timer.reset();
  current = { dateKey: practiceKey, puzzle, state: createState(puzzle), practice: true };
  if (movesEl) movesEl.textContent = '0';
  if (timerEl) timerEl.textContent = '00:00';
  renderBoard();
}

function loadArchive() {
  const saved = savedArchiveResult(gameId, todayDateKey);
  const puzzle = generateHuestep(todayDateKey);
  if (saved) {
    current = {
      dateKey: todayDateKey, puzzle,
      state: { order: Array.from({ length: puzzle.n }, (_, i) => i), selected: null, moves: saved.moves, solved: true },
      finished: true, preview: true, saved,
    };
    if (movesEl) movesEl.textContent = String(saved.moves);
    if (timerEl) timerEl.textContent = formatTimer(saved.timeSec);
    renderBoard();
    finish(true);
    return;
  }
  panel.hidden = true;
  panel.innerHTML = '';
  timer.reset();
  current = { dateKey: todayDateKey, puzzle, state: createState(puzzle) };
  if (movesEl) movesEl.textContent = '0';
  if (timerEl) timerEl.textContent = '00:00';
  renderBoard();
}

if (assistBtn) assistBtn.addEventListener('click', onAssist);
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
  renderBoard();
  if (current.finished && current.lastResult) finish(current.preview);
});

window.__griddayHuestep = {
  get current() { return current; },
  solve() {
    if (!current) return;
    // Tap-swap positions into sorted order through the real handlers.
    const n = current.puzzle.n;
    for (let i = 0; i < n; i++) {
      while (current.state.order[i] !== i && !current.finished) {
        const j = current.state.order[i];
        onTile(i);
        onTile(j);
      }
    }
  },
};

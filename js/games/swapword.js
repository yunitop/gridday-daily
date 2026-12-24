// SwapWord page controller — tap two letter tiles to swap until both words are restored.

import { t, on, formatDuration } from '../core.js';
import {
  setupGamePage, createTimer, markStarted, commitSolve, savedResult,
  commitArchiveSolve, savedArchiveResult,
  showResult, showAlready, randomPracticeDate, formatTimer,
} from '../puzzle-page.js';
import {
  generateSwapword, createState, tapTile, revealClue, swapwordEmojis, meaningLine,
} from '../logic/swapword.js';

const { gameId, practice, archive, dateKey: todayDateKey, locked } = setupGamePage('swapword');

const boardEl = document.querySelector('[data-board]');
const panel = document.querySelector('[data-result]');
const timerEl = document.querySelector('[data-timer]');
const movesEl = document.querySelector('[data-moves]');
const sizeEl = document.querySelector('[data-size-label]');

const timer = createTimer(timerEl);
let current = null;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderBoard() {
  const { puzzle, state, preview } = current;
  const L = puzzle.length;
  boardEl.innerHTML = '';
  boardEl.hidden = false;

  const wrap = document.createElement('div');
  wrap.className = 'sw-wrap';
  wrap.dataset.length = String(L);

  const tileEls = [];
  const clueEls = [];

  for (let w = 0; w < 2; w++) {
    const row = document.createElement('div');
    row.className = 'sw-word';
    row.dataset.word = String(w);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', t('swapword_row_aria', { w: w + 1, n: L }));

    const head = document.createElement('div');
    head.className = 'sw-head';
    const label = document.createElement('span');
    label.className = 'sw-label';
    label.textContent = w === 0 ? t('swapword_word_1') : t('swapword_word_2');
    head.appendChild(label);

    if (preview || state.revealed[w]) {
      const clue = document.createElement('p');
      clue.className = 'sw-clue';
      clue.textContent = puzzle.clues[w];
      clueEls[w] = clue;
      head.appendChild(clue);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-link sw-reveal';
      btn.dataset.reveal = String(w);
      btn.textContent = t('swapword_show_clue');
      btn.addEventListener('click', () => {
        if (current.finished || current.preview) return;
        current.state = revealClue(current.state, w);
        renderBoard();
      });
      clueEls[w] = btn;
      head.appendChild(btn);
    }
    row.appendChild(head);

    const tiles = document.createElement('div');
    tiles.className = 'sw-tiles';
    for (let p = 0; p < L; p++) {
      const idx = w * L + p;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile sw-tile';
      btn.dataset.idx = String(idx);
      btn.dataset.pos = String(p);
      btn.dataset.word = String(w);
      btn.textContent = state.tiles[idx];
      if (preview) {
        btn.disabled = true;
        btn.classList.add('is-locked');
      } else {
        btn.addEventListener('click', () => onTile(idx));
      }
      tileEls[idx] = btn;
      tiles.appendChild(btn);
    }
    row.appendChild(tiles);
    wrap.appendChild(row);
  }

  boardEl.appendChild(wrap);
  current.el = { wrap, tileEls, clueEls };
  updateBoard();
}

function updateBoard() {
  const { puzzle, state } = current;
  const { tileEls } = current.el || {};
  if (!tileEls) return;
  const L = puzzle.length;
  for (let idx = 0; idx < tileEls.length; idx++) {
    const btn = tileEls[idx];
    const w = idx < L ? 0 : 1;
    const p = idx % L;
    btn.textContent = state.tiles[idx];
    btn.classList.toggle('is-selected', state.selected === idx);
    btn.setAttribute('aria-pressed', state.selected === idx ? 'true' : 'false');
    btn.setAttribute('aria-label', t('swapword_tile_aria', { letter: state.tiles[idx], w: w + 1, p: p + 1 }));
    btn.disabled = current.preview || state.solved;
  }
  if (movesEl) movesEl.textContent = String(state.moves);
  if (sizeEl) sizeEl.textContent = t(L === 4 ? 'swapword_letters_4' : 'swapword_letters_5');
}

function onTile(idx) {
  if (!current || current.finished || current.preview) return;
  timer.start();
  if (!current.startedMarked) {
    current.startedMarked = true;
    if (!practice && !archive) markStarted(gameId, current.dateKey);
  }
  current.state = tapTile(current.state, current.puzzle, idx);
  updateBoard();
  if (current.state.solved) finish(false);
}

function finish(fromPreview) {
  const { puzzle, state } = current;
  const timeSec = fromPreview ? 0 : timer.stop();
  let result = {
    timeSec,
    swaps: state.moves,
    optimal: puzzle.optimal,
    emojis: swapwordEmojis({ swaps: state.moves, timeSec }, puzzle),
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

  const meanings = `
    <div class="meanings" data-meanings>
      <p class="meanings-label">${esc(t('swapword_meaning_label'))}</p>
      <p><strong>${esc(meaningLine(puzzle.words[0]))}</strong></p>
      <p><strong>${esc(meaningLine(puzzle.words[1]))}</strong></p>
    </div>`;

  if (current.preview && !archive) {
    showAlready(panel, { gameId, result, extraHtml: meanings, onPractice: () => { window.location.href = '/swapword?practice=1'; } });
  } else {
    showResult(panel, {
      gameId,
      practice,
      archive,
      dateKey: current.dateKey,
      result,
      sub: t('swapword_solved_sub'),
      stats: [
        [t('time_label'), formatDuration(result.timeSec)],
        [t('swaps_label'), String(result.swaps)],
        [t('optimal_label'), String(puzzle.optimal)],
      ],
      extraHtml: meanings,
      crown: archive ? null : out,
      onNewPractice: practice ? () => loadPractice() : undefined,
    });
  }
}

function loadDaily() {
  const saved = savedResult(gameId, todayDateKey);
  const puzzle = generateSwapword(todayDateKey);
  if (saved) {
    current = {
      dateKey: todayDateKey, puzzle,
      state: { tiles: puzzle.target.slice(), selected: null, moves: saved.swaps, revealed: [true, true], solved: true },
      finished: true, preview: true, saved,
    };
    if (movesEl) movesEl.textContent = String(saved.swaps);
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
  const puzzle = generateSwapword(practiceKey);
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
  const puzzle = generateSwapword(todayDateKey);
  if (saved) {
    current = {
      dateKey: todayDateKey, puzzle,
      state: { tiles: puzzle.target.slice(), selected: null, moves: saved.swaps, revealed: [true, true], solved: true },
      finished: true, preview: true, saved,
    };
    if (movesEl) movesEl.textContent = String(saved.swaps);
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

window.__griddaySwapword = {
  get current() { return current; },
  solve() {
    if (!current) return;
    // Greedy: for each position, tap it and the matching tile to its right.
    const { puzzle } = current;
    const L = puzzle.length;
    for (let i = 0; i < puzzle.target.length; i++) {
      if (current.state.tiles[i] === puzzle.target[i]) continue;
      let j = i + 1;
      while (j < puzzle.target.length && current.state.tiles[j] !== puzzle.target[i]) j++;
      if (j >= puzzle.target.length) break;
      onTile(i);
      onTile(j);
      if (current.finished) break;
    }
  },
};

// Shared pieces for the three puzzle pages: mode parsing, timer, progress commits, result panel.

import {
  initChrome, t, storage, todayKey, formatDateLong, formatDuration, startCountdown, on, emit,
} from './core.js';
import { loadState, saveState, recordStart, recordSolve, getResult } from './logic/progress.js';
import { addDays } from './logic/rng.js';

/** Random real date key from the last few years — used for practice boards. */
export function randomPracticeDate() {
  return addDays('2023-01-01', Math.floor(Math.random() * 1826));
}

/** Read ?practice=1 and today's UTC date. */
export function readMode() {
  const params = new URLSearchParams(window.location.search);
  return { practice: params.get('practice') === '1', dateKey: todayKey() };
}

export function setupGamePage(gameId) {
  initChrome();
  const { practice, dateKey } = readMode();
  document.body.dataset.mode = practice ? 'practice' : 'daily';

  const dateEl = document.querySelector('[data-game-date]');
  if (dateEl) {
    dateEl.textContent = practice ? '' : formatDateLong(dateKey);
    dateEl.hidden = practice;
  }

  const banner = document.querySelector('[data-practice-banner]');
  if (banner) banner.hidden = !practice;
  const edition = document.querySelector('[data-edition]');
  if (edition) edition.textContent = practice ? t('practice_badge') : t('edition_label');
  document.querySelectorAll('[data-new-practice]').forEach((b) => { b.hidden = !practice; });

  return { gameId, practice, dateKey };
}

export function markStarted(gameId, dateKey) {
  const state = loadState(storage);
  const next = recordStart(state, dateKey, gameId);
  if (next !== state) saveState(storage, next);
  return next;
}

export function commitSolve(gameId, dateKey, result) {
  const state = loadState(storage);
  const out = recordSolve(state, dateKey, gameId, result);
  saveState(storage, out.state);
  emit('gridday:solved', { gameId, dateKey, result, crownedNow: out.crownedNow });
  return out;
}

export function savedResult(gameId, dateKey) {
  return getResult(loadState(storage), dateKey, gameId);
}

/** Simple stopwatch that only starts on the first move. */
export function createTimer(el) {
  let startedAt = null;
  let stoppedAt = null;
  let interval = null;

  const render = () => {
    if (!el) return;
    const now = stoppedAt ?? (startedAt ?? performance.now());
    const ms = startedAt === null ? 0 : Math.max(0, now - startedAt);
    const total = Math.floor(ms / 1000);
    el.textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  };

  return {
    start() {
      if (startedAt !== null) return;
      startedAt = performance.now();
      interval = setInterval(render, 250);
      render();
    },
    stop() {
      if (startedAt === null) return 0;
      if (stoppedAt === null) stoppedAt = performance.now();
      clearInterval(interval);
      const sec = Math.max(1, Math.round((stoppedAt - startedAt) / 1000));
      if (el) {
        el.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      }
      return sec;
    },
    elapsedSec() {
      if (startedAt === null) return 0;
      const end = stoppedAt ?? performance.now();
      return Math.max(1, Math.round((end - startedAt) / 1000));
    },
    reset() {
      clearInterval(interval);
      startedAt = null;
      stoppedAt = null;
      render();
    },
    get running() { return startedAt !== null && stoppedAt === null; },
  };
}

function streakLine(days) {
  if (days <= 1) return t('crown_streak_day');
  return t('crown_streak_days', { n: days });
}

/**
 * Render the completion panel (inside [data-result]) and wire its countdown.
 * opts: { gameId, practice, dateKey, result {timeSec, emojis}, stats [[label, value]],
 *         sub, crown {crownedNow, streak} | null, extraHtml, onNewPractice }
 */
export function showResult(panel, opts) {
  const { gameId, practice, dateKey, result, stats = [], sub = '', crown = null, extraHtml = '', onNewPractice } = opts;
  if (!panel) return;
  panel.hidden = false;

  const statHtml = stats
    .map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');

  const crownHtml = crown?.crownedNow
    ? `<div class="crown-earned" data-crown-earned><span aria-hidden="true">👑</span> <strong>${t('crown_earned')}</strong> <span class="crown-streak">${streakLine(crown.streak?.current || 1)}</span></div>`
    : '';

  const actions = practice
    ? `<button type="button" class="btn btn-primary" data-new-practice>${t('practice_new')}</button>
       <a class="btn" href="/">${t('result_hub')}</a>`
    : `<button type="button" class="btn btn-primary" data-open-share>${t('result_share')}</button>
       <a class="btn" href="/">${t('result_hub')}</a>`;

  panel.innerHTML = `
    <div class="result-inner" data-game="${gameId}">
      <p class="result-kicker">${t(`game_${gameId}`)}</p>
      <h2 class="result-title" data-result-title>✓ ${t('solved_title')}</h2>
      <p class="result-sub">${sub}</p>
      <div class="result-emojis" data-result-emojis aria-hidden="true">${(result.emojis || []).join('')}</div>
      <div class="result-stats">${statHtml}</div>
      ${extraHtml}
      ${crownHtml}
      <div class="result-actions">${actions}</div>
      ${practice ? '' : `<p class="result-next" data-result-countdown></p>`}
    </div>`;

  const cd = panel.querySelector('[data-result-countdown]');
  if (cd) startCountdown(cd, 'result_next', { readyKey: 'hub_next_ready' });
  if (practice) {
    panel.querySelector('[data-new-practice]')?.addEventListener('click', () => {
      if (onNewPractice) onNewPractice();
      else window.location.reload();
    });
  }
}

/** Panel shown when today's daily puzzle was already solved earlier. */
export function showAlready(panel, opts) {
  const { gameId, result, onPractice, extraHtml = '' } = opts;
  if (!panel) return;
  panel.hidden = false;
  panel.innerHTML = `
    <div class="result-inner" data-game="${gameId}" data-already="true">
      <p class="result-kicker">${t(`game_${gameId}`)}</p>
      <h2 class="result-title">✓ ${t('already_title')}</h2>
      <p class="result-sub">${t('already_sub')}</p>
      <div class="result-emojis" aria-hidden="true">${(result.emojis || []).join('')}</div>
      <div class="result-stats">
        <div class="result-stat"><span>${t('time_label')}</span><strong>${formatDuration(result.timeSec)}</strong></div>
      </div>
      ${extraHtml}
      <div class="result-actions">
        <button type="button" class="btn btn-primary" data-open-share>${t('result_share')}</button>
        <a class="btn" href="${window.location.pathname}?practice=1" data-practice-cta>${t('already_practice')}</a>
      </div>
      <p class="result-next" data-result-countdown></p>
    </div>`;
  const cd = panel.querySelector('[data-result-countdown]');
  if (cd) startCountdown(cd, 'result_next', { readyKey: 'hub_next_ready' });
  panel.querySelector('[data-practice-cta]')?.addEventListener('click', (e) => {
    if (onPractice) {
      e.preventDefault();
      onPractice();
    }
  });
}

export function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export { on };

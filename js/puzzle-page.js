// Shared pieces for the three puzzle pages: mode parsing, timer, progress commits, result panel.

import {
  initChrome, t, storage, todayKey, formatDateLong, formatDuration, startCountdown, on, emit,
} from './core.js';
import { loadState, saveState, recordStart, recordSolve, getResult } from './logic/progress.js';
import { isValidDateKey, addDays } from './logic/rng.js';
import { canPlayArchiveDate, loadArchiveState, saveArchiveState, recordArchiveSolve, getArchiveResult } from './logic/archive.js';
import { isPlusActive } from './logic/license.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Random real date key from the last few years — used for practice boards. */
export function randomPracticeDate() {
  return addDays('2023-01-01', Math.floor(Math.random() * 1826));
}

/** Read ?practice=1, ?date=YYYY-MM-DD (archive) and today's UTC date. */
export function readMode() {
  const params = new URLSearchParams(window.location.search);
  const practice = params.get('practice') === '1';
  const today = todayKey();
  const dateParam = params.get('date');
  if (!practice && dateParam && isValidDateKey(dateParam) && dateParam < today) {
    return { practice: false, archive: true, dateKey: dateParam, today };
  }
  return { practice, archive: false, dateKey: today, today };
}

export function setupGamePage(gameId) {
  initChrome();
  const { practice, archive, dateKey, today } = readMode();
  const plusActive = isPlusActive(storage);
  const locked = archive && !canPlayArchiveDate(dateKey, today, plusActive);
  document.body.dataset.mode = locked ? 'locked' : practice ? 'practice' : archive ? 'archive' : 'daily';

  const dateEl = document.querySelector('[data-game-date]');
  if (dateEl) {
    dateEl.textContent = practice ? '' : formatDateLong(dateKey);
    dateEl.hidden = practice;
  }

  const banner = document.querySelector('[data-practice-banner]');
  if (banner) banner.hidden = !practice;
  const edition = document.querySelector('[data-edition]');
  if (edition) {
    edition.textContent = practice ? t('practice_badge') : archive ? t('archive_badge') : t('edition_label');
    edition.dataset.i18n = practice ? 'practice_badge' : archive ? 'archive_badge' : 'edition_label';
  }
  document.querySelectorAll('[data-new-practice]').forEach((b) => { b.hidden = !practice; });

  if (archive) {
    const back = document.querySelector('.crumb .back-link');
    if (back) {
      back.href = '/archive';
      const span = back.querySelector('span');
      if (span) {
        span.dataset.i18n = 'archive_back';
        span.textContent = t('archive_back');
      }
    }
  }

  if (locked) renderArchiveLocked(dateKey);

  return { gameId, practice, archive, dateKey, locked };
}

function renderArchiveLocked(dateKey) {
  document.querySelectorAll('[data-board], .hud, .how-card').forEach((el) => { el.hidden = true; });
  const head = document.querySelector('.game-head');
  const main = document.getElementById('main') || document.body;
  const section = document.createElement('section');
  section.className = 'archive-locked';
  section.dataset.archiveLocked = 'true';
  section.setAttribute('aria-live', 'polite');
  section.innerHTML = `
    <p class="kicker">${esc(t('archive_lock_kicker'))}</p>
    <h2 class="archive-lock-title">${esc(t('archive_lock_title'))}</h2>
    <p class="archive-lock-sub">${esc(t('archive_lock_sub'))}</p>
    <p class="archive-lock-date">${esc(formatDateLong(dateKey))}</p>
    <div class="archive-lock-actions">
      <button type="button" class="btn btn-primary" data-open-plus>${esc(t('archive_lock_cta'))}</button>
      <button type="button" class="btn" data-open-activate>${esc(t('archive_activate_btn'))}</button>
      <a class="btn btn-ghost" href="/archive">${esc(t('archive_back'))}</a>
    </div>`;
  if (head && head.parentNode) head.after(section);
  else main.prepend(section);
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

/** Archive plays are saved in their own store — the daily streak and stats never change. */
export function commitArchiveSolve(gameId, dateKey, result) {
  const state = loadArchiveState(storage);
  const out = recordArchiveSolve(state, dateKey, gameId, result);
  saveArchiveState(storage, out.state);
  emit('gridday:archive-solved', { gameId, dateKey, result });
  return out;
}

export function savedArchiveResult(gameId, dateKey) {
  return getArchiveResult(loadArchiveState(storage), dateKey, gameId);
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
 * opts: { gameId, practice, archive, dateKey, result {timeSec, emojis}, stats [[label, value]],
 *         sub, crown {crownedNow, streak} | null, extraHtml, onNewPractice }
 */
export function showResult(panel, opts) {
  const { gameId, practice, archive = false, dateKey, result, stats = [], sub = '', crown = null, extraHtml = '', onNewPractice } = opts;
  if (!panel) return;
  panel.hidden = false;

  const statHtml = stats
    .map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`)
    .join('');

  const crownHtml = crown?.crownedNow
    ? `<div class="crown-earned" data-crown-earned><span aria-hidden="true">👑</span> <strong>${t('crown_earned')}</strong> <span class="crown-streak">${streakLine(crown.streak?.current || 1)}</span></div>`
    : '';

  const actions = archive
    ? `<a class="btn btn-primary" href="/archive">${t('archive_back')}</a>
       <a class="btn" href="/">${t('result_hub')}</a>`
    : practice
      ? `<button type="button" class="btn btn-primary" data-new-practice>${t('practice_new')}</button>
       <a class="btn" href="/">${t('result_hub')}</a>`
      : `<button type="button" class="btn btn-primary" data-open-share>${t('result_share')}</button>
       <a class="btn" href="/">${t('result_hub')}</a>`;

  const kicker = archive
    ? `${t(`game_${gameId}`)} · ${t('archive_badge')} · ${formatDateLong(dateKey)}`
    : t(`game_${gameId}`);

  panel.innerHTML = `
    <div class="result-inner" data-game="${gameId}"${archive ? ' data-archive="true"' : ''}>
      <p class="result-kicker">${esc(kicker)}</p>
      <h2 class="result-title" data-result-title>✓ ${t('solved_title')}</h2>
      <p class="result-sub">${sub}</p>
      <div class="result-emojis" data-result-emojis aria-hidden="true">${(result.emojis || []).join('')}</div>
      <div class="result-stats">${statHtml}</div>
      ${extraHtml}
      ${crownHtml}
      <div class="result-actions">${actions}</div>
      ${archive ? `<p class="result-archive-note">${esc(t('archive_result_note'))}</p>` : ''}
      ${practice || archive ? '' : `<p class="result-next" data-result-countdown></p>`}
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

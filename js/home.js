// GridDay hub — today's crown, streak, three daily puzzle cards, countdown.

import {
  initChrome, t, on, startCountdown, formatDateLong, formatDuration, todayKey, storage,
} from './core.js';
import { loadState, getDay, solvedCount, isDayComplete, effectiveStreak, GAME_IDS } from './logic/progress.js';
import { boardSize } from './logic/sumlock.js';
import { wordLengthForDate } from './logic/swapword.js';
import { tileCountForDate } from './logic/huestep.js';

let stopCountdown = null;

function cardMeta(game, dateKey) {
  if (game === 'sumlock') return t(`card_meta_sumlock_${boardSize(dateKey)}`);
  if (game === 'swapword') return t(`card_meta_swapword_${wordLengthForDate(dateKey)}`);
  return t('card_meta_huestep', { n: tileCountForDate(dateKey) });
}

function streakText(days) {
  if (days === 1) return t('hub_streak_day');
  return t('hub_streak_days', { n: days });
}

function render() {
  const dateKey = todayKey();
  const state = loadState(storage);
  const day = getDay(state, dateKey);
  const solved = solvedCount(state, dateKey);
  const complete = isDayComplete(state, dateKey);
  const streak = effectiveStreak(state, dateKey);
  const best = state.streak.best || 0;

  const dateEl = document.getElementById('hub-date');
  if (dateEl) dateEl.textContent = formatDateLong(dateKey);

  // ---- crown bar ----
  const bar = document.getElementById('crown-bar');
  if (bar) {
    bar.dataset.crowned = complete ? 'true' : 'false';
    const title = bar.querySelector('[data-crown-title]');
    const status = bar.querySelector('[data-crown-status]');
    const ico = bar.querySelector('[data-crown-icon]');
    const pill = bar.querySelector('[data-streak-pill]');
    const bestEl = bar.querySelector('[data-streak-best]');
    if (title) title.textContent = complete ? t('hub_crown_earned') : t('hub_today');
    if (status) status.textContent = complete ? t('hub_progress_count', { n: solved }) : `${t('hub_progress_count', { n: solved })} — ${t('hub_crown_hint')}`;
    if (ico) ico.textContent = '👑';
    if (pill) pill.textContent = `${t('hub_streak')} · ${streakText(streak)}`;
    if (bestEl) bestEl.textContent = t('hub_best', { n: best });
    bar.querySelectorAll('[data-crown-dot]').forEach((dot, i) => {
      dot.classList.toggle('is-on', Boolean(day.results[GAME_IDS[i]]));
    });
  }

  // ---- cards ----
  document.querySelectorAll('[data-card]').forEach((card) => {
    const game = card.dataset.card;
    const result = day.results[game] || null;
    const metaEl = card.querySelector('[data-card-meta]');
    const cta = card.querySelector('[data-card-cta]');
    const res = card.querySelector('[data-card-result]');
    if (metaEl) metaEl.textContent = cardMeta(game, dateKey);
    card.classList.toggle('is-solved', Boolean(result));
    if (result) {
      if (cta) cta.textContent = `✓ ${t('card_solved')}`;
      if (res) {
        res.hidden = false;
        res.innerHTML = `<span class="card-squares" aria-hidden="true">${result.emojis.join('')}</span><span class="card-time">${formatDuration(result.timeSec)}</span>`;
      }
    } else {
      if (cta) cta.textContent = `${t('card_play')} →`;
      if (res) res.hidden = true;
    }
  });

  // ---- practice pills ----
  document.querySelectorAll('[data-practice-pill]').forEach((a) => {
    const game = a.dataset.practicePill;
    a.textContent = t('practice_pill', { name: t(`game_${game}`) });
  });
}

function init() {
  initChrome();
  render();
  const cd = document.getElementById('hub-countdown');
  if (cd && !stopCountdown) {
    stopCountdown = startCountdown(cd, 'hub_next', {
      onNewDay: () => {
        render();
      },
    });
  }
  on('gridday:lang', () => render());
  // If the tab wakes up on a new UTC day, refresh the hub.
  let seenDay = todayKey();
  setInterval(() => {
    const now = todayKey();
    if (now !== seenDay) {
      seenDay = now;
      render();
    }
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

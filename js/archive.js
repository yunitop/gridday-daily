// GridDay+ past puzzle archive page — date list, free sample days, locked days and license state.

import { initChrome, t, on, emit, toast, storage, todayKey, formatDateLong } from './core.js';
import {
  ARCHIVE_DAYS, FREE_SAMPLE_DAYS, ARCHIVE_GAME_IDS, archiveDates, isFreeSampleDate,
  loadArchiveState, getArchiveResult, archiveSolvedCount, archiveSummary,
} from './logic/archive.js';
import { loadLicense, clearLicense, maskLicenseKey } from './logic/license.js';
import { boardSize } from './logic/sumlock.js';
import { wordLengthForDate } from './logic/swapword.js';
import { tileCountForDate } from './logic/huestep.js';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function metaBits(dateKey) {
  return [
    t(`card_meta_sumlock_${boardSize(dateKey)}`),
    t(`card_meta_swapword_${wordLengthForDate(dateKey)}`),
    t('card_meta_huestep', { n: tileCountForDate(dateKey) }),
  ];
}

function renderStatus(license, todayStr, state) {
  const host = document.getElementById('archive-status');
  if (!host) return;
  const summary = archiveSummary(state);
  if (license.active) {
    host.innerHTML = `
      <div class="archive-status-main">
        <span class="archive-status-badge is-plus">${esc(t('archive_status_plus_badge'))}</span>
        <div>
          <strong>${esc(t('archive_status_active'))}</strong>
          <span class="archive-status-sub">${esc(t('archive_status_key', { key: maskLicenseKey(license.key) }))}</span>
        </div>
      </div>
      <div class="archive-status-actions">
        <a class="btn btn-small" href="/">${esc(t('result_hub'))}</a>
        <button type="button" class="btn btn-small btn-ghost" data-deactivate>${esc(t('license_deactivate'))}</button>
      </div>`;
  } else {
    host.innerHTML = `
      <div class="archive-status-main">
        <span class="archive-status-badge">${esc(t('archive_status_free_badge'))}</span>
        <div>
          <strong>${esc(t('archive_status_free_title'))}</strong>
          <span class="archive-status-sub">${esc(t('archive_status_free_sub', { n: FREE_SAMPLE_DAYS }))}</span>
        </div>
      </div>
      <div class="archive-status-actions">
        <button type="button" class="btn btn-small btn-primary" data-open-plus>${esc(t('archive_unlock_cta'))}</button>
        <button type="button" class="btn btn-small" data-open-activate>${esc(t('archive_activate_btn'))}</button>
      </div>`;
  }
  const sumEl = document.getElementById('archive-summary');
  if (sumEl) {
    sumEl.textContent = t('archive_summary', { solved: summary.puzzles, days: summary.days });
  }
  return todayStr;
}

function gameLinks(dateKey, state) {
  return ARCHIVE_GAME_IDS.map((g) => {
    const r = getArchiveResult(state, dateKey, g);
    return `<a class="pill archive-game${r ? ' is-solved' : ''}" href="/${g}?date=${dateKey}" data-archive-game="${g}">${r ? '✓ ' : ''}${esc(t(`game_${g}`))}</a>`;
  }).join('');
}

function renderList(todayStr, plusActive, state) {
  const host = document.getElementById('archive-list');
  if (!host) return;
  const dates = archiveDates(todayStr, ARCHIVE_DAYS);
  const countEl = document.getElementById('archive-count');
  if (countEl) countEl.textContent = t('archive_count', { n: dates.length });

  host.innerHTML = dates.map((dateKey) => {
    const sample = isFreeSampleDate(dateKey, todayStr);
    const unlocked = plusActive || sample;
    const solved = archiveSolvedCount(state, dateKey);
    const badges = [];
    if (sample) badges.push(`<span class="archive-badge archive-badge--free">${esc(t('archive_badge_free'))}</span>`);
    else if (plusActive) badges.push(`<span class="archive-badge archive-badge--plus">${esc(t('archive_badge_plus'))}</span>`);
    else badges.push(`<span class="archive-badge archive-badge--locked">${esc(t('archive_badge_locked'))}</span>`);
    const meta = metaBits(dateKey).map((m) => `<span>${esc(m)}</span>`).join('<i aria-hidden="true">·</i>');
    const actions = unlocked
      ? gameLinks(dateKey, state)
      : `<span class="archive-row-lock-note">${esc(t('archive_row_lock_note'))}</span>
         <button type="button" class="btn btn-small" data-open-plus>${esc(t('archive_unlock_cta'))}</button>`;
    return `
      <article class="archive-row${unlocked ? '' : ' is-locked'}" data-archive-date="${dateKey}" data-locked="${unlocked ? 'false' : 'true'}" data-sample="${sample ? 'true' : 'false'}">
        <div class="archive-row-head">
          <div class="archive-row-title">
            <h3>${esc(formatDateLong(dateKey))}</h3>
            <p class="archive-row-meta">${meta}</p>
          </div>
          <div class="archive-row-badges">
            ${badges.join('')}
            <span class="archive-progress" data-solved="${solved}">${esc(t('archive_solved_count', { n: solved }))}</span>
          </div>
        </div>
        <div class="archive-row-actions">${actions}</div>
      </article>`;
  }).join('');
}

function render() {
  const todayStr = todayKey();
  const license = loadLicense(storage);
  const state = loadArchiveState(storage);
  renderStatus(license, todayStr, state);
  renderList(todayStr, license.active, state);
}

function init() {
  initChrome();
  render();

  on('gridday:lang', render);
  on('gridday:plus', render);

  document.addEventListener('click', (e) => {
    const deact = e.target.closest?.('[data-deactivate]');
    if (!deact) return;
    clearLicense(storage);
    emit('gridday:plus', { active: false });
    toast(t('license_deactivated'));
    render();
  });

  let seenDay = todayKey();
  setInterval(() => {
    if (todayKey() !== seenDay) {
      seenDay = todayKey();
      render();
    }
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') render();
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

// GridDay modals — Share Result, Stats, GridDay+ and license activation (built once, then filled on open).

import { config, t, toast, openModal, closeModal, copyText, storage, applyStatic, formatDuration, todayKey, formatCountdown, emit } from './core.js';
import { loadState, getStats, GAME_IDS } from './logic/progress.js';
import { buildShareText, GAME_META } from './logic/share.js';
import { drawShareCard, downloadShareCard, shareCardDataUrl } from './sharecard.js';
import { msUntilNextUTC } from './logic/rng.js';
import {
  PLUS_PRODUCT_ID, VERIFY_URL, loadLicense, saveLicense, clearLicense,
  maskLicenseKey, verifyGriddayPlusKey, licenseErrorKey,
} from './logic/license.js';

let built = false;
let shareRatio = '916';

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function el(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

function plusProductId() {
  return config.PLUS_PRODUCT_ID || PLUS_PRODUCT_ID;
}

export function deactivatePlus(silent = false) {
  clearLicense(storage);
  emit('gridday:plus', { active: false });
  if (!silent) toast(t('license_deactivated'));
}

function refreshPlusModal() {
  const plus = document.getElementById('modal-plus');
  if (!plus) return;
  const license = loadLicense(storage);
  const status = plus.querySelector('#plus-license-status');
  const cta = plus.querySelector('#plus-cta');
  const deactivate = plus.querySelector('#plus-deactivate');
  if (status) {
    status.hidden = !license.active;
    status.textContent = license.active ? t('plus_active_note', { key: maskLicenseKey(license.key) }) : '';
  }
  if (cta) cta.textContent = license.active ? t('plus_active_cta') : t('plus_cta');
  if (deactivate) deactivate.hidden = !license.active;
}

function ensureModals() {
  if (built) return;
  built = true;

  // ---------- Share ----------
  const share = el(`
    <div class="modal" id="modal-share" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel modal-panel--share" role="document">
        <button type="button" class="modal-close" data-close-modal data-i18n-aria="modal_close" aria-label="Close">×</button>
        <h2 id="share-title" class="modal-title" data-i18n="share_title"></h2>
        <p class="modal-sub" data-i18n="share_sub"></p>
        <div class="share-layout">
          <div class="share-preview">
            <img id="share-preview-img" alt="" data-i18n-aria="share_preview_alt">
            <div class="share-ratios" role="tablist">
              <button type="button" class="chip is-active" data-share-ratio="916" data-i18n="share_ratio_916">9:16 Story</button>
              <button type="button" class="chip" data-share-ratio="11" data-i18n="share_ratio_11">1:1 Square</button>
            </div>
          </div>
          <div class="share-side">
            <pre class="share-text" id="share-text" tabindex="0"></pre>
            <div class="share-actions">
              <button type="button" class="btn btn-primary" id="share-copy" data-i18n="share_copy">Copy text</button>
              <button type="button" class="btn" id="share-dl-916" data-i18n="share_download_916">Download 9:16 card</button>
              <button type="button" class="btn" id="share-dl-11" data-i18n="share_download_11">Download 1:1 card</button>
            </div>
          </div>
        </div>
      </div>
    </div>`);

  // ---------- GridDay+ ----------
  const plus = el(`
    <div class="modal" id="modal-plus" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="plus-title">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel modal-panel--plus" role="document">
        <button type="button" class="modal-close" data-close-modal data-i18n-aria="modal_close" aria-label="Close">×</button>
        <span class="kicker" data-i18n="btn_plus">GridDay+</span>
        <h2 id="plus-title" class="modal-title" data-i18n="plus_title">GridDay+</h2>
        <p class="plus-price"><strong>$2.99</strong> <span data-i18n="plus_once">one-time</span></p>
        <ul class="plus-list">
          <li><span class="plus-ico" aria-hidden="true">✦</span><div><strong data-i18n="plus_f1_t"></strong><span data-i18n="plus_f1_d"></span></div></li>
          <li><span class="plus-ico" aria-hidden="true">✦</span><div><strong data-i18n="plus_f2_t"></strong><span data-i18n="plus_f2_d"></span></div></li>
          <li><span class="plus-ico" aria-hidden="true">✦</span><div><strong data-i18n="plus_f3_t"></strong><span data-i18n="plus_f3_d"></span></div></li>
        </ul>
        <button type="button" class="btn btn-primary btn-block" id="plus-cta" data-i18n="plus_cta">Get GridDay+ — $2.99</button>
        <p class="plus-license-line"><span id="plus-license-status" hidden></span></p>
        <div class="plus-license-actions">
          <button type="button" class="link-btn" id="plus-activate-link" data-i18n="plus_have_key">Already bought? Enter your license key</button>
          <button type="button" class="link-btn" id="plus-deactivate" data-i18n="license_deactivate" hidden>Deactivate</button>
        </div>
        <p class="plus-note" data-i18n="plus_note"></p>
      </div>
    </div>`);

  // ---------- Activate GridDay+ license ----------
  const activate = el(`
    <div class="modal" id="modal-activate" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="activate-title">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel modal-panel--activate" role="document">
        <button type="button" class="modal-close" data-close-modal data-i18n-aria="modal_close" aria-label="Close">×</button>
        <span class="kicker" data-i18n="btn_plus">GridDay+</span>
        <h2 id="activate-title" class="modal-title" data-i18n="activate_title">Activate GridDay+</h2>
        <p class="modal-sub" data-i18n="activate_sub">Enter the license key from your Gumroad receipt to unlock the full archive on this device.</p>
        <form id="activate-form" class="activate-form" novalidate autocomplete="off">
          <label class="sr-only" for="activate-key-input" data-i18n="activate_label">License key</label>
          <input id="activate-key-input" name="licenseKey" type="text" inputmode="text" autocapitalize="characters" spellcheck="false" maxlength="80" data-i18n-placeholder="activate_placeholder" placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX">
          <button type="submit" class="btn btn-primary btn-block" id="activate-submit" data-i18n="activate_btn">Activate</button>
        </form>
        <p class="activate-msg" id="activate-msg" role="status" aria-live="polite"></p>
        <div class="activate-foot">
          <button type="button" class="link-btn" id="activate-deactivate" data-i18n="license_deactivate" hidden>Deactivate</button>
          <a class="link-btn" id="activate-buy" href="#" target="_blank" rel="noopener" data-i18n="plus_cta">Get GridDay+ — $2.99</a>
        </div>
      </div>
    </div>`);

  // ---------- Stats ----------
  const stats = el(`
    <div class="modal" id="modal-stats" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="stats-title">
      <div class="modal-backdrop" data-close-modal></div>
      <div class="modal-panel modal-panel--stats" role="document">
        <button type="button" class="modal-close" data-close-modal data-i18n-aria="stats_close" aria-label="Close">×</button>
        <h2 id="stats-title" class="modal-title" data-i18n="stats_title"></h2>
        <div id="stats-body"></div>
      </div>
    </div>`);

  document.body.append(share, plus, activate, stats);

  // ---- Share wiring ----
  const shareText = share.querySelector('#share-text');
  const previewImg = share.querySelector('#share-preview-img');

  const renderSharePreview = () => {
    const state = loadState(storage);
    const dateKey = todayKey();
    shareText.textContent = buildShareText(state, dateKey, config.siteUrl || '');
    try {
      const url = shareCardDataUrl(state, dateKey, shareRatio, config.siteUrl || '');
      previewImg.src = url;
    } catch { /* canvas not available */ }
    share.querySelectorAll('[data-share-ratio]').forEach((b) => b.classList.toggle('is-active', b.dataset.shareRatio === shareRatio));
  };

  share.querySelectorAll('[data-share-ratio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      shareRatio = btn.dataset.shareRatio === '11' ? '11' : '916';
      renderSharePreview();
    });
  });

  const doCopy = async () => {
    const ok = await copyText(shareText.textContent);
    toast(t(ok ? 'share_copied' : 'share_copy_fail'));
    return ok;
  };
  share.querySelector('#share-copy').addEventListener('click', doCopy);
  shareText.addEventListener('click', () => { doCopy(); });

  const doDownload = async (ratio) => {
    const state = loadState(storage);
    try {
      await downloadShareCard(state, todayKey(), ratio, config.siteUrl || '');
      toast(t('share_downloaded'));
    } catch {
      toast(t('share_copy_fail'));
    }
  };
  share.querySelector('#share-dl-916').addEventListener('click', () => doDownload('916'));
  share.querySelector('#share-dl-11').addEventListener('click', () => doDownload('11'));

  // ---- Plus wiring ----
  plus.querySelector('#plus-cta').addEventListener('click', () => {
    if (loadLicense(storage).active) {
      closeModal('modal-plus');
      window.location.href = '/archive';
      return;
    }
    if (config.CHECKOUT_URL) {
      window.location.href = config.CHECKOUT_URL;
    } else {
      toast(t('toast_soon'));
    }
  });
  plus.querySelector('#plus-activate-link').addEventListener('click', () => {
    closeModal('modal-plus');
    openActivateModal();
  });
  plus.querySelector('#plus-deactivate').addEventListener('click', () => {
    deactivatePlus();
    refreshPlusModal();
  });

  // ---- Activation wiring ----
  const form = activate.querySelector('#activate-form');
  const input = activate.querySelector('#activate-key-input');
  const submit = activate.querySelector('#activate-submit');
  const msg = activate.querySelector('#activate-msg');
  const deact = activate.querySelector('#activate-deactivate');
  const buy = activate.querySelector('#activate-buy');

  const setMsg = (text, kind = '') => {
    msg.textContent = text || '';
    msg.dataset.kind = kind;
  };

  const refreshActivateModal = () => {
    const license = loadLicense(storage);
    deact.hidden = !license.active;
    buy.href = config.CHECKOUT_URL || '#';
    if (license.active) {
      setMsg(t('license_active_status', { key: maskLicenseKey(license.key) }), 'ok');
      submit.disabled = true;
    } else {
      submit.disabled = false;
    }
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = input.value.trim();
    if (!key) {
      setMsg(t('license_err_empty'), 'error');
      input.focus();
      return;
    }
    submit.disabled = true;
    setMsg(t('license_checking'), 'pending');
    const result = await verifyGriddayPlusKey(key, {
      productIds: [plusProductId()],
      verifyUrl: config.PLUS_VERIFY_URL || VERIFY_URL,
    });
    if (result.ok) {
      saveLicense(storage, result.license);
      input.value = '';
      setMsg(t('license_success'), 'ok');
      toast(t('license_success'));
      emit('gridday:plus', { active: true, license: result.license });
      closeModal('modal-activate');
      return;
    }
    submit.disabled = false;
    setMsg(t(licenseErrorKey(result.code)), 'error');
  });

  deact.addEventListener('click', () => {
    deactivatePlus();
    refreshActivateModal();
    setMsg('', '');
  });

  window.addEventListener('gridday:lang', () => {
    applyStatic(document);
    if (!stats.hidden) renderStats();
    if (!share.hidden) renderSharePreview();
    if (!plus.hidden) refreshPlusModal();
  });
  window.addEventListener('gridday:plus', () => {
    if (!plus.hidden) refreshPlusModal();
    if (!activate.hidden) refreshActivateModal();
  });

  activate._refresh = refreshActivateModal;
  plus._refresh = refreshPlusModal;
}

function renderStats() {
  const state = loadState(storage);
  const dateKey = todayKey();
  const s = getStats(state, dateKey);
  const body = document.getElementById('stats-body');
  if (!body) return;

  const tile = (label, value) => `
    <div class="stat-tile">
      <span class="stat-value">${esc(value)}</span>
      <span class="stat-label">${esc(label)}</span>
    </div>`;

  const rows = GAME_IDS.map((g) => {
    const pg = s.perGame[g];
    return `
      <tr>
        <th scope="row">${esc(GAME_META[g].name)}</th>
        <td>${pg.solved}</td>
        <td>${esc(formatDuration(pg.bestTimeSec))}</td>
        <td>${esc(formatDuration(pg.avgTimeSec))}</td>
      </tr>`;
  }).join('');

  body.innerHTML = `
    <div class="stat-grid">
      ${tile(t('stats_played'), s.played)}
      ${tile(t('stats_winrate'), `${s.winRate}%`)}
      ${tile(t('stats_streak'), s.currentStreak)}
      ${tile(t('stats_best'), s.bestStreak)}
      ${tile(t('stats_avg'), formatDuration(s.avgTimeSec))}
    </div>
    <h3 class="stats-sub">${esc(t('stats_per_game'))}</h3>
    ${
      s.played === 0
        ? `<p class="stats-none">${esc(t('stats_none'))}</p>`
        : `<table class="stats-table">
            <thead><tr><th scope="col">${esc(t('stats_game'))}</th><th scope="col">${esc(t('stats_solved_col'))}</th><th scope="col">${esc(t('stats_best_time'))}</th><th scope="col">${esc(t('stats_avg_time'))}</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>`
    }
    <p class="stats-foot" id="stats-countdown"></p>`;
  const cd = body.querySelector('#stats-countdown');
  if (cd) cd.textContent = t('hub_next', { t: formatCountdown(msUntilNextUTC()) });
  applyStatic(body);
}

export function openShareModal() {
  ensureModals();
  const share = document.getElementById('modal-share');
  applyStatic(share);
  const state = loadState(storage);
  const dateKey = todayKey();
  share.querySelector('#share-text').textContent = buildShareText(state, dateKey, config.siteUrl || '');
  try {
    share.querySelector('#share-preview-img').src = drawShareCard(state, dateKey, shareRatio, config.siteUrl || '').toDataURL('image/png');
  } catch { /* no canvas */ }
  share.querySelectorAll('[data-share-ratio]').forEach((b) => b.classList.toggle('is-active', b.dataset.shareRatio === shareRatio));
  openModal('modal-share');
}

export function openPlusModal() {
  ensureModals();
  const plus = document.getElementById('modal-plus');
  applyStatic(plus);
  plus._refresh?.();
  openModal('modal-plus');
}

export function openActivateModal() {
  ensureModals();
  const activate = document.getElementById('modal-activate');
  applyStatic(activate);
  activate._refresh?.();
  openModal('modal-activate');
  activate.querySelector('#activate-key-input')?.focus({ preventScroll: true });
}

export function openStatsModal() {
  ensureModals();
  const stats = document.getElementById('modal-stats');
  applyStatic(stats);
  renderStats();
  openModal('modal-stats');
}

export { closeModal };

// GridDay core — prefs (theme, language), i18n binding, toast, modals, countdown, ads, PWA.

import { LANGS, LANG_LABELS, HTML_LANG, normalizeLang, translate } from './i18n.js';
import { msUntilNextUTC, dateKeyUTC } from './logic/rng.js';

export const config = window.GRIDDAY_CONFIG || {
  siteName: 'GridDay',
  siteUrl: '',
  CHECKOUT_URL: '',
  ADS: { enabled: false, client: '', slots: {} },
};

const LANG_KEY = 'gridday.lang';
const THEME_KEY = 'gridday.theme';

// localStorage adapter. Exposes both get/set (prefs) and getItem/setItem (GridDay progress store).
export const storage = {
  getItem(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  },
  setItem(key, val) {
    try { window.localStorage.setItem(key, val); return true; } catch { return false; }
  },
  removeItem(key) {
    try { window.localStorage.removeItem(key); } catch { /* no-op */ }
  },
  get(key) { return this.getItem(key); },
  set(key, val) { return this.setItem(key, val); },
};

// ---------- language ----------

let cachedLang = null;

/** First visit is ALWAYS English, whatever the device language is. */
export function getLang() {
  if (cachedLang) return cachedLang;
  const stored = storage.get(LANG_KEY);
  cachedLang = stored && LANGS.includes(stored) ? stored : 'en';
  return cachedLang;
}

export function setLang(lang) {
  const next = normalizeLang(lang);
  cachedLang = next;
  storage.set(LANG_KEY, next);
  applyLangToDocument();
  emit('gridday:lang', { lang: next });
  return next;
}

export function t(key, vars) {
  return translate(getLang(), key, vars);
}

export function applyLangToDocument() {
  const lang = getLang();
  document.documentElement.lang = HTML_LANG[lang] || 'en';
  const page = document.body?.dataset?.page;
  if (page) document.title = t(`page_title_${page}`);
  applyStatic();
}

export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  });
}

// ---------- theme ----------

export function getTheme() {
  const stored = storage.get(THEME_KEY);
  if (stored === 'dark' || stored === 'light') return stored;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    btn.dataset.theme = theme;
    const sun = btn.querySelector('[data-icon-sun]');
    const moon = btn.querySelector('[data-icon-moon]');
    if (sun) sun.hidden = theme !== 'dark';
    if (moon) moon.hidden = theme === 'dark';
  });
}

export function setTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  storage.set(THEME_KEY, next);
  applyTheme(next);
  emit('gridday:theme', { theme: next });
  return next;
}

export function toggleTheme() {
  return setTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

// ---------- events ----------

export function emit(name, detail) {
  try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch { /* no-op */ }
}

export function on(name, handler) {
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}

// ---------- dates & durations ----------

const LOCALES = { en: 'en-US', ko: 'ko-KR', ja: 'ja-JP' };

export function formatDateLong(dateKey) {
  const d = new Date(`${dateKey}T00:00:00Z`);
  try {
    return new Intl.DateTimeFormat(LOCALES[getLang()] || 'en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
    }).format(d);
  } catch {
    return dateKey;
  }
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDuration(sec) {
  if (sec === null || sec === undefined) return '—';
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- toast ----------

let toastTimer = null;
export function toast(message, ms = 2400) {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'toast-region';
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }
  region.textContent = message;
  region.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => region.classList.remove('is-visible'), ms);
}

// ---------- modal helpers ----------

export function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.hidden = false;
  modal.setAttribute('aria-hidden', 'false');
  modal.classList.add('is-open');
  document.body.classList.add('modal-open');
  const focusable = modal.querySelector('[data-autofocus], button, [href], select, textarea');
  try { focusable?.focus({ preventScroll: true }); } catch { /* no-op */ }
}

export function closeModal(id) {
  const modal = document.getElementById(id) || document.querySelector('.modal.is-open');
  if (!modal) return;
  modal.hidden = true;
  modal.setAttribute('aria-hidden', 'true');
  modal.classList.remove('is-open');
  if (!document.querySelector('.modal.is-open')) document.body.classList.remove('modal-open');
}

export function closeAllModals() {
  document.querySelectorAll('.modal.is-open').forEach((m) => closeModal(m.id));
}

// ---------- countdown ----------

export function startCountdown(el, key = 'hub_next', opts = {}) {
  if (!el) return () => {};
  let timer = null;
  let fired = false;
  const render = () => {
    const ms = msUntilNextUTC();
    if (ms <= 0 || ms >= 86400000) {
      // exactly on a boundary — treat as fresh day
      el.textContent = t(opts.readyKey || 'hub_next_ready');
      return;
    }
    el.textContent = t(key, { t: formatCountdown(ms) });
  };
  render();
  timer = setInterval(() => {
    const ms = msUntilNextUTC();
    if (ms <= 1000 && !fired) {
      fired = true;
      clearInterval(timer);
      el.textContent = t(opts.readyKey || 'hub_next_ready');
      if (opts.onNewDay) opts.onNewDay();
      return;
    }
    render();
  }, 1000);
  return () => clearInterval(timer);
}

// ---------- clipboard ----------

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to execCommand */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// ---------- ads (placeholders until ADS.enabled = true) ----------

export function mountAds() {
  const ads = config.ADS || {};
  document.querySelectorAll('.ad-slot').forEach((slot) => {
    const key = slot.dataset.adSlot || 'bottom';
    if (ads.enabled && ads.client) {
      const ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', ads.client);
      if (ads.slots && ads.slots[key]) ins.setAttribute('data-ad-slot', ads.slots[key]);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      slot.replaceChildren(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* no-op */ }
    } else {
      slot.classList.add('ad-placeholder');
      slot.innerHTML = `<span class="ad-label">${t('ad_label')}</span><span class="ad-reserved">${t('ad_reserved')}</span>`;
    }
  });
}

// ---------- PWA ----------

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(window.location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline support is optional */ });
  });
}

// ---------- header wiring ----------

export function initChrome() {
  applyTheme(getTheme());
  applyLangToDocument();

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => toggleTheme());
  });

  document.querySelectorAll('[data-lang-select]').forEach((sel) => {
    sel.innerHTML = '';
    for (const code of LANGS) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = LANG_LABELS[code];
      sel.appendChild(opt);
    }
    sel.value = getLang();
    sel.setAttribute('aria-label', t('lang_label'));
    sel.addEventListener('change', () => setLang(sel.value));
  });

  // modal openers are delegated so dynamically rendered buttons (result panels, archive lock) work too
  document.addEventListener('click', (e) => {
    const opener = e.target.closest?.('[data-open-plus], [data-open-stats], [data-open-share], [data-open-activate]');
    if (!opener) return;
    e.preventDefault();
    const kind = opener.hasAttribute('data-open-plus') ? 'openPlusModal'
      : opener.hasAttribute('data-open-activate') ? 'openActivateModal'
      : opener.hasAttribute('data-open-stats') ? 'openStatsModal' : 'openShareModal';
    import('./modals.js').then((m) => m[kind]());
  });

  // modal close wiring (delegated)
  document.addEventListener('click', (e) => {
    const closer = e.target.closest?.('[data-close-modal]');
    if (closer) {
      closeModal(closer.closest('.modal')?.id);
      return;
    }
    const backdrop = e.target.classList?.contains('modal-backdrop') ? e.target : null;
    if (backdrop) closeModal(backdrop.closest('.modal')?.id);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllModals();
  });

  on('gridday:lang', () => {
    applyStatic();
    document.querySelectorAll('[data-lang-select]').forEach((sel) => { sel.value = getLang(); });
    mountAds();
  });
  on('gridday:theme', () => { /* pages can listen if needed */ });

  mountAds();
  registerServiceWorker();
}

export function todayKey() {
  return dateKeyUTC(new Date());
}

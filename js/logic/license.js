// GridDay+ license — verify a Gumroad license key and remember the unlocked state on this device.
// Pure logic (no DOM); network access only through the injected fetch function.

export const PLUS_PRODUCT_ID = 'HH-2SVLxFDaqygRCjpiRow==';
export const VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';
export const LICENSE_KEY = 'gridday.plus.v1';

export function emptyLicense() {
  return { active: false, key: '', productId: '', email: '', purchaseId: '', verifiedAt: '' };
}

export function normalizeLicense(raw) {
  const base = emptyLicense();
  if (!raw || typeof raw !== 'object') return base;
  return {
    active: raw.active === true && typeof raw.key === 'string' && raw.key.length > 0,
    key: typeof raw.key === 'string' ? raw.key : '',
    productId: typeof raw.productId === 'string' ? raw.productId : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    purchaseId: typeof raw.purchaseId === 'string' ? raw.purchaseId : '',
    verifiedAt: typeof raw.verifiedAt === 'string' ? raw.verifiedAt : '',
  };
}

export function loadLicense(storage) {
  try {
    const raw = storage?.getItem?.(LICENSE_KEY);
    if (!raw) return emptyLicense();
    return normalizeLicense(JSON.parse(raw));
  } catch {
    return emptyLicense();
  }
}

export function saveLicense(storage, license) {
  try {
    storage?.setItem?.(LICENSE_KEY, JSON.stringify(normalizeLicense(license)));
    return true;
  } catch {
    return false;
  }
}

export function clearLicense(storage) {
  try {
    storage?.removeItem?.(LICENSE_KEY);
  } catch { /* no-op */ }
}

export function isPlusActive(storage) {
  return loadLicense(storage).active === true;
}

export function normalizeLicenseKey(raw) {
  return String(raw ?? '').replace(/\s+/g, '').trim();
}

/** Show only the first and last groups of a key so a screenshot never reveals the whole key. */
export function maskLicenseKey(key) {
  const k = normalizeLicenseKey(key);
  if (k.length <= 8) return k ? '••••' : '';
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

/**
 * Why a Gumroad purchase is no longer valid, or '' when it is active.
 * Covers refunds, chargebacks/disputes and ended/cancelled/failed subscriptions.
 */
export function purchaseInactiveReason(purchase) {
  if (!purchase || typeof purchase !== 'object') return '';
  if (purchase.refunded) return 'refunded';
  if (purchase.chargebacked) return 'chargebacked';
  if (purchase.disputed) return 'disputed';
  if (purchase.subscription_failed_at) return 'subscription_failed';
  if (purchase.subscription_ended_at) return 'subscription_ended';
  if (purchase.subscription_cancelled_at) return 'subscription_cancelled';
  return '';
}

export function licenseFromPurchase(key, purchase, productId) {
  return {
    active: true,
    key,
    productId: purchase?.product_id || productId || PLUS_PRODUCT_ID,
    email: purchase?.email || '',
    purchaseId: purchase?.sale_id || purchase?.id || '',
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * POST the key to Gumroad's license verify endpoint.
 * Resolves to { ok, code, message?, license? }.
 * codes: ok · empty · not_found · wrong_product · refunded · chargebacked · disputed ·
 *        subscription_failed · subscription_ended · subscription_cancelled · network
 */
export async function verifyGriddayPlusKey(rawKey, opts = {}) {
  const key = normalizeLicenseKey(rawKey);
  if (!key) return { ok: false, code: 'empty' };

  const productIds = opts.productIds && opts.productIds.length ? opts.productIds : [opts.productId || PLUS_PRODUCT_ID];
  const verifyUrl = opts.verifyUrl || VERIFY_URL;
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, code: 'network' };

  let res;
  try {
    const body = new URLSearchParams({
      product_id: productIds[0],
      license_key: key,
      increment_uses_count: 'false',
    });
    res = await fetchImpl(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
    });
  } catch {
    return { ok: false, code: 'network' };
  }

  let json = null;
  try { json = await res.json(); } catch { json = null; }

  if (!json || json.success !== true) {
    return { ok: false, code: 'not_found', message: (json && json.message) || '' };
  }

  const purchase = json.purchase && typeof json.purchase === 'object' ? json.purchase : {};
  const pid = purchase.product_id || '';
  if (pid && !productIds.includes(pid)) return { ok: false, code: 'wrong_product' };

  const reason = purchaseInactiveReason(purchase);
  if (reason) return { ok: false, code: reason };

  return { ok: true, code: 'ok', license: licenseFromPurchase(key, purchase, productIds[0]) };
}

/** Human message key for a verify failure code. */
export function licenseErrorKey(code) {
  switch (code) {
    case 'empty': return 'license_err_empty';
    case 'not_found':
    case 'wrong_product': return 'license_err_invalid';
    case 'refunded': return 'license_err_refunded';
    case 'chargebacked':
    case 'disputed': return 'license_err_chargeback';
    case 'subscription_failed':
    case 'subscription_ended':
    case 'subscription_cancelled': return 'license_err_subscription';
    case 'network': return 'license_err_network';
    default: return 'license_err_invalid';
  }
}

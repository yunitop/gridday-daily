/*
 * GridDay site configuration — everything a non-developer might touch lives here.
 *
 * GridDay+ (one-time $2.99: no ads + past puzzle archive):
 *   CHECKOUT_URL is the live Gumroad product page for GridDay+.
 *   If it is ever emptied, the GridDay+ buttons show a "Checkout opens soon" toast.
 *   PLUS_PRODUCT_ID is the Gumroad product_id used to verify license keys
 *   (Gumroad product → Content → License key block).
 *
 * Ads (only after the site is approved):
 *   1. Set ADS.enabled = true
 *   2. Paste the AdSense publisher ID into ADS.client (ca-pub-…)
 *   3. Fill ADS.slots with ad-unit IDs (AdSense → Ads → By ad unit).
 *   4. Add the matching publisher line to ads.txt.
 *   While ADS.enabled is false every .ad-slot shows a small "Reserved ad space" placeholder
 *   and no ad-unit script is requested (only the AdSense site script in the page head).
 */
window.GRIDDAY_CONFIG = {
  siteName: 'GridDay',
  siteUrl: 'https://gridday-daily.vercel.app',

  // GridDay+ — live Gumroad checkout page (https://goodpicklab.gumroad.com/l/gridday-plus)
  CHECKOUT_URL: 'https://goodpicklab.gumroad.com/l/gridday-plus',
  // Gumroad product_id for GridDay+ — used by POST /v2/licenses/verify
  PLUS_PRODUCT_ID: 'HH-2SVLxFDaqygRCjpiRow==',
  PLUS_VERIFY_URL: 'https://api.gumroad.com/v2/licenses/verify',

  // Past puzzle archive: how many past days are listed, and how many are free previews.
  ARCHIVE_DAYS: 90,
  FREE_SAMPLE_DAYS: 3,

  ADS: {
    enabled: false,
    client: '', // e.g. 'ca-pub-0000000000000000'
    slots: {
      bottom: '', // banner above the footer (hub + game pages + archive)
    },
  },
};

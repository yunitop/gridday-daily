/*
 * GridDay site configuration — everything a non-developer might touch lives here.
 *
 * GridDay+ (one-time $2.99: no ads + past puzzle archive):
 *   CHECKOUT_URL is the live Gumroad product page for GridDay+.
 *   If it is ever emptied, the GridDay+ buttons show a "Checkout opens soon" toast.
 *
 * Ads (only after the site is approved):
 *   1. Set ADS.enabled = true
 *   2. Paste the AdSense publisher ID into ADS.client (ca-pub-…)
 *   3. Fill ADS.slots with ad-unit IDs (AdSense → Ads → By ad unit).
 *   4. Add the matching publisher line to ads.txt.
 *   While ADS.enabled is false every .ad-slot shows a small "Reserved ad space" placeholder
 *   and no third-party script is loaded at all (zero external requests).
 */
window.GRIDDAY_CONFIG = {
  siteName: 'GridDay',
  siteUrl: 'https://gridday-daily.vercel.app',

  // GridDay+ — live Gumroad checkout page (https://goodpicklab.gumroad.com/l/gridday-plus)
  CHECKOUT_URL: 'https://goodpicklab.gumroad.com/l/gridday-plus',

  ADS: {
    enabled: false,
    client: '', // e.g. 'ca-pub-0000000000000000'
    slots: {
      bottom: '', // banner above the footer (hub + game pages)
    },
  },
};

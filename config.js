/*
 * GridDay site configuration — everything a non-developer might touch lives here.
 *
 * GridDay+ (one-time $2.99: no ads + past puzzle archive):
 *   Paste the checkout / payment link into CHECKOUT_URL.
 *   While it is empty, the GridDay+ buttons show a "Checkout opens soon" toast.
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

  // GridDay+ — leave empty to show "Checkout opens soon"
  CHECKOUT_URL: '',

  ADS: {
    enabled: false,
    client: '', // e.g. 'ca-pub-0000000000000000'
    slots: {
      bottom: '', // banner above the footer (hub + game pages)
    },
  },
};

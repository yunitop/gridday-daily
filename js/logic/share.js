// GridDay share text — the emoji grid people paste into chats.

import { GAME_IDS, getDay } from './progress.js';

export const GAME_META = {
  sumlock: {
    name: 'SumLock',
    metric: (r) => `${r.timeSec}s`,
  },
  swapword: {
    name: 'SwapWord',
    metric: (r) => `${r.swaps ?? r.moves} swaps`,
  },
  huestep: {
    name: 'HueStep',
    metric: (r) => `${r.moves} moves`,
  },
};

export const EMPTY_SQUARES = ['⬜', '⬜', '⬜'];

/**
 * ```text
 * GridDay #2026-12-22 👑
 * SumLock 🟩🟩🟩 (42s)
 * SwapWord 🟨🟩🟩 (5 swaps)
 * HueStep 🟪🟦🟩 (3 moves)
 * https://gridday-daily.vercel.app
 * ```
 */
export function buildShareText(state, dateKey, siteUrl = '') {
  const { results } = getDay(state, dateKey);
  const allSolved = GAME_IDS.every((g) => Boolean(results[g]));
  const lines = [`GridDay #${dateKey}${allSolved ? ' 👑' : ''}`];
  for (const g of GAME_IDS) {
    const meta = GAME_META[g];
    const r = results[g];
    if (r) {
      const squares = (Array.isArray(r.emojis) && r.emojis.length ? r.emojis : EMPTY_SQUARES).join('');
      lines.push(`${meta.name} ${squares} (${meta.metric(r)})`);
    } else {
      lines.push(`${meta.name} ${EMPTY_SQUARES.join('')}`);
    }
  }
  if (siteUrl) lines.push(siteUrl);
  return lines.join('\n');
}

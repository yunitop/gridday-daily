// HueStep — a shuffled color gradient between two anchor colors.
// Tap-swap tiles until the gradient runs smoothly from start to end.
// Colors are interpolated in OKLab so the steps look perceptually even.

import { makeRng, rngInt, shuffle, weekdayUTC } from './rng.js';

export const GAME_ID = 'huestep';

export const PALETTES = [
  ['#4F46E5', '#22D3EE', 'Indigo to Cyan'],
  ['#7C3AED', '#16A34A', 'Violet to Green'],
  ['#F97316', '#FDE047', 'Orange to Yellow'],
  ['#DB2777', '#8B5CF6', 'Pink to Violet'],
  ['#059669', '#A3E635', 'Emerald to Lime'],
  ['#0EA5E9', '#1E3A8A', 'Sky to Navy'],
  ['#DC2626', '#FB923C', 'Red to Orange'],
  ['#14B8A6', '#F59E0B', 'Teal to Amber'],
  ['#312E81', '#06B6D4', 'Midnight to Aqua'],
  ['#BE185D', '#FBBF24', 'Magenta to Amber'],
  ['#1D4ED8', '#93C5FD', 'Blue to Light Blue'],
  ['#6D28D9', '#F472B6', 'Purple to Pink'],
  ['#065F46', '#6EE7B7', 'Forest to Mint'],
  ['#B45309', '#FEF08A', 'Umber to Light Yellow'],
];

// ---------- color math ----------

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHex([r, g, b]) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055;
  return c * 255;
}

export function rgbToOklab([r, g, b]) {
  const lr = srgbToLinear(r), lg = srgbToLinear(g), lb = srgbToLinear(b);
  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;
  const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

export function oklabToRgb([L, a, b]) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(bl)];
}

/** Interpolate two hex colors in OKLab; t in [0, 1]. Returns #rrggbb. */
export function mixOklab(hexA, hexB, t) {
  const A = rgbToOklab(hexToRgb(hexA));
  const B = rgbToOklab(hexToRgb(hexB));
  const lab = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
  return rgbToHex(oklabToRgb(lab));
}

/** The n tile colors strictly between the two anchors (t = i/(n+1)). */
export function gradientColors(startHex, endHex, n) {
  const out = [];
  for (let i = 1; i <= n; i++) out.push(mixOklab(startHex, endHex, i / (n + 1)));
  return out;
}

/** Contrasting text color (#141414 or #FFFFFF) for a hex background. */
export function textColorOn(hex) {
  const [r, g, b] = hexToRgb(hex);
  const lum = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  return lum > 0.36 ? '#141414' : '#FFFFFF';
}

// ---------- emoji signature for sharing ----------

const EMOJI_REFS = [
  ['🟥', '#E53935'],
  ['🟧', '#FB8C00'],
  ['🟨', '#FDD835'],
  ['🟩', '#43A047'],
  ['🟦', '#1E88E5'],
  ['🟪', '#8E24AA'],
  ['🟫', '#795548'],
  ['⬛', '#212121'],
  ['⬜', '#F5F5F5'],
];

export function colorToEmoji(hex) {
  const lab = rgbToOklab(hexToRgb(hex));
  let best = EMOJI_REFS[0][0];
  let bestD = Infinity;
  for (const [emoji, ref] of EMOJI_REFS) {
    const rl = rgbToOklab(hexToRgb(ref));
    const d = (lab[0] - rl[0]) ** 2 + (lab[1] - rl[1]) ** 2 + (lab[2] - rl[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = emoji;
    }
  }
  return best;
}

/** Three gradient swatches as colored squares — today's signature line. */
export function hueEmojis(startHex, endHex) {
  return [0, 0.5, 1].map((t) => colorToEmoji(mixOklab(startHex, endHex, t)));
}

// ---------- puzzle logic ----------

export function tileCountForDate(dateKey) {
  const dow = weekdayUTC(dateKey); // 0 Sun … 6 Sat
  if (dow === 1 || dow === 2) return 6; // Mon, Tue
  if (dow === 3 || dow === 4 || dow === 5) return 7; // Wed–Fri
  return 8; // Sat, Sun
}

/** Cycles of the permutation order[i] = tile id sitting at position i. */
export function countCycles(order) {
  const seen = new Array(order.length).fill(false);
  let cycles = 0;
  for (let i = 0; i < order.length; i++) {
    if (seen[i]) continue;
    cycles++;
    let j = i;
    while (!seen[j]) {
      seen[j] = true;
      j = order[j];
    }
  }
  return cycles;
}

export function optimalMoves(order) {
  return order.length - countCycles(order);
}

export function isHueSorted(order) {
  for (let i = 0; i < order.length; i++) if (order[i] !== i) return false;
  return true;
}

/** Swap positions to sort `order` into [0,1,2,…]; minimum number of swaps. */
export function solveHuestep(order) {
  const s = order.slice();
  const swaps = [];
  for (let i = 0; i < s.length; i++) {
    while (s[i] !== i) {
      const j = s[i];
      [s[i], s[j]] = [s[j], s[i]];
      swaps.push([i, j]);
    }
  }
  return swaps;
}

export function generateHuestep(dateKey) {
  const rng = makeRng(GAME_ID, dateKey);
  const n = tileCountForDate(dateKey);
  const [start, end, name] = PALETTES[rngInt(rng, PALETTES.length)];
  const colors = gradientColors(start, end, n);

  const minMoves = n === 6 ? 3 : 4;
  const maxMoves = n === 6 ? 4 : n === 7 ? 5 : 6;
  const base = Array.from({ length: n }, (_, i) => i);

  let order = null;
  let fallback = null;
  for (let attempt = 0; attempt < 900; attempt++) {
    const perm = shuffle(rng, base);
    if (isHueSorted(perm)) continue;
    const moves = optimalMoves(perm);
    if (moves < 2) continue;
    if (!fallback) fallback = perm;
    if (moves >= minMoves && moves <= maxMoves) {
      order = perm;
      break;
    }
  }
  const permutation = order || fallback || shuffle(rng, base);

  return {
    game: GAME_ID,
    date: dateKey,
    n,
    start,
    end,
    paletteName: name,
    colors, // colors[tileId]
    permutation, // tile id at each position
    optimal: optimalMoves(permutation),
  };
}

export function createState(puzzle) {
  return {
    order: puzzle.permutation.slice(),
    selected: null,
    moves: 0,
    solved: false,
  };
}

export function swapHueTiles(state, puzzle, i, j) {
  if (state.solved || i === j) return state;
  const order = state.order.slice();
  [order[i], order[j]] = [order[j], order[i]];
  return {
    ...state,
    order,
    selected: null,
    moves: state.moves + 1,
    solved: isHueSorted(order),
  };
}

/** Tap interaction: first tap selects a position, second tap swaps. */
export function tapHueTile(state, puzzle, pos) {
  if (state.solved) return state;
  if (state.selected === null) return { ...state, selected: pos };
  if (state.selected === pos) return { ...state, selected: null };
  return swapHueTiles(state, puzzle, state.selected, pos);
}

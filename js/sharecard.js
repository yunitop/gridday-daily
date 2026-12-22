// GridDay share cards — 9:16 story and 1:1 square PNGs drawn on a canvas.
// No dependencies, works offline; the same canvas is previewed in the Share modal.

import { GAME_IDS, getDay } from './logic/progress.js';
import { GAME_META } from './logic/share.js';

const PAPER = '#FAF9F6';
const INK = '#141414';
const MUTED = '#6b675f';
const RULE = '#e0dcd2';
const CARD = '#FFFFFF';

const EMOJI_FILL = {
  '🟩': '#16A34A',
  '🟨': '#EAB308',
  '🟪': '#7C3AED',
  '🟦': '#3B82F6',
  '🟧': '#F97316',
  '🟥': '#DC2626',
  '🟫': '#8D6E63',
  '⬛': '#1F1F1F',
  '⬜': '#E4E1D8',
};

const FONT_SERIF = 'Georgia, "Times New Roman", "Iowan Old Style", serif';
const FONT_SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function enDate(dateKey) {
  const d = new Date(`${dateKey}T00:00:00Z`);
  try {
    return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(d);
  } catch {
    return dateKey;
  }
}

function drawBrandMark(ctx, cx, y, scale = 1) {
  // 2×2 tile mark: green, amber, indigo, ink.
  const s = 34 * scale;
  const gap = 8 * scale;
  const total = s * 2 + gap;
  const x0 = cx - total / 2;
  const colors = ['#16A34A', '#D97706', '#4F46E5', '#141414'];
  colors.forEach((c, i) => {
    const x = x0 + (i % 2) * (s + gap);
    const yy = y + Math.floor(i / 2) * (s + gap);
    ctx.fillStyle = c;
    roundRect(ctx, x, yy, s, s, 9 * scale);
    ctx.fill();
  });
  return total;
}

function drawDoubleRule(ctx, cx, y, width) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - width / 2, y);
  ctx.lineTo(cx + width / 2, y);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - width / 2, y + 12);
  ctx.lineTo(cx + width / 2, y + 12);
  ctx.stroke();
}

function drawSquares(ctx, emojis, x, y, size, gap) {
  const list = Array.isArray(emojis) && emojis.length ? emojis : ['⬜', '⬜', '⬜'];
  list.forEach((e, i) => {
    ctx.fillStyle = EMOJI_FILL[e] || EMOJI_FILL['⬜'];
    roundRect(ctx, x + i * (size + gap), y, size, size, size * 0.22);
    ctx.fill();
  });
  return list.length * size + (list.length - 1) * gap;
}

function drawCrown(ctx, cx, cy, size) {
  // Simple vector crown
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.5, cy + size * 0.28);
  ctx.lineTo(cx - size * 0.56, cy - size * 0.28);
  ctx.lineTo(cx - size * 0.24, cy - size * 0.02);
  ctx.lineTo(cx, cy - size * 0.42);
  ctx.lineTo(cx + size * 0.24, cy - size * 0.02);
  ctx.lineTo(cx + size * 0.56, cy - size * 0.28);
  ctx.lineTo(cx + size * 0.5, cy + size * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FBBF24';
  for (const [dx, dy] of [[-0.56, -0.28], [0, -0.42], [0.56, -0.28]]) {
    ctx.beginPath();
    ctx.arc(cx + dx * size, cy + dy * size, size * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#B45309';
  roundRect(ctx, cx - size * 0.5, cy + size * 0.26, size, size * 0.14, size * 0.05);
  ctx.fill();
}

function drawRows(ctx, state, dateKey, opts) {
  const { x, y, width, rowH, nameSize, squareSize, metricSize } = opts;
  const { results } = getDay(state, dateKey);
  GAME_IDS.forEach((g, i) => {
    const ry = y + i * rowH;
    const r = results[g] || null;
    ctx.fillStyle = r ? CARD : 'rgba(255,255,255,0.55)';
    roundRect(ctx, x, ry, width, rowH - 18, 26);
    ctx.fill();
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Game name
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${nameSize}px ${FONT_SERIF}`;
    ctx.fillText(GAME_META[g].name, x + 44, ry + (rowH - 18) / 2 + 2);

    // Squares
    ctx.font = `600 ${metricSize}px ${FONT_SANS}`;
    const sq = squareSize;
    const gap = sq * 0.16;
    const sqW = sq * 3 + gap * 2;
    const sqX = x + width - 44 - sqW - 250;
    drawSquares(ctx, r?.emojis, sqX, ry + (rowH - 18) / 2 - sq / 2, sq, gap);

    // Metric
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'right';
    ctx.font = `600 ${metricSize}px ${FONT_SANS}`;
    const metric = r ? `(${GAME_META[g].metric(r)})` : '—';
    ctx.fillText(metric, x + width - 44, ry + (rowH - 18) / 2 + 2);
  });
}

/**
 * Draw the share card for a day's results.
 * ratio: '916' → 1080×1920, '11' → 1080×1080.
 */
export function drawShareCard(state, dateKey, ratio = '916', siteUrl = '') {
  const W = 1080;
  const H = ratio === '11' ? 1080 : 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const { results } = getDay(state, dateKey);
  const solved = GAME_IDS.filter((g) => Boolean(results[g])).length;
  const allSolved = solved === GAME_IDS.length;
  const crownHere = state.streak?.lastCrown === dateKey;
  const streak = crownHere ? state.streak.current : 0;

  // Paper
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Border frame
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  roundRect(ctx, 40, 40, W - 80, H - 80, 28);
  ctx.stroke();

  const cx = W / 2;

  if (ratio === '11') {
    drawBrandMark(ctx, cx, 96, 0.8);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `900 118px ${FONT_SERIF}`;
    ctx.fillText('GridDay', cx, 268);
    drawDoubleRule(ctx, cx, 296, 560);
    ctx.font = `600 34px ${FONT_SANS}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(enDate(dateKey), cx, 356);

    if (allSolved) {
      drawCrown(ctx, cx - 110, 430, 62);
      ctx.fillStyle = INK;
      ctx.font = `700 44px ${FONT_SERIF}`;
      ctx.textAlign = 'left';
      ctx.fillText(streak > 1 ? `Daily Crown · ${streak}-day streak` : 'Daily Crown', cx - 66, 444);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = INK;
      ctx.font = `700 42px ${FONT_SERIF}`;
      ctx.fillText(`${solved} of 3 solved today`, cx, 444);
    }

    drawRows(ctx, state, dateKey, { x: 90, y: 496, width: W - 180, rowH: 150, nameSize: 46, squareSize: 40, metricSize: 30 });
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.font = `600 30px ${FONT_SANS}`;
    ctx.fillText(siteUrl.replace(/^https?:\/\//, ''), cx, H - 78);
    return canvas;
  }

  // ---- 9:16 story ----
  drawBrandMark(ctx, cx, 132, 1.05);
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 30px ${FONT_SANS}`;
  ctx.fillText('D A I L Y   P U Z Z L E   E D I T I O N', cx, 362);

  ctx.fillStyle = INK;
  ctx.font = `900 224px ${FONT_SERIF}`;
  ctx.fillText('GridDay', cx, 566);
  drawDoubleRule(ctx, cx, 610, 760);

  ctx.fillStyle = INK;
  ctx.font = `600 48px ${FONT_SERIF}`;
  ctx.fillText(enDate(dateKey), cx, 706);

  // Crown / progress block
  const blockY = 900;
  if (allSolved) {
    drawCrown(ctx, cx, blockY - 28, 120);
    ctx.fillStyle = INK;
    ctx.font = `700 64px ${FONT_SERIF}`;
    ctx.fillText('Daily Crown', cx, blockY + 86);
    ctx.fillStyle = MUTED;
    ctx.font = `600 40px ${FONT_SANS}`;
    ctx.fillText(streak > 1 ? `${streak}-day streak` : '1-day streak', cx, blockY + 148);
  } else {
    ctx.fillStyle = INK;
    ctx.font = `700 64px ${FONT_SERIF}`;
    ctx.fillText(`${solved} of 3 solved`, cx, blockY + 20);
    ctx.fillStyle = MUTED;
    ctx.font = `600 38px ${FONT_SANS}`;
    ctx.fillText('Three tiny puzzles, one new set every day.', cx, blockY + 86);
  }

  drawRows(ctx, state, dateKey, { x: 96, y: 1110, width: W - 192, rowH: 186, nameSize: 62, squareSize: 56, metricSize: 38 });

  // Footer
  ctx.fillStyle = INK;
  ctx.font = `700 44px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('Play free every day', cx, H - 190);
  ctx.fillStyle = MUTED;
  ctx.font = `600 38px ${FONT_SANS}`;
  ctx.fillText(siteUrl.replace(/^https?:\/\//, ''), cx, H - 126);

  return canvas;
}

export function shareCardDataUrl(state, dateKey, ratio = '916', siteUrl = '') {
  return drawShareCard(state, dateKey, ratio, siteUrl).toDataURL('image/png');
}

/** Draw the card and trigger a PNG download. Resolves to the file name. */
export function downloadShareCard(state, dateKey, ratio = '916', siteUrl = '') {
  const canvas = drawShareCard(state, dateKey, ratio, siteUrl);
  const filename = `gridday-${dateKey}-${ratio === '11' ? '1x1' : '9x16'}.png`;
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Could not create share card'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve(filename);
    }, 'image/png');
  });
}

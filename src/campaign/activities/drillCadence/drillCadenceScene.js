/**
 * Top-down parade deck for close order drill: asphalt, painted boundary, reviewing stand,
 * a platoon of tiny recruits (one of them you) and the drill instructor beside it.
 */
import { createBuffer, px } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';

export const DECK_W = 160;
export const DECK_H = 80;
/** Where recruit positions may go on the deck. */
export const DECK_BOUNDS = { x0: 10, x1: 150, y0: 14, y1: 75 };

/** N, E, S, W as screen vectors (y grows down). */
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

const CAMO = '#5a6a3a';
const CAMO_DARK = '#3e4a28';
const COVER = '#4a5a2e';
const BOOT = '#a8865a';
const DI_COVER = '#a07a44';
const DI_BRIM = '#7a5a2e';
const YOU = '#ffd94a';

export function buildParadeDeck() {
  const { canvas, ctx: g } = createBuffer(DECK_W, DECK_H);
  px(g, 0, 0, '#62666c', DECK_W, DECK_H);
  // Asphalt speckle
  for (let i = 0; i < 260; i++) {
    const x = (i * 37) % DECK_W;
    const y = (i * 53 + Math.floor(i / 7)) % DECK_H;
    px(g, x, y, i % 3 ? '#5a5e64' : '#6c7076');
  }
  // Reviewing stand along the top
  px(g, 0, 0, '#8a7a5a', DECK_W, 7);
  for (let y = 1; y < 7; y += 2) px(g, 0, y, '#6a5c42', DECK_W, 1);
  px(g, 60, 0, '#b8b0a0', 40, 7);
  px(g, 60, 6, '#8a8478', 40, 1);
  px(g, 79, 0, '#d8d8d8', 1, 6);
  px(g, 80, 0, '#c82020', 4, 2);
  px(g, 80, 2, '#f0f0f0', 4, 1);
  px(g, 0, 7, '#4a4e54', DECK_W, 1);
  // Painted boundary and guide marks
  const { x0, x1, y0, y1 } = DECK_BOUNDS;
  px(g, x0 - 4, y0 - 4, '#d8d8d0', x1 - x0 + 8, 1);
  px(g, x0 - 4, y1 + 3, '#d8d8d0', x1 - x0 + 8, 1);
  px(g, x0 - 4, y0 - 4, '#d8d8d0', 1, y1 - y0 + 8);
  px(g, x1 + 3, y0 - 4, '#d8d8d0', 1, y1 - y0 + 8);
  for (let x = x0 + 6; x < x1; x += 16) {
    px(g, x, y0 - 3, '#c8b850', 1, 2);
    px(g, x, y1 + 1, '#c8b850', 1, 2);
  }
  for (let y = y0 + 6; y < y1; y += 16) {
    px(g, x0 - 3, y, '#c8b850', 2, 1);
    px(g, x1 + 1, y, '#c8b850', 2, 1);
  }
  return canvas;
}

/** Plot in a recruit's own frame (lx to his right, ly negative = ahead) for facing `dir`. */
function plotter(g, x, y, dir) {
  return (lx, ly, color, w = 1, h = 1) => {
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < h; j++) {
        const a = lx + i;
        const b = ly + j;
        const [sx, sy] = [[a, b], [-b, a], [-a, -b], [b, -a]][dir];
        px(g, x + sx, y + sy, color);
      }
    }
  };
}

/**
 * One recruit from above: shoulders across, cover on top, boots trailing.
 * @param {{ x: number, y: number, dir: number, marching: boolean, foot: number, you?: boolean, jitter?: number }} r
 */
export function drawRecruitTop(g, r, t) {
  const x = Math.round(r.x) + (r.jitter ?? 0);
  const y = Math.round(r.y);
  const p = plotter(g, x, y, r.dir);
  px(g, x - 2, y + 1, 'rgba(0, 0, 0, 0.25)', 5, 2);
  if (r.marching) p(r.foot ? 0 : -1, 2, BOOT);
  else { p(-1, 2, BOOT); p(0, 2, BOOT); }
  p(-2, 0, CAMO, 4, 2);
  p(-2, 1, CAMO_DARK, 4, 1);
  p(-1, -1, COVER, 2, 2);
  if (r.you) {
    const bob = Math.floor(t / 300) % 2;
    px(g, x - 1, y - 6 - bob, YOU, 3, 1);
    px(g, x, y - 5 - bob, YOU);
  }
}

/** Drill instructor from above: campaign cover with its wide brim. */
export function drawDITop(g, x, y, dir, marching, foot) {
  const p = plotter(g, Math.round(x), Math.round(y), dir);
  px(g, Math.round(x) - 2, Math.round(y) + 1, 'rgba(0, 0, 0, 0.25)', 6, 2);
  if (marching) p(foot ? 0 : -1, 2, '#3a3a3a');
  p(-2, 0, CAMO, 4, 2);
  p(-2, -2, DI_BRIM, 4, 4);
  p(-1, -1, DI_COVER, 2, 2);
}

/** Two footprints, bottom-left: the foot striking now is lit; `ring` marks the step to execute on. */
export function drawFootfall(g, foot, beatPulse, ring) {
  const bx = 4;
  const by = DECK_H - 9;
  px(g, bx - 1, by - 1, 'rgba(0, 0, 0, 0.45)', 15, 10);
  for (const i of [0, 1]) {
    const x = bx + i * 7;
    const lit = foot === i && beatPulse;
    px(g, x, by, lit ? '#f8f8f0' : '#8a8e96', 5, 7);
    px(g, x + 1, by + 1, lit ? '#14141f' : '#4a4e54', 3, 5);
    if (ring === i) {
      px(g, x - 1, by - 1, YOU, 7, 1);
      px(g, x - 1, by + 7, YOU, 7, 1);
      px(g, x - 1, by - 1, YOU, 1, 9);
      px(g, x + 5, by - 1, YOU, 1, 9);
    }
  }
}

/** Speech bubble kept on the deck. */
export function drawDeckBubble(g, text, x, y, color) {
  const w = textWidth(text) + 5;
  const bx = Math.max(1, Math.min(DECK_W - w - 1, Math.round(x - w / 2)));
  const by = Math.max(8, Math.min(DECK_H - 12, Math.round(y)));
  drawBubble(g, text, { x: bx, y: by, tailX: Math.round(x), color });
}

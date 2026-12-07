/**
 * Drill instructor voice for canvas scenes: 3×5 pixel font, speech bubbles, the countdown
 * to ZERO, and the EARS / EYEBALLS callouts recruits must answer.
 */
import { px } from './pixelArt.js';

const GLYPHS = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['10001', '11011', '10101', '10001', '10001'],
  N: ['101', '111', '111', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['110', '101', '110', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['10001', '10001', '10101', '11011', '10001'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  '.': ['0', '0', '0', '0', '1'],
  ':': ['0', '1', '0', '1', '0'],
  Z: ['111', '001', '010', '100', '111'],
  '!': ['1', '1', '1', '0', '1'],
  '?': ['111', '001', '010', '000', '010'],
  ',': ['0', '0', '0', '1', '1'],
  ' ': ['00', '00', '00', '00', '00']
};
const BLANK = ['000', '000', '000', '000', '000'];
const GLYPH_H = 5;

/** Callouts a D.I. throws at the platoon, with the one correct reply. */
export const DI_CALLOUTS = [
  { id: 'ears', call: 'EARS!', reply: 'OPEN, SIR!' },
  { id: 'eyeballs', call: 'EYEBALLS!', reply: 'CLICK!' }
];

const COUNT_WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];

/** "FIVE!" … "ZERO!" for status lines. */
export function countWord(n) {
  return `${COUNT_WORDS[n] ?? n}!`;
}

/** Bubble text for a count: digits, then ZERO! spelled out. */
export function countText(n) {
  return n <= 0 ? 'ZERO!' : `${n}!`;
}

export function textWidth(text) {
  let w = 0;
  for (const ch of String(text).toUpperCase()) w += (GLYPHS[ch] ?? BLANK)[0].length + 1;
  return Math.max(0, w - 1);
}

export function drawPixelText(g, text, x, y, color) {
  let cx = Math.round(x);
  for (const ch of String(text).toUpperCase()) {
    const glyph = GLYPHS[ch] ?? BLANK;
    for (let row = 0; row < GLYPH_H; row++) {
      for (let col = 0; col < glyph[row].length; col++) {
        if (glyph[row][col] === '1') px(g, cx + col, Math.round(y) + row, color);
      }
    }
    cx += glyph[0].length + 1;
  }
}

/**
 * Speech bubble with a one-pixel tail dropping toward the speaker.
 * @param {{ x: number, y: number, tailX: number, color?: string, fill?: string, border?: string }} opts
 */
export function drawBubble(g, text, { x, y, tailX, color = '#14141f', fill = '#f8f8f0', border = '#14141f' }) {
  const w = textWidth(text) + 5;
  const h = GLYPH_H + 4;
  const bx = Math.round(x);
  const by = Math.round(y);
  px(g, bx + 1, by, border, w - 2, 1);
  px(g, bx + 1, by + h - 1, border, w - 2, 1);
  px(g, bx, by + 1, border, 1, h - 2);
  px(g, bx + w - 1, by + 1, border, 1, h - 2);
  px(g, bx + 1, by + 1, fill, w - 2, h - 2);
  const tx = Math.max(bx + 2, Math.min(bx + w - 3, Math.round(tailX)));
  px(g, tx, by + h - 1, fill, 2, 1);
  px(g, tx, by + h, border, 2, 1);
  px(g, tx + (tailX < tx ? -1 : 2), by + h + 1, border, 1, 1);
  drawPixelText(g, text, bx + 3, by + 2, color);
  return { w, h };
}

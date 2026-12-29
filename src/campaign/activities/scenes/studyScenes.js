/**
 * Quiet-hour scenes.
 * Letter Home (runChoiceRounds): the recruit sits on the deck against his footlocker, pad on
 * his knee. He thinks over each question, then writes; a close-up of the page fills in line
 * by line, and a bad answer gets scratched out.
 * Core Values class: a squad seen from the back of the classroom, the D.I. at the chalkboard.
 * You are the marked recruit in the front row and stand to answer.
 * Native 160×80 canvas.
 */
import { createPixelStage, createBuffer, spriteFromRows, drawLine, px, recruitColors, shade } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { buildSquadBay, drawDrillInstructor, headShape, CAMO, CAMO_TILE } from './receivingScenes.js';

const W = 160;
const H = 80;
const ACCENT = '#ffd94a';
const EYE = '#14141f';
const SHIRT = '#4d5a33';
const BOOT = '#8a7050';
const INK = '#203060';
const PAPER = '#f4f0e0';

// --- Letter Home ---

const PAGE = { x: 102, y: 6, w: 52, h: 68 };
const RULE_GAP = 7;
const FIRST_RULE = PAGE.y + 17;
const LINES_PER_ANSWER = 2;
const WRITE_MS = 1100;

function buildFieldCamp() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#a8c4d8', W, 30);
  px(g, 0, 24, '#c4d4dc', W, 6);
  // Tent wall and sandbags behind the recruit
  px(g, 0, 22, '#5e6440', 100, 36);
  for (let x = 6; x < 100; x += 18) px(g, x, 22, '#4e5434', 1, 36);
  px(g, 0, 22, '#6e7450', 100, 2);
  for (let row = 0; row < 3; row++) {
    for (let x = (row % 2) * 5; x < 100; x += 10) px(g, x, 46 + row * 4, row % 2 ? '#b4a078' : '#a8946c', 9, 4);
  }
  px(g, 0, 58, '#8a7a58', W, H - 58);
  for (let i = 0; i < 60; i++) px(g, (i * 37) % W, 59 + ((i * 13) % 21), i % 2 ? '#7a6a4a' : '#9a8a66');
  return canvas;
}

function drawFootlocker(g) {
  px(g, 20, 59, '#2f3a24', 24, 15);
  px(g, 20, 59, '#46553a', 24, 2);
  px(g, 20, 64, '#26301e', 24, 1);
  px(g, 31, 62, '#c8a848', 2, 3);
  px(g, 19, 73, 'rgba(0, 0, 0, 0.3)', 26, 2);
}

/** Seated recruit, facing right; `hand` is where the pen hand is ([x, y]). */
function drawSeatedWriter(g, camo, colors, field, hand, t) {
  const skinShade = shade(colors.skin, 0.78);
  px(g, 40, 73, 'rgba(0, 0, 0, 0.3)', 32, 2);
  // Seat and legs: knees drawn up, boots flat on the deck
  px(g, 42, 67, camo, 9, 6);
  for (let d = 0; d < 4; d++) drawLine(g, 46, 69 + d, 59, 56 + d, camo);
  for (let d = 0; d < 4; d++) drawLine(g, 59 + d, 57, 61 + d, 71, camo);
  px(g, 59, 57, shade(SHIRT, 0.6), 1, 1);
  px(g, 60, 70, BOOT, 8, 3);
  px(g, 60, 72, shade(BOOT, 0.7), 8, 1);
  // Torso, hunched over the pad
  for (let y = 51; y <= 67; y++) {
    const lean = Math.round((67 - y) / 16 * 3);
    px(g, 42 + lean, y, SHIRT, 8, 1);
    px(g, 42 + lean, y, shade(SHIRT, 0.8), 1, 1);
  }
  // Head bowed toward the page
  const hx = 46;
  const hy = 42;
  px(g, hx + 2, hy + 8, skinShade, 3, 2);
  headShape(g, hx, hy, 8, 9, colors.skin);
  if (field) {
    px(g, hx, hy, colors.hair, 8, 2);
    px(g, hx, hy + 2, colors.hair, 3, 2);
  } else {
    px(g, hx + 1, hy, shade(colors.skin, 0.8), 6, 1);
    px(g, hx, hy + 1, shade(colors.skin, 0.88), 8, 1);
  }
  px(g, hx + 2, hy + 4, skinShade, 2, 2);
  px(g, hx + 6, hy + 5, EYE);
  px(g, hx + 7, hy + 7, skinShade, 1, 1);
  // Pad propped on the knees, far hand holding the top
  for (let d = 0; d < 4; d++) drawLine(g, 51 + d, 62, 57 + d, 53, PAPER);
  drawLine(g, 53, 61, 58, 54, '#b8c8e0');
  drawLine(g, 51, 62, 54, 62, '#c8c0a0');
  px(g, 59, 52, skinShade, 2, 2);
  // Writing arm: shoulder, elbow, hand, pen
  const [hxp, hyp] = hand;
  const elbow = [47, 60];
  drawLine(g, 47, 53, elbow[0], elbow[1], SHIRT, 2);
  drawLine(g, elbow[0], elbow[1], hxp, hyp, colors.skin, 2);
  px(g, hxp, hyp - 1, colors.skin, 2, 2);
  drawLine(g, hxp + 2, hyp - 1, hxp + 4, hyp - 4, INK);
  if (Math.floor(t / 700) % 9 === 0) px(g, hx + 6, hy + 5, skinShade);
}

function makeLine(index, crossed) {
  const y = FIRST_RULE + index * RULE_GAP - 1;
  const left = PAGE.x + 6 + (index % LINES_PER_ANSWER === 0 ? 3 : 0);
  const right = PAGE.x + PAGE.w - 4 - Math.floor(Math.random() * 8);
  const words = [];
  for (let x = left; x < right;) {
    const len = 3 + Math.floor(Math.random() * 7);
    words.push([x, Math.min(len, right - x)]);
    x += len + 2;
  }
  return { y, left, right, words, crossed, seed: Math.random() * 10, progress: 0 };
}

function drawInkLine(g, line) {
  const head = line.left + (line.right - line.left) * line.progress;
  for (const [x0, len] of line.words) {
    for (let x = x0; x < x0 + len && x < head; x++) {
      const wave = Math.sin(x * 1.7 + line.seed) > 0.3 ? -1 : 0;
      px(g, x, line.y + wave, INK);
      if (Math.sin(x * 0.9 + line.seed * 2) > 0.75) px(g, x, line.y - 2, INK);
    }
  }
  if (line.crossed && line.progress >= 1) drawLine(g, line.left - 1, line.y - 1, line.right, line.y, '#2a2a40');
  return head;
}

function drawPage(g, lines, greeting) {
  const { x, y, w, h } = PAGE;
  px(g, x + 2, y + 2, 'rgba(0, 0, 0, 0.35)', w, h);
  px(g, x, y, PAPER, w, h);
  px(g, x, y, '#d8d0b0', w, 1);
  px(g, x + 4, y, '#e0a0a0', 1, h);
  for (let ry = FIRST_RULE; ry < y + h - 2; ry += RULE_GAP) px(g, x + 1, ry, '#b8c8e0', w - 2, 1);
  drawPixelText(g, greeting, x + 7, y + 6, INK);
  let head = null;
  for (const line of lines) {
    const hx = drawInkLine(g, line);
    if (line.progress < 1 && line.progress > 0) head = [hx, line.y];
  }
  return head;
}

/** Big pen hand over the page close-up. */
function drawPagePen(g, colors, head) {
  const [x, y] = head;
  drawLine(g, x + 1, y - 2, x + 7, y - 11, '#3050a0');
  drawLine(g, x + 2, y - 2, x + 8, y - 11, INK);
  px(g, x, y - 1, '#c8c8d0', 2, 1);
  px(g, x + 3, y - 7, colors.skin, 6, 3);
  px(g, x + 5, y - 9, colors.skin, 6, 4);
  px(g, x + 5, y - 6, shade(colors.skin, 0.8), 6, 1);
  px(g, x + 3, y - 7, shade(colors.skin, 0.85), 1, 3);
}

/**
 * @param {{ field?: boolean, greeting?: string }} [opts]
 */
export function createLetterScene({ field = false, greeting = 'DEAR MOM,' } = {}) {
  let stage = null;
  let g = null;
  let backdrop = null;
  let camo = null;
  let colors = null;
  let t = 0;
  let mode = 'think';
  const lines = [];
  let written = 0;

  function render() {
    g.drawImage(backdrop, 0, 0);
    drawFootlocker(g);
    let hand;
    if (mode === 'write') {
      const k = (t % 500) / 500;
      hand = [52 + Math.round(k * 3), 59 - Math.round(k * 4) + (Math.floor(t / 70) % 2)];
    } else {
      hand = [51, 50 + (Math.floor(t / 400) % 2)];
    }
    drawSeatedWriter(g, camo, colors, field, hand, t);
    const head = drawPage(g, lines, greeting);
    if (head) drawPagePen(g, colors, head);
    else drawPagePen(g, colors, [PAGE.x + PAGE.w - 10, PAGE.y + PAGE.h - 4]);
  }

  function write(crossed) {
    for (let i = 0; i < LINES_PER_ANSWER; i++) lines.push(makeLine(written + i, crossed));
    written += LINES_PER_ANSWER;
    mode = 'write';
  }

  return {
    holdMs: 1300,

    mount(el, character) {
      colors = recruitColors(character);
      stage = createPixelStage(el, W, H);
      g = stage.ctx;
      backdrop = field ? buildFieldCamp() : buildSquadBay();
      camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
      render();
    },

    onPrep() {
      mode = 'think';
    },

    onHit() {
      write(false);
    },

    onMiss() {
      write(true);
    },

    onTick(dt) {
      if (!stage) return;
      dt = Math.min(dt, 50);
      t += dt;
      const active = lines.find(l => l.progress < 1);
      if (active) {
        active.progress = Math.min(1, active.progress + dt / (WRITE_MS / LINES_PER_ANSWER));
      } else if (mode === 'write') {
        mode = 'think';
      }
      render();
    },

    dispose() {
      stage?.canvas.remove();
      stage = null;
    }
  };
}

// --- Core Values classroom ---

const BOARD = { x: 50, y: 5, w: 88, h: 30 };
const BACK_ROW = [44, 68, 92, 116, 140];
const FRONT_ROW = [32, 56, 80, 104, 128];
const PLAYER_SEAT = 2;
const SKINS = ['#e0b08a', '#8a5a3a', '#c68e5e', '#f0c8a0', '#6a4028', '#d4a070', '#a8724a', '#e8bc94', '#9a6440'];
const DI_LIFT = 20;

function buildClassroom() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#c9c2a8', W, 50);
  px(g, 0, 0, '#b4ad94', W, 2);
  px(g, 0, 46, '#8a8470', W, 4);
  px(g, 0, 50, '#7a6a50', W, H - 50);
  g.fillStyle = 'rgba(0, 0, 0, 0.08)';
  for (let y = 54; y < H; y += 6) g.fillRect(0, y, W, 1);
  // Chalkboard
  const { x, y, w, h } = BOARD;
  px(g, x - 2, y - 2, '#6a4a2a', w + 4, h + 4);
  px(g, x, y, '#2f4a3a', w, h);
  px(g, x, y + h, '#8a6a42', w, 2);
  px(g, x + 6, y + h, '#f0f0e8', 4, 1);
  px(g, x + 14, y + h, '#e8d070', 3, 1);
  // Clock and the colors
  px(g, 14, 8, '#f0f0e8', 8, 8);
  px(g, 14, 8, '#3a3a3a', 8, 1);
  px(g, 17, 10, '#14141f', 1, 3);
  px(g, 17, 12, '#14141f', 3, 1);
  px(g, 148, 6, '#d4b040', 1, 40);
  px(g, 149, 8, '#c02028', 10, 12);
  px(g, 152, 11, ACCENT, 4, 5);
  return canvas;
}

function drawDesk(g, x, y) {
  px(g, x - 10, y, '#8a6a42', 20, 2);
  px(g, x - 10, y + 2, '#6a4e2e', 20, 1);
  px(g, x - 9, y + 3, '#4a4a4a', 1, 8);
  px(g, x + 8, y + 3, '#4a4a4a', 1, 8);
}

/** Recruit seen from behind; `stand` lifts him out of the seat, `turn` glances left/right. */
function drawBackRecruit(g, camo, x, headY, skin, { stand = 0, turn = 0, flinch = 0 } = {}) {
  const jit = flinch > 0 ? (Math.floor(flinch / 40) % 2 ? 1 : -1) : 0;
  const cx = x + jit;
  const hy = headY - stand;
  g.fillStyle = camo;
  g.fillRect(cx - 7, hy + 9, 14, 9 + stand);
  px(g, cx - 7, hy + 9, 'rgba(0, 0, 0, 0.2)', 1, 9 + stand);
  px(g, cx - 2, hy + 8, shade(skin, 0.8), 4, 2);
  headShape(g, cx - 4 + turn, hy, 8, 9, skin);
  px(g, cx - 5 + turn, hy + 4, skin, 1, 2);
  px(g, cx + 4 + turn, hy + 4, shade(skin, 0.85), 1, 2);
  px(g, cx - 3 + turn, hy, shade(skin, 0.82), 6, 2);
  if (stand > 0) {
    // Standing at attention: arms at the seams
    g.fillStyle = camo;
    g.fillRect(cx - 9, hy + 10, 2, 9);
    g.fillRect(cx + 7, hy + 10, 2, 9);
  }
}

export function createClassroomScene() {
  let stage = null;
  let g = null;
  let backdrop = null;
  let camo = null;
  let playerSkin = '#c68e5e';
  let t = 0;
  let boardText = 'LEADERSHIP';
  let boardLines = 3;
  const di = { x: 32, tx: 32, yell: false, mouth: 0, point: false };
  const say = { text: '', ms: 0, color: EYE };
  const player = { stand: 0, flinch: 0, standMs: 0 };
  const turns = new Map();

  function speak(text, ms, color = EYE, mouth = 1) {
    Object.assign(say, { text, ms, color });
    di.yell = true;
    di.mouth = mouth;
  }

  function render() {
    g.drawImage(backdrop, 0, 0);
    const tw = textWidth(boardText);
    drawPixelText(g, boardText, BOARD.x + Math.round((BOARD.w - tw) / 2), BOARD.y + 5, '#f0f0e8');
    for (let i = 0; i < boardLines; i++) {
      const y = BOARD.y + 15 + i * 5;
      for (let x = BOARD.x + 8; x < BOARD.x + BOARD.w - 10 - (i * 13) % 20; x += 1) {
        if (Math.sin(x * 1.3 + i * 4) > -0.4) px(g, x, y + (Math.sin(x * 2.1 + i) > 0.6 ? -1 : 0), 'rgba(240, 240, 232, 0.55)');
      }
    }

    g.save();
    g.translate(0, -DI_LIFT);
    drawDrillInstructor(g, camo, t, di);
    g.restore();

    BACK_ROW.forEach((x, i) => {
      drawDesk(g, x, 58);
      drawBackRecruit(g, camo, x, 43, SKINS[i], { turn: turns.get(`b${i}`) ?? 0 });
    });
    FRONT_ROW.forEach((x, i) => {
      drawDesk(g, x, 70);
      if (i === PLAYER_SEAT) return;
      drawBackRecruit(g, camo, x, 55, SKINS[i + 4], { turn: turns.get(`f${i}`) ?? 0 });
    });
    const px0 = FRONT_ROW[PLAYER_SEAT];
    drawBackRecruit(g, camo, px0, 55, playerSkin, { stand: Math.round(player.stand), flinch: player.flinch });
    if (player.stand < 1 && Math.floor(t / 450) % 2) {
      px(g, px0 - 1, 50, ACCENT, 3, 1);
      px(g, px0, 51, ACCENT, 1, 1);
    }

    if (say.ms > 0) {
      const w = textWidth(say.text) + 5;
      const bx = Math.max(1, Math.min(W - w - 1, di.x - 4));
      drawBubble(g, say.text, { x: bx, y: 1, tailX: di.x + 2, color: say.color });
    }
  }

  return {
    mount(el, character) {
      playerSkin = recruitColors(character).skin;
      stage = createPixelStage(el, W, H);
      g = stage.ctx;
      backdrop = buildClassroom();
      camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
      render();
    },

    /** @param {{ board: string, cue: string }} round */
    ask(round) {
      boardText = round.board;
      boardLines = 1 + Math.floor(Math.random() * 3);
      di.point = true;
      di.tx = 30 + Math.floor(Math.random() * 8);
      speak(round.cue, 1400);
      player.standMs = 0;
    },

    answer(hit) {
      player.standMs = 1200;
      di.point = false;
      if (hit) speak('CORRECT.', 1100);
      else {
        speak('WRONG! SIT DOWN!', 1200, '#c82020', 2);
        player.flinch = 500;
      }
    },

    onTick(dt) {
      if (!stage) return;
      dt = Math.min(dt, 50);
      t += dt;
      di.x += Math.sign(di.tx - di.x) * Math.min(Math.abs(di.tx - di.x), 0.05 * dt);
      say.ms -= dt;
      if (say.ms <= 0 && di.yell) { di.yell = false; di.mouth = 0; }
      player.standMs = Math.max(0, player.standMs - dt);
      player.flinch = Math.max(0, player.flinch - dt);
      const target = player.standMs > 0 ? 6 : 0;
      player.stand += Math.sign(target - player.stand) * Math.min(Math.abs(target - player.stand), dt * 0.04);
      if (Math.random() < dt / 2500) {
        const key = Math.random() < 0.5 ? `b${Math.floor(Math.random() * BACK_ROW.length)}` : `f${Math.floor(Math.random() * FRONT_ROW.length)}`;
        if (key !== `f${PLAYER_SEAT}`) turns.set(key, turns.get(key) ? 0 : (Math.random() < 0.5 ? -1 : 1));
      }
      render();
    },

    dispose() {
      stage?.canvas.remove();
      stage = null;
    }
  };
}

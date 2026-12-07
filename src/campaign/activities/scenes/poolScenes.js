/**
 * Pool mini-game scenes: the Swim Qual lane (side view, driven by swim/swimQual.js) and the Gear
 * Shed rig (underwater at the deep end, driven by swim/gearShed.js).
 * Native 160×80 canvas, sprites from in-code palette rows tinted with the recruit's skin/hair.
 */
import {
  createBuffer, spriteFromRows, drawLine, px,
  drawPixelText, pixelTextWidth, recruitColors, createParticles,
  clamp, lerp, easeOut, easeInOut
} from '../lib/pixelArt.js';

const W = 160;
const H = 80;
const TAU = Math.PI * 2;
const ACCENT = '#ffd94a';
const MISS = '#ff6b6b';

const quant = (a, steps) => Math.round(a / (TAU / steps)) * (TAU / steps);
const hex = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const rgbOf = css => [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16));
const shadeRgb = css => hex(rgbOf(css).map(v => v * 0.6));

/** Horizontal color bands with a checker dither row at each band edge. */
function fillBands(g, x, y0, y1, width, topCss, botCss, bands) {
  const top = rgbOf(topCss);
  const bot = rgbOf(botCss);
  const colorOf = b => hex(top.map((v, i) => lerp(v, bot[i], b / (bands - 1))));
  let prev = -1;
  for (let y = y0; y < y1; y++) {
    const band = Math.min(bands - 1, Math.floor(((y - y0) / (y1 - y0)) * bands));
    px(g, x, y, colorOf(band), width, 1);
    if (prev >= 0 && band !== prev) {
      g.fillStyle = colorOf(prev);
      for (let dx = (y & 1); dx < width; dx += 2) g.fillRect(x + dx, y, 1, 1);
    }
    prev = band;
  }
}

function tileGrid(g, x, y, w, h, base, grout, step = 4) {
  px(g, x, y, base, w, h);
  g.fillStyle = grout;
  for (let gy = y; gy < y + h; gy += step) g.fillRect(x, gy, w, 1);
  for (let gx = x; gx < x + w; gx += step) g.fillRect(gx, y, 1, h);
}

function drawParticles(ctx, parts, camX, camY) {
  for (const p of parts.list) {
    const x = Math.round(p.x - camX);
    const y = Math.round(p.y - camY);
    if (p.kind === 'bubble') {
      if (p.size >= 3) {
        ctx.fillStyle = '#bfe8ff';
        ctx.fillRect(x, y - 1, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1);
        px(ctx, x - 1, y - 1, '#ffffff');
      } else if (p.size === 2) {
        px(ctx, x, y, '#bfe8ff', 2, 2);
        px(ctx, x, y, '#ffffff');
      } else {
        px(ctx, x, y, '#d8f4ff');
      }
    } else if (p.kind === 'drop') {
      px(ctx, x, y, '#e8f6ff');
    } else if (p.kind === 'foam') {
      px(ctx, x - (p.w >> 1), y, p.age < p.life / 2 ? '#ffffff' : '#bfe8ff', p.w, 1);
    } else if (p.kind === 'puff') {
      if (p.age < p.life * 0.7 || (p.age >> 6) % 2) px(ctx, x, y, '#e8f0f8', 2, 2);
    }
  }
}

function updateParticles(parts, dt, surfaceAt) {
  parts.update(dt, p => {
    if (p.kind === 'bubble') {
      p.x += Math.sin(p.age * 0.012 + p.phase) * 0.012 * dt;
      if (p.y <= surfaceAt(p.x) + 1) return false;
    } else if (p.kind === 'drop') {
      if (p.vy > 0 && p.y >= surfaceAt(p.x)) return false;
    }
    return true;
  });
}

function bubble(parts, x, y, extra = {}) {
  parts.add({
    kind: 'bubble', x, y, vy: -(0.018 + Math.random() * 0.025), phase: Math.random() * TAU,
    size: Math.random() < 0.25 ? 2 : 1, life: 4000, ...extra
  });
}

function splash(parts, x, y, count = 6, power = 1) {
  for (let i = 0; i < count; i++) {
    parts.add({
      kind: 'drop', x: x + (Math.random() - 0.5) * 4, y: y - 1,
      vx: (Math.random() - 0.5) * 0.08 * power, vy: -(0.06 + Math.random() * 0.08) * power,
      g: 0.0005, life: 900
    });
  }
  parts.add({ kind: 'foam', x, y, w: 3 + Math.round(power * 2), life: 280 });
}

/** "AIR" label + 10 pips, top-left of the scene. */
function drawAirHud(ctx, air, t) {
  px(ctx, 2, 2, 'rgba(10, 12, 24, 0.7)', 38, 9);
  drawPixelText(ctx, 'AIR', 4, 4, '#e8e8f0');
  const low = air < 0.25;
  const color = low ? MISS : air < 0.5 ? ACCENT : '#6dff8a';
  for (let i = 0; i < 10; i++) {
    const filled = air > i / 10 + 0.001;
    const blinkOff = low && filled && Math.floor(t / 180) % 2;
    px(ctx, 18 + i * 2, 4, filled && !blinkOff ? color : '#3d3d5c', 1, 5);
  }
}

function drawSparkle(ctx, x, y, t, color = ACCENT) {
  const big = Math.floor(t / 140) % 2 === 0;
  x = Math.round(x); y = Math.round(y);
  const r = big ? 3 : 2;
  px(ctx, x - r, y, color, r * 2 + 1, 1);
  px(ctx, x, y - r, color, 1, r * 2 + 1);
  px(ctx, x, y, '#ffffff');
}

/* ====================================================================== */
/* Swim Qual: side view of one 25 m lane                                   */
/* ====================================================================== */

const SWIM = { WORLD_W: 424, START: 12, FAR: 412, DECK_TOP: 18, DECK_BOT: 24, SURF: 30, FLOOR: 70 };
const PX_PER_M = (SWIM.FAR - SWIM.START) / 25;
const FLIP_X = SWIM.FAR - 38;
const SET_X = SWIM.FAR - 12;
const START_X = 46;
/** Swimmer buffer; (OX, OY) is the torso pivot. The waterline sits WATERLINE px above OY. */
const BW = 90;
const BH = 56;
const OX = 45;
const OY = 28;
const WATERLINE = 2;
const SHOULDER = [OX + 13, OY - 1];
const HIP = [OX - 8, OY];
const COCKED = Math.PI * 1.55;
const REACH = 0.12;
const ENTRY = Math.PI * 1.85;

const SWIM_PAL = { k: '#1c2a3a', K: '#111a26', o: '#6b7a3a', O: '#4d5a28', e: '#14141f', m: '#6a2028' };
const SWIM_TORSO = [
  'k'.repeat(7) + 'o'.repeat(18) + '.',
  'k'.repeat(7) + 'o'.repeat(19),
  'k'.repeat(7) + 'O' + 'o'.repeat(17) + 's',
  'K' + 'k'.repeat(6) + 'O'.repeat(18) + 's',
  'KK' + 'k'.repeat(5) + 'O'.repeat(18) + '.',
  '.' + 'K'.repeat(6) + 'O'.repeat(17) + '..'
];
/** Face-down, rolling, breathing (mouth clear), gasping. Head faces right, crown top-left. */
const SWIM_HEADS = {
  down: [
    '...hhhhh...', '.hhhhhhhhh.', 'hhhhhhhhhhs', 'hhhhhhhhsss', 'HhhhhhSssss',
    'HhhhhSSsSss', '.HhhsSSssse', '.HHssssssss', '..SSssssss.', '....SSSS...'
  ],
  turn1: [
    '...hhhhh...', '.hhhhhhhhh.', 'hhhhhhhhhss', 'hhhhhhhssss', 'HhhhhSsssss',
    'HhhhSSssess', '.HhhSsssss.', '.HHsssssmm.', '..SSsssss..', '....SSSS...'
  ],
  turn2: [
    '...hhhhh...', '.hhhhhhhhs.', 'hhhhhhhssss', 'hhhhhSsseSs', 'HhhhSSsssss',
    'HhhhSsssssm', '.HhhSssssmm', '.HHsssssmm.', '..SSsssss..', '....SSSS...'
  ],
  gasp: [
    '...hhhhh...', '.hhhhhhhhs.', 'hhhhhhhssss', 'hhhhhSsseSs', 'HhhhSSsssss',
    'HhhhSssssmm', '.HhhSsssmmm', '.HHssssmmm.', '..SSsssss..', '....SSSS...'
  ]
};
const FLAG_COLORS = ['#d84a4a', '#f0f0f0', '#3a64c8'];

function buildSwimBackdrop() {
  const width = W + Math.ceil((SWIM.WORLD_W - W) / 2) + 2;
  const { canvas, ctx: g } = createBuffer(width, SWIM.DECK_TOP);
  px(g, 0, 0, '#1b2238', width, SWIM.DECK_TOP);
  for (let x = 6; x < width; x += 32) {
    px(g, x, 1, '#f0e6b0', 4, 1);
    px(g, x - 1, 2, '#2c3450', 6, 1);
  }
  for (let x = 16; x < width; x += 56) {
    px(g, x, 4, '#3d3d5c', 22, 11);
    px(g, x + 1, 5, '#2c4470', 20, 9);
    drawLine(g, x + 3, 12, x + 8, 6, '#4a6ea8');
    drawLine(g, x + 13, 12, x + 17, 7, '#4a6ea8');
    px(g, x + 11, 5, '#3d3d5c', 1, 9);
    px(g, x + 1, 9, '#3d3d5c', 20, 1);
  }
  px(g, 0, SWIM.DECK_TOP - 1, '#262e48', width, 1);
  return canvas;
}

function buildSwimWorld() {
  const { WORLD_W, START, FAR, DECK_TOP, DECK_BOT, SURF, FLOOR } = SWIM;
  const { canvas, ctx: g } = createBuffer(WORLD_W, H);

  // Backstroke flags 5 m from each wall
  const flagA = START + 5 * PX_PER_M;
  const flagB = FAR - 5 * PX_PER_M;
  px(g, flagA, 6, '#7a828c', 1, DECK_TOP - 6);
  px(g, flagB, 6, '#7a828c', 1, DECK_TOP - 6);
  px(g, flagA, 7, '#c8c8d0', flagB - flagA, 1);
  for (let x = flagA + 2, i = 0; x < flagB - 2; x += 5, i++) {
    const c = FLAG_COLORS[i % 3];
    px(g, x, 8, c, 3, 1);
    px(g, x, 9, c, 2, 1);
    px(g, x, 10, c, 1, 1);
  }

  // 25 m sign on the far deck
  px(g, FAR - 1, 13, '#5d6670', 2, DECK_TOP - 13);
  px(g, FAR - 9, 3, '#8a6a1a', 17, 10);
  px(g, FAR - 8, 4, ACCENT, 15, 8);
  drawPixelText(g, '25M', FAR - 7, 5, '#14141f');

  // Deck with tile grout and distance marks
  px(g, 0, DECK_TOP, '#d6dce2', WORLD_W, 1);
  px(g, 0, DECK_TOP + 1, '#aab2ba', WORLD_W, DECK_BOT - DECK_TOP - 1);
  g.fillStyle = '#959da5';
  for (let x = 0; x < WORLD_W; x += 8) g.fillRect(x, DECK_TOP + 1, 1, DECK_BOT - DECK_TOP - 1);
  px(g, 0, DECK_BOT, '#5d6670', WORLD_W, 1);
  for (const m of [5, 10, 15, 20]) {
    const x = START + m * PX_PER_M;
    const label = String(m);
    drawPixelText(g, label, Math.round(x - pixelTextWidth(label) / 2), DECK_TOP + 1, '#4a525c');
  }

  // Far coping, gutter and wall above the waterline
  const COPING = DECK_BOT + 1;
  px(g, 0, COPING, '#cfd6dc', WORLD_W, 1);
  px(g, 0, COPING + 1, '#0f1822', WORLD_W, 2);
  px(g, 0, COPING + 3, '#4f84a8', WORLD_W, SURF - COPING - 3);

  fillBands(g, 0, SURF, FLOOR, WORLD_W, '#3c92da', '#164a8a', 6);

  // Bottom tiles + black lane line ending in a T
  px(g, 0, FLOOR, '#6fa9cc', WORLD_W, H - FLOOR);
  g.fillStyle = '#4d86ab';
  g.fillRect(0, FLOOR, WORLD_W, 1);
  g.fillRect(0, FLOOR + 6, WORLD_W, 1);
  for (let x = 0; x < WORLD_W; x += 8) {
    g.fillRect(x, FLOOR, 1, 6);
    g.fillRect(x + 4, FLOOR + 6, 1, H - FLOOR - 6);
  }
  px(g, START + 2 * PX_PER_M, FLOOR + 2, '#1d2f52', FAR - START - 4 * PX_PER_M, 2);
  px(g, START + 2 * PX_PER_M - 2, FLOOR + 1, '#1d2f52', 4, 4);
  px(g, FAR - 2 * PX_PER_M - 2, FLOOR + 1, '#1d2f52', 4, 4);

  // End walls with gutter notch and the target T on the inner face
  for (const [wx, inner] of [[0, START - 2], [FAR, FAR]]) {
    tileGrid(g, wx, COPING, 12, H - COPING, '#8fb8d0', '#6d97b2');
    px(g, wx, COPING, '#e4e8ec', 12, 1);
    px(g, inner === FAR ? FAR : START - 3, COPING + 1, '#0d1620', 3, SURF - COPING);
    px(g, inner, SURF + 18, '#1d2f52', 2, FLOOR - SURF - 22);
    px(g, inner === FAR ? FAR : START - 6, SURF + 16, '#1d2f52', 6, 2);
  }
  return canvas;
}

const FLIP_MS = 650;
const PUSH_MS = 900;
const SLIP_MS = 1100;
const DRAG_MS = 700;
/** Tread water: below this height the recruit's mouth is under the surface. */
export const TREAD_MOUTH_H = 0.6;

/** Lane geometry the swim activity needs (world px). */
export const SWIM_LANE = {
  START: SWIM.START, FAR: SWIM.FAR, PX_PER_M, START_X, FLIP_X, SET_X,
  /** Head reaches the far wall without a turn */
  WALL_X: SWIM.FAR - 26,
  /** Hand touches the start wall on the way back */
  FINISH_X: SWIM.START + 26
};

/**
 * One swimmer in a 25 m lane, driven directly by the swim activity: half-strokes (one arm pulls
 * while the other recovers), breaths, flip turn and push-off, then treading water at the wall.
 */
export function createSwimLane(character) {
  const colors = recruitColors(character);
  const pal = { ...SWIM_PAL, s: colors.skin, S: colors.skinShade, h: colors.hair, H: colors.hairShade };
  const frontPal = { ...GEAR_PAL, s: colors.skin, S: colors.skinShade, h: colors.hair, H: colors.hairShade };
  const sprites = {
    torso: spriteFromRows(SWIM_TORSO, pal),
    heads: Object.fromEntries(Object.entries(SWIM_HEADS).map(([k, rows]) => [k, spriteFromRows(rows, pal)])),
    front: Object.fromEntries(Object.entries(GEAR_HEADS).map(([k, rows]) => [k, spriteFromRows(rows, frontPal)]))
  };
  const buf = createBuffer(BW, BH);
  const fig = createBuffer(W, H);
  const backdrop = buildSwimBackdrop();
  const world = buildSwimWorld();
  const parts = createParticles();
  const surfaceAt = () => SWIM.SURF;
  const norm = v => ((v % TAU) + TAU) % TAU;
  let t = 0;
  let cam = clamp(START_X - 66, 0, SWIM.WORLD_W - W);

  const s = {
    x: START_X, dir: 1, v: 0, sx: 1, sy: 1, rot: 0, depth: 0, sink: 0, sinkHold: 0,
    arms: { near: REACH, far: REACH + Math.PI }, armAnim: null,
    head: 'down', headLift: 0, gaspT: 0, sputterT: 0, stallT: 0,
    tuck: 0, kp: 0, kickAmp: 1, mode: 'swim', modeT: 0, x0: START_X, flipArms: false, pushGood: true,
    marker: null, wallFlash: false, exhaleT: 300,
    tread: { h: 0.8, scull: 0, sculling: false, kickT: 0, side: 0, gasp: 0 }
  };

  function forwardTo(cur, target) {
    return cur + (((target - cur) % TAU) + TAU) % TAU;
  }

  function animateArms(toNear, toFar, dur) {
    s.armAnim = { fromN: s.arms.near, fromF: s.arms.far, toN: toNear, toF: toFar, t: 0, dur };
  }

  function holdPose(near, far, dur = 300) {
    animateArms(forwardTo(s.arms.near, near), forwardTo(s.arms.far, far), dur);
  }

  function armPts(theta) {
    const tm = ((theta % TAU) + TAU) % TAU;
    const bend = tm > Math.PI ? Math.sin(tm - Math.PI) * 1.9 : Math.sin(tm) * 0.6;
    const [sx, sy] = SHOULDER;
    const ex = sx + 8 * Math.cos(theta);
    const ey = sy + 8 * Math.sin(theta);
    return { sx, sy, ex, ey, hx: ex + 9 * Math.cos(theta + bend), hy: ey + 9 * Math.sin(theta + bend) };
  }

  function legPose() {
    const kick = ph => ({
      thigh: Math.PI - s.kickAmp * 0.14 * Math.sin(ph),
      shin: Math.PI - s.kickAmp * 0.34 * Math.sin(ph - 1)
    });
    const mix = a => ({ thigh: lerp(a.thigh, 0.7, s.tuck), shin: lerp(a.shin, Math.PI - 0.4, s.tuck) });
    return { near: mix(kick(s.kp)), far: mix(kick(s.kp + Math.PI)) };
  }

  function legPts(l) {
    const [hx, hy] = HIP;
    const kx = hx + 10 * Math.cos(l.thigh);
    const ky = hy + 10 * Math.sin(l.thigh);
    return { hx, hy, kx, ky, fx: kx + 10 * Math.cos(l.shin), fy: ky + 10 * Math.sin(l.shin) };
  }

  function baseY() {
    return SWIM.SURF + WATERLINE + s.sink + s.depth;
  }

  function toWorld(lx, ly) {
    const dx = (lx - OX) * s.sx;
    const dy = (ly - OY) * s.sy;
    const r = s.rot ? quant(s.rot, 16) : 0;
    const c = Math.cos(r);
    const n = Math.sin(r);
    return [s.x + dx * c - dy * n, baseY() + dx * n + dy * c];
  }

  function drawSwimmer() {
    const b = buf.ctx;
    b.clearRect(0, 0, BW, BH);
    const near = quant(s.arms.near, 24);
    const far = quant(s.arms.far, 24);
    const legs = legPose();
    const arm = (theta, color, sleeve) => {
      const p = armPts(theta);
      drawLine(b, p.sx, p.sy, p.ex, p.ey, color, 2);
      drawLine(b, p.ex, p.ey, p.hx, p.hy, color, 2);
      drawLine(b, p.sx, p.sy, lerp(p.sx, p.ex, 0.35), lerp(p.sy, p.ey, 0.35), sleeve, 3);
      px(b, p.hx - 1, p.hy - 1, color, 3, 2);
    };
    const leg = (l, color) => {
      const p = legPts(l);
      drawLine(b, p.hx, p.hy, p.kx, p.ky, color, 3);
      drawLine(b, p.kx, p.ky, p.fx, p.fy, color, 3);
      px(b, p.fx - 3, p.fy - 1, color, 3, 2);
    };
    arm(far, colors.skinShade, SWIM_PAL.O);
    leg(legs.far, colors.skinShade);
    b.drawImage(sprites.torso, OX - 10, OY - 3);
    leg(legs.near, colors.skin);
    b.drawImage(sprites.heads[s.head], OX + 15, OY - 6 - Math.round(s.headLift));
    arm(near, colors.skin, SWIM_PAL.o);

    // Tint everything below the waterline
    const d = WATERLINE + s.sink + s.depth;
    b.globalCompositeOperation = 'source-atop';
    b.fillStyle = 'rgba(28, 100, 180, 0.55)';
    if (s.rot) b.fillRect(0, 0, BW, BH);
    else if (s.sy > 0) {
      const y0 = Math.ceil(OY - d / s.sy) + 1;
      b.fillRect(0, y0, BW, BH - y0);
    } else {
      const y1 = Math.floor(OY + d / -s.sy);
      b.fillRect(0, 0, BW, y1);
    }
    b.globalCompositeOperation = 'source-over';
  }

  /** Upright, front-facing recruit treading water: sculling hands, alternating eggbeater kicks. */
  function drawTreader(ctx, camX) {
    const tr = s.tread;
    const g = fig.ctx;
    g.clearRect(0, 0, W, H);
    const cx = Math.round(s.x - camX);
    const top = Math.round(SWIM.SURF - 10 + (1 - tr.h) * 12);
    const hipY = top + 21;
    for (const [side, sign] of [[0, -1], [1, 1]]) {
      const k = tr.kickT > 0 && tr.side === side ? Math.sin((1 - tr.kickT / 260) * Math.PI) : 0;
      const kx = cx + sign * (3 + Math.round(k * 4));
      const ky = hipY + 6 - Math.round(k * 2);
      drawLine(g, cx + sign * 2, hipY, kx, ky, SWIM_PAL.O, 3);
      drawLine(g, kx, ky, cx + sign * 3, hipY + 12 - Math.round(k * 3), SWIM_PAL.O, 3);
      px(g, cx + sign * 3 - 1, hipY + 12 - Math.round(k * 3), colors.skinShade, 3, 2);
    }
    px(g, cx - 5, top + 10, SWIM_PAL.o, 10, 12);
    px(g, cx + 4, top + 10, SWIM_PAL.O, 1, 12);
    // Sculling: hands sweep in and out just under the surface; idle, they hang
    const shY = top + 11;
    const sw = tr.sculling ? Math.round(Math.sin(tr.scull * 0.014) * 3) : 0;
    const reach = tr.sculling ? 11 : 7;
    const handY = tr.sculling ? Math.max(shY + 3, SWIM.SURF + 2) : shY + 9;
    drawLine(g, cx - 5, shY, cx - reach - sw, handY, SWIM_PAL.o, 2);
    drawLine(g, cx + 4, shY, cx + reach - 1 + sw, handY, SWIM_PAL.o, 2);
    px(g, cx - reach - 2 - sw, handY, colors.skinShade, 2, 2);
    px(g, cx + reach + sw, handY, colors.skinShade, 2, 2);
    if (tr.sculling && Math.abs(sw) >= 2) {
      px(g, cx - reach - 3 - sw, handY + 2, '#bfe8ff', 1, 1);
      px(g, cx + reach + 2 + sw, handY + 2, '#bfe8ff', 1, 1);
    }
    px(g, cx - 1, top + 9, colors.skinShade, 2, 1);
    const head = tr.h < TREAD_MOUTH_H ? 'strain' : tr.gasp > 0 ? 'gasp' : 'hold';
    g.drawImage(sprites.front[head], cx - 4, top + 1);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(28, 100, 180, 0.55)';
    g.fillRect(0, SWIM.SURF + 1, W, H);
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(fig.canvas, 0, 0);
    const ring = 6 + (tr.kickT > 0 ? 1 : 0);
    px(ctx, cx - ring, SWIM.SURF, '#e8f6ff', 3, 1);
    px(ctx, cx + ring - 2, SWIM.SURF, '#e8f6ff', 3, 1);
  }

  function headWorld() {
    return toWorld(OX + 24, OY - s.headLift);
  }

  function sputter(count = 12) {
    const [hx, hy] = headWorld();
    for (let i = 0; i < count; i++) {
      bubble(parts, hx + (Math.random() - 0.5) * 8, hy + 2 + Math.random() * 6, { size: Math.random() < 0.4 ? 2 : 1 });
    }
    splash(parts, hx, SWIM.SURF, 5, 0.9);
    s.sink = 4;
    s.sinkHold = 380;
    s.sputterT = 520;
    s.head = 'turn1';
    s.headLift = 1;
  }

  function updateArms(dt) {
    if (!s.armAnim) return;
    const a = s.armAnim;
    const prevN = s.arms.near;
    const prevF = s.arms.far;
    a.t += dt;
    const k = easeInOut(clamp(a.t / a.dur, 0, 1));
    s.arms.near = lerp(a.fromN, a.toN, k);
    s.arms.far = lerp(a.fromF, a.toF, k);
    const entered = (prev, cur) => cur > prev && Math.floor((cur - ENTRY) / TAU) !== Math.floor((prev - ENTRY) / TAU);
    if (s.mode === 'swim' || s.mode === 'push') {
      if (entered(prevN, s.arms.near)) {
        const p = armPts(s.arms.near);
        const [wx] = toWorld(p.hx, p.hy);
        splash(parts, wx, SWIM.SURF, 7, 1);
      }
      if (entered(prevF, s.arms.far)) {
        const p = armPts(s.arms.far);
        const [wx] = toWorld(p.hx, p.hy);
        splash(parts, wx, SWIM.SURF, 3, 0.7);
      }
      for (const theta of [s.arms.near, s.arms.far]) {
        const p = armPts(theta);
        if (p.hy > OY + 2 && Math.random() < dt * 0.02) {
          const [wx, wy] = toWorld(p.hx, p.hy);
          bubble(parts, wx, wy);
        }
      }
    }
    if (a.t >= a.dur) {
      s.arms.near = norm(a.toN);
      s.arms.far = norm(a.toF);
      s.armAnim = null;
    }
  }

  function update(dt) {
    t += dt;
    s.modeT += dt;
    s.kp += dt * (s.mode === 'tread' ? 0.02 : 0.014);
    updateArms(dt);

    if (s.gaspT > 0) {
      s.gaspT -= dt;
      if (s.gaspT <= 0) { s.head = 'down'; s.headLift = 0; }
    }
    if (s.sputterT > 0) {
      s.sputterT -= dt;
      if (s.sputterT <= 0) { s.head = 'down'; s.headLift = 0; }
    }
    if (s.sinkHold > 0) s.sinkHold -= dt;
    else s.sink *= Math.exp(-dt / 350);

    if (s.mode === 'swim') {
      if (s.stallT > 0) {
        s.stallT -= dt;
        s.v *= Math.exp(-dt / 120);
      }
      s.x += s.dir * s.v * dt;
      s.v *= Math.exp(-dt / DRAG_MS);
      s.kickAmp = 0.5 + Math.min(1, s.v / 0.03) * 0.7;
    } else if (s.mode === 'bump') {
      s.v = 0;
      if (s.modeT >= 500) flip(false);
    } else if (s.mode === 'flip') {
      const f = clamp(s.modeT / FLIP_MS, 0, 1);
      if (!s.flipArms) {
        s.flipArms = true;
        holdPose(Math.PI / 2 + 0.5, Math.PI / 2 + 0.5, 250);
        splash(parts, s.x + 10, SWIM.SURF, 6, 1);
      }
      s.x = lerp(s.x0, SET_X, easeInOut(f));
      s.rot = Math.PI * easeInOut(f);
      s.tuck = clamp(f * 2.5, 0, 1);
      s.depth = 12 * Math.sin(f * Math.PI / 2);
      s.kickAmp = 0;
      if (Math.random() < dt * 0.03) {
        const [wx, wy] = toWorld(OX, OY);
        bubble(parts, wx, wy);
      }
      if (f >= 1) {
        Object.assign(s, { x: SET_X, rot: 0, sx: -1, sy: -1, depth: 12, tuck: 1, dir: -1, mode: 'push', modeT: 0 });
        s.v = s.pushGood ? 0.09 : 0.035;
        holdPose(-0.05, -0.05, 220);
        for (let i = 0; i < (s.pushGood ? 10 : 4); i++) bubble(parts, SWIM.FAR - 2, baseY() - 6 + Math.random() * 10, { size: 2 });
      }
    } else if (s.mode === 'push') {
      const good = s.pushGood;
      const twistMs = good ? 450 : 1000;
      const v = lerp(-1, 1, easeInOut(clamp(s.modeT / twistMs, 0, 1)));
      s.sy = v < -0.6 ? -1 : v < 0 ? -0.5 : v < 0.6 ? 0.5 : 1;
      s.tuck = Math.max(0, 1 - s.modeT / (good ? 200 : 700));
      s.depth = 12 * (1 - easeOut(clamp(s.modeT / (good ? PUSH_MS : SLIP_MS), 0, 1)));
      s.x += s.dir * s.v * dt;
      s.v *= Math.exp(-dt / 650);
      if (good && s.modeT < 700 && Math.random() < dt * 0.06) {
        const p = legPts(legPose().near);
        const [wx, wy] = toWorld(p.fx, p.fy);
        bubble(parts, wx, wy, { size: Math.random() < 0.5 ? 2 : 1 });
      }
      if (s.modeT >= (good ? PUSH_MS : SLIP_MS)) {
        Object.assign(s, { mode: 'swim', sy: 1, depth: 0, tuck: 0, kickAmp: 1 });
        holdPose(REACH, REACH + Math.PI, 300);
      }
    } else if (s.mode === 'tread') {
      const tr = s.tread;
      if (tr.sculling) tr.scull += dt;
      tr.kickT = Math.max(0, tr.kickT - dt);
      tr.gasp = Math.max(0, tr.gasp - dt);
    }

    // Exhale bubbles and kick churn while swimming face-down
    if ((s.mode === 'swim' || s.mode === 'push') && s.head === 'down') {
      s.exhaleT -= dt;
      if (s.exhaleT <= 0) {
        s.exhaleT = 220 + Math.random() * 220;
        const [hx, hy] = headWorld();
        bubble(parts, hx, hy + 2);
      }
    }
    if (s.mode !== 'tread' && s.kickAmp > 0 && s.tuck < 0.5 && Math.random() < dt * 0.014) {
      const p = legPts(legPose().near);
      const [wx, wy] = toWorld(p.fx, p.fy);
      if (wy <= SWIM.SURF + 1) splash(parts, wx, SWIM.SURF, 2, 0.5);
      else bubble(parts, wx, wy);
    }
    updateParticles(parts, dt, surfaceAt);
  }

  function flip(good) {
    Object.assign(s, { mode: 'flip', modeT: 0, x0: s.x, flipArms: false, pushGood: good, wallFlash: false, marker: null, head: 'down', headLift: 0 });
  }

  function render(ctx, { air = 1, hud = true } = {}) {
    const tread = s.mode === 'tread';
    const target = tread ? 0 : clamp(s.x - (s.sx > 0 ? 66 : 94), 0, SWIM.WORLD_W - W);
    const camX = Math.round(cam = lerp(cam, target, 0.08));
    const blink = Math.floor(t / 150) % 2 === 0;

    ctx.drawImage(backdrop, -Math.round(camX / 2), 0);
    ctx.drawImage(world, -camX, 0);

    const x0 = Math.max(0, SWIM.START - camX);
    const x1 = Math.min(W, SWIM.FAR - camX);

    // Caustic light in the water
    ctx.fillStyle = 'rgba(150, 215, 255, 0.35)';
    for (let y = SWIM.SURF + 7; y < SWIM.FLOOR - 3; y += 9) {
      for (let x = x0; x < x1; x++) {
        const wx = x + camX;
        const v = Math.sin(wx * 0.13 + y * 0.7 + t * 0.0021) + Math.sin(wx * 0.051 - t * 0.0013 + y);
        if (v > 1.45) ctx.fillRect(x, y, 1, 1);
      }
    }

    // Surface ripples
    for (let x = x0; x < x1; x++) {
      const wx = x + camX;
      const off = Math.round(Math.sin(wx * 0.21 + t * 0.005) * 0.7 + Math.sin(wx * 0.063 - t * 0.0031) * 0.6);
      if (off > 0) px(ctx, x, SWIM.SURF, '#4f84a8');
      px(ctx, x, SWIM.SURF + off, '#cdeeff');
      px(ctx, x, SWIM.SURF + off + 1, '#7cc4f0');
    }

    // Lane ropes: far (smaller, slower) then our lane's rope
    for (const [par, w, h, gap, y, dim] of [[0.92, 3, 2, 5, SWIM.SURF - 3, true], [1, 5, 3, 6, SWIM.SURF - 2, false]]) {
      const offset = camX * par;
      for (let wx = SWIM.START + 2; wx < SWIM.FAR - w; wx += gap) {
        const sx = Math.round(wx - offset);
        if (sx < x0 || sx + w > x1) continue;
        const nearWall = wx < SWIM.START + 5 * PX_PER_M || wx > SWIM.FAR - 5 * PX_PER_M;
        const idx = Math.floor(wx / gap);
        let c = nearWall ? '#b04a52' : idx % 2 ? '#b8c2d2' : '#3a5f9e';
        if (dim) c = nearWall ? '#6e3a48' : idx % 2 ? '#6e7c98' : '#2a4272';
        const bob = Math.round(Math.sin(wx * 0.2 + t * 0.004) * 0.6);
        px(ctx, sx, y + bob, c, w, h);
        if (!dim) px(ctx, sx + 1, y + bob, idx % 2 && !nearWall ? '#dce2ea' : c, w - 2, 1);
      }
    }

    if (!tread) {
      const shadowX = Math.round(s.x - camX - 22);
      px(ctx, shadowX + 4, SWIM.FLOOR + 1, 'rgba(10, 30, 60, 0.35)', 40, 1);
      px(ctx, shadowX, SWIM.FLOOR + 2, 'rgba(10, 30, 60, 0.35)', 48, 2);
    }

    // The T on the floor and the wall target flash when it is time to flip
    if (s.wallFlash && blink) {
      const tx = SWIM.FAR - 2 * PX_PER_M - camX;
      px(ctx, tx - 2, SWIM.FLOOR + 1, ACCENT, 4, 4);
      px(ctx, SWIM.FAR - camX, SWIM.SURF + 16, ACCENT, 6, 2);
      px(ctx, SWIM.FAR - camX, SWIM.SURF + 18, ACCENT, 2, SWIM.FLOOR - SWIM.SURF - 22);
    }

    if (tread) drawTreader(ctx, camX);
    else {
      drawSwimmer();
      ctx.save();
      ctx.translate(Math.round(s.x - camX), Math.round(baseY()));
      if (s.rot) ctx.rotate(quant(s.rot, 16));
      ctx.scale(s.sx, s.sy);
      ctx.drawImage(buf.canvas, -OX, -OY);
      ctx.restore();
    }

    drawParticles(ctx, parts, camX, 0);

    // Breath window: bow-wave pocket in front of the mouth
    if (s.marker === 'mouth' && !tread) {
      const [mx, my] = headWorld();
      const sx = Math.round(mx - camX);
      px(ctx, sx + 2 * s.sx, SWIM.SURF - 1, '#ffffff', 4, 1);
      drawSparkle(ctx, sx + s.sx, my - 7, t);
    }

    if (hud) drawAirHud(ctx, air, t);
  }

  return {
    s,
    update,
    render,
    /** Arm that is forward and due to pull next: 'near' (right, L) or 'far' (left, J). */
    forwardArm() {
      const n = s.armAnim ? s.armAnim.toN : s.arms.near;
      return norm(n) < Math.PI ? 'near' : 'far';
    },
    /** Fraction of the current half-stroke still to go (0 = arms set). */
    strokeLeft() {
      return s.armAnim ? 1 - s.armAnim.t / s.armAnim.dur : 0;
    },
    halfStroke(dur) {
      if (s.armAnim) {
        s.arms.near = s.armAnim.toN;
        s.arms.far = s.armAnim.toF;
        s.armAnim = null;
      }
      animateArms(s.arms.near + Math.PI, s.arms.far + Math.PI, dur);
    },
    propel(dv) {
      s.v = Math.max(0, s.v + dv);
    },
    breathe() {
      s.head = 'gasp';
      s.headLift = 3;
      s.gaspT = 480;
      s.sputterT = 0;
      const [hx, hy] = headWorld();
      for (let i = 0; i < 3; i++) {
        parts.add({ kind: 'puff', x: hx + (2 + i * 2) * s.sx, y: hy - 6 - i, vy: -0.01, vx: 0.01 * s.sx, life: 520 });
      }
    },
    choke() {
      sputter(12);
    },
    splashArm() {
      const [hx] = headWorld();
      splash(parts, hx + 6 * s.sx, SWIM.SURF, 8, 1.3);
    },
    stall(ms) {
      sputter(16);
      s.v = 0;
      s.stallT = ms;
    },
    flip,
    bump() {
      sputter(14);
      Object.assign(s, { mode: 'bump', modeT: 0, v: 0, wallFlash: false, marker: null });
    },
    startTread() {
      Object.assign(s, { mode: 'tread', modeT: 0, x: SWIM.START + 24, v: 0, sx: 1, sy: 1, rot: 0, depth: 0, sink: 0, marker: null, wallFlash: false });
      parts.clear();
    },
    kick(side) {
      s.tread.kickT = 260;
      s.tread.side = side;
      if (Math.random() < 0.5) splash(parts, s.x + (side ? 4 : -4), SWIM.SURF, 2, 0.4);
    },
    treadGasp() {
      s.tread.gasp = 500;
      for (let i = 0; i < 6; i++) bubble(parts, s.x + (Math.random() - 0.5) * 6, SWIM.SURF + 3 + Math.random() * 3);
      splash(parts, s.x, SWIM.SURF, 4, 0.8);
    }
  };
}

/* ====================================================================== */
/* Gear Shed: underwater at the deep end                                   */
/* ====================================================================== */

const GEAR = { WORLD_H: 108, SURF: 28, FLOOR: 98, LWALL: 12, RWALL: 150, CAM_Y: 24, JET_X: 128, LADDER_X: 136 };
const RB_W = 44;
const RB_H = 52;
/** Recruit buffer top (world y): where you go under, feet on the floor, head out of the water */
export const GEAR_DEPTH = { START: 30, BOTTOM: 48, SURFACED: GEAR.SURF - 12 };

const CAMO = { c: '#556b2f', C: '#3d4f22', n: '#7a6e48', N: '#2a2f1c' };
const GEAR_PAL = {
  ...CAMO,
  g: '#6b7a3a', G: '#4d5a28', d: '#3a3020',
  f: '#8a7a4a', F: '#6a5a35', p: '#7a6a40', P: '#5a4e2e',
  b: '#b8a070', B: '#8a7650', y: '#d8c060',
  t: '#8a7050', T: '#3e3024', r: '#1c1c26',
  e: '#14141f', m: '#5a2028'
};
const RIFLE = '#1c1c26';
const GEAR_HEADS = {
  hold: ['..hhhh..', '.hhhhhh.', '.hssssh.', '.sesses.', 'ssssssss', '.sssmss.', '.SssssS.', '..SSSS..'],
  strain: ['..hhhh..', '.hhhhhh.', '.hssssh.', '.SSssSS.', '.ssssss.', '.ssmmss.', '.SsmmsS.', '..SSSS..'],
  gasp: ['..hhhh..', '.hhhhhh.', '.hssssh.', '.sesses.', '.ssssss.', '.ssmmss.', '.Ssmmss.', '..SSSS..']
};
const GEAR_SPRITES = {
  helmet: [
    '...gggg...', '.gggnggGg.', 'ggnggggngg', 'GGGGGGGGGG', '.d......d.',
    '.d......d.', '.d......d.', '.d......d.', '..d....d..', '...dddd...'
  ],
  blouse: [
    '....ssss....', '.cCcsSSscCc.', 'cccCcnccCccc', 'cnccCcccncCc', 'ccCccncCcccc',
    'cccncccccnCc', 'cCccccCncccc', 'ccncCccccCnc', 'cccccnccCccc', 'cCcnccccccCc', '.ccccCcccnc.'
  ],
  flak: [
    '.FF........FF.', '.fF........Ff.', 'ffffffffffffff', 'fFffffffffffFf', 'fFfppffffppfFf',
    'fFfppffffppfFf', 'fFffffffffffFf', 'fFFFFFFFFFFFFf', 'ffpppffffpppff', '.FFFFFFFFFFFF.'
  ],
  belt: ['bbbbbyybbbbb', 'BBBBByyBBBBB'],
  packBack: [
    '..pPPPPPPPPPPp..', '.pppppppppppppp.', 'pPppppppppppppPp', 'pPppppppppppppPp', 'pPppppppppppppPp',
    'pPppppppppppppPp', 'pPppppppppppppPp', 'pPppppppppppppPp', 'pPppppppppppppPp', 'pPppppppppppppPp',
    'pPppppppppppppPp', 'pPppppppppppppPp', '.PPPPPPPPPPPPPP.'
  ],
  pack: [
    '.PPPPPPPPPP.', 'PppppppppppP', 'PpdppppppdpP', 'PpdppppppdpP', 'PppppppppppP', 'PpPPPPPPPPpP',
    'PpPppppppPpP', 'PpPppppppPpP', 'PpPPPPPPPPpP', 'PppppppppppP', '.PPPPPPPPPP.'
  ],
  rifle: ['rrrrrrrrrrrrrrrrrr', '.rrrr.rr...rr.....', '.......rr.........']
};
const CAMO_TILE = ['cCcncc', 'ccnccC', 'nccCcc', 'cCccnc', 'ccncCc', 'Cccccn'];

/** Gear piece → local sprite position on the recruit buffer and how it sinks once dropped. */
const GEAR_PIECES = {
  helmet: { sprite: 'helmet', x: 17, y: -10, vmax: 0.05, vx: -0.03 },
  flak: { sprite: 'flak', x: 15, y: 13, vmax: 0.045, vx: 0.03 },
  pack: { sprite: 'pack', x: 16, y: 10, vmax: 0.05, vx: -0.025 }
};
/** Two-hand poses (local coords); null = that hand stays where it is. */
const HAND_POSES = {
  chin: [[20, 11], [23, 11]],
  helmetOff: [[17, -9], [26, -9]],
  strapL: [[19, 17], null],
  strapR: [null, [24, 17]],
  velcro: [[20, 18], [23, 18]],
  flakOff: [[4, 16], [39, 16]],
  rifle: [[8, 30], null]
};
/** Practice sparkle positions (local coords). */
const GEAR_ANCHORS = { helmet: [22, 11], strapL: [19, 17], strapR: [25, 17], flak: [22, 19], rifle: [12, 31] };
const SHOULDERS = [[16, 13], [27, 13]];

function buildGearWorld() {
  const { WORLD_H, SURF, FLOOR, LWALL, RWALL, LADDER_X } = GEAR;
  const DECK = SURF - 8;
  const { canvas, ctx: g } = createBuffer(W, WORLD_H);
  px(g, 0, 0, '#1b2238', W, DECK);
  for (let x = 10; x < W; x += 36) {
    px(g, x, 3, '#f0e6b0', 6, 1);
    px(g, x - 2, 4, '#2c3450', 10, 1);
  }
  px(g, 0, DECK - 4, '#262e48', W, 4);
  px(g, 0, DECK, '#d6dce2', W, 1);
  px(g, 0, DECK + 1, '#aab2ba', W, 5);
  g.fillStyle = '#959da5';
  for (let x = 0; x < W; x += 8) g.fillRect(x, DECK + 1, 1, 5);
  px(g, 0, SURF - 2, '#cfd6dc', W, 1);
  px(g, 0, SURF - 1, '#0f1822', W, 1);

  fillBands(g, 0, SURF, FLOOR, W, '#2f84cc', '#0b2a55', 6);

  tileGrid(g, 0, FLOOR, W, WORLD_H - FLOOR, '#4d7fa6', '#36668c', 5);
  px(g, 74, FLOOR + 1, '#14223f', 14, 3);
  g.fillStyle = '#5a6a80';
  for (let x = 75; x < 88; x += 3) g.fillRect(x, FLOOR + 1, 1, 3);

  tileGrid(g, 0, DECK, LWALL, WORLD_H - DECK, '#6f9cbc', '#5583a6');
  tileGrid(g, RWALL, DECK, W - RWALL, WORLD_H - DECK, '#6f9cbc', '#5583a6');
  px(g, 0, DECK, '#e4e8ec', LWALL, 1);
  px(g, RWALL, DECK, '#e4e8ec', W - RWALL, 1);
  px(g, LWALL - 3, SURF - 2, '#0d1620', 3, 4);
  px(g, RWALL, SURF - 2, '#0d1620', 3, 4);
  px(g, 0, SURF + 5, '#14141f', 12, 9);
  drawPixelText(g, '4M', 2, SURF + 7, '#e8e8f0');

  // Depth tint on the side walls below the surface
  for (let y = SURF; y < WORLD_H; y++) {
    g.fillStyle = `rgba(8, 36, 80, ${(((y - SURF) / (WORLD_H - SURF)) * 0.55).toFixed(3)})`;
    g.fillRect(0, y, LWALL, 1);
    g.fillRect(RWALL, y, W - RWALL, 1);
  }

  // Ladder down the right wall, shaded darker with depth
  const rail = rgbOf('#c8d0d8');
  const deep = rgbOf('#2a4a70');
  const railAt = y => hex(rail.map((v, i) => lerp(v, deep[i], clamp((y - SURF) / (WORLD_H - SURF), 0, 1) * 0.8)));
  for (const rx of [LADDER_X, LADDER_X + 7]) {
    px(g, rx, DECK - 6, '#c8d0d8', RWALL - rx, 1);
    for (let y = DECK - 6; y < SURF + 44; y++) {
      px(g, rx, y, railAt(y));
      px(g, rx + 1, y, shadeRgb(railAt(y)));
    }
  }
  for (let y = SURF + 6; y < SURF + 44; y += 7) px(g, LADDER_X + 1, y, railAt(y), 6, 1);
  return canvas;
}

function armIK(sx, sy, tx, ty, outward) {
  const L1 = 8;
  const L2 = 7;
  let dx = tx - sx;
  let dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const d = clamp(dist, 2, L1 + L2 - 0.01);
  dx /= dist; dy /= dist;
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  let nx = -dy;
  let ny = dx;
  if (Math.sign(nx || 1) !== outward) { nx = -nx; ny = -ny; }
  return {
    ex: sx + dx * a + nx * h, ey: sy + dy * a + ny * h,
    hx: sx + dx * d, hy: sy + dy * d
  };
}

/**
 * Recruit at the deep end in helmet, pack (over the flak), flak and slung rifle. The game moves
 * the hands to a pose (reach / push / releaseStrap / gripRifle), drops gear, kicks the recruit up
 * and sets s.working / s.hl / s.air; the rig handles sinking, debris, bubbles and the camera.
 */
export function createGearShedRig(character) {
  const colors = recruitColors(character);
  const pal = { ...GEAR_PAL, s: colors.skin, S: colors.skinShade, h: colors.hair, H: colors.hairShade };
  const sprites = Object.fromEntries(Object.entries(GEAR_SPRITES).map(([k, rows]) => [k, spriteFromRows(rows, pal)]));
  sprites.heads = Object.fromEntries(Object.entries(GEAR_HEADS).map(([k, rows]) => [k, spriteFromRows(rows, pal)]));
  const rb = createBuffer(RB_W, RB_H);
  const lay = createBuffer(RB_W, RB_H);
  const camoPattern = rb.ctx.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
  const world = buildGearWorld();
  const parts = createParticles();
  const debris = [];
  const worn = { helmet: true, buckled: true, pack: true, strapL: true, strapR: true, flak: true, flakShut: true };
  let t = 0;
  let camY = GEAR.CAM_Y;
  let jetT = 0;
  let noseT = 900;

  const s = {
    rx: 60, ry: GEAR_DEPTH.START, ryTarget: null, ry0: 0,
    to: null, at: null, from: null, moveK: 1, moveMs: 1, onArrive: null, pushing: null,
    hands: null, working: false, rifle: 'slung', hl: null, air: 1,
    head: 'hold', headT: 0, wobbleT: 0, stallT: 0, kp: 0, kickT: 0,
    mode: 'down', modeT: 0, broke: false
  };

  const surfaceAt = x => GEAR.SURF + Math.round(Math.sin(x * 0.18 + t * 0.004));

  function origin() {
    const wob = s.wobbleT > 0 ? Math.round(Math.sin(t * 0.06) * 2) : 0;
    const bob = s.broke ? Math.round(Math.sin(t * 0.004)) : 0;
    return [Math.round(s.rx - RB_W / 2) + wob, Math.round(s.ry) + bob];
  }

  function legPts() {
    const amp = s.kickT > 0 || s.mode === 'bolt' ? 2.4 : 1;
    return [-1, 1].map(side => {
      const ph = s.kp + (side < 0 ? 0 : Math.PI);
      const thigh = Math.PI / 2 - side * 0.1 + side * 0.09 * Math.sin(ph) * amp;
      const shin = thigh - side * 0.05 + side * 0.12 * Math.sin(ph - 1) * amp;
      const hx = side < 0 ? 19 : 24;
      const hy = 26;
      const kx = hx + 8 * Math.cos(thigh);
      const ky = hy + 8 * Math.sin(thigh);
      return { side, hx, hy, kx, ky, fx: kx + 8 * Math.cos(shin), fy: ky + 8 * Math.sin(shin) };
    });
  }

  function idleHand(i) {
    if (i === 0 && s.rifle === 'held') return HAND_POSES.rifle[0];
    if (s.mode === 'bolt' && !s.broke) {
      const k = (t % 320) / 320;
      return i === 0 ? [lerp(17, 5, k), lerp(-5, 28, k)] : [lerp(26, 38, k), lerp(-5, 28, k)];
    }
    const flail = s.wobbleT > 0 ? 2.5 : 1;
    const ph = t * 0.006 * (s.wobbleT > 0 ? 3 : 1);
    return i === 0
      ? [8 + 2 * flail * Math.sin(ph), 24 + 1.5 * flail * Math.cos(ph)]
      : [35 - 2 * flail * Math.sin(ph), 24 + 1.5 * flail * Math.cos(ph)];
  }

  function handTarget(i) {
    const pose = s.to ? HAND_POSES[s.to][i] : null;
    if (pose) return pose;
    if (s.to && s.from) return s.from[i];
    return idleHand(i);
  }

  function updateHands(dt) {
    if (s.moveK < 1) {
      s.moveK = Math.min(1, s.moveK + dt / s.moveMs);
      if (s.moveK >= 1) {
        s.at = s.to;
        const cb = s.onArrive;
        s.onArrive = null;
        cb?.();
      }
    }
    const k = easeInOut(s.moveK);
    s.hands = [0, 1].map(i => {
      const tgt = handTarget(i);
      const p = s.from && s.moveK < 1 ? [lerp(s.from[i][0], tgt[0], k), lerp(s.from[i][1], tgt[1], k)] : [...tgt];
      if (s.working && s.at && HAND_POSES[s.at][i]) {
        p[0] += Math.round(Math.sin(t * 0.05 + i * 2));
        p[1] += Math.round(Math.cos(t * 0.04 + i));
      }
      return p;
    });
  }

  function moveHands(to, ms, onArrive = null) {
    s.from = (s.hands ?? [idleHand(0), idleHand(1)]).map(p => [...p]);
    s.to = to;
    s.at = null;
    s.moveK = 0;
    s.moveMs = Math.max(1, ms);
    s.onArrive = onArrive;
  }

  function spawn(sprite, x, y, vx, vmax) {
    debris.push({ sprite, x, y, vx, vy: 0.005, vmax, rot: 0, vr: (Math.random() - 0.5) * 0.004 });
    for (let i = 0; i < 6; i++) bubble(parts, x + Math.random() * sprite.width, y + Math.random() * sprite.height);
  }

  function drop(name) {
    const [ox, oy] = origin();
    if (name === 'rifle') {
      s.rifle = 'lost';
      const [hx, hy] = s.hands[0];
      spawn(sprites.rifle, ox + hx - 9, oy + hy + 6, -0.01, 0.04);
      return;
    }
    worn[name] = false;
    const piece = GEAR_PIECES[name];
    spawn(sprites[piece.sprite], ox + piece.x, oy + piece.y, piece.vx, piece.vmax);
  }

  function drawRecruit() {
    const r = rb.ctx;
    r.clearRect(0, 0, RB_W, RB_H);
    const legs = legPts();
    const pushK = easeInOut(s.moveK);

    if (s.rifle === 'slung') drawLine(r, 31, 7, 13, 33, RIFLE, 2);
    if (worn.pack) r.drawImage(sprites.packBack, 14, 9);

    lay.ctx.clearRect(0, 0, RB_W, RB_H);
    for (const l of legs) {
      drawLine(lay.ctx, l.hx, l.hy, l.kx, l.ky, '#556b2f', 4);
      drawLine(lay.ctx, l.kx, l.ky, lerp(l.kx, l.fx, 0.78), lerp(l.ky, l.fy, 0.78), '#556b2f', 4);
    }
    px(lay.ctx, 16, 23, '#556b2f', 12, 4);
    lay.ctx.globalCompositeOperation = 'source-atop';
    lay.ctx.fillStyle = camoPattern;
    lay.ctx.fillRect(0, 0, RB_W, RB_H);
    lay.ctx.globalCompositeOperation = 'source-over';
    r.drawImage(lay.canvas, 0, 0);
    for (const l of legs) {
      drawLine(r, lerp(l.kx, l.fx, 0.68), lerp(l.ky, l.fy, 0.68), l.fx, l.fy, GEAR_PAL.t, 4);
      px(r, l.fx - 2 + l.side, l.fy, GEAR_PAL.t, 4, 2);
      px(r, l.fx - 2 + l.side, l.fy + 2, GEAR_PAL.T, 4, 1);
    }

    r.drawImage(sprites.blouse, 16, 12);
    r.drawImage(sprites.belt, 16, 22);
    if (worn.flak) {
      const spread = worn.flakShut ? 0 : 1 + (s.pushing === 'flak' ? Math.round(pushK * 7) : 0);
      if (!spread) r.drawImage(sprites.flak, 15, 13);
      else {
        r.drawImage(sprites.flak, 0, 0, 7, 10, 15 - spread, 13, 7, 10);
        r.drawImage(sprites.flak, 7, 0, 7, 10, 22 + spread, 13, 7, 10);
      }
    }
    if (worn.pack) {
      for (const [strap, x] of [['strapL', 18], ['strapR', 24]]) {
        if (!worn[strap]) continue;
        px(r, x, 12, GEAR_PAL.d, 2, 11);
        px(r, x, 17, GEAR_PAL.y, 2, 1);
      }
    }
    const head = s.broke ? 'gasp' : s.headT > 0 || s.air < 0.25 ? 'strain' : 'hold';
    r.drawImage(sprites.heads[head], 18, 4);
    if (worn.helmet) {
      const dy = s.pushing === 'helmet' ? -Math.round(pushK * 11) : 0;
      if (worn.buckled) r.drawImage(sprites.helmet, 17, 2 + dy);
      else r.drawImage(sprites.helmet, 0, 0, 10, 4, 17, 2 + dy, 10, 4);
    }

    const hands = s.hands ?? [idleHand(0), idleHand(1)];
    SHOULDERS.forEach(([sx, sy], i) => {
      const a = armIK(sx, sy, hands[i][0], hands[i][1], i === 0 ? -1 : 1);
      drawLine(r, sx, sy, a.ex, a.ey, '#556b2f', 2);
      drawLine(r, a.ex, a.ey, a.hx, a.hy, '#4d5a28', 2);
      px(r, a.hx - 1, a.hy - 1, colors.skin, 2, 2);
    });
    if (s.rifle === 'held') {
      const [hx, hy] = hands[0];
      drawLine(r, hx - 1, hy - 6, hx - 3, hy + 13, RIFLE, 2);
      px(r, hx, hy + 2, RIFLE, 2, 3);
      px(r, hx - 1, hy - 1, colors.skin, 2, 2);
    }

    // Water tint below the local waterline
    const [, oy] = origin();
    const localSurf = clamp(GEAR.SURF - oy, 0, RB_H);
    r.globalCompositeOperation = 'source-atop';
    r.fillStyle = 'rgba(30, 110, 190, 0.3)';
    r.fillRect(0, localSurf, RB_W, RB_H - localSurf);
    r.globalCompositeOperation = 'source-over';
  }

  return {
    s,
    worn,

    /** Hands still on their way to a pose, or recovering from a fumble */
    busy: () => s.stallT > 0 || (s.to !== null && s.moveK < 1),

    reach(pose, ms) { moveHands(pose, ms); },

    /** Push the helmet up off the head or shrug the flak off, then drop it */
    push(name, ms) {
      s.pushing = name;
      moveHands(name === 'helmet' ? 'helmetOff' : 'flakOff', ms, () => {
        s.pushing = null;
        drop(name);
        moveHands(null, 300);
      });
    },

    releaseStrap(strap, ms, onPop) {
      moveHands(strap, ms, () => {
        worn[strap] = false;
        const [ox, oy] = origin();
        for (let i = 0; i < 4; i++) bubble(parts, ox + (strap === 'strapL' ? 19 : 25), oy + 17);
        if (!worn.strapL && !worn.strapR) drop('pack');
        moveHands(null, 250);
        onPop?.();
      });
    },

    gripRifle(ms) {
      moveHands('rifle', ms, () => {
        s.rifle = 'held';
        moveHands(null, 1);
      });
    },

    drop,

    /** Thrashing: wobble, a burst of bubbles, and the hands are useless for a moment */
    struggle() {
      s.wobbleT = 600;
      s.headT = 600;
      s.stallT = 350;
      const [ox, oy] = origin();
      for (let i = 0; i < 10; i++) bubble(parts, ox + 20 + (Math.random() - 0.5) * 8, oy + 10 + Math.random() * 4, { size: Math.random() < 0.4 ? 2 : 1 });
    },

    kickUp(dist) {
      s.ryTarget = Math.max(GEAR_DEPTH.SURFACED, (s.ryTarget ?? s.ry) - dist);
      s.kickT = 380;
      const [ox, oy] = origin();
      for (let i = 0; i < 3; i++) bubble(parts, ox + 16 + Math.random() * 12, oy + 44 + Math.random() * 4);
    },

    /** Out of air: panic straight for the surface, gear and all */
    bolt() {
      s.mode = 'bolt';
      s.modeT = 0;
      s.ry0 = s.ry;
      s.to = null;
      s.moveK = 1;
      s.working = false;
    },

    update(dt, sinkPxPerSec = 0) {
      t += dt;
      s.kp += dt * (s.kickT > 0 || s.mode === 'bolt' ? 0.025 : 0.008);
      s.kickT -= dt;
      s.stallT -= dt;
      s.wobbleT -= dt;
      s.headT -= dt;
      updateHands(dt);

      if (s.broke) {
        s.ry = GEAR_DEPTH.SURFACED;
        if (Math.random() < dt * 0.01) splash(parts, s.rx + (Math.random() - 0.5) * 20, GEAR.SURF, 1, 0.5);
      } else if (s.mode === 'bolt') {
        s.modeT += dt;
        s.ry = lerp(s.ry0, GEAR_DEPTH.SURFACED, easeOut(clamp(s.modeT / 1100, 0, 1)));
      } else if (s.ryTarget !== null) {
        s.ry += (s.ryTarget - s.ry) * Math.min(1, dt / 120);
        if (Math.abs(s.ryTarget - s.ry) < 0.3) { s.ry = s.ryTarget; s.ryTarget = null; }
      } else {
        s.ry = Math.min(GEAR_DEPTH.BOTTOM, s.ry + sinkPxPerSec * dt / 1000);
      }
      if (!s.broke && s.ry <= GEAR_DEPTH.SURFACED + 0.5) {
        s.broke = true;
        s.ry = GEAR_DEPTH.SURFACED;
        splash(parts, s.rx - 6, GEAR.SURF, 8, 1.4);
        splash(parts, s.rx + 6, GEAR.SURF, 8, 1.4);
        splash(parts, s.rx, GEAR.SURF, 6, 1.8);
      }
      camY = lerp(camY, clamp(s.ry - 6, 2, GEAR.CAM_Y), Math.min(1, dt / 150));

      // Bubble column from the floor jet, slow leaks from the nose, fizz from busy hands
      jetT -= dt;
      if (jetT <= 0) {
        jetT = 70 + Math.random() * 60;
        bubble(parts, GEAR.JET_X + (Math.random() - 0.5) * 3, GEAR.FLOOR - 1, {
          size: Math.random() < 0.2 ? 3 : Math.random() < 0.5 ? 2 : 1, vy: -(0.03 + Math.random() * 0.03)
        });
      }
      const [ox, oy] = origin();
      noseT -= dt;
      if (noseT <= 0 && !s.broke) {
        noseT = 800 + Math.random() * 500;
        bubble(parts, ox + 21, oy + 9);
        if (Math.random() < 0.5) bubble(parts, ox + 22, oy + 10);
      }
      if (s.working && s.hands && Math.random() < dt * 0.02) bubble(parts, ox + s.hands[1][0], oy + s.hands[1][1] - 1);
      if (s.mode === 'bolt' && !s.broke && Math.random() < dt * 0.05) {
        bubble(parts, ox + 14 + Math.random() * 16, oy + 30 + Math.random() * 12, { size: 2 });
      }

      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        if (d.y + d.sprite.height >= GEAR.FLOOR + 2) {
          d.y = GEAR.FLOOR + 2 - d.sprite.height;
          d.vx *= Math.exp(-dt / 200);
          d.vy = 0;
          d.vr = 0;
        } else {
          d.vy = Math.min(d.vmax, d.vy + 0.00004 * dt);
          d.vx *= Math.exp(-dt / 1500);
          d.rot += d.vr * dt;
          if (Math.random() < dt * 0.01) bubble(parts, d.x + d.sprite.width / 2, d.y);
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < -30 || d.x > W + 30) debris.splice(i, 1);
      }
      updateParticles(parts, dt, surfaceAt);
    },

    render(ctx, { air = 1, hud = true } = {}) {
      const cy = Math.round(camY);
      ctx.drawImage(world, 0, -cy);

      // Light rays from the surface
      for (let i = 0; i < 4; i++) {
        const x0 = 16 + i * 34 + Math.sin(t * 0.0005 + i * 1.7) * 5;
        for (let y = GEAR.SURF + 1; y < GEAR.FLOOR; y++) {
          const depth = (y - GEAR.SURF) / (GEAR.FLOOR - GEAR.SURF);
          if (depth > 0.85) break;
          ctx.fillStyle = `rgba(190, 235, 255, ${(0.16 * (1 - depth / 0.85)).toFixed(3)})`;
          ctx.fillRect(Math.round(x0 + (y - GEAR.SURF) * 0.35), y - cy, Math.round(5 + depth * 8), 1);
        }
      }
      // Caustic flecks on the floor
      ctx.fillStyle = 'rgba(160, 220, 255, 0.5)';
      for (let x = GEAR.LWALL; x < GEAR.RWALL; x++) {
        if (Math.sin(x * 0.4 + t * 0.003) + Math.sin(x * 0.13 - t * 0.002) > 1.5) ctx.fillRect(x, GEAR.FLOOR + 1 - cy, 1, 1);
      }
      // Underside of the surface
      for (let x = GEAR.LWALL; x < GEAR.RWALL; x++) {
        const y = surfaceAt(x) - cy;
        if (y > GEAR.SURF - cy) px(ctx, x, GEAR.SURF - cy, '#0f1822');
        px(ctx, x, y, '#cdeeff');
        px(ctx, x, y + 1, '#6fb8e8');
      }

      for (const d of debris) {
        ctx.save();
        ctx.translate(Math.round(d.x + d.sprite.width / 2), Math.round(d.y + d.sprite.height / 2) - cy);
        ctx.rotate(quant(d.rot, 16));
        ctx.drawImage(d.sprite, -Math.round(d.sprite.width / 2), -Math.round(d.sprite.height / 2));
        ctx.restore();
      }

      drawRecruit();
      const [ox, oy] = origin();
      ctx.drawImage(rb.canvas, ox, oy - cy);
      drawParticles(ctx, parts, 0, cy);

      if (s.hl && GEAR_ANCHORS[s.hl]) {
        const [ax, ay] = GEAR_ANCHORS[s.hl];
        drawSparkle(ctx, ox + ax, oy + ay - cy, t);
      } else if (s.hl === 'surface' && t % 450 < 300) {
        for (let x = s.rx - 26; x < s.rx + 26; x += 4) px(ctx, x, GEAR.SURF - cy, ACCENT, 2, 1);
        const ax = Math.round(s.rx);
        const ay = oy - cy - 6;
        px(ctx, ax, ay - 3, ACCENT, 1, 1);
        px(ctx, ax - 1, ay - 2, ACCENT, 3, 1);
        px(ctx, ax - 2, ay - 1, ACCENT, 5, 1);
        px(ctx, ax, ay, ACCENT, 1, 3);
      }
      if (hud) drawAirHud(ctx, air, t);
    }
  };
}

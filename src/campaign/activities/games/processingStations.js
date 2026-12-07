/**
 * Receiving processing stations with their own canvas scenes:
 * Haircut (drag the clippers over every hair), Medical (timed injections),
 * Dental (scene for the QTE) and Initial Gear Issue (search and find).
 * Each game mounts its own mini-game shell and resolves { score, ... }.
 */
import {
  mountGame, setProgress, setMeter, flashResult, createLoop, bindKeys, speedFor, windowMsFor,
  CLICK_STANDBY_MS, RESULT_PAUSE_MS
} from '../lib/minigameKit.js';
import {
  createPixelStage, createBuffer, spriteFromRows, drawOutline, px, drawLine, recruitColors, shade, createParticles
} from '../lib/pixelArt.js';

const W = 160;
const H = 80;
const ACCENT = '#ffd94a';
const MISS = '#ff6b6b';
const GOOD = '#6dff8a';
const EYE = '#14141f';
const RESULT_HOLD_MS = 1100;

export function mountStage(ui) {
  ui.main.classList.add('mg-main--scene');
  ui.main.innerHTML = '<div class="mg-stage"></div><div class="mg-prompt mg-prep-word"></div>';
  const stage = createPixelStage(ui.main.querySelector('.mg-stage'), W, H);
  stage.canvas.style.touchAction = 'none';
  return { stage, status: ui.main.querySelector('.mg-prompt') };
}

/** Pointer position in canvas pixels, allowing for object-fit letterboxing. */
export function canvasPoint(canvas, e) {
  const r = canvas.getBoundingClientRect();
  const scale = Math.min(r.width / W, r.height / H);
  return {
    x: (e.clientX - r.left - (r.width - W * scale) / 2) / scale,
    y: (e.clientY - r.top - (r.height - H * scale) / 2) / scale
  };
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/* ====================================================================== */
/* Haircut: clear every hair before time runs out                          */
/* ====================================================================== */

const HAIRCUT_MS = 12000;
const CLEAR_TARGET = 0.985;
/** Past this much shaved, the last strands blink so they can be found. */
const STRAY_HINT = 0.9;
const HEAD = { x: 80, y: 33, rx: 17, ry: 21 };
const BLADE = { left: 4, right: 4, up: 2, down: 1 };
const LAP_Y = 78;

function inHead(x, y, grow = 0) {
  const dx = (x + 0.5 - HEAD.x) / (HEAD.rx + grow);
  const dy = (y + 0.5 - HEAD.y) / (HEAD.ry + grow);
  return dx * dx + dy * dy <= 1;
}

/** Pre-shave hair: bushy crown with a ragged edge, a forehead fringe, and sides over the ears. */
function buildHair() {
  const hair = new Uint8Array(W * H);
  let total = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const jag = ((x * 7 + y * 3) % 5) / 2;
      if (!inHead(x, y, 2 + jag)) continue;
      const dx = Math.abs(x - HEAD.x);
      const fringe = y < 23 + ((x * 5) % 3 === 0 ? 1 : 0);
      const side = dx >= 12 && y < 39;
      if (!fringe && !side) continue;
      hair[y * W + x] = 1;
      total++;
    }
  }
  return { hair, orig: hair.slice(), total };
}

function buildBarbershop() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#3c4a5a', W, 64);
  px(g, 0, 40, '#33404e', W, 24);
  px(g, 0, 39, '#5a6a7a', W, 1);
  for (let y = 64; y < H; y += 4) {
    for (let x = 0; x < W; x += 4) px(g, x, y, ((x + y) / 4) % 2 ? '#e8e4d8' : '#26262e', 4, 4);
  }
  // Mirror on the right wall
  px(g, 124, 8, '#8a7a5a', 26, 30);
  px(g, 126, 10, '#6a8aa0', 22, 26);
  drawLine(g, 130, 32, 140, 14, '#9ab8cc');
  drawLine(g, 135, 33, 144, 18, '#9ab8cc');
  return canvas;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @param {string} title
 * @returns {Promise<{ score: number, cleared: number, timeLeftMs: number }>}
 */
export function runHaircut(container, character, title) {
  return new Promise(resolve => {
    const ui = mountGame(container, { title, hint: 'Hold and drag the clippers over every hair. Faster is better.' });
    const { stage, status } = mountStage(ui);
    const g = stage.ctx;
    const shop = buildBarbershop();
    const c = recruitColors(character);
    const stubble = mix(c.skin, c.hair, 0.35);
    const { hair, orig, total } = buildHair();
    const parts = createParticles();
    const lap = new Uint8Array(W);

    let removed = 0;
    let phase = 'standby';
    let t = 0;
    let timeLeft = HAIRCUT_MS;
    let pressed = false;
    let clip = { x: 128, y: 46 };
    let last = null;

    function cutAt(cx, cy) {
      const x0 = Math.max(0, Math.round(cx - BLADE.left));
      const x1 = Math.min(W - 1, Math.round(cx + BLADE.right));
      const y0 = Math.max(0, Math.round(cy - BLADE.up));
      const y1 = Math.min(H - 1, Math.round(cy + BLADE.down));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * W + x;
          if (!hair[i]) continue;
          hair[i] = 0;
          removed++;
          if (Math.random() < 0.3) {
            parts.add({
              x, y, vx: (Math.random() - 0.5) * 0.04, vy: -0.01 - Math.random() * 0.02,
              g: 0.00025, life: 4000, color: Math.random() < 0.5 ? c.hair : c.hairShade
            });
          }
        }
      }
    }

    function cutAlong(from, to) {
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y)));
      for (let s = 0; s <= steps; s++) {
        cutAt(from.x + ((to.x - from.x) * s) / steps, from.y + ((to.y - from.y) * s) / steps);
      }
    }

    function onDown(e) {
      e.preventDefault();
      if (phase === 'standby') { flashResult(ui, 'wait'); return; }
      if (phase !== 'live') return;
      stage.canvas.setPointerCapture?.(e.pointerId);
      pressed = true;
      clip = canvasPoint(stage.canvas, e);
      last = clip;
      cutAt(clip.x, clip.y);
    }

    function onMove(e) {
      clip = canvasPoint(stage.canvas, e);
      if (!pressed || phase !== 'live') return;
      cutAlong(last, clip);
      last = clip;
    }

    function onUp() {
      pressed = false;
      last = null;
    }

    stage.canvas.style.cursor = 'none';
    stage.canvas.addEventListener('pointerdown', onDown);
    stage.canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    function drawHead() {
      px(g, HEAD.x - HEAD.rx - 2, 29, c.skin, 3, 8);
      px(g, HEAD.x + HEAD.rx - 1, 29, c.skinShade, 3, 8);
      px(g, 73, 50, c.skinShade, 14, 8);
      for (let y = HEAD.y - HEAD.ry; y <= HEAD.y + HEAD.ry; y++) {
        for (let x = HEAD.x - HEAD.rx; x <= HEAD.x + HEAD.rx; x++) {
          if (!inHead(x, y)) continue;
          px(g, x, y, x > HEAD.x + HEAD.rx - 4 ? c.skinShade : c.skin);
        }
      }
      px(g, 72, 29, c.hairShade, 4, 1);
      px(g, 84, 29, c.hairShade, 4, 1);
      px(g, 73, 31, EYE, 2, 2);
      px(g, 85, 31, EYE, 2, 2);
      px(g, 79, 34, c.skinShade, 2, 4);
      px(g, 76, 43, '#7a3038', 8, 1);

      // Barber cape
      for (let y = 56; y < H; y++) {
        const half = Math.round(24 + (y - 56) * 1.3);
        px(g, HEAD.x - half, y, '#e8e8f0', half * 2, 1);
        for (let x = HEAD.x - half + 3; x < HEAD.x + half; x += 7) px(g, x, y, '#b8c0d0');
      }
      px(g, 70, 55, '#c8ccd8', 20, 2);
    }

    function drawHair() {
      const strays = removed / total >= STRAY_HINT && Math.floor(t / 250) % 2 === 0;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (!orig[i]) continue;
          if (hair[i]) {
            const n = (x * 7 + y * 13) % 5;
            px(g, x, y, strays ? ACCENT : n === 0 ? c.hairShade : n === 3 ? shade(c.hair, 1.2) : c.hair);
          } else if (inHead(x, y)) {
            px(g, x, y, (x + y) % 3 ? stubble : shade(stubble, 0.85));
          }
        }
      }
    }

    function drawBarberPole() {
      px(g, 8, 6, '#c8c8d0', 8, 2);
      px(g, 8, 44, '#c8c8d0', 8, 2);
      px(g, 9, 8, '#f0f0f0', 6, 36);
      const off = Math.floor(t / 90) % 12;
      for (let y = 8; y < 44; y++) {
        for (let x = 9; x < 15; x++) {
          const band = (y + x + off) % 12;
          if (band < 3) px(g, x, y, '#d03030');
          else if (band >= 6 && band < 9) px(g, x, y, '#3050c0');
        }
      }
    }

    function drawClippers() {
      const buzz = pressed && Math.floor(t / 40) % 2 ? 1 : 0;
      const x = Math.round(clip.x) + buzz;
      const y = Math.round(clip.y);
      drawLine(g, x, y + 11, x + 6, y + 16, '#1a1a1a');
      drawLine(g, x + 6, y + 16, x + 14, H, '#1a1a1a');
      px(g, x - 4, y - 2, '#d8dce0', 9, 2);
      g.fillStyle = '#8a9098';
      for (let tx = x - 4; tx <= x + 4; tx += 2) g.fillRect(tx, y - 2, 1, 1);
      px(g, x - 3, y, '#2a2a30', 7, 11);
      px(g, x - 2, y + 1, '#4a4a55', 1, 9);
      px(g, x + 2, y + 4, pressed ? GOOD : '#5a5a60', 1, 2);
    }

    function render() {
      g.drawImage(shop, 0, 0);
      drawBarberPole();
      drawHead();
      drawHair();
      for (const p of parts.list) px(g, p.x, p.y, p.color);
      for (let x = 0; x < W; x++) {
        if (lap[x]) px(g, x, LAP_Y - Math.min(3, lap[x] >> 2), (x % 3) ? c.hair : c.hairShade, 1, Math.min(3, lap[x] >> 2) + 1);
      }
      if (phase !== 'done') drawClippers();
    }

    function updateStatus() {
      const pct = Math.min(100, Math.floor((removed / total) * 100));
      if (phase === 'standby') status.textContent = 'STAND BY...';
      else if (phase === 'live') status.textContent = `SHAVE IT ALL · ${Math.ceil(timeLeft / 1000)}s · ${pct}%`;
      setMeter(ui, removed / total);
    }

    function finish(cleared) {
      phase = 'done';
      pressed = false;
      const f = removed / total;
      const score = cleared ? 0.7 + 0.3 * (timeLeft / HAIRCUT_MS) : 0.7 * Math.min(1, f / CLEAR_TARGET);
      status.textContent = cleared ? `SQUARED AWAY · ${((HAIRCUT_MS - timeLeft) / 1000).toFixed(1)}s` : `TIME · ${Math.floor(f * 100)}% shaved`;
      status.className = `mg-prompt ${cleared ? 'mg-prompt--friendly' : 'mg-prompt--hostile'}`;
      flashResult(ui, cleared ? 'hit' : 'miss', cleared ? 'BALD' : 'TIME');
      setTimeout(() => {
        loop.stop();
        stage.canvas.removeEventListener('pointerdown', onDown);
        stage.canvas.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        ui.dispose();
        resolve({ score, cleared: f, timeLeftMs: cleared ? timeLeft : 0 });
      }, RESULT_HOLD_MS + 600);
    }

    const loop = createLoop({
      onTick: (_, elapsed, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        if (phase === 'standby' && elapsed >= CLICK_STANDBY_MS) phase = 'live';
        if (phase === 'live') {
          timeLeft = Math.max(0, timeLeft - dt);
          if (removed / total >= CLEAR_TARGET) finish(true);
          else if (timeLeft <= 0) finish(false);
        }
        parts.update(dt, p => {
          if (p.y >= LAP_Y) {
            const x = Math.round(p.x);
            if (x >= 0 && x < W) lap[x]++;
            return false;
          }
          return true;
        });
        updateStatus();
        render();
      }
    });

    updateStatus();
    render();
  });
}

/* ====================================================================== */
/* Medical: inject on the green zone as the needle sweeps                  */
/* ====================================================================== */

const SHOTS = [
  { name: 'TETANUS', side: -1, zone: 4, speed: 0.0036 },
  { name: 'FLU', side: 1, zone: 3.5, speed: 0.0042 },
  { name: 'HEP A', side: -1, zone: 3, speed: 0.005 },
  { name: 'PEANUT BUTTER', side: 1, zone: 2.5, speed: 0.006, big: true }
];
const SHOT_STANDBY_MS = 900;
const SHOT_TIMEOUT_MS = 5000;
const BACK = { x: 92, shortsTop: 46, shortsBot: 60, half: 16 };
const SWEEP_AMP = 15;
const TARGET_Y = 51;

function buildClinic() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#c8d4d8', W, 66);
  px(g, 0, 36, '#b0bec4', W, 30);
  px(g, 0, 35, '#e8eef0', W, 1);
  px(g, 0, 66, '#8a9aa0', W, H - 66);
  g.fillStyle = '#7a8a90';
  for (let x = 0; x < W; x += 10) g.fillRect(x, 66, 1, H - 66);
  // Eye chart and red cross on the wall
  px(g, 132, 6, '#f4f4f0', 16, 22);
  for (const [y, w] of [[9, 6], [14, 9], [19, 11], [23, 12]]) px(g, 140 - (w >> 1), y, '#2a2a30', w, 2);
  px(g, 118, 10, '#f4f4f0', 9, 9);
  px(g, 121, 11, '#d03030', 3, 7);
  px(g, 119, 13, '#d03030', 7, 3);
  return canvas;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @param {string} title
 * @returns {Promise<{ score: number, hits: number, total: number }>}
 */
export function runShots(container, character, title) {
  return new Promise(resolve => {
    const ui = mountGame(container, { title, hint: 'Press SPACE or tap when the needle is over the green mark. Miss and you flinch.' });
    const { stage, status } = mountStage(ui);
    const g = stage.ctx;
    const clinic = buildClinic();
    const c = recruitColors(character);
    const scalp = mix(c.skin, c.hair, 0.35);
    const pace = speedFor(character, ['endurance']);

    let index = 0;
    let hits = 0;
    let phase = 'standby';
    let phaseT = 0;
    let t = 0;
    let sweep = Math.PI / 2;
    let jump = 0;
    let flinch = 0;
    let plunge = 0;
    let missMark = null;
    const bandaids = [];

    const shot = () => SHOTS[index];
    const targetX = () => BACK.x + shot().side * 7;
    const needleX = () => BACK.x + SWEEP_AMP * Math.sin(sweep);

    function inject() {
      if (phase === 'standby') { flashResult(ui, 'wait'); return; }
      if (phase !== 'live') return;
      const x = needleX();
      const hit = Math.abs(x - targetX()) <= shot().zone;
      phaseT = 0;
      if (hit) {
        hits++;
        phase = 'plunge';
        plunge = 0;
        flinch = shot().big ? 900 : 350;
        bandaids.push({ x: Math.round(x), y: TARGET_Y });
        flashResult(ui, 'hit', shot().big ? 'OOF' : 'HIT');
      } else {
        phase = 'flinch';
        jump = 260;
        flinch = 500;
        missMark = { x: Math.round(x), y: TARGET_Y };
        flashResult(ui, 'miss', 'FLINCH');
      }
    }

    const unbind = bindKeys(['Space'], (_, e) => { if (!e.repeat) inject(); });
    const onDown = (e) => { e.preventDefault(); inject(); };
    stage.canvas.addEventListener('pointerdown', onDown);

    function drawRecruit() {
      const jy = jump > 0 ? -2 : 0;
      const jx = flinch > 0 ? (Math.floor(t / 45) % 2 ? 1 : -1) : 0;
      const x = BACK.x + jx;
      const top = 8 + jy;

      px(g, x - 17, 75, 'rgba(0, 0, 0, 0.25)', 34, 2);
      px(g, x - 12, BACK.shortsBot + jy, c.skin, 10, 14 - jy);
      px(g, x + 2, BACK.shortsBot + jy, c.skinShade, 10, 14 - jy);
      px(g, x - 13, 72, '#e8e8e8', 11, 2);
      px(g, x + 2, 72, '#e8e8e8', 11, 2);
      px(g, x - 13, 74, '#2a2a30', 12, 2);
      px(g, x + 2, 74, '#2a2a30', 12, 2);

      px(g, x - BACK.half, top + 16, '#6b7a3a', BACK.half * 2, BACK.shortsTop - top - 16);
      px(g, x + BACK.half - 3, top + 16, '#4d5a28', 3, BACK.shortsTop - top - 16);
      px(g, x - 1, top + 18, '#5d6a32', 1, 20);
      px(g, x - 20, top + 17, c.skin, 4, 18);
      px(g, x + 16, top + 17, c.skinShade, 4, 18);
      px(g, x - 20, top + 15, '#6b7a3a', 5, 5);
      px(g, x + 15, top + 15, '#4d5a28', 5, 5);

      px(g, x - BACK.half, BACK.shortsTop + jy, '#2e3d1c', BACK.half * 2, BACK.shortsBot - BACK.shortsTop);
      px(g, x - BACK.half, BACK.shortsTop + jy, '#1e2a12', BACK.half * 2, 1);
      px(g, x - 1, BACK.shortsTop + 6 + jy, '#1e2a12', 1, BACK.shortsBot - BACK.shortsTop - 6);
      px(g, x + BACK.half - 3, BACK.shortsTop + jy, '#1e2a12', 3, BACK.shortsBot - BACK.shortsTop);

      px(g, x - 3, top + 13, c.skinShade, 6, 4);
      for (let yy = 0; yy < 14; yy++) {
        const half = Math.round(7 * Math.sqrt(1 - ((yy - 6.5) / 7.5) ** 2));
        px(g, x - half, top + yy, yy < 9 ? scalp : c.skin, half * 2, 1);
      }
      px(g, x - 9, top + 6, c.skin, 2, 4);
      px(g, x + 7, top + 6, c.skinShade, 2, 4);

      for (const b of bandaids) {
        px(g, b.x - 1 + jx, b.y + jy, '#d8b080', 3, 2);
        px(g, b.x + jx, b.y + jy, '#f0d0a0');
      }
      if (flinch > 0 && Math.floor(t / 160) % 2 === 0) {
        px(g, x + 12, top - 4, MISS, 1, 3);
        px(g, x + 12, top, MISS);
      }
    }

    /** Navy corpsman in cammies, surgical mask and blue gloves, at the recruit's scale. */
    function drawCorpsman(nx, ny) {
      const cx = 50;
      const fy = 76;
      const skin = '#c89a70';
      const glove = '#7ab0e0';
      px(g, cx - 11, fy, 'rgba(0, 0, 0, 0.25)', 22, 2);
      px(g, cx - 8, fy - 26, '#3d4f22', 7, 22);
      px(g, cx + 1, fy - 26, '#3d4f22', 7, 22);
      px(g, cx - 9, fy - 5, '#8a7050', 8, 5);
      px(g, cx + 1, fy - 5, '#8a7050', 8, 5);
      px(g, cx - 10, fy - 50, '#556b2f', 20, 25);
      px(g, cx + 8, fy - 50, '#3d4f22', 2, 25);
      px(g, cx - 10, fy - 27, '#3e3a2a', 20, 2);
      px(g, cx - 14, fy - 48, '#556b2f', 4, 12);
      px(g, cx - 14, fy - 36, skin, 4, 9);
      px(g, cx - 14, fy - 27, glove, 4, 3);
      px(g, cx - 3, fy - 51, shade(skin, 0.75), 6, 1);
      px(g, cx - 6, fy - 64, skin, 12, 13);
      px(g, cx + 5, fy - 62, shade(skin, 0.8), 1, 10);
      px(g, cx - 6, fy - 66, '#3a2a1a', 12, 4);
      px(g, cx + 1, fy - 60, EYE, 2, 2);
      px(g, cx + 4, fy - 60, EYE, 1, 2);
      px(g, cx - 5, fy - 57, '#bfe0f0', 11, 5);
      px(g, cx - 6, fy - 56, '#8ab0c8', 1, 1);
      drawLine(g, cx + 9, fy - 47, nx - 11, ny - 11, '#556b2f', 4);
      px(g, nx - 13, ny - 13, glove, 4, 4);
    }

    function drawSyringe(nx, ny) {
      const big = shot().big;
      const fluid = big ? '#c8a060' : '#9ad0ff';
      const len = big ? 10 : 7;
      const push = phase === 'plunge' ? Math.min(1, plunge) : 0;
      for (let i = 2; i < 2 + len; i++) {
        px(g, nx - i, ny - i, '#e8f0f8', 2, 2);
        if (i - 2 < len * (1 - push)) px(g, nx - i + 1, ny - i, fluid);
      }
      const back = 2 + len + Math.round((1 - push) * 3);
      drawLine(g, nx - 2 - len, ny - 2 - len, nx - back, ny - back, '#8a9098');
      px(g, nx - back - 1, ny - back - 1, '#5a5a60', 3, 1);
      px(g, nx, ny, '#c0c8d0');
      px(g, nx - 1, ny - 1, '#c0c8d0');
    }

    function render() {
      g.drawImage(clinic, 0, 0);
      drawRecruit();

      if (phase === 'standby' || phase === 'live') {
        const tx = targetX();
        const blink = phase === 'live' || Math.floor(t / 200) % 2 === 0;
        if (blink) {
          const z = Math.ceil(shot().zone);
          px(g, tx - z, TARGET_Y - 2, GOOD, z * 2 + 1, 1);
          px(g, tx - z, TARGET_Y + 2, GOOD, z * 2 + 1, 1);
          px(g, tx - z - 1, TARGET_Y - 1, GOOD, 1, 3);
          px(g, tx + z + 1, TARGET_Y - 1, GOOD, 1, 3);
        }
      }
      if (missMark && phase === 'flinch') {
        drawLine(g, missMark.x - 2, missMark.y - 2, missMark.x + 2, missMark.y + 2, MISS);
        drawLine(g, missMark.x - 2, missMark.y + 2, missMark.x + 2, missMark.y - 2, MISS);
      }

      const nx = Math.round(phase === 'live' || phase === 'standby' ? needleX() : (bandaids.at(-1)?.x ?? needleX()));
      const ny = TARGET_Y - (phase === 'flinch' ? 6 : 0);
      drawCorpsman(nx, ny);
      if (index < SHOTS.length) drawSyringe(nx, ny);
    }

    function updateStatus() {
      if (index >= SHOTS.length) return;
      const s = shot();
      status.textContent = phase === 'standby'
        ? `${s.name}${s.big ? ' — the big one' : ''} · HOLD STILL...`
        : phase === 'live' ? `${s.name} · INJECT ON THE MARK` : status.textContent;
      setProgress(ui, index + 1, SHOTS.length);
    }

    function nextShot() {
      index++;
      missMark = null;
      if (index >= SHOTS.length) {
        status.textContent = `${hits} / ${SHOTS.length} clean shots`;
        setTimeout(() => {
          loop.stop();
          unbind();
          stage.canvas.removeEventListener('pointerdown', onDown);
          ui.dispose();
          resolve({ score: hits / SHOTS.length, hits, total: SHOTS.length });
        }, RESULT_HOLD_MS);
        return;
      }
      phase = 'standby';
      phaseT = 0;
      sweep = Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        phaseT += dt;
        jump = Math.max(0, jump - dt);
        flinch = Math.max(0, flinch - dt);
        if (index < SHOTS.length) {
          if (phase === 'standby' && phaseT >= SHOT_STANDBY_MS) { phase = 'live'; phaseT = 0; }
          if (phase === 'standby' || phase === 'live') sweep += (shot().speed / pace) * dt;
          if (phase === 'live' && phaseT >= SHOT_TIMEOUT_MS) {
            phase = 'flinch';
            phaseT = 0;
            jump = 260;
            flashResult(ui, 'miss', 'TOO SLOW');
          }
          if (phase === 'plunge') {
            plunge += dt / (shot().big ? 1200 : 400);
            if (plunge >= 1 && phaseT >= (shot().big ? 1400 : 600)) nextShot();
          } else if (phase === 'flinch' && phaseT >= 800) {
            nextShot();
          }
        }
        setMeter(ui, hits / SHOTS.length);
        updateStatus();
        render();
      }
    });

    updateStatus();
    render();
  });
}

/* ====================================================================== */
/* Dental: QTE scene, recruit reclined in the chair                         */
/* ====================================================================== */

const CHAIR = '#3a7a8a';
const CHAIR_DARK = '#2a5a66';
const DENTAL_HEAD = { x: 62, y: 33 };
const BOWL = { x: 78, y: 40 };

function dentalKind(step) {
  const label = String(step.label).toUpperCase();
  if (label.includes('OPEN')) return 'open';
  if (label.includes('BITE')) return 'bite';
  return 'rinse';
}

function buildDentalOffice() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#bcd8d4', W, 68);
  px(g, 0, 44, '#a8c8c4', W, 24);
  px(g, 0, 43, '#e8f0ee', W, 1);
  px(g, 0, 68, '#8a9a98', W, H - 68);
  g.fillStyle = '#7a8a88';
  for (let x = 4; x < W; x += 12) g.fillRect(x, 68, 1, H - 68);
  // X-ray viewer on the wall
  px(g, 120, 8, '#e8eef0', 30, 18);
  px(g, 122, 10, '#2a3440', 26, 14);
  for (let x = 124; x < 146; x += 3) px(g, x, 14, '#d8e0e8', 2, 5);
  // Chair pedestal, seat, back and leg rest
  px(g, 100, 58, '#8a9098', 6, 14);
  px(g, 90, 72, '#6a7078', 26, 3);
  drawLine(g, 56, 40, 98, 54, CHAIR, 5);
  drawLine(g, 98, 54, 116, 52, CHAIR, 5);
  drawLine(g, 116, 52, 138, 60, CHAIR, 5);
  drawLine(g, 56, 43, 98, 57, CHAIR_DARK, 1);
  px(g, 50, 36, CHAIR, 8, 8);
  // Overhead lamp arm
  drawLine(g, 160, 4, 96, 6, '#8a9098', 2);
  drawLine(g, 96, 6, 80, 14, '#8a9098', 2);
  px(g, 72, 13, '#d8dce0', 12, 4);
  px(g, 74, 17, '#fff6c8', 8, 1);
  g.fillStyle = 'rgba(255, 246, 200, 0.12)';
  for (let y = 18; y < 40; y++) {
    const w = 4 + Math.round((y - 18) * 0.4);
    g.fillRect(70 - (y - 18) * 0.3 - w / 2, y, w * 2, 1);
  }
  return canvas;
}

/** @returns {import('../lib/minigameKit.js').MinigameScene} */
export function createDentalScene() {
  let stage = null;
  let g = null;
  let office = null;
  let c = null;
  let scalp = null;
  let t = 0;
  let kind = 'open';
  let pose = 'rest';
  let reach = 0;
  let gag = 0;
  const drops = createParticles();

  function spit(hit) {
    const hx = DENTAL_HEAD.x + 6;
    const hy = DENTAL_HEAD.y + 4;
    for (let i = 0; i < 10; i++) {
      drops.add({
        x: hx, y: hy,
        vx: (hit ? 0.025 : 0.06) + Math.random() * 0.01,
        vy: -0.03 - Math.random() * 0.01,
        g: 0.00022, life: 1400
      });
    }
  }

  function drawRecruit() {
    const jx = gag > 0 ? (Math.floor(t / 45) % 2 ? 1 : -1) : 0;
    const sitUp = pose === 'rinse' ? -2 : 0;
    const hx = DENTAL_HEAD.x + jx;
    const hy = DENTAL_HEAD.y + sitUp;

    // Legs on the leg rest, torso along the back, arm on the armrest
    drawLine(g, 100, 50, 116, 48, '#2e3d1c', 5);
    drawLine(g, 116, 48, 134, 55, c.skin, 4);
    px(g, 133, 54, '#e8e8e8', 4, 3);
    px(g, 136, 53, '#2a2a30', 3, 5);
    drawLine(g, hx + 4, hy + 9, 100, 48, '#6b7a3a', 8);
    drawLine(g, 76, 46, 92, 52, c.skinShade, 2);

    // Head in profile, facing up and to the right
    for (let yy = 0; yy < 12; yy++) {
      const half = Math.round(6 * Math.sqrt(1 - ((yy - 5.5) / 6.5) ** 2));
      px(g, hx - half, hy + yy - 6, yy < 4 ? scalp : c.skin, half * 2, 1);
    }
    px(g, hx + 5, hy - 2, c.skin, 2, 2);
    px(g, hx + 6, hy - 3, c.skinShade, 1, 1);
    px(g, hx + 2, hy - 4, EYE);
    px(g, hx - 4, hy - 1, c.skinShade, 2, 3);

    const mx = hx + 4;
    const my = hy + 2;
    if (pose === 'open') {
      px(g, mx - 1, my - 1, '#3a1018', 4, 4);
      px(g, mx - 1, my - 1, '#f0f0f0', 4, 1);
      px(g, mx - 1, my + 2, '#f0f0f0', 4, 1);
    } else if (pose === 'bite') {
      px(g, mx, my, '#7a3038', 3, 1);
      px(g, mx + 2, my - 1, '#f4f4f0', 4, 3);
    } else if (pose === 'rinse') {
      px(g, mx + 1, my - 1, c.skin, 2, 3);
      px(g, mx + 2, my, '#7a3038', 2, 1);
    } else {
      px(g, mx, my, '#7a3038', 3, 1);
    }
    if (gag > 0 && Math.floor(t / 160) % 2 === 0) {
      px(g, hx + 9, hy - 10, MISS, 1, 3);
      px(g, hx + 9, hy - 6, MISS);
    }
  }

  function drawTech() {
    const cx = 32;
    const fy = 76;
    const skin = '#a8785a';
    px(g, cx - 10, fy, 'rgba(0, 0, 0, 0.2)', 20, 2);
    px(g, cx - 7, fy - 24, '#4a6a9a', 6, 20);
    px(g, cx + 1, fy - 24, '#4a6a9a', 6, 20);
    px(g, cx - 8, fy - 4, '#e8e8f0', 7, 4);
    px(g, cx + 1, fy - 4, '#e8e8f0', 7, 4);
    px(g, cx - 9, fy - 48, '#5a7aaa', 18, 25);
    px(g, cx + 7, fy - 48, '#4a6a9a', 2, 25);
    px(g, cx - 5, fy - 61, skin, 11, 12);
    px(g, cx - 5, fy - 63, '#2a1a10', 11, 4);
    px(g, cx + 2, fy - 57, EYE, 2, 2);
    px(g, cx - 4, fy - 54, '#e0f0f8', 10, 5);
    px(g, cx - 12, fy - 46, '#5a7aaa', 4, 18);
    px(g, cx - 12, fy - 28, '#7ab0e0', 4, 3);

    // Tool hand: reaches to the mouth for the mirror, hangs back otherwise
    const hand = { x: cx + 10 + reach * 16, y: fy - 44 + reach * 5 };
    drawLine(g, cx + 8, fy - 46, hand.x, hand.y, '#5a7aaa', 4);
    px(g, hand.x - 1, hand.y - 1, '#7ab0e0', 4, 4);
    if (pose === 'open') {
      drawLine(g, hand.x + 2, hand.y, DENTAL_HEAD.x + 4, DENTAL_HEAD.y + 2, '#c0c8d0');
      px(g, DENTAL_HEAD.x + 4, DENTAL_HEAD.y + 1, '#e8f0f8', 2, 2);
    } else if (pose === 'bite') {
      px(g, DENTAL_HEAD.x - 2, DENTAL_HEAD.y - 9, '#d8dce0', 6, 4);
      px(g, DENTAL_HEAD.x - 1, DENTAL_HEAD.y - 5, '#8a9098', 4, 3);
    }
  }

  function drawBowl() {
    px(g, BOWL.x + 3, BOWL.y + 3, '#8a9098', 2, 8);
    px(g, BOWL.x - 1, BOWL.y, '#e8f0f4', 10, 3);
    px(g, BOWL.x, BOWL.y + 3, '#c8d4d8', 8, 1);
    px(g, BOWL.x + 1, BOWL.y, '#9ab8c8', 6, 1);
  }

  function render() {
    g.drawImage(office, 0, 0);
    drawRecruit();
    drawBowl();
    drawTech();
    for (const d of drops.list) px(g, d.x, d.y, '#bfe8ff');
  }

  return {
    holdMs: 900,

    mount(el, character) {
      c = recruitColors(character);
      scalp = mix(c.skin, c.hair, 0.35);
      stage = createPixelStage(el, W, H);
      g = stage.ctx;
      office = buildDentalOffice();
      render();
    },

    onPrep(step) {
      kind = dentalKind(step);
      pose = 'rest';
    },

    onExecute() {},

    onHit() {
      pose = kind;
      if (kind === 'rinse') spit(true);
    },

    onMiss() {
      gag = 600;
      if (kind === 'rinse') {
        pose = 'rinse';
        spit(false);
      }
    },

    onTick(dt) {
      if (!stage) return;
      dt = Math.min(dt, 50);
      t += dt;
      gag = Math.max(0, gag - dt);
      const want = pose === 'open' ? 1 : 0.2;
      reach += (want - reach) * Math.min(1, dt / 150);
      drops.update(dt, d => !(d.vy > 0 && d.y >= BOWL.y && d.x >= BOWL.x - 1 && d.x <= BOWL.x + 9) && d.y < 68);
      render();
    },

    dispose() {
      drops.clear();
      stage?.canvas.remove();
      stage = null;
    }
  };
}

/* ====================================================================== */
/* Initial Gear Issue: find the called item on the supply counter           */
/* ====================================================================== */

export const GEAR_PAL = {
  o: '#5a6a32', O: '#3e4a22', h: '#7a8a4a', k: '#1a1a1a',
  c: '#556b2f', C: '#3d4f22', n: '#7a6e48', N: '#2a2f1c',
  g: '#9a9aa8', w: '#e8e8f0', s: '#3a3a40', l: '#f8f8f8', b: '#3a5ab0',
  p: '#2e3d1c', P: '#1e2a12', e: '#4a5a30',
  u: '#e0dcd0', U: '#b8b4a8', r: '#7a6a50',
  t: '#5a6a3a', T: '#3e4a26',
  j: '#3a3a50', i: '#8a8aa8',
  x: '#c83030', X: '#8a2020',
  m: '#3a6ab0', M: '#6a9ad8'
};

export const GEAR_SPRITES = {
  canteen: [
    '...kk...', '..kkkk..', '..oooo..', '.oooooo.', 'ohoooooO', 'ohoooooO',
    'ohoooooO', 'ohoooooO', 'ohoooooO', '.oooooO.', '..OOOO..'
  ],
  cover: [
    '..cCcncCcn...', '.cncCccnCcc..', 'cCccnccCcncc.', 'ccnCccnccCcc.', 'cccccccccccNN', '....NNNNNNNNN'
  ],
  shoes: [
    '.....gggg.....', '....gwlwgg....', '...gglwlggggg.', '.ggbbbgggggggg', 'gggggggggggggg', 'ssssssssssssss'
  ],
  shorts: [
    'eeeeeeeeeee', 'ppppppppppp', 'pppppPppppp', 'ppppP.Ppppp', 'pppp...pppp', 'pppP...Pppp', 'PPP.....PPP'
  ],
  laundry: [
    '...r.r...', '...uuu...', '..UuuuU..', '.uuuuuuu.', 'uuuuuuuuU', 'uuuuuuuuU',
    'uuuuuuuuU', 'uuuuuuuuU', 'uuuuuuuuU', '.uuuuuuU.', '.UUUUUUU.'
  ],
  skivvy: [
    '...tt..tt...', '.tttttttttt.', 'tttttttttttt', 'TTtttttttTTT', '..tttttttt..', '..tttttttt..', '..tttttttt..', '..TTTTTTTT..'
  ],
  sunglasses: ['kkkkkkkkkkk', 'kjjjkkkjjjk', 'kjijk.kjijk', '.kkk...kkk.'],
  ballcap: ['...xxwxx.....', '..xxxxxxxx...', '.xxxxxxxxxX..', 'xxxxxxxxxxxX.', 'XXXXXXXXXXXXX'],
  phone: ['kkkkkk', 'kmmmMk', 'kmmMmk', 'kmMmmk', 'kMmmmk', 'kmmmmk', 'kmmmmk', 'kkkwkk']
};

const GEAR_ISSUE = [
  { id: 'canteen', call: 'CANTEEN!' },
  { id: 'cover', call: 'COVER!' },
  { id: 'shoes', call: 'RUNNING SHOES!' },
  { id: 'shorts', call: 'PT SHORTS!' },
  { id: 'laundry', call: 'LAUNDRY BAG!' },
  { id: 'skivvy', call: 'SKIVVY SHIRT!' }
];
const GEAR_DECOYS = ['sunglasses', 'ballcap', 'phone'];
const GEAR_CALLS = 4;
const GEAR_SLOTS = [[20, 44], [46, 41], [72, 45], [98, 42], [122, 46], [32, 63], [58, 66], [86, 62], [112, 65]];
const GEAR_STANDBY_MS = 900;
/** Canvas px of forgiveness around each item so small sprites stay tappable on phones. */
const GEAR_HIT_PAD = 3;

function buildSupplyRoom() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#4a4a3a', W, 36);
  for (const y of [10, 24]) {
    px(g, 0, y, '#6a5a40', W, 2);
    for (let x = 4; x < W; x += 15) {
      const h = 5 + ((x * 7) % 4);
      px(g, x, y - h, '#8a6a40', 11, h);
      px(g, x, y - h, '#a8845a', 11, 1);
      px(g, x + 4, y - h + 2, '#e8dcc0', 3, 2);
    }
  }
  px(g, 0, 34, '#5a4028', W, 3);
  px(g, 0, 37, '#7a5a38', W, H - 37);
  g.fillStyle = '#6a4c30';
  for (let y = 40; y < H; y += 6) g.fillRect(0, y, W, 1);
  return canvas;
}

/**
 * Search-and-find: the clerk calls an item, click it on the counter among the other issue
 * and civilian decoys before the count runs out.
 * @param {HTMLElement} container
 * @param {object} character
 * @param {string} title
 * @returns {Promise<{ score: number, hits: number, total: number }>}
 */
export function runGearSearch(container, character, title) {
  return new Promise(resolve => {
    const ui = mountGame(container, { title, hint: 'Find and click the item the supply clerk calls. Civilian gear stays on the counter.' });
    const { stage, status } = mountStage(ui);
    const g = stage.ctx;
    const room = buildSupplyRoom();
    const sprites = Object.fromEntries(Object.entries(GEAR_SPRITES).map(([k, rows]) => [k, spriteFromRows(rows, GEAR_PAL)]));
    const scratch = createBuffer(16, 16);
    const windowMs = windowMsFor(character, ['intelligence'], 3400, 4400);

    const ids = [...GEAR_ISSUE.map(i => i.id), ...GEAR_DECOYS].sort(() => Math.random() - 0.5);
    const items = ids.map((id, i) => {
      const [sx, sy] = GEAR_SLOTS[i];
      const sp = sprites[id];
      return {
        id, sp,
        x: Math.round(sx - sp.width / 2 + (Math.random() - 0.5) * 4),
        y: Math.round(sy - sp.height / 2 + (Math.random() - 0.5) * 3),
        gone: false, flash: 0, flashColor: null
      };
    });
    const calls = [...GEAR_ISSUE].sort(() => Math.random() - 0.5).slice(0, GEAR_CALLS);

    let round = 0;
    let hits = 0;
    let phase = 'standby';
    let phaseT = 0;
    let hover = null;

    const pad = GEAR_HIT_PAD;
    const itemAt = (p) => [...items].reverse().find(it =>
      !it.gone && p.x >= it.x - pad && p.x <= it.x + it.sp.width + pad && p.y >= it.y - pad && p.y <= it.y + it.sp.height + pad);

    function settle(hit, item) {
      phase = 'result';
      phaseT = 0;
      if (hit) {
        hits++;
        item.flash = 500;
        item.flashColor = GOOD;
        item.gone = true;
      } else if (item) {
        item.flash = 500;
        item.flashColor = MISS;
      }
      flashResult(ui, hit ? 'hit' : 'miss', hit ? 'HIT' : item ? 'WRONG' : 'TOO SLOW');
    }

    function onDown(e) {
      e.preventDefault();
      const item = itemAt(canvasPoint(stage.canvas, e));
      if (phase === 'standby') { if (item) flashResult(ui, 'wait'); return; }
      if (phase !== 'live' || !item) return;
      settle(item.id === calls[round].id, item);
    }

    function onMove(e) {
      hover = itemAt(canvasPoint(stage.canvas, e)) ?? null;
      stage.canvas.style.cursor = hover ? 'pointer' : 'default';
    }

    stage.canvas.addEventListener('pointerdown', onDown);
    stage.canvas.addEventListener('pointermove', onMove);

    function drawClerk() {
      const x = 142;
      px(g, x - 9, 22, '#556b2f', 18, 12);
      px(g, x - 5, 9, '#7a5a40', 10, 11);
      px(g, x - 5, 8, '#1a1a1a', 10, 3);
      px(g, x - 3, 13, EYE);
      px(g, x + 1, 13, EYE);
      if (phase === 'live' && Math.floor(phaseT / 120) % 2 === 0) px(g, x - 2, 17, '#3a1018', 3, 2);
      else px(g, x - 2, 17, '#5a2a20', 3, 1);
    }

    function render() {
      g.drawImage(room, 0, 0);
      drawClerk();
      px(g, 0, 34, '#5a4028', W, 3);
      for (const it of items) {
        if (it.gone && it.flash <= 0) continue;
        if (it.flash > 0) drawOutline(g, it.sp, it.x, it.y, it.flashColor, scratch);
        else if (it === hover && phase === 'live') drawOutline(g, it.sp, it.x, it.y, '#f8f8f8', scratch);
        px(g, it.x + 1, it.y + it.sp.height, 'rgba(0, 0, 0, 0.25)', it.sp.width, 1);
        if (!it.gone) g.drawImage(it.sp, it.x, it.y);
      }
    }

    function updateStatus() {
      if (round >= calls.length) return;
      if (phase === 'standby') {
        status.textContent = 'STAND BY...';
        status.className = 'mg-prompt mg-prep-word';
      } else if (phase === 'live') {
        status.textContent = `${calls[round].call} · ${Math.max(0, Math.ceil((windowMs - phaseT) / 1000))}`;
        status.className = 'mg-prompt mg-exec-word mg-exec-word--live';
      }
      setProgress(ui, round + 1, calls.length);
      setMeter(ui, phase === 'live' ? 1 - phaseT / windowMs : 0);
    }

    function finish() {
      phase = 'done';
      status.textContent = `${hits} / ${calls.length} items drawn`;
      setTimeout(() => {
        loop.stop();
        stage.canvas.removeEventListener('pointerdown', onDown);
        stage.canvas.removeEventListener('pointermove', onMove);
        ui.dispose();
        resolve({ score: hits / calls.length, hits, total: calls.length });
      }, RESULT_HOLD_MS);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        phaseT += dt;
        for (const it of items) it.flash = Math.max(0, it.flash - dt);
        if (phase === 'standby' && phaseT >= GEAR_STANDBY_MS) { phase = 'live'; phaseT = 0; }
        else if (phase === 'live' && phaseT >= windowMs) settle(false, null);
        else if (phase === 'result' && phaseT >= RESULT_PAUSE_MS) {
          round++;
          if (round >= calls.length) finish();
          else { phase = 'standby'; phaseT = 0; }
        }
        updateStatus();
        render();
      }
    });

    updateStatus();
    render();
  });
}

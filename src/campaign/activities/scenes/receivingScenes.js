/**
 * Receiving mini-game scenes.
 * Yellow Footprints (runQTESequence): D.I. on the left yells each command; the recruit on the
 * right squares away one piece of bearing per hit. A miss brings the D.I. into the recruit's
 * face until the next hit.
 * Black Friday (runChoiceRounds): the Senior D.I. walks the squad bay and gets in the shaved
 * recruit's face for each question; right answers are sounded off, wrong ones bring the brim in.
 * Native 160×80 canvas, figures drawn procedurally so poses combine.
 */
import { createPixelStage, createBuffer, spriteFromRows, drawLine, px, recruitColors, shade } from '../lib/pixelArt.js';
import { getOutfitById } from '../../../character/appearance.js';

const W = 160;
const H = 80;
const ACCENT = '#ffd94a';
const GROUND = 52;
/** Feet line used by drawDrillInstructor. */
export const FOOT_Y = 72;
const DI_HOME = 38;
const BUS_X = 149;
const PRINTS_X = 108;
const DI_SPEED = 0.14;
const RECRUIT_SPEED = 0.06;

export const CAMO = { c: '#556b2f', C: '#3d4f22', n: '#7a6e48', N: '#2a2f1c' };
export const CAMO_TILE = ['cCcncc', 'ccnccC', 'nccCcc', 'cCccnc', 'ccncCc', 'Cccccn'];
const DI_SKIN = '#9a6a48';
const COVER = { felt: '#8a6a3e', shade: '#6b5030', band: '#3a2a18', brim: '#7a5c34' };
const BOOT = '#8a7050';
const SHOE = '#2b2b30';
const EYE = '#14141f';
const MOUTH = '#3a1018';
const PRINT_PAL = { y: '#f2c81e' };
/** Heels together, toes out at 45°: sole pad, arch gap, heel pad. */
const PRINT_PAIR = [
  'yy........yy',
  'yyy......yyy',
  '.yy......yy.',
  '....y..y....',
  '...yy..yy...'
];

const KINDS = [['FOOTPRINT', 'prints'], ['EYES', 'eyes'], ['ATTENTION', 'attention'], ['HANDS', 'hands'], ['CHIN', 'chin'], ['MOVE', 'still']];

function commandKind(step) {
  const label = String(step.label).toUpperCase();
  return KINDS.find(([word]) => label.includes(word))?.[1] ?? 'still';
}

const toCss = n => (typeof n === 'number' ? `#${n.toString(16).padStart(6, '0')}` : n);

/** 8-wide head blob with clipped corners. */
export function headShape(g, x, y, w, h, color) {
  px(g, x + 1, y, color, w - 2, 1);
  px(g, x, y + 1, color, w, h - 2);
  px(g, x + 1, y + h - 1, color, w - 2, 1);
}

/**
 * Drill instructor in campaign cover, front-facing at x = di.x, feet on FOOT_Y.
 * di: { x, tx (walks while |tx - x| > 0.5), yell, mouth: 0 shut | 1 talking | 2 bellowing, point }
 */
export function drawDrillInstructor(g, camo, t, di) {
  const limb = (x0, y0, x1, y1, color) => drawLine(g, x0, y0, x1, y1, color, 2);
  const cx = Math.round(di.x);
  const fy = FOOT_Y;
  const moving = Math.abs(di.tx - di.x) > 0.5;
  const stride = moving ? Math.floor(t / 120) % 2 : -1;
  const bob = di.yell && di.mouth === 2 && Math.floor(t / 90) % 2 ? -1 : 0;
  const lean = di.yell ? 1 : 0;
  const skinShade = shade(DI_SKIN, 0.75);

  px(g, cx - 9, fy, 'rgba(0, 0, 0, 0.35)', 18, 2);

  g.fillStyle = camo;
  g.fillRect(cx - 6, fy - 14 - (stride === 0 ? 1 : 0), 5, 10);
  g.fillRect(cx + 1, fy - 14 - (stride === 1 ? 1 : 0), 5, 10);
  px(g, cx - 7, fy - 4 - (stride === 0 ? 1 : 0), BOOT, 6, 4);
  px(g, cx + 1, fy - 4 - (stride === 1 ? 1 : 0), BOOT, 6, 4);

  const top = fy - 26 + bob;
  g.fillStyle = camo;
  g.fillRect(cx - 6, top, 12, 12);
  px(g, cx + 5, top, 'rgba(0, 0, 0, 0.25)', 1, 12);
  px(g, cx - 2, top, DI_SKIN, 4, 1);
  px(g, cx - 1, top + 1, DI_SKIN, 2, 1);
  px(g, cx - 6, fy - 14 + bob, '#3e3a2a', 12, 1);
  px(g, cx - 1, fy - 14 + bob, '#b8a070', 2, 1);

  // Sleeves rolled: camo upper arm, light cuff, bare forearm. Left fist on the hip.
  limb(cx - 7, top + 2, cx - 10, top + 6, CAMO.c);
  px(g, cx - 11, top + 7, '#a8a080', 2, 1);
  limb(cx - 10, top + 8, cx - 7, top + 11, DI_SKIN);
  if (di.point) {
    limb(cx + 6, top + 2, cx + 11, top + 3, CAMO.c);
    px(g, cx + 12, top + 2, '#a8a080', 1, 2);
    limb(cx + 13, top + 3, cx + 17, top + 3, DI_SKIN);
    px(g, cx + 19, top + 3, DI_SKIN, 2, 1);
  } else {
    limb(cx + 6, top + 2, cx + 9, top + 6, CAMO.c);
    px(g, cx + 9, top + 7, '#a8a080', 2, 1);
    limb(cx + 9, top + 8, cx + 6, top + 11, DI_SKIN);
  }

  const hx = cx - 4 + lean;
  const hy = top - 10;
  px(g, cx - 1 + lean, top - 1, skinShade, 3, 1);
  headShape(g, hx, hy, 8, 9, DI_SKIN);
  px(g, hx + 7, hy + 2, skinShade, 1, 6);
  px(g, hx - 1, hy + 4, DI_SKIN, 1, 2);
  px(g, hx + 8, hy + 4, skinShade, 1, 2);

  // Eyes in the brim's shadow, brows down
  px(g, hx + 1, hy + 2, shade(DI_SKIN, 0.55), 6, 1);
  px(g, hx + 2, hy + 3, EYE);
  px(g, hx + 5, hy + 3, EYE);
  px(g, hx + 1, hy + 2, '#2a1a10');
  px(g, hx + 6, hy + 2, '#2a1a10');

  if (di.mouth === 2) {
    px(g, hx + 2, hy + 5, MOUTH, 4, 3);
    px(g, hx + 2, hy + 5, '#f0f0f0', 4, 1);
  } else if (di.mouth === 1) {
    px(g, hx + 3, hy + 5, MOUTH, 3, 2);
  } else {
    px(g, hx + 3, hy + 6, '#5a2028', 3, 1);
  }

  // Campaign cover: wide flat brim, Montana peak
  px(g, hx - 3, hy + 1, COVER.brim, 14, 1);
  px(g, hx - 2, hy + 2, 'rgba(0, 0, 0, 0.25)', 12, 1);
  px(g, hx, hy, COVER.band, 8, 1);
  px(g, hx, hy - 1, COVER.felt, 8, 1);
  px(g, hx + 1, hy - 2, COVER.felt, 6, 1);
  px(g, hx + 2, hy - 3, COVER.felt, 4, 1);
  px(g, hx + 1, hy - 2, COVER.shade);
  px(g, hx + 6, hy - 2, COVER.shade);
  px(g, hx + 3, hy - 3, COVER.shade, 2, 1);

  if (di.yell) {
    const mx = hx + 7;
    const my = hy + 6;
    const phase = (t % 300) / 300;
    const reach = di.mouth === 2 ? 4 : 3;
    for (const dy of [-0.6, 0, 0.6]) {
      const d0 = 2 + phase * 6;
      const x0 = mx + d0;
      const y0 = my + dy * d0;
      drawLine(g, x0, y0, x0 + reach, y0 + dy * reach, phase < 0.6 ? '#ffffff' : '#9aa0b8');
    }
    if (di.mouth === 2 && Math.floor(t / 160) % 2 === 0) {
      px(g, hx + 11, hy - 7, ACCENT, 1, 3);
      px(g, hx + 11, hy - 3, ACCENT);
      px(g, hx + 13, hy - 7, ACCENT, 1, 3);
      px(g, hx + 13, hy - 3, ACCENT);
    }
  }
}

function approach(cur, target, speed, dt) {
  const d = target - cur;
  return Math.abs(d) <= speed * dt ? target : cur + Math.sign(d) * speed * dt;
}

function drawArchWindow(g, x, lit) {
  const frame = '#e8e0c8';
  px(g, x, 21, frame, 10, 16);
  px(g, x + 1, 23, lit ? '#d8b860' : '#26304a', 8, 13);
  px(g, x, 21, '#cdb98f', 2, 1);
  px(g, x + 8, 21, '#cdb98f', 2, 1);
  px(g, x, 22, '#cdb98f', 1, 1);
  px(g, x + 9, 22, '#cdb98f', 1, 1);
  px(g, x + 4, 23, frame, 1, 13);
  px(g, x + 1, 29, frame, 8, 1);
  px(g, x - 1, 37, '#a8936a', 12, 1);
}

/** Receiving building at night, bus at the curb, rows of yellow footprints. */
function buildBackdrop() {
  const { canvas, ctx: g } = createBuffer(W, H);

  px(g, 0, 0, '#121830', W, 12);
  for (const [x, y] of [[12, 3], [37, 7], [58, 2], [91, 5], [118, 3], [133, 7]]) px(g, x, y, '#c8d0f0');

  px(g, 0, 12, '#cdb98f', W, GROUND - 12);
  px(g, 0, GROUND - 3, '#a8936a', W, 3);
  px(g, 0, 9, '#7a3424', W, 4);
  g.fillStyle = '#5a2418';
  for (let x = 0; x < W; x += 3) g.fillRect(x, 12, 2, 1);
  px(g, 0, 13, '#9a8664', W, 1);

  drawArchWindow(g, 6, false);
  drawArchWindow(g, 24, true);
  drawArchWindow(g, 98, false);
  drawArchWindow(g, 116, true);

  // The hatch: double doors under a lamp
  px(g, 54, 24, '#e8e0c8', 22, GROUND - 24);
  px(g, 56, 26, '#4a3020', 8, GROUND - 26);
  px(g, 66, 26, '#4a3020', 8, GROUND - 26);
  px(g, 64, 26, '#2a1a10', 2, GROUND - 26);
  px(g, 58, 29, '#26304a', 4, 6);
  px(g, 68, 29, '#26304a', 4, 6);
  px(g, 62, 40, ACCENT);
  px(g, 67, 40, ACCENT);
  px(g, 56, 15, '#3a2a18', 18, 5);
  px(g, 57, 16, '#c8a030', 16, 3);
  px(g, 64, 20, '#3a3a3a', 2, 2);
  px(g, 63, 22, '#ffe9a0', 4, 1);
  g.fillStyle = 'rgba(255, 233, 160, 0.10)';
  for (let y = 23; y < GROUND; y++) {
    const w = 3 + Math.round((y - 23) * 0.45);
    g.fillRect(65 - w, y, w * 2, 1);
  }

  // Deck
  px(g, 0, GROUND, '#383844', W, H - GROUND);
  px(g, 0, GROUND, '#5a5a66', W, 1);
  g.fillStyle = '#42424e';
  for (let i = 0; i < 160; i++) g.fillRect((i * 37) % W, GROUND + 2 + ((i * 53) % (H - GROUND - 2)), 1, 1);
  g.fillStyle = 'rgba(255, 233, 160, 0.07)';
  for (let y = GROUND + 1; y < GROUND + 10; y++) {
    const w = 26 - (y - GROUND) * 2;
    g.fillRect(65 - w, y, w * 2, 1);
  }

  const prints = spriteFromRows(PRINT_PAIR, PRINT_PAL);
  const pair = (x, y) => g.drawImage(prints, x - 6, y);
  for (const x of [100, 116, 132]) pair(x, 59);
  for (const x of [92, PRINTS_X, 124]) pair(x, FOOT_Y - 4);

  // Bus at the curb, door open
  px(g, 139, 23, '#c8c8be', 21, 1);
  px(g, 139, 24, '#dcdcd2', 21, 39);
  px(g, 139, 44, '#2a4a8a', 21, 2);
  px(g, 143, 28, '#8a8a80', 1, 35);
  px(g, 144, 28, '#1a1a22', 8, 35);
  px(g, 152, 28, '#8a8a80', 1, 35);
  px(g, 144, 59, '#4a4a52', 8, 2);
  px(g, 154, 28, '#26304a', 6, 12);
  px(g, 139, 28, '#26304a', 3, 12);
  px(g, 139, 63, '#26262e', 21, 2);
  px(g, 154, 59, '#1a1a1a', 6, 6);
  px(g, 156, 61, '#8a8a8a', 2, 2);
  return canvas;
}

/** @returns {import('../lib/minigameKit.js').MinigameScene} */
export function createFootprintsScene() {
  let stage = null;
  let g = null;
  let backdrop = null;
  let camo = null;
  let rc = null;
  let t = 0;
  let kind = 'prints';

  const di = { x: DI_HOME, tx: DI_HOME, yell: false, mouth: 0, point: false };
  const r = {
    x: BUS_X, tx: BUS_X,
    eyes: false, attention: false, hands: false, chin: false,
    fly: false, flinch: 0, swat: 0, snap: 0
  };

  function drawDI() {
    drawDrillInstructor(g, camo, t, di);
  }

  function drawRecruit() {
    const jitter = r.flinch > 0 ? (Math.floor(t / 40) % 2 ? 1 : -1) : 0;
    const cx = Math.round(r.x) + jitter;
    const fy = FOOT_Y;
    const moving = Math.abs(r.tx - r.x) > 0.5;
    const stride = moving ? Math.floor(t / 110) % 2 : -1;
    const slouch = r.attention ? 0 : 1;

    px(g, cx - 7, fy, 'rgba(0, 0, 0, 0.35)', 14, 2);

    if (r.attention) {
      px(g, cx - 4, fy - 12, rc.bottom, 4, 10);
      px(g, cx, fy - 12, rc.bottom, 4, 10);
      px(g, cx, fy - 12, rc.bottomShade, 1, 10);
      px(g, cx - 6, fy - 2, SHOE, 4, 1);
      px(g, cx - 5, fy - 1, SHOE, 4, 1);
      px(g, cx + 2, fy - 2, SHOE, 4, 1);
      px(g, cx + 1, fy - 1, SHOE, 4, 1);
    } else {
      const ll = stride === 0 ? 1 : 0;
      const rl = stride === 1 ? 1 : 0;
      px(g, cx - 5, fy - 12 - ll, rc.bottom, 4, 10);
      px(g, cx + 1, fy - 12 - rl, rc.bottom, 4, 10);
      px(g, cx + 4, fy - 12 - rl, rc.bottomShade, 1, 10);
      px(g, cx - 6, fy - 2 - ll, SHOE, 5, 2);
      px(g, cx + 1, fy - 2 - rl, SHOE, 5, 2);
    }

    const top = fy - 23 + slouch;
    px(g, cx - 5, top, rc.top, 10, 11 - slouch);
    px(g, cx + 4, top, rc.topShade, 1, 11 - slouch);
    px(g, cx - 5, fy - 13, rc.topShade, 10, 1);

    // Left arm: straight down the seam when squared away, hanging loose otherwise
    px(g, cx - 7, top + 1, rc.top, 2, 4);
    if (r.hands) {
      px(g, cx - 7, top + 5, rc.skin, 2, 5);
      px(g, cx - 7, top + 10, rc.skinShade, 2, 2);
    } else {
      px(g, cx - 8, top + 5, rc.skin, 2, 5);
      px(g, cx - 8, top + 10, rc.skin, 2, 2);
    }

    // Right arm: swatting the fly, at the seam, or hand jammed in a pocket
    if (r.swat > 0) {
      px(g, cx + 5, top - 2, rc.top, 2, 4);
      px(g, cx + 6, top - 8, rc.skin, 2, 6);
      px(g, cx + 6, top - 10, rc.skin, 2, 2);
    } else {
      px(g, cx + 5, top + 1, rc.top, 2, 4);
      if (r.hands) {
        px(g, cx + 5, top + 5, rc.skin, 2, 5);
        px(g, cx + 5, top + 10, rc.skinShade, 2, 2);
      } else {
        px(g, cx + 5, top + 5, rc.skin, 2, 4);
        px(g, cx + 4, top + 9, rc.skinShade, 1, 1);
        px(g, cx + 2, fy - 12, rc.bottomShade, 2, 2);
      }
    }

    const hx = cx - 4 + slouch;
    const hy = top - 10 - (r.chin ? 1 : 0);
    px(g, cx - 1, top - (r.chin ? 2 : 1), rc.skinShade, 2, r.chin ? 2 : 1);
    headShape(g, hx, hy, 8, 9, rc.skin);
    px(g, hx + 7, hy + 2, rc.skinShade, 1, 6);

    // Civilian hair, not yet shaved
    px(g, hx + 2, hy - 1, rc.hair, 3, 1);
    px(g, hx, hy, rc.hair, 8, 2);
    px(g, hx + 6, hy, rc.hairShade, 2, 2);
    px(g, hx, hy + 2, rc.hair, 1, 3);
    px(g, hx + 7, hy + 2, rc.hairShade, 1, 2);
    px(g, hx + 1, hy + 2, rc.hair, 3, 1);

    const wander = r.eyes ? 0 : [-1, 0, 1, 0][Math.floor(t / 600) % 4];
    const ey = hy + (r.chin ? 3 : 4);
    px(g, hx + 2 + wander, ey, EYE);
    px(g, hx + 5 + wander, ey, EYE);
    if (r.flinch > 0) px(g, hx + 3, hy + 6, MOUTH, 2, 2);
    else px(g, hx + 3, hy + 6, rc.skinShade, 2, 1);

    if (di.x > r.x - 22 && Math.floor(t / 300) % 2 === 0) px(g, hx - 1, hy + 3, '#9ad0ff', 1, 2);

    if (r.snap > 0) {
      for (const [dx, dy] of [[-10, 2], [-11, 8], [9, 2], [10, 8]]) px(g, cx + dx, top + dy, ACCENT, 2, 1);
    }

    if (r.fly) {
      const fx = hx + 4 + Math.sin(t * 0.013) * 7;
      const fly = hy + 3 + Math.sin(t * 0.021) * 4;
      px(g, fx, fly, EYE);
      if (Math.floor(t / 50) % 2) px(g, fx - 1, fly - 1, '#c8d0e0');
    }
  }

  function apply(hit) {
    switch (kind) {
      case 'prints':
        r.tx = hit ? PRINTS_X : PRINTS_X + 5;
        break;
      case 'eyes':
        r.eyes = hit;
        break;
      case 'attention':
        r.attention = hit;
        break;
      case 'hands':
        r.hands = hit;
        break;
      case 'chin':
        r.chin = hit;
        break;
      default:
        if (!hit) {
          r.swat = 700;
          r.fly = false;
        }
    }
  }

  function render() {
    g.drawImage(backdrop, 0, 0);
    drawRecruit();
    drawDI();
  }

  return {
    holdMs: 1200,

    mount(el, character) {
      const outfit = getOutfitById(character?.appearance?.civilianOutfitId);
      const top = toCss(outfit.topColor);
      const bottom = toCss(outfit.bottomColor);
      rc = {
        ...recruitColors(character),
        top,
        topShade: shade(top, 0.75),
        bottom,
        bottomShade: shade(bottom, 0.7)
      };
      stage = createPixelStage(el, W, H);
      g = stage.ctx;
      backdrop = buildBackdrop();
      camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
      render();
    },

    onPrep(step) {
      kind = commandKind(step);
      di.yell = true;
      di.mouth = 1;
      di.point = false;
      r.fly = kind === 'still';
    },

    onExecute() {
      di.mouth = 2;
      di.point = true;
    },

    onHit() {
      di.tx = DI_HOME;
      di.yell = false;
      di.mouth = 0;
      di.point = false;
      r.snap = 350;
      apply(true);
    },

    onMiss() {
      di.yell = true;
      di.mouth = 2;
      di.point = false;
      r.flinch = 450;
      apply(false);
      di.tx = r.tx - 17;
    },

    onTick(dt) {
      if (!stage) return;
      dt = Math.min(dt, 50);
      t += dt;
      di.x = approach(di.x, di.tx, DI_SPEED, dt);
      r.x = approach(r.x, r.tx, RECRUIT_SPEED, dt);
      r.flinch = Math.max(0, r.flinch - dt);
      r.swat = Math.max(0, r.swat - dt);
      r.snap = Math.max(0, r.snap - dt);
      render();
    },

    dispose() {
      stage?.canvas.remove();
      stage = null;
    }
  };
}

/* ---------- Black Friday: squad bay ---------- */

const BF_RECRUIT_X = 104;
const BF_DI_HOME = 30;
const BF_IN_FACE = BF_RECRUIT_X - 17;
const BF_BRIM_IN = BF_RECRUIT_X - 12;
const BF_BACK_OFF = BF_RECRUIT_X - 26;
const BF_YELL_MS = 1100;
const BF_LINE = [
  { x: 128, skin: '#c68e5e' },
  { x: 152, skin: '#7a4e30' }
];
const RACK_XS = [4, 46, 88, 130];
const QUESTION_MARK = ['yy.', '..y', '.y.', '...', '.y.'];

function drawRack(g, x) {
  const post = '#6a7068';
  const postShade = '#4a5048';
  for (const [y, h] of [[20, 4], [36, 4]]) {
    px(g, x + 2, y + 1, '#e8e8e0', 22, h - 1);
    px(g, x + 2, y + 1, '#4f5a32', 22, h - 2);
    px(g, x + 2, y, '#f2f2ea', 22, 1);
    px(g, x + 2, y - 2, '#f2f2ea', 6, 2);
    px(g, x + 2, y + h, postShade, 22, 1);
  }
  px(g, x, 16, post, 2, 40);
  px(g, x + 24, 16, post, 2, 40);
  px(g, x + 1, 16, postShade, 1, 40);
  px(g, x + 25, 16, postShade, 1, 40);
  // Footlocker
  px(g, x + 5, 50, '#2f3a26', 16, 6);
  px(g, x + 5, 50, '#45523a', 16, 1);
  px(g, x + 12, 52, '#a8a080', 2, 2);
}

export function buildSquadBay() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#8a8470', W, 6);
  for (const x of [18, 70, 122]) {
    px(g, x, 5, '#f4f4e8', 20, 2);
    g.fillStyle = 'rgba(255, 255, 230, 0.06)';
    for (let y = 7; y < 20; y++) g.fillRect(x - (y - 7), y, 20 + 2 * (y - 7), 1);
  }
  px(g, 0, 6, '#c9c2a8', W, 50);
  px(g, 0, 40, '#b4ad94', W, 16);
  px(g, 0, 40, '#a49d84', W, 1);
  for (const x of RACK_XS) drawRack(g, x);

  // Polished deck, tape line where recruits toe the line
  px(g, 0, 56, '#5c6658', W, H - 56);
  px(g, 0, 56, '#7a8476', W, 1);
  g.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let y = 58; y < H; y += 3) g.fillRect(0, y, W, 1);
  px(g, 84, FOOT_Y + 1, '#d8d8c8', W - 84, 1);
  return canvas;
}

/**
 * Shaved recruit in cammies, front-facing. At attention by default; `p.stride` 0/1 lifts
 * the left/right leg and swings the opposite arm (mid-step), so a frozen stride reads as
 * "stopped dead on ZERO".
 */
export function drawCammieRecruit(g, camo, t, p) {
  const jitter = p.flinch > 0 ? (Math.floor(t / 40) % 2 ? 1 : -1) : 0;
  const cx = Math.round(p.x) + jitter;
  const fy = FOOT_Y;
  const skinShade = shade(p.skin, 0.78);
  const ll = p.stride === 0 ? 2 : 0;
  const rl = p.stride === 1 ? 2 : 0;

  px(g, cx - 7, fy, 'rgba(0, 0, 0, 0.35)', 14, 2);

  g.fillStyle = camo;
  g.fillRect(cx - 4, fy - 12 - ll, 4, 10);
  g.fillRect(cx, fy - 12 - rl, 4, 10);
  px(g, cx, fy - 12, 'rgba(0, 0, 0, 0.25)', 1, 10 - rl);
  px(g, cx - 6, fy - 2 - ll, BOOT, 5, 2);
  px(g, cx + 1, fy - 2 - rl, BOOT, 5, 2);

  const top = fy - 23;
  g.fillStyle = camo;
  g.fillRect(cx - 5, top, 10, 12);
  px(g, cx + 4, top, 'rgba(0, 0, 0, 0.25)', 1, 12);
  px(g, cx - 2, top, p.skin, 4, 1);
  px(g, cx - 1, top + 1, p.skin, 2, 1);

  // Arms locked at the seams, fists curled; mid-step they swing opposite the lifted leg
  const la = p.stride === 1 ? -2 : 0;
  const ra = p.stride === 0 ? -2 : 0;
  g.fillStyle = camo;
  g.fillRect(cx - 7, top + 1, 2, 9 + la);
  g.fillRect(cx + 5, top + 1, 2, 9 + ra);
  px(g, cx - 7, top + 10 + la, skinShade, 2, 2);
  px(g, cx + 5, top + 10 + ra, skinShade, 2, 2);

  const hx = cx - 4;
  const hy = top - 10;
  px(g, cx - 1, top - 1, skinShade, 2, 1);
  headShape(g, hx, hy, 8, 9, p.skin);
  px(g, hx + 7, hy + 2, skinShade, 1, 6);
  px(g, hx - 1, hy + 4, p.skin, 1, 2);
  px(g, hx + 8, hy + 4, skinShade, 1, 2);
  // Fresh shave: stubble shadow on the scalp
  px(g, hx + 1, hy, shade(p.skin, 0.8), 6, 1);
  px(g, hx, hy + 1, shade(p.skin, 0.88), 8, 1);

  const dart = p.dart > 0 ? [-1, 1][Math.floor(t / 120) % 2] : 0;
  px(g, hx + 2 + dart, hy + 4, EYE);
  px(g, hx + 5 + dart, hy + 4, EYE);

  if (p.sound > 0) {
    px(g, hx + 2, hy + 6, MOUTH, 4, 2);
    px(g, hx + 2, hy + 6, '#f0f0f0', 4, 1);
    const phase = (t % 240) / 240;
    for (const dy of [-1, -0.4, 0.2]) {
      const d0 = 2 + phase * 5;
      drawLine(g, hx + 8 + d0, hy + 6 + dy * d0, hx + 11 + d0, hy + 6 + dy * (d0 + 3), ACCENT);
    }
  } else if (p.flinch > 0) {
    px(g, hx + 3, hy + 6, MOUTH, 2, 2);
  } else {
    px(g, hx + 3, hy + 6, skinShade, 2, 1);
  }

  if (p.sweat) {
    const drip = Math.floor(t / 140) % 4;
    px(g, hx + 9, hy + 2 + drip, '#9ad0ff', 1, 2);
  }

  if (p.snap > 0) {
    for (const [dx, dy] of [[-10, 2], [-11, 8], [9, 2], [10, 8]]) px(g, cx + dx, top + dy, ACCENT, 2, 1);
  }
}

/** @returns {import('../lib/minigameKit.js').MinigameScene} */
export function createBlackFridayScene() {
  let stage = null;
  let g = null;
  let backdrop = null;
  let camo = null;
  let t = 0;
  let yellLeft = 0;
  let ask = false;

  const di = { x: BF_DI_HOME, tx: BF_DI_HOME, yell: false, mouth: 0, point: false };
  const r = { x: BF_RECRUIT_X, skin: '#c68e5e', sound: 0, flinch: 0, snap: 0, dart: 0, sweat: false };
  const line = BF_LINE.map(p => ({ ...p, sound: 0, flinch: 0, snap: 0, dart: 0, sweat: false }));

  function bellow(ms) {
    di.yell = true;
    di.mouth = 2;
    yellLeft = ms;
  }

  function drawQuestionMark() {
    if (!ask || Math.floor(t / 400) % 2) return;
    const x = Math.round(di.x) + 7;
    const y = FOOT_Y - 44;
    QUESTION_MARK.forEach((row, dy) => {
      [...row].forEach((c, dx) => { if (c === 'y') px(g, x + dx, y + dy, ACCENT); });
    });
  }

  function render() {
    g.drawImage(backdrop, 0, 0);
    for (const p of line) drawCammieRecruit(g, camo, t, p);
    drawCammieRecruit(g, camo, t, r);
    drawDrillInstructor(g, camo, t, di);
    drawQuestionMark();
  }

  return {
    holdMs: 900,

    mount(el, character) {
      const colors = recruitColors(character);
      r.skin = colors.skin;
      stage = createPixelStage(el, W, H);
      g = stage.ctx;
      backdrop = buildSquadBay();
      camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
      render();
    },

    onPrep() {
      ask = false;
      di.tx = BF_IN_FACE;
      di.point = true;
      r.sweat = false;
      bellow(BF_YELL_MS);
    },

    onHit() {
      ask = false;
      yellLeft = 0;
      di.yell = false;
      di.mouth = 0;
      di.point = false;
      di.tx = BF_BACK_OFF;
      r.sound = 900;
      r.snap = 350;
      r.sweat = false;
    },

    onMiss() {
      ask = false;
      di.point = false;
      di.tx = BF_BRIM_IN;
      r.flinch = 500;
      r.dart = 600;
      r.sweat = true;
      bellow(BF_YELL_MS + 300);
    },

    onTick(dt) {
      if (!stage) return;
      dt = Math.min(dt, 50);
      t += dt;
      di.x = approach(di.x, di.tx, DI_SPEED, dt);
      if (Math.abs(di.tx - di.x) < 0.5) di.point = false;
      if (yellLeft > 0) {
        yellLeft -= dt;
        if (yellLeft <= 0) {
          di.yell = false;
          di.mouth = 0;
          ask = di.tx === BF_IN_FACE;
        }
      }
      for (const key of ['sound', 'flinch', 'snap', 'dart']) r[key] = Math.max(0, r[key] - dt);
      render();
    },

    dispose() {
      stage?.canvas.remove();
      stage = null;
    }
  };
}

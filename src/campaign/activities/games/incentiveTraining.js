/**
 * Incentive Training on the quarterdeck (Remedial PT in the field): the way back after an UNSAT.
 * Five exercises. Each one shows two big keys; alternate them, following the lit key, to work
 * through the reps. The pace bar drains the whole time and every good press fills it back up.
 * Finish the reps to clear the set; an empty bar drops it. Clear 3 of 5 to earn the retry.
 * The first set waits for your first press; later sets open with a short get-ready beat.
 * Strength and endurance slow the drain.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import {
  mountGame, flashResult, createLoop, avgStatT, keyCap, keyButtonHtml,
  declarePadKeys, setPadHighlight, touchCopy
} from '../lib/minigameKit.js';
import { isTouchPrimary } from '../lib/touchPad.js';
import {
  createPixelStage, createBuffer, spriteFromRows, drawOutline, drawLine, px,
  recruitColors, shade, createParticles, clamp, lerp, easeInOut
} from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { drawDrillInstructor, headShape, CAMO, CAMO_TILE } from '../scenes/receivingScenes.js';
import { isFieldCampaign, getCampaignClimate } from '../../../campaigns/campaignRegistry.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GOOD = '#6dff8a';
const BAD = '#ff6b6b';
const OUTLINE = '#1a1620';

const FLOOR = 73;
const DI_HOME = 24;
const DI_CLOSE = 44;
const FRONT_X = 104;

const START_PACE = 55;
const GAIN = 6.5;
const LOW_PACE = 28;
const PREP_MS = 1800;
/** Stray presses carried over from the last set are ignored this long into the get-ready beat. */
const PREP_GRACE_MS = 700;
const RESULT_MS = 1100;
const OUTRO_MS = 1900;
const MOVE_MS = 120;
const PASS_SETS = 3;

/**
 * keys[0] is always pressed first. `order` is how the two keys sit on screen.
 * `swing` exercises trade one side for the other; the rest go out and come back.
 */
const EXERCISES = [
  { id: 'pushup', label: 'PUSH-UPS', call: 'PUSH UPS!', keys: ['KeyK', 'KeyI'], roles: ['DOWN', 'UP'], order: [1, 0], reps: 8 },
  { id: 'climber', label: 'MOUNTAIN CLIMBERS', call: 'MOUNTAIN CLIMBERS!', keys: ['KeyA', 'KeyD'], roles: ['LEFT KNEE', 'RIGHT KNEE'], order: [0, 1], reps: 10, swing: true },
  { id: 'hops', label: 'SIDE STRADDLE HOPS', call: 'SIDE STRADDLE HOPS!', keys: ['KeyI', 'KeyK'], roles: ['ARMS UP', 'ARMS DOWN'], order: [0, 1], reps: 8 },
  { id: 'flutter', label: 'FLUTTER KICKS', call: 'FLUTTER KICKS!', keys: ['KeyA', 'KeyD'], roles: ['LEFT LEG', 'RIGHT LEG'], order: [0, 1], reps: 10, swing: true },
  { id: 'crunch', label: 'CRUNCHES', call: 'CRUNCHES!', keys: ['KeyW', 'KeyS'], roles: ['UP', 'DOWN'], order: [0, 1], reps: 8 }
];
const ALL_KEYS = [...new Set(EXERCISES.flatMap(e => e.keys))];
const ARROWS = { KeyI: '▲', KeyW: '▲', KeyK: '▼', KeyS: '▼' };

const HURRY = ['FASTER!', 'PICK IT UP!', 'MOVE IT!', 'IS THAT ALL?'];
const CHEER = ['NEXT!', 'KEEP GOING!', 'NOT BAD.', 'SWITCH!'];
const SCOLD = ['PATHETIC!', 'TOO SLOW!', 'YOU QUIT ON ME!'];
const pick = list => list[Math.floor(Math.random() * list.length)];

/* ---------------------------------------------------------------- drawing helpers */

const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const add = (a, dx, dy) => [a[0] + dx, a[1] + dy];

/** Thick limb with rounded ends. */
function limb(g, a, b, w, color) {
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
  const size = Math.round(w);
  const half = Math.floor(size / 2);
  g.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(lerp(a[0], b[0], i / steps)) - half;
    const y = Math.round(lerp(a[1], b[1], i / steps)) - half;
    if (size >= 5) {
      g.fillRect(x + 1, y, size - 2, size);
      g.fillRect(x, y + 1, size, size - 2);
    } else g.fillRect(x, y, size, size);
  }
}

/** Elbow or knee between two joints. `side` ±1 picks which way it bends. */
function bend(a, b, l1, l2, side) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = clamp(Math.hypot(dx, dy), 0.01, l1 + l2 - 0.01);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return [a[0] + ux * along - uy * out, a[1] + uy * along + ux * out];
}

function blend(a, b, t) {
  const out = {};
  for (const k of Object.keys(a)) out[k] = typeof a[k] === 'string' ? (t < 0.5 ? a[k] : b[k]) : mix(a[k], b[k], t);
  return out;
}

function makeLook(character, field, cold) {
  const c = recruitColors(character);
  const female = character?.appearance?.gender === 'female';
  const shirt = cold ? '#5c6440' : field ? '#8a7a58' : '#5f7a34';
  const pants = field ? '#4d5a33' : '#2f4424';
  return {
    ...c,
    female,
    shaved: !field && !female,
    shirt,
    shirtLight: shade(shirt, 1.18),
    shirtDark: shade(shirt, 0.72),
    pants,
    pantsDark: shade(pants, 0.72),
    longPants: field,
    longSleeves: cold,
    shoe: field ? '#8a7050' : '#e8e8e0',
    shoeDark: field ? '#5e4c36' : '#a8a8a4',
    sock: field ? '#8a7050' : '#f4f4ee'
  };
}

/* ---------------------------------------------------------------- side-view poses */

/** Joints for a side view. N is the near side, F the far side. `view` picks the head. */
function pushupPose(k, sag = 0) {
  const ankle = [129, 68];
  const sh = [84, lerp(54, 65, k)];
  const hip = add(mix(sh, ankle, 0.42), 0, sag);
  const hand = [84, 72];
  const elbow = bend(sh, hand, 9, 9, -1);
  const knee = mix(hip, ankle, 0.5);
  return {
    view: 'prone',
    head: add(sh, -9, lerp(-2, 0, k)),
    sh, hip,
    kneeN: knee, footN: ankle, toeN: [127, 72],
    kneeF: add(knee, 2, -1), footF: add(ankle, 3, -1), toeF: [130, 71],
    elbowN: elbow, handN: hand,
    elbowF: add(elbow, -3, -1), handF: add(hand, -4, -1)
  };
}

function climberPose(s, sag = 0) {
  const sh = [82, 53];
  const hip = [104, 54 + sag];
  const leg = (k, dx) => {
    const e = easeInOut(clamp(k, 0, 1));
    const air = Math.sin(e * Math.PI) * 3;
    return {
      knee: add(mix([116, 61], [93, 64], e), dx, 0),
      foot: add(mix([128, 68], [104, 68], e), dx, -air),
      toe: add(mix([126, 72], [100, 70], e), dx, -air)
    };
  };
  const n = leg((s + 1) / 2, 0);
  const f = leg((1 - s) / 2, 3);
  return {
    view: 'prone', head: [73, 51], sh, hip,
    kneeN: n.knee, footN: n.foot, toeN: n.toe,
    kneeF: f.knee, footF: f.foot, toeF: f.toe,
    elbowN: [82, 63], handN: [82, 72],
    elbowF: [79, 62], handF: [78, 71]
  };
}

function flutterPose(s, drop = 0) {
  const hip = [103, 69];
  const leg = (k) => {
    const lift = lerp(0.1, 0.6, clamp(k, 0, 1)) * (1 - drop);
    const foot = [hip[0] + Math.cos(lift) * 27, hip[1] - Math.sin(lift) * 27];
    return { knee: mix(hip, foot, 0.5), foot, toe: add(foot, -Math.sin(lift) * 4, -Math.cos(lift) * 4) };
  };
  const n = leg((s + 1) / 2);
  const f = leg((1 - s) / 2);
  return {
    view: 'back',
    head: [78, lerp(65, 67, drop)],
    sh: [87, lerp(68, 69, drop)], hip,
    kneeN: n.knee, footN: n.foot, toeN: n.toe,
    kneeF: f.knee, footF: f.foot, toeF: f.toe,
    elbowN: [95, 71], handN: [103, 71],
    elbowF: [96, 70], handF: [104, 70]
  };
}

function crunchPose(k) {
  const hip = [104, 69];
  const a = lerp(0.05, 1.1, k);
  const dir = [-Math.cos(a), -Math.sin(a)];
  const front = [-dir[1], dir[0]]; // perpendicular, toward the chest
  const at = (o, along, out) => add(o, dir[0] * along + front[0] * out, dir[1] * along + front[1] * out);
  const sh = at(hip, 17, 0);
  const elbow = at(sh, -8, 3);
  const hand = at(sh, -15, 4);
  return {
    view: k > 0.5 ? 'sit' : 'back',
    head: at(sh, 9, 2.5), sh, hip,
    kneeN: [116, 58], footN: [124, 70], toeN: [128, 72],
    kneeF: [118, 58], footF: [126, 70], toeF: [130, 72],
    elbowN: elbow, handN: hand,
    elbowF: elbow, handF: hand
  };
}

function flatPose(onBack) {
  if (onBack) return flutterPose(0, 1);
  return {
    ...pushupPose(1),
    head: [76, 68], sh: [85, 69], hip: [104, 69],
    kneeN: [116, 70], footN: [128, 70], toeN: [132, 72],
    kneeF: [117, 69], footF: [129, 69], toeF: [133, 71],
    elbowN: [92, 68], handN: [86, 72],
    elbowF: [90, 67], handF: [82, 71]
  };
}

/** Side heads: h hair, s skin, d shade, e eye, m mouth. */
const HEADS = {
  prone: [
    '...hhhhh..',
    '.hhhhhhhh.',
    '.hsssshhhh',
    '.ssssshhhh',
    '.sessdshhh',
    'ssessdsshh',
    '.sssssssh.',
    '.mmssssd..',
    '..ssssd...'
  ],
  sit: [
    '..hhhhh...',
    '.hhhhhhhh.',
    'hhhhssssh.',
    'hhhhsssss.',
    'hhhsdssess',
    'hhssdssess',
    '.hsssssss.',
    '..dssssmm.',
    '...dssss..'
  ],
  back: [
    '.....s....',
    '..hssssms.',
    '.hhseesss.',
    'hhsssssss.',
    'hhsssssss.',
    'hhssddsss.',
    'hhhsssss..',
    '.hhhhddd..',
    '..hhhh....'
  ]
};

function drawSideHead(g, look, c, view, strain) {
  const rows = HEADS[view];
  const x0 = Math.round(c[0]) - 5;
  const y0 = Math.round(c[1]) - 4;
  const pal = {
    h: look.shaved ? shade(look.skin, 0.82) : look.hair,
    s: look.skin, d: look.skinShade, e: EYE, m: strain ? '#7a1820' : look.skinShade
  };
  if (look.female) {
    const [bx, by] = { prone: [10, 2], sit: [-1, 2], back: [0, 7] }[view];
    limb(g, [x0 + bx, y0 + by], [x0 + bx, y0 + by], 4, look.hair);
  }
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (pal[row[x]]) px(g, x0 + x, y0 + y, pal[row[x]]);
  });
}

function drawSideLeg(g, look, hip, knee, foot, toe, far) {
  const skin = far ? look.skinShade : look.skin;
  const pants = far ? look.pantsDark : look.pants;
  const legCol = look.longPants ? pants : skin;
  if (!far) {
    limb(g, mix(hip, knee, 0.5), knee, 6, OUTLINE);
    limb(g, knee, foot, 5, OUTLINE);
  }
  limb(g, hip, knee, 4, legCol);
  limb(g, knee, foot, 3, legCol);
  limb(g, hip, mix(hip, knee, 0.45), 6, pants);
  limb(g, mix(knee, foot, 0.85), foot, 3, far ? shade(look.sock, 0.8) : look.sock);
  limb(g, foot, toe, 3, far ? look.shoeDark : look.shoe);
}

function drawSideArm(g, look, sh, elbow, hand, far) {
  const sleeve = far ? look.shirtDark : look.shirtLight;
  const skin = far ? look.skinShade : look.skin;
  const arm = look.longSleeves ? sleeve : skin;
  if (!far) {
    limb(g, mix(sh, elbow, 0.5), elbow, 5, OUTLINE);
    limb(g, elbow, hand, 5, OUTLINE);
  }
  limb(g, sh, elbow, 3, arm);
  limb(g, elbow, hand, 3, arm);
  limb(g, sh, mix(sh, elbow, 0.4), 4, sleeve);
  limb(g, hand, hand, 3, skin);
}

function drawSide(g, look, p, strain) {
  drawSideArm(g, look, p.sh, p.elbowF, p.handF, true);
  drawSideLeg(g, look, p.hip, p.kneeF, p.footF, p.toeF, true);
  limb(g, p.sh, mix(p.sh, p.head, 0.6), 4, look.skinShade);
  limb(g, p.sh, p.hip, 8, look.shirt);
  limb(g, add(p.sh, 0, -3), add(p.hip, 0, -3), 1, look.shirtLight);
  limb(g, add(p.sh, 0, 3), add(p.hip, 0, 3), 1, look.shirtDark);
  drawSideLeg(g, look, p.hip, p.kneeN, p.footN, p.toeN, false);
  limb(g, mix(p.sh, p.hip, 0.9), p.hip, 8, look.pants);
  drawSideHead(g, look, p.head, p.view, strain);
  drawSideArm(g, look, p.sh, p.elbowN, p.handN, false);
}

/* ---------------------------------------------------------------- front view */

/** Front-facing recruit. k: 0 = together, 1 = spread with arms overhead. slump bends him over. */
function drawFront(g, look, cx, k, { slump = 0, strain = false } = {}) {
  const hop = Math.round(Math.sin(clamp(k, 0, 1) * Math.PI) * 4);
  const fy = FLOOR - hop;
  const drop = Math.round(slump * 7);
  const hipY = fy - 19 + drop;
  const top = hipY - 15 + Math.round(slump * 2);
  const spread = lerp(3, 11, k) + slump * 4;

  for (const s of [-1, 1]) {
    const hip = [cx + s * 3, hipY];
    const foot = [cx + s * spread, fy - 3];
    const knee = add(mix(hip, foot, 0.5), s * slump * 3, 0);
    const legCol = look.longPants ? look.pants : look.skin;
    limb(g, hip, knee, 4, legCol);
    limb(g, knee, foot, 4, legCol);
    limb(g, hip, mix(hip, knee, 0.6), 6, look.pants);
    limb(g, mix(knee, foot, 0.85), foot, 4, look.sock);
    const fx = Math.round(foot[0]) - (s > 0 ? 2 : 3);
    px(g, fx, fy - 2, look.shoe, 5, 2);
    px(g, fx, fy, look.shoeDark, 5, 1);
  }
  px(g, cx - 6, hipY - 2, look.pants, 13, 5);

  // Torso
  px(g, cx - 6, top, look.shirt, 13, hipY - top - 1);
  px(g, cx - 6, top, look.shirtLight, 13, 1);
  px(g, cx + 5, top + 1, look.shirtDark, 2, hipY - top - 2);
  px(g, cx - 2, top, look.skin, 5, 1);
  px(g, cx - 1, top + 1, look.skin, 3, 1);

  // Arms sweep out and up
  for (const s of [-1, 1]) {
    const sh = [cx + s * 7, top + 2];
    let elbow;
    let hand;
    if (slump > 0.5) {
      hand = [cx + s * 8, hipY + 7];
      elbow = [cx + s * 11, hipY];
    } else {
      const a = lerp(0.15, 2.85, k);
      const d = [s * Math.sin(a), Math.cos(a)];
      elbow = add(sh, d[0] * 8 + s * k * 2, d[1] * 8);
      hand = add(sh, d[0] * 16, d[1] * 16);
    }
    const arm = look.longSleeves ? look.shirt : look.skin;
    limb(g, sh, elbow, 3, arm);
    limb(g, elbow, hand, 3, arm);
    limb(g, sh, mix(sh, elbow, 0.45), 4, look.shirtLight);
    limb(g, hand, hand, 3, look.skin);
  }

  // Head
  const hx = cx - 5;
  const hy = top - 12 + Math.round(slump * 3);
  px(g, cx - 1, top - 2, look.skinShade, 3, 2);
  if (look.female) limb(g, [cx, hy - 1], [cx, hy - 1], 5, look.hair);
  headShape(g, hx, hy, 11, 11, look.skin);
  px(g, hx + 10, hy + 2, look.skinShade, 1, 7);
  px(g, hx - 1, hy + 5, look.skin, 1, 2);
  px(g, hx + 11, hy + 5, look.skinShade, 1, 2);
  const hair = look.shaved ? shade(look.skin, 0.8) : look.hair;
  px(g, hx + 1, hy, hair, 9, 1);
  px(g, hx, hy + 1, hair, 11, look.shaved ? 1 : 2);
  if (!look.shaved) {
    px(g, hx, hy + 3, hair, 1, 2);
    px(g, hx + 10, hy + 3, hair, 1, 2);
  }
  px(g, hx + 3, hy + 5, EYE, 1, 2);
  px(g, hx + 7, hy + 5, EYE, 1, 2);
  if (strain) px(g, hx + 4, hy + 8, '#5a1820', 3, 2);
  else px(g, hx + 4, hy + 8, look.skinShade, 3, 1);
  return [cx, hy + 4];
}

/* ---------------------------------------------------------------- leaders and backdrops */

/** Squad leader for field campaigns: same footprint as the D.I., utility cover. */
function drawSquadLeader(g, camo, t, di) {
  const cx = Math.round(di.x);
  const fy = 72;
  const skin = '#b07a54';
  const bob = di.yell && Math.floor(t / 90) % 2 ? -1 : 0;
  const moving = Math.abs(di.tx - di.x) > 0.5;
  const stride = moving ? Math.floor(t / 120) % 2 : -1;
  px(g, cx - 9, fy, 'rgba(0, 0, 0, 0.35)', 18, 2);
  for (const [i, dx] of [[0, -6], [1, 1]]) {
    const up = stride === i ? 1 : 0;
    px(g, cx + dx, fy - 14 - up, camo, 5, 10);
    px(g, cx + dx - (i ? 0 : 1), fy - 4 - up, '#6e5a40', 6, 4);
  }
  const top = fy - 26 + bob;
  px(g, cx - 6, top, camo, 12, 12);
  px(g, cx - 6, fy - 14 + bob, '#3e3a2a', 12, 1);
  drawLine(g, cx - 7, top + 2, cx - 10, top + 6, CAMO.c, 2);
  drawLine(g, cx - 10, top + 7, cx - 7, top + 11, CAMO.C, 2);
  if (di.point) {
    drawLine(g, cx + 6, top + 2, cx + 15, top + 3, CAMO.c, 2);
    px(g, cx + 16, top + 2, skin, 3, 2);
  } else {
    drawLine(g, cx + 6, top + 2, cx + 9, top + 6, CAMO.c, 2);
    drawLine(g, cx + 9, top + 7, cx + 6, top + 11, CAMO.C, 2);
  }
  const hx = cx - 4 + (di.yell ? 1 : 0);
  const hy = top - 10;
  px(g, cx - 1, top - 1, shade(skin, 0.75), 3, 1);
  headShape(g, hx, hy, 8, 9, skin);
  px(g, hx + 2, hy + 4, EYE);
  px(g, hx + 5, hy + 4, EYE);
  px(g, hx + 1, hy + 3, '#2a1a10', 2, 1);
  px(g, hx + 5, hy + 3, '#2a1a10', 2, 1);
  if (di.mouth) px(g, hx + 2, hy + 6, '#3a1018', 4, 2);
  else px(g, hx + 3, hy + 6, '#5a2028', 3, 1);
  px(g, hx - 1, hy - 2, camo, 10, 4);
  px(g, hx - 1, hy + 2, CAMO.N, 12, 1);
}

/** The quarterdeck: duty hut on the left, guidon and a window on the bulkhead. */
function buildQuarterdeck() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#cfc8ae', W, 54);
  px(g, 0, 0, '#a8a28a', W, 4);
  for (const x of [50, 112]) px(g, x, 3, '#f8f8ec', 22, 2);
  px(g, 0, 40, '#b9b298', W, 14);
  px(g, 0, 39, '#8c2a24', W, 2);
  px(g, 0, 41, '#c8a030', W, 1);
  px(g, 0, 52, '#8a8470', W, 2);

  // Duty hut
  px(g, 4, 20, '#6a4a2e', 34, 34);
  px(g, 7, 23, '#8aa4b4', 28, 14);
  px(g, 7, 23, '#a8c0cc', 28, 3);
  px(g, 20, 23, '#6a4a2e', 2, 14);
  px(g, 7, 40, '#5a3e26', 28, 11);

  // Guidon
  px(g, 58, 16, '#6a4a2e', 1, 36);
  px(g, 57, 14, '#d4b040', 3, 2);
  for (let y = 0; y < 12; y++) px(g, 59, 17 + y, '#b8242a', 18 - (6 - Math.abs(6 - y)), 1);
  px(g, 62, 21, ACCENT, 5, 4);

  // Window onto the parade deck
  px(g, 90, 12, '#f0ead6', 28, 22);
  px(g, 92, 14, '#a8c8dc', 24, 18);
  px(g, 92, 26, '#8aa070', 24, 6);
  px(g, 103, 14, '#f0ead6', 2, 18);
  px(g, 92, 22, '#f0ead6', 24, 1);
  px(g, 89, 34, '#a49d84', 30, 1);

  // Polished deck with a red border
  px(g, 0, 54, '#a9a89c', W, H - 54);
  px(g, 0, 54, '#8e8d82', W, 1);
  for (let x = -40; x < W + 40; x += 20) drawLine(g, 80 + (x - 80) * 0.7, 55, x, H, '#9c9b90');
  for (const y of [60, 68]) px(g, 0, y, '#9c9b90', W, 1);
  px(g, 0, 78, '#b8242a', W, 2);
  return canvas;
}

function buildCamp(cold) {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, cold ? '#b8c4d0' : '#a8c4d8', W, 52);
  px(g, 0, 26, cold ? '#cdd5dc' : '#c4d4dc', W, 26);
  for (let x = 0; x < W; x++) {
    const h = Math.round(10 + Math.sin(x / 17) * 5 + Math.sin(x / 7) * 2);
    px(g, x, 52 - h, cold ? '#8e9aa8' : '#8a9a78', 1, h);
  }
  // Tent
  for (let y = 0; y < 14; y++) px(g, 30 - y * 2, 24 + y, '#5e6440', y * 4 + 2, 1);
  px(g, 4, 38, '#5e6440', 54, 16);
  px(g, 26, 38, '#343a24', 10, 16);
  // Sandbags
  for (let row = 0; row < 3; row++) {
    for (let x = 66 + (row % 2) * 5; x < W; x += 10) {
      px(g, x, 42 + row * 4, row % 2 ? '#b4a078' : '#a8946c', 9, 4);
      px(g, x, 45 + row * 4, '#8a7a58', 9, 1);
    }
  }
  px(g, 0, 54, cold ? '#dfe5ea' : '#b09a70', W, H - 54);
  for (let i = 0; i < 80; i++) px(g, (i * 37) % W, 56 + ((i * 13) % 24), cold ? '#c4ccd4' : '#9c865e', 2, 1);
  return canvas;
}

/** Oversized key cap inside the scene, so the next key is visible beside the recruit. */
function drawBigKey(g, cx, y, cap, fill, pressed) {
  const w = 18;
  const h = 18;
  const x = Math.round(cx - w / 2);
  const dy = pressed ? 2 : 0;
  px(g, x, y + 2, EYE, w, h);
  px(g, x + 1, y + h - 1, shade(fill, 0.6), w - 2, 2);
  px(g, x, y + dy, EYE, w, h);
  px(g, x + 1, y + dy + 1, fill, w - 2, h - 2);
  g.save();
  g.translate(x + Math.round((w - textWidth(cap) * 2) / 2), y + dy + 4);
  g.scale(2, 2);
  drawPixelText(g, cap, 0, 0, EYE);
  g.restore();
}

function drawTag(g, text, cx, y, color) {
  const w = textWidth(text);
  const x = Math.round(clamp(cx - w / 2, 3, W - w - 3));
  px(g, x - 2, y - 2, 'rgba(14, 14, 26, 0.85)', w + 4, 9);
  drawPixelText(g, text, x, y, color);
}

/* ---------------------------------------------------------------- game */

export function runIncentiveTraining(container, character) {
  const field = isFieldCampaign(character);
  const cold = field && getCampaignClimate(character).resourceLabel === 'Warmth';
  return new Promise(resolve => {
    const total = EXERCISES.length;
    const ui = mountGame(container, {
      title: field ? 'Remedial PT' : 'Incentive Training',
      hint: `Alternate the two keys fast. Each press fills the pace bar. Finish ${PASS_SETS} of ${total} exercises to earn a retry.`
    });
    ui.main.classList.add('mg-main--scene', 'it-main');
    ui.main.closest('.mg-scene')?.classList.add('it-scene');
    ui.main.innerHTML = `
      <div class="mg-stage"></div>
      <div class="it-panel">
        <div class="it-info">
          <div class="it-phase"></div>
          <div class="it-name"></div>
          <div class="it-reps"><span class="it-pips"></span><span class="it-count"></span></div>
          <div class="it-pace"><span class="it-pace-label">PACE</span><span class="it-pace-track"><span class="it-pace-bar"></span></span></div>
        </div>
        <div class="it-keys"></div>
      </div>`;
    const q = s => ui.main.querySelector(s);
    const stage = createPixelStage(q('.mg-stage'), W, H);
    const g = stage.ctx;
    const panel = q('.it-panel');
    const phaseEl = q('.it-phase');
    const nameEl = q('.it-name');
    const pipsEl = q('.it-pips');
    const countEl = q('.it-count');
    const paceEl = q('.it-pace');
    const paceBar = q('.it-pace-bar');
    const keysEl = q('.it-keys');

    const look = makeLook(character, field, cold);
    const backdrop = field ? buildCamp(cold) : buildQuarterdeck();
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
    const body = createBuffer(W, H);
    const scratch = createBuffer(W, H);
    const sweat = createParticles();

    const fit = avgStatT(character, ['strength', 'endurance']);
    const baseDrain = lerp(22, 16, fit) * (isTouchPrimary() ? 0.85 : 1);

    let t = 0;
    let index = 0;
    let ex = EXERCISES[0];
    let phase = 'ready'; // ready | prep | live | result | outro
    let phaseT = 0;
    let pace = START_PACE;
    let presses = 0;
    let next = 0;
    let hits = 0;
    const results = [];
    let pose = 0;
    let target = 0;
    let slump = 0;
    let pressedAt = -1e9;
    let pressedIdx = -1;
    let wrongAt = -1e9;
    let hurryCd = 0;
    let undeclare = () => {};
    const di = { x: DI_HOME, tx: DI_HOME, yell: false, mouth: 0, point: false };
    const says = { text: '', ms: 0, color: EYE };
    let countPop = { text: '', ms: 0 };

    const say = (text, ms = 1200, color = EYE) => Object.assign(says, { text, ms, color });
    const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    const need = () => ex.reps * 2;
    const gain = () => GAIN * (8 / ex.reps);
    const restPose = () => (ex.swing ? -1 : 0);

    function paintKeys() {
      const pad = {};
      keysEl.querySelectorAll('[data-mg-key]').forEach(btn => {
        const i = ex.keys.indexOf(btn.dataset.mgKey);
        let state = 'prep';
        let extra = '';
        if (phase === 'result') state = results[index] ? 'hit' : 'miss';
        else if (phase === 'prep') extra = ' it-key--soon';
        else if (i === next) state = 'go';
        else extra = ' it-key--idle';
        btn.className = `mg-key mg-key--${state}${extra}`;
        if (extra !== ' it-key--idle') pad[ex.keys[i]] = extra === ' it-key--soon' ? 'hold' : state;
      });
      setPadHighlight(pad);
    }

    function paintReps() {
      const reps = Math.floor(presses / 2);
      [...pipsEl.children].forEach((pip, i) => {
        pip.className = i < reps ? 'on' : (i === reps && presses % 2 ? 'half' : '');
      });
      setText(countEl, `${reps}/${ex.reps}`);
    }

    function paintProgress() {
      ui.progress.textContent = `${hits}/${total} done · need ${PASS_SETS}`;
    }

    function setPhase(p) {
      phase = p;
      phaseT = 0;
      panel.dataset.phase = p;
      paintKeys();
      paintPhase();
    }

    function paintPhase() {
      const [a, b] = ex.keys.map(keyCap);
      let text = '';
      if (phase === 'ready') text = `PRESS ${a} TO START`;
      else if (phase === 'prep') text = `GET READY... ${Math.max(1, Math.ceil((PREP_MS - phaseT) / 600))}`;
      else if (phase === 'live') {
        if (t - wrongAt < 700) text = `PRESS ${keyCap(ex.keys[next])}!`;
        else text = pace < LOW_PACE ? 'FASTER!' : `ALTERNATE ${a} + ${b}`;
      } else if (phase === 'result') text = results[index] ? 'SET COMPLETE' : 'TOO SLOW';
      else text = `${hits} OF ${total} CLEARED`;
      setText(phaseEl, touchCopy(text));
      phaseEl.classList.toggle('it-phase--warn', (phase === 'live' && (pace < LOW_PACE || t - wrongAt < 700)) || (phase === 'result' && !results[index]));
    }

    function startSet(i) {
      index = i;
      ex = EXERCISES[i];
      pace = START_PACE;
      presses = 0;
      next = 0;
      pose = target = restPose();
      slump = 0;
      pressedIdx = -1;
      wrongAt = -1e9;
      hurryCd = 1200;
      di.tx = DI_HOME;
      nameEl.textContent = ex.label;
      pipsEl.innerHTML = '<i></i>'.repeat(ex.reps);
      keysEl.innerHTML = ex.order.map(k => keyButtonHtml(ex.keys[k], 'prep', `${ARROWS[ex.keys[k]] ? `${ARROWS[ex.keys[k]]} ` : ''}${ex.roles[k]}`))
        .join('<span class="it-swap" aria-hidden="true">⇄</span>');
      const old = undeclare;
      undeclare = declarePadKeys(ex.keys);
      old();
      paintReps();
      say(ex.call, 1500);
      setPhase(i === 0 ? 'ready' : 'prep');
    }

    function go() {
      pose = target = restPose();
      say('GO!', 700, RED);
      setPhase('live');
    }

    function endSet(ok) {
      results[index] = ok;
      if (ok) {
        hits++;
        say(index === total - 1 ? 'RECOVER!' : pick(CHEER), RESULT_MS);
        flashResult(ui, 'hit', 'GOOD SET');
      } else {
        di.tx = DI_CLOSE;
        say(pick(SCOLD), RESULT_MS, RED);
        flashResult(ui, 'miss', 'DROPPED');
      }
      panel.dataset.result = ok ? 'hit' : 'miss';
      paintProgress();
      setPhase('result');
    }

    function outro() {
      const passed = hits >= PASS_SETS;
      slump = 0;
      pose = target = 0;
      di.tx = DI_HOME;
      say(passed ? (field ? 'GOOD. GO AGAIN.' : 'GET OFF MY QUARTERDECK!') : 'NOT GOOD ENOUGH.', OUTRO_MS, passed ? EYE : RED);
      nameEl.textContent = passed ? 'RETRY EARNED' : 'UNSAT STANDS';
      keysEl.innerHTML = '';
      panel.dataset.result = passed ? 'hit' : 'miss';
      setPhase('outro');
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(hits / total, ['endurance', 'strength'], { hits, total }));
      }, OUTRO_MS);
    }

    function press(code) {
      if (phase === 'ready') {
        if (code !== ex.keys[next]) { wrong(code); return; }
        pose = target = restPose();
        say('MOVE IT!', 800, RED);
        setPhase('live');
      } else if (phase === 'prep') {
        if (phaseT < PREP_GRACE_MS || code !== ex.keys[next]) return;
        go();
      }
      if (phase !== 'live') return;
      if (code !== ex.keys[next]) { wrong(code); return; }

      pressedIdx = next;
      pressedAt = t;
      wrongAt = -1e9;
      presses++;
      target = ex.swing ? (next === 0 ? 1 : -1) : (next === 0 ? 1 : 0);
      next = 1 - next;
      pace = Math.min(100, pace + gain());
      if (presses % 2 === 0) countPop = { text: `${presses / 2}!`, ms: 450 };
      if (presses > 6 && Math.random() < 0.6) {
        const [hx, hy] = headAt;
        sweat.add({ x: hx, y: hy - 3, vx: (Math.random() - 0.5) * 0.05, vy: -0.04, g: 0.0002, life: 450 });
      }
      paintReps();
      if (presses >= need()) { endSet(true); return; }
      paintKeys();
      paintPhase();
    }

    function wrong(code) {
      if (!ALL_KEYS.includes(code)) return;
      wrongAt = t;
      keysEl.classList.remove('it-keys--shake');
      void keysEl.offsetWidth;
      keysEl.classList.add('it-keys--shake');
      flashResult(ui, 'miss', touchCopy(`PRESS ${keyCap(ex.keys[next])}`));
      paintPhase();
    }

    const onKey = (e) => {
      if (!ALL_KEYS.includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) press(e.code);
    };
    window.addEventListener('keydown', onKey);
    keysEl.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('[data-mg-key]');
      if (!btn) return;
      e.preventDefault();
      press(btn.dataset.mgKey);
    });

    function update(dt) {
      t += dt;
      phaseT += dt;
      says.ms -= dt;
      countPop.ms -= dt;
      sweat.update(dt);

      if (phase === 'ready' || phase === 'prep') {
        // Show the movement before it counts
        const c = (Math.sin(phaseT / 260 - Math.PI / 2) + 1) / 2;
        pose = target = ex.swing ? c * 2 - 1 : c;
        if (phase === 'prep' && phaseT >= PREP_MS) go();
      } else if (phase === 'live') {
        pace -= baseDrain * (1 + 0.04 * index) * dt / 1000;
        hurryCd -= dt;
        if (pace < LOW_PACE && hurryCd <= 0) {
          hurryCd = 1600;
          di.tx = DI_HOME + 8;
          say(pick(HURRY), 900, RED);
        } else if (pace > 50) di.tx = DI_HOME;
        if (pace <= 0) { pace = 0; endSet(false); }
      } else if (phase === 'result') {
        if (!results[index]) slump = Math.min(1, slump + dt / 300);
        if (phaseT >= RESULT_MS) {
          if (index + 1 < total) startSet(index + 1);
          else outro();
        }
      }

      const step = (dt / MOVE_MS) * (ex.swing ? 2 : 1);
      pose = Math.abs(target - pose) <= step ? target : pose + Math.sign(target - pose) * step;

      const d = di.tx - di.x;
      di.x = Math.abs(d) <= 0.08 * dt ? di.tx : di.x + Math.sign(d) * 0.08 * dt;
      di.yell = says.ms > 0;
      di.mouth = di.yell ? 2 : 0;
      di.point = phase === 'prep' || phase === 'ready' || (phase === 'result' && !results[index]);

      paceBar.style.width = `${pace}%`;
      paceEl.classList.toggle('it-pace--low', pace < LOW_PACE);
      paintPhase();
    }

    let headAt = [80, 50];

    function render() {
      g.drawImage(backdrop, 0, 0);
      if (field) drawSquadLeader(g, camo, t, di);
      else drawDrillInstructor(g, camo, t, di);

      const b = body.ctx;
      b.clearRect(0, 0, W, H);
      const tired = phase === 'live' && pace < LOW_PACE;
      const strain = tired || slump > 0 || (phase === 'live' && t - pressedAt < 90);
      const shake = tired ? Math.round(Math.sin(t / 35)) : 0;
      const front = phase === 'outro' || ex.id === 'hops';

      if (front) {
        const s = phase === 'outro' ? (hits >= PASS_SETS ? 0 : 1) : slump;
        px(g, FRONT_X - 12, FLOOR, 'rgba(0, 0, 0, 0.25)', 25, 2);
        headAt = drawFront(b, look, FRONT_X + shake, phase === 'outro' ? 0 : pose, { slump: s, strain: strain || s > 0 });
      } else {
        const sag = tired ? 2 : 0;
        const k = easeInOut(clamp(pose, 0, 1));
        let p = ex.id === 'pushup' ? pushupPose(k, sag)
          : ex.id === 'climber' ? climberPose(pose, sag)
            : ex.id === 'flutter' ? flutterPose(pose)
              : crunchPose(k);
        if (slump > 0) p = blend(p, flatPose(ex.id === 'flutter' || ex.id === 'crunch'), easeInOut(slump));
        px(g, 72, FLOOR + 1, 'rgba(0, 0, 0, 0.25)', 62, 2);
        headAt = p.head;
        drawSide(b, look, p, strain);
      }
      drawOutline(g, body.canvas, 0, 0, OUTLINE, scratch);
      g.drawImage(body.canvas, 0, 0);
      for (const s of sweat.list) px(g, s.x, s.y, '#7cc4ff', 1, 2);

      // Set tally
      px(g, W - 38, 2, 'rgba(14, 14, 26, 0.85)', 36, 9);
      for (let i = 0; i < total; i++) {
        const col = results[i] === true ? GOOD : results[i] === false ? BAD : i === index ? ACCENT : '#4a4a60';
        px(g, W - 36 + i * 7, 4, col, 5, 5);
      }

      if (phase === 'ready' || phase === 'prep' || phase === 'live') {
        const kx = 146;
        const ky = 22;
        const recent = t - pressedAt < 80;
        if (phase === 'prep') {
          drawTag(g, 'READY', kx - 2, ky + 4, ACCENT);
          drawTag(g, String(Math.max(1, Math.ceil((PREP_MS - phaseT) / 600))), kx - 2, ky + 14, '#f8f8f0');
        } else {
          drawBigKey(g, kx, ky, keyCap(ex.keys[next]), ACCENT, recent);
          if (phase === 'ready' && Math.floor(t / 400) % 2 === 0) drawTag(g, touchCopy('PRESS'), kx - 2, ky + 24, '#f8f8f0');
        }
      }
      if (countPop.ms > 0 && phase !== 'outro') {
        const rise = (450 - countPop.ms) / 60;
        drawTag(g, countPop.text, front ? FRONT_X - 28 : 146, (front ? 34 : 50) - rise, GOOD);
      }
      if (says.ms > 0) {
        const w = textWidth(says.text) + 5;
        drawBubble(g, says.text, { x: clamp(di.x - 14, 2, W - w - 2), y: 14, tailX: di.x + 2, color: says.color });
      }
    }

    paintProgress();
    startSet(0);
    render();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        update(Math.min(dt, 50));
        render();
      }
    });
  });
}

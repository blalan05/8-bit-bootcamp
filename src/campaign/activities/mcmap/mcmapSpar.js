/**
 * MCMAP Tan Belt in the pit, run as a training period and then a graded drill.
 *
 * Training period: one technique at a time (jab, cross, hook, uppercut, high block, low block,
 * back breakfall). The instructor demonstrates ("WATCH ME"), then you do reps: two by the
 * numbers (slow, wide window), then at combat speed, tighter each rep. Three good reps and he
 * moves on; otherwise "AGAIN!" and more reps. How well you learned a strike adds power to it
 * in the drill.
 *
 * Graded drill: strikes on his call, combos as the pad moves, blocks against high/low swings
 * (and a feint you must not flinch at), and breakfalls when he sweeps you.
 *
 * Dexterity sets how tight the windows are; strength sets how hard your strikes land.
 *
 * Practice (free time in the pit): pick any technique and rep it for a streak (the window
 * tightens as the streak grows), or loop the mixed drill. Not graded; runs until you fall out.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, shade, spriteFromRows } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from '../games/processingStations.js';
import { headShape, CAMO, CAMO_TILE } from '../scenes/receivingScenes.js';

const W = 160;
const GROUND = 72;
const EYE = '#14141f';
const RED = '#c82020';
const PAD = '#b02828';
const TAN_BELT = '#c8a468';
const BLACK_BELT = '#1a1a1a';
const MAI_SHIRT = '#4d5a33';
const BOOT = '#8a7050';
const MAI_SKIN = '#9a6a48';

const STRIKES = {
  jab: { key: 'KeyJ', call: 'JAB', pad: 'straight' },
  cross: { key: 'KeyL', call: 'CROSS', pad: 'straight' },
  hook: { key: 'KeyK', call: 'HOOK', pad: 'hook' },
  uppercut: { key: 'KeyI', call: 'UPPERCUT', pad: 'upper' }
};
const KEY_STRIKE = Object.fromEntries(Object.entries(STRIKES).map(([id, s]) => [s.key, id]));
const BLOCK_KEYS = { KeyW: 'high', KeyS: 'low' };
const ALL_KEYS = ['KeyJ', 'KeyL', 'KeyK', 'KeyI', 'KeyW', 'KeyS', 'Space'];

const TECHS = [
  { id: 'jab', kind: 'strike', name: 'JAB', keys: '<strong>J</strong> lead straight punch' },
  { id: 'cross', kind: 'strike', name: 'CROSS', keys: '<strong>L</strong> rear straight punch' },
  { id: 'hook', kind: 'strike', name: 'HOOK', keys: '<strong>K</strong> lead hook to the pad at his head' },
  { id: 'uppercut', kind: 'strike', name: 'UPPERCUT', keys: '<strong>I</strong> rear uppercut into the flat pad' },
  { id: 'high', kind: 'block', height: 'high', name: 'HIGH BLOCK', keys: '<strong>W</strong> as his swing comes in high' },
  { id: 'low', kind: 'block', height: 'low', name: 'LOW BLOCK', keys: '<strong>S</strong> as his swing comes in low' },
  { id: 'fall', kind: 'fall', name: 'BACK BREAKFALL', keys: '<strong>Space</strong> slap the deck as your back hits' }
];
const TECH = Object.fromEntries(TECHS.map(t => [t.id, t]));
const TRAIN_REPS = 5;
const BY_THE_NUMBERS = 2;
const NEED_GOOD = 3;
const MAX_RETRIES = 2;
const GOOD_REP = 0.55;

const COMBOS = [
  ['jab', 'cross'], ['jab', 'cross', 'hook'], ['cross', 'hook', 'uppercut'],
  ['jab', 'uppercut'], ['jab', 'jab', 'cross'], ['hook', 'cross']
];

const SETS = {
  strikes: { title: 'DRILL: STRIKES', keys: '<strong>J</strong> jab · <strong>L</strong> cross · <strong>K</strong> hook · <strong>I</strong> uppercut, on his call' },
  combos: { title: 'COMBOS', keys: 'Chain the strikes as the pad moves: <strong>J</strong> <strong>L</strong> <strong>K</strong> <strong>I</strong>' },
  defend: { title: 'DEFEND', keys: '<strong>W</strong> high block · <strong>S</strong> low block, on the swing. Feints: do not flinch' },
  falls: { title: 'BREAKFALLS', keys: '<strong>Space</strong> slap out as your back hits the deck' }
};

const INTRO_MS = 1500;
const DEMO_MS = 2700;
const RESULT_MS = 750;
const STRIKE_ANIM_MS = 220;
const BLOCK_ANIM_MS = 600;
const PAD_MOVE_MS = 160;
const FALL_MS = 650;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const lerp = (a, b, k) => a + (b - a) * k;

function repBeat(tech, rep, winScale) {
  const t = TECH[tech];
  return {
    train: true, tech, rep, winScale,
    kind: t.kind,
    moves: t.kind === 'strike' ? [tech] : undefined,
    height: t.height
  };
}

/** Rep window scale: wide by the numbers, then tightening at combat speed. */
function repScale(rep) {
  return rep < BY_THE_NUMBERS ? 1.6 : Math.max(0.85, 1.15 - (rep - BY_THE_NUMBERS) * 0.12);
}

function buildTraining() {
  const beats = [];
  for (const t of TECHS) {
    beats.push({ train: true, tech: t.id, kind: 'demo' });
    for (let rep = 0; rep < TRAIN_REPS; rep++) beats.push(repBeat(t.id, rep, repScale(rep)));
    beats.push({ train: true, tech: t.id, kind: 'check' });
  }
  return beats;
}

function buildDrill() {
  const singles = [...shuffle(Object.keys(STRIKES))];
  const defend = Array.from({ length: 3 }, () => ({ set: 'defend', kind: 'block', height: Math.random() < 0.5 ? 'high' : 'low' }));
  defend.splice(1 + Math.floor(Math.random() * 2), 0, { set: 'defend', kind: 'block', height: pick(['high', 'low']), feint: true });
  return [
    ...singles.map(s => ({ set: 'strikes', kind: 'strike', moves: [s] })),
    ...shuffle(COMBOS).slice(0, 3).map(moves => ({ set: 'combos', kind: 'strike', moves })),
    ...defend,
    { set: 'falls', kind: 'fall' },
    { set: 'falls', kind: 'fall' }
  ];
}

// --- Drawing ---

function drawPit(g) {
  px(g, 0, 0, '#9ec8e8', W, 34);
  px(g, 0, 26, '#b8d8ee', W, 8);
  for (let x = 0; x < W; x += 7) px(g, x, 30 - ((x * 13) % 5), '#4a6a3a', 7, 6 + ((x * 13) % 5));
  px(g, 0, 36, '#5a7a3a', W, 20);
  // Pit border: half-buried tires
  for (let x = 2; x < W; x += 12) {
    px(g, x, 52, '#2a2a2a', 10, 5);
    px(g, x + 3, 53, '#4a4a4a', 4, 2);
  }
  px(g, 0, 57, '#c8a468', W, 23);
  for (let i = 0; i < 80; i++) px(g, (i * 29) % W, 58 + ((i * 17) % 22), i % 2 ? '#b89458' : '#d8b478');
}

/**
 * Side-view fighter. `f.dir` 1 faces right, -1 faces left. Arms are given as fist positions
 * relative to the hip (forward = +x): f.lead, f.rear. f.lean shifts the shoulders forward.
 */
function drawFighter(g, f) {
  const { x, dir } = f;
  const X = dx => x + dir * dx;
  const rect = (dx, y, w, h, c) => px(g, dir > 0 ? x + dx : x - dx - w + 1, y, c, w, h);
  const line = (dx0, y0, dx1, y1, c, s = 1) => drawLine(g, X(dx0), y0, X(dx1), y1, c, s);
  const hipY = 54 + (f.crouch ?? 0);
  const sh = [1 + (f.lean ?? 0), 40 + (f.crouch ?? 0)];
  const skinShade = shade(f.skin, 0.78);

  px(g, x - 10, GROUND, 'rgba(0, 0, 0, 0.3)', 20, 2);
  // Legs: rear then front, knees bent in stance
  const frontFoot = f.frontFoot ?? [8, GROUND];
  for (const [foot, knee, color] of [[[-8, GROUND], [-4, 63], shade('#556b2f', 0.8)], [frontFoot, [5, 63], f.legFill]]) {
    line(0, hipY, knee[0], knee[1], color, 3);
    line(knee[0], knee[1], foot[0], foot[1] - 1, color, 3);
    rect(foot[0] - 1, foot[1] - 2, 5, 2, BOOT);
  }
  // Far (rear) arm behind the torso
  const arm = (fist, color, skin) => {
    const elbow = [lerp(sh[0], fist[0], 0.5) - 1, Math.max(sh[1], fist[1]) + 3];
    line(sh[0], sh[1] + 1, elbow[0], elbow[1], color, 2);
    line(elbow[0], elbow[1], fist[0], fist[1], color, 2);
    rect(fist[0] - 1, fist[1] - 1, 3, 3, skin);
  };
  arm(f.rear, shade(f.torsoColor, 0.75), skinShade);
  // Torso, belt
  for (let y = sh[1]; y <= hipY; y++) {
    const off = Math.round(lerp(sh[0], 0, (y - sh[1]) / (hipY - sh[1])));
    rect(off - 3, y, 7, 1, f.torsoFill);
  }
  rect(-3, hipY - 2, 7, 2, f.belt);
  // Head
  const hx = sh[0] - 3;
  const hy = sh[1] - 11;
  rect(sh[0] - 1, sh[1] - 2, 3, 2, skinShade);
  if (dir > 0) headShape(g, x + hx, hy, 7, 9, f.skin);
  else headShape(g, x - hx - 6, hy, 7, 9, f.skin);
  if (f.cover) {
    rect(hx - 1, hy - 1, 9, 3, f.cover);
    rect(hx + 5, hy + 1, 4, 1, shade(f.cover, 0.8));
  } else {
    rect(hx, hy, 6, 1, shade(f.skin, 0.82));
  }
  rect(hx + 5, hy + 4, 1, 1, EYE);
  rect(hx + 1, hy + 4, 1, 2, skinShade);
  if (f.mouth) rect(hx + 5, hy + 6, 2, 2, '#3a1018');
  // Near (lead) arm in front
  arm(f.lead, f.torsoColor, f.skin);
}

/** Falls back about the heels; once down, arms slap the deck beside him. */
function drawFallen(g, f, k, slap) {
  const pivot = f.x - 6 * f.dir;
  g.save();
  g.translate(pivot, GROUND);
  g.rotate(-k * Math.PI * 0.48 * f.dir);
  g.translate(-pivot, -GROUND);
  drawFighter(g, { ...f, crouch: Math.round(k * 6), lead: [6, 46], rear: [5, 47] });
  g.restore();
  if (slap > 0) {
    for (const d of [24, 16]) px(g, f.x - f.dir * d - 2, GROUND - 2, f.skin, 4, 2);
    for (let i = 0; i < 4; i++) px(g, f.x - f.dir * (26 - i * 4), GROUND - 4 - (i % 2) * 2, 'rgba(216, 180, 120, 0.9)', 2, 1);
  }
}

/** Strike pad in the instructor's hands; positions are where your fist lands. */
function drawPadHeld(g, mai, youX, pos, pop) {
  const hand = [mai.x - 10, 36];
  const p = {
    straight: { x: youX + 18 + pop, y: 30, w: 4, h: 11, face: [0, 0, 1, 11], grip: [4, 5] },
    hook: { x: youX + 13 + pop, y: 25, w: 3, h: 10, face: [0, 4, 3, 1], grip: [3, 5] },
    upper: { x: youX + 7, y: 26 - pop, w: 10, h: 3, face: [0, 2, 10, 1], grip: [10, 1] }
  }[pos];
  if (!p) return;
  drawLine(g, hand[0], hand[1], p.x + p.grip[0], p.y + p.grip[1], MAI_SHIRT, 2);
  px(g, p.x, p.y, PAD, p.w, p.h);
  px(g, p.x + p.face[0], p.y + p.face[1], '#e8e0d0', p.face[2], p.face[3]);
  px(g, p.x + p.grip[0], p.y + p.grip[1] - 1, MAI_SKIN, 2, 3);
}

function impactStar(g, x, y, big) {
  const c = big ? '#fff6c0' : '#e8e0d0';
  const r = big ? 4 : 2;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    px(g, x + dx * r, y + dy * r, c);
    if (big) px(g, x + dx * (r - 2), y + dy * (r - 2), c);
  }
}

// --- Poses ---

const GUARD = { lead: [7, 34], rear: [5, 37] };

function strikePose(id, k) {
  const e = Math.sin(k * Math.PI);
  switch (id) {
    case 'jab': return { lead: [lerp(7, 17, e), 35], rear: GUARD.rear, lean: Math.round(e) };
    case 'cross': return { lead: [5, 36], rear: [lerp(5, 17, e), lerp(37, 35, e)], lean: Math.round(e * 2) };
    case 'hook': return { lead: [lerp(3, 13, e), 33 - Math.round(Math.sin(k * Math.PI * 2) * 2)], rear: GUARD.rear, lean: Math.round(e) };
    case 'uppercut': return { lead: GUARD.lead, rear: [lerp(4, 12, e), lerp(46, 30, e)], lean: Math.round(e), crouch: Math.round((1 - e) * 2) };
    default: return GUARD;
  }
}

function blockPose(height, k) {
  const e = Math.min(1, k * 3);
  if (height === 'high') return { lead: [lerp(7, 6, e), lerp(34, 25, e)], rear: [lerp(5, 2, e), lerp(37, 27, e)] };
  return { lead: [lerp(7, 8, e), lerp(34, 51, e)], rear: GUARD.rear, crouch: Math.round(e * 2) };
}

/** Instructor's attacking fist (forward = toward you) over the windup/swing. */
function attackPose(height, k, feint) {
  if (feint && k > 0.85) return GUARD;
  const back = height === 'high' ? [-4, 24] : [-5, 50];
  const hit = height === 'high' ? [24, 28] : [23, 50];
  if (k < 0.75) {
    const w = k / 0.75;
    return { lead: [lerp(GUARD.lead[0], back[0], w), lerp(GUARD.lead[1], back[1], w)], rear: GUARD.rear };
  }
  const s = (k - 0.75) / 0.25;
  return { lead: [lerp(back[0], hit[0], s), lerp(back[1], hit[1], s)], rear: GUARD.rear, lean: Math.round(s * 2) };
}

/** Instructor's own body during a demonstration: two clean reps of the technique. */
function demoPose(tech, t) {
  const kind = TECH[tech].kind;
  if (kind === 'fall') {
    if (t < 700) return { fall: 0 };
    if (t < 1300) return { fall: (t - 700) / 600 };
    if (t < 2000) return { fall: 1, slap: t < 1650 };
    if (t < 2400) return { fall: 1 - (t - 2000) / 400 };
    return { fall: 0 };
  }
  for (const start of [800, 1700]) {
    const k = (t - start) / (kind === 'block' ? BLOCK_ANIM_MS : STRIKE_ANIM_MS * 1.6);
    if (k >= 0 && k <= 1) return kind === 'block' ? blockPose(TECH[tech].height, k) : strikePose(tech, k);
  }
  return GUARD;
}

// --- Game ---

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runMcmapSpar(container, character, { practice = false } = {}) {
  return new Promise(resolve => {
    const keysHint = 'Strikes: <strong>J</strong> jab · <strong>L</strong> cross · <strong>K</strong> hook · <strong>I</strong> uppercut. Blocks: <strong>W</strong> high · <strong>S</strong> low. Breakfall: <strong>Space</strong>. Do not move before his call.';
    const ui = mountGame(container, {
      title: 'MCMAP Tan Belt',
      hint: practice
        ? `Pick a technique and build a streak (the window tightens as you go), or loop the mixed drill. ${keysHint}`
        : `Training period first: he demonstrates each technique, then you rep it by the numbers and at combat speed. Then the graded drill. ${keysHint}`
    });
    const { stage, status } = mountStage(ui);
    let menu = null;
    if (practice) {
      const btn = (id, label) => `<button type="button" class="btn btn-secondary mcmap-pick" data-pick="${id}">${label}</button>`;
      ui.main.insertAdjacentHTML('beforeend', `<div class="mcmap-practice">${TECHS.map(t => btn(t.id, t.name)).join('')}${btn('drill', 'MIXED DRILL')}${btn('out', 'FALL OUT')}</div>`);
      menu = ui.main.querySelector('.mcmap-practice');
    }
    const g = stage.ctx;
    const undeclare = declarePadKeys(ALL_KEYS);
    const colors = recruitColors(character);
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');

    const dexT = (speedFor(character, ['dexterity']) - 0.7) / 0.6;
    const strT = (speedFor(character, ['strength']) - 0.7) / 0.6;
    const strikeWin = Math.round(600 + dexT * 500);
    const blockWin = Math.round(220 + dexT * 240);
    const slapWin = Math.round(200 + dexT * 220);

    const beats = practice ? [] : [...buildTraining(), ...buildDrill()];
    const drillCount = beats.filter(b => !b.train).length;
    let mode = null;
    let streak = 0;
    const best = {};
    const demoed = new Set();
    const scores = [];
    const reps = Object.fromEntries(TECHS.map(t => [t.id, []]));
    const retries = Object.fromEntries(TECHS.map(t => [t.id, 0]));
    const prof = Object.fromEntries(TECHS.map(t => [t.id, 0]));
    let bi = -1;
    let beat = null;
    let phase = 'stance';
    let phaseT = 0;
    let done = false;

    const you = {
      x: 62, dir: 1, skin: colors.skin, torsoFill: camo, torsoColor: '#556b2f', legFill: camo,
      belt: TAN_BELT, ...GUARD
    };
    const mai = {
      x: 96, dir: -1, skin: MAI_SKIN, torsoFill: MAI_SHIRT, torsoColor: MAI_SHIRT, legFill: camo,
      belt: BLACK_BELT, cover: '#4a5a32', ...GUARD
    };
    const anim = { strike: null, strikeT: 0, block: null, blockT: 0, recoil: 0, pop: 0, star: 0, starBig: false, starAt: [0, 0] };
    const say = { text: '', ms: 0, color: EYE };
    let padPos = null;
    let padFrom = null;
    let padMoveT = 0;
    const fall = { k: 0, slap: 0 };

    const speak = (text, ms = 900, color = EYE) => Object.assign(say, { text, ms, color });
    const win = base => Math.round(base * (beat?.winScale ?? 1));

    function setStatus(html) {
      status.innerHTML = html;
    }

    function setCounter() {
      if (!ui.progress || !beat) return;
      if (practice) {
        const name = mode === 'drill' ? 'Mixed drill' : TECH[mode]?.name ?? '';
        ui.progress.textContent = `${name} · streak ${streak} · best ${best[mode] ?? 0}`;
      } else if (beat.train) {
        ui.progress.textContent = `Training ${TECHS.findIndex(t => t.id === beat.tech) + 1} / ${TECHS.length}`;
      } else {
        ui.progress.textContent = `Drill ${beats.slice(0, bi + 1).filter(b => !b.train).length} / ${drillCount}`;
      }
    }

    function repStatus() {
      const t = TECH[beat.tech];
      const total = beats.filter(b => b.train && b.tech === beat.tech && b.rep !== undefined).length;
      const good = reps[beat.tech].filter(v => v >= GOOD_REP).length;
      const speed = beat.rep < BY_THE_NUMBERS ? 'BY THE NUMBERS' : 'COMBAT SPEED';
      setStatus(`${t.name}: rep ${beat.rep + 1} of ${total} · ${speed} · ${good}/${NEED_GOOD} good<span class="mg-step-hint">${t.keys}</span>`);
      setMeter(ui, good / NEED_GOOD);
    }

    function refill() {
      if (mode === 'drill') beats.push(...buildDrill());
      else if (mode) {
        const rep = { ...repBeat(mode, 0, Math.max(0.6, 1.1 - streak * 0.04)), train: false, practiceRep: true };
        beats.push(rep);
      }
    }

    function selectMode(next) {
      if (next === 'out') { finish(); return; }
      mode = next;
      streak = 0;
      beats.length = bi + 1;
      if (mode !== 'drill' && !demoed.has(mode)) {
        demoed.add(mode);
        beats.push({ tech: mode, kind: 'demo', practiceRep: true });
      }
      menu.querySelectorAll('[data-pick]').forEach(b => b.classList.toggle('mcmap-pick--on', b.dataset.pick === mode));
      setCounter();
      if (phase === 'idle') nextBeat();
      else if (beat && !(phase === 'demo' && beat.tech === mode)) {
        // Abandon the rep in progress so it cannot count toward the new selection
        Object.assign(fall, { k: 0, slap: 0 });
        Object.assign(anim, { strike: null, block: null, recoil: 0, pop: 0, star: 0 });
        say.ms = 0;
        beat = null;
        setMeter(ui, 0);
        nextBeat();
      }
    }

    function nextBeat() {
      bi++;
      if (practice && bi >= beats.length) refill();
      if (practice && bi >= beats.length) {
        bi = beats.length - 1;
        phase = 'idle';
        padPos = null;
        speak('PICK A TECHNIQUE.', 1600);
        setStatus('Free practice<span class="mg-step-hint">Pick a technique to rep, or the mixed drill.</span>');
        return;
      }
      if (bi >= beats.length) { finish(); return; }
      const prev = beat;
      beat = { ...beats[bi], i: 0, powers: [], pressed: false };
      setCounter();
      if (beat.set && (!prev || prev.set !== beat.set)) {
        if (prev?.train) setMeter(ui, 0);
        phase = 'intro';
        phaseT = 0;
        speak(SETS[beat.set].title, INTRO_MS - 200);
        setStatus(`${SETS[beat.set].title}<span class="mg-step-hint">${SETS[beat.set].keys}</span>`);
        return;
      }
      startBeat();
    }

    function startBeat() {
      phaseT = 0;
      if (beat.kind === 'demo') {
        const t = TECH[beat.tech];
        phase = 'demo';
        padPos = null;
        speak(`${t.name}. WATCH ME.`, 1500);
        setStatus(`Training: ${t.name}<span class="mg-step-hint">Watch the demonstration. ${t.keys}</span>`);
        setMeter(ui, 0);
        return;
      }
      if (beat.kind === 'check') {
        checkTechnique();
        return;
      }
      if (beat.train) repStatus();
      if (beat.practiceRep) {
        const t = TECH[beat.tech];
        setStatus(`${t.name} · window ${(win(t.kind === 'strike' ? strikeWin : t.kind === 'block' ? blockWin : slapWin) / 1000).toFixed(2)} s<span class="mg-step-hint">${t.keys}</span>`);
      }
      if (beat.kind === 'strike') {
        phase = 'ready';
        beat.readyMs = (beat.train && beat.rep < BY_THE_NUMBERS ? 900 : 500) + Math.random() * 700;
        movePad(STRIKES[beat.moves[0]].pad);
      } else if (beat.kind === 'block') {
        phase = 'windup';
        padPos = null;
        beat.dur = (750 + Math.random() * 400) * (beat.winScale > 1.3 ? 1.4 : 1);
      } else {
        phase = 'sweep';
        padPos = null;
        beat.dur = beat.winScale > 1.3 ? 800 : 550;
        speak(beat.train && beat.rep < BY_THE_NUMBERS ? 'TUCK YOUR CHIN.' : 'BREAKFALL!', 700);
      }
    }

    function checkTechnique() {
      const t = TECH[beat.tech];
      const log = reps[beat.tech];
      const good = log.filter(v => v >= GOOD_REP).length;
      prof[beat.tech] = good / log.length;
      phase = 'result';
      phaseT = 0;
      if (good >= NEED_GOOD) {
        speak(good === log.length ? 'OUTSTANDING.' : 'YOU GOT IT.', 900);
        flashResult(ui, 'hit', `${t.name}: LEARNED`);
      } else if (retries[beat.tech] < MAX_RETRIES) {
        retries[beat.tech]++;
        const extra = [0, 1].map(i => repBeat(beat.tech, log.length + i, 1));
        beats.splice(bi + 1, 0, ...extra, { train: true, tech: beat.tech, kind: 'check' });
        speak('AGAIN!', 900, RED);
        flashResult(ui, 'miss', `${t.name}: ${good}/${NEED_GOOD}, AGAIN`);
      } else {
        speak('KEEP WORKING IT.', 900, RED);
        flashResult(ui, 'miss', `${t.name}: NOT YET`);
      }
    }

    function movePad(pos) {
      padFrom = padPos;
      padPos = pos;
      padMoveT = PAD_MOVE_MS;
    }

    function scoreBeat(value, text, good) {
      const v = Math.max(0, Math.min(1, value));
      if (practice) {
        streak = v >= (beat.practiceRep ? GOOD_REP : 0.6) ? streak + 1 : 0;
        best[mode] = Math.max(best[mode] ?? 0, streak);
        setMeter(ui, Math.min(1, streak / 10));
        setCounter();
      } else if (beat.train) {
        reps[beat.tech].push(v);
        repStatus();
      } else {
        scores.push(v);
        setMeter(ui, scores.reduce((a, b) => a + b, 0) / drillCount);
      }
      flashResult(ui, good ? 'hit' : 'miss', text);
      phase = 'result';
      phaseT = 0;
    }

    function strikeFeedback() {
      const avg = beat.powers.reduce((a, b) => a + b, 0) / beat.moves.length;
      const label = avg >= 0.85 ? 'SHARP!' : avg >= 0.6 ? 'GOOD.' : avg > 0 ? 'HARDER!' : beat.fault ?? 'TOO SLOW!';
      if (!beat.fault || avg > 0) speak(label, 800, avg >= 0.6 ? EYE : RED);
      scoreBeat(avg, label, avg >= 0.6);
    }

    function advanceMove(power) {
      beat.powers.push(power);
      beat.i++;
      if (beat.i >= beat.moves.length) {
        strikeFeedback();
        return;
      }
      movePad(STRIKES[beat.moves[beat.i]].pad);
      phaseT = 0;
    }

    function press(code) {
      if (done || !beat) return;
      if (beat.kind === 'strike') {
        const id = KEY_STRIKE[code];
        if (!id) return;
        if (phase === 'ready') {
          beat.fault = 'WAIT FOR IT!';
          speak('WAIT FOR IT!', 900, RED);
          throwStrike(id, false);
          scoreBeat(0, 'WAIT FOR IT!', false);
          return;
        }
        if (phase !== 'window') return;
        const want = beat.moves[beat.i];
        if (id !== want) {
          beat.fault = 'WRONG STRIKE!';
          speak('WRONG STRIKE!', 800, RED);
          throwStrike(id, false);
          advanceMove(0);
          return;
        }
        const q = 1 - Math.min(1, phaseT / win(strikeWin)) * 0.45;
        const learned = beat.train ? 0 : prof[id] * 0.1;
        const power = Math.min(1, q * (0.75 + 0.25 * strT) + learned + Math.random() * 0.04);
        throwStrike(id, true, power);
        advanceMove(power);
      } else if (beat.kind === 'block') {
        const height = BLOCK_KEYS[code];
        if (!height || phase !== 'windup' || beat.pressed) return;
        beat.pressed = true;
        anim.block = height;
        anim.blockT = 0;
        if (beat.feint) {
          speak('FLINCH!', 900, RED);
          scoreBeat(0, 'FLINCHED AT A FEINT', false);
          return;
        }
        const impact = beat.dur * 0.97;
        if (phaseT < impact - win(blockWin)) {
          speak('TOO EARLY!', 900, RED);
          anim.recoil = 350;
          scoreBeat(0, 'TOO EARLY', false);
        } else if (height !== beat.height) {
          speak(beat.height === 'high' ? 'HIGH!' : 'LOW!', 900, RED);
          anim.recoil = 350;
          scoreBeat(0, 'WRONG BLOCK', false);
        } else {
          star(you.x + 12, height === 'high' ? 27 : 50, true);
          speak('GOOD BLOCK.', 800);
          scoreBeat(1, 'BLOCKED', true);
        }
      } else if (beat.kind === 'fall') {
        if (code !== 'Space' || beat.pressed || (phase !== 'falling' && phase !== 'down')) return;
        beat.pressed = true;
        const at = phase === 'down' ? FALL_MS + phaseT : phaseT;
        if (at < FALL_MS - win(slapWin)) {
          speak('TOO SOON!', 900, RED);
          scoreBeat(0.2, 'SLAPPED TOO SOON', false);
        } else {
          fall.slap = 600;
          speak('GOOD FALL.', 800);
          scoreBeat(1, 'BREAKFALL', true);
        }
      }
    }

    function throwStrike(id, landed, power = 0) {
      anim.strike = id;
      anim.strikeT = 0;
      if (landed) {
        anim.pop = 3;
        const at = { straight: [18, 35], hook: [13, 30], upper: [12, 29] }[STRIKES[id].pad];
        star(you.x + at[0], at[1], power >= 0.85);
      }
    }

    function star(x, y, big) {
      anim.star = 160;
      anim.starBig = big;
      anim.starAt = [x, y];
    }

    function finishPractice() {
      done = true;
      phase = 'done';
      padPos = null;
      fall.k = 0;
      speak('FALL OUT.', 1400);
      const bests = Object.entries(best).filter(([, n]) => n > 0)
        .map(([id, n]) => `${id === 'drill' ? 'Mixed drill' : TECH[id].name} ${n}`);
      setStatus(`Best streaks: ${bests.length ? bests.join(' · ') : 'none yet'}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        resolve({ practice: true, best });
      }, 2200);
    }

    function finish() {
      if (practice) { finishPractice(); return; }
      done = true;
      phase = 'done';
      const score = scores.reduce((a, b) => a + b, 0) / drillCount;
      const learned = TECHS.filter(t => reps[t.id].filter(v => v >= GOOD_REP).length >= NEED_GOOD).length;
      speak(score >= 0.8 ? 'OUTSTANDING.' : score >= 0.6 ? 'GOOD TO GO.' : 'AGAIN TOMORROW.', 1600);
      setStatus(`Drill: ${Math.round(score * 100)}% · techniques learned ${learned}/${TECHS.length}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['strength', 'dexterity'], {
          score, learned, techniques: TECHS.length, proficiency: prof, strikeWindowMs: strikeWin, blockWindowMs: blockWin
        }));
      }, 1700);
    }

    const onKey = (e) => {
      if (!ALL_KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      press(e.code);
    };
    window.addEventListener('keydown', onKey);
    menu?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pick]');
      if (b && !done) selectMode(b.dataset.pick);
    });

    function update(dt) {
      phaseT += dt;
      say.ms -= dt;
      padMoveT = Math.max(0, padMoveT - dt);
      anim.pop = Math.max(0, anim.pop - dt * 0.02);
      anim.star = Math.max(0, anim.star - dt);
      anim.recoil = Math.max(0, anim.recoil - dt);
      fall.slap = Math.max(0, fall.slap - dt);
      if (anim.strike) {
        anim.strikeT += dt;
        if (anim.strikeT >= STRIKE_ANIM_MS) anim.strike = null;
      }
      if (anim.block) {
        anim.blockT += dt;
        if (anim.blockT >= BLOCK_ANIM_MS) anim.block = null;
      }

      switch (phase) {
        case 'stance':
          if (phaseT < 30) speak('BASIC WARRIOR STANCE!', 1300);
          if (phaseT >= 1400) nextBeat();
          break;
        case 'intro':
          if (phaseT >= INTRO_MS) startBeat();
          break;
        case 'demo':
          if (phaseT >= DEMO_MS) nextBeat();
          break;
        case 'ready':
          if (phaseT >= beat.readyMs) {
            phase = 'window';
            phaseT = 0;
            speak(`${beat.moves.map(m => STRIKES[m].call).join(', ')}!`, win(strikeWin) + 300);
          }
          break;
        case 'window':
          if (phaseT >= win(strikeWin)) {
            beat.fault = beat.fault ?? 'TOO SLOW!';
            advanceMove(0);
          }
          break;
        case 'windup':
          if (beat.feint) {
            if (phaseT >= beat.dur + 250 && !beat.pressed) {
              speak('GOOD. NO FLINCH.', 800);
              scoreBeat(1, 'HELD AGAINST THE FEINT', true);
            }
          } else if (!beat.pressed && phaseT >= beat.dur * 0.97 + 90) {
            beat.pressed = true;
            anim.recoil = 400;
            speak(beat.height === 'high' ? 'BLOCK HIGH!' : 'BLOCK LOW!', 900, RED);
            scoreBeat(0, 'TOOK THE HIT', false);
          }
          break;
        case 'sweep':
          if (phaseT >= beat.dur) { phase = 'falling'; phaseT = 0; }
          break;
        case 'falling':
          fall.k = Math.min(1, phaseT / FALL_MS);
          if (phaseT >= FALL_MS) { phase = 'down'; phaseT = 0; }
          break;
        case 'down':
          if (!beat.pressed && phaseT >= 110) {
            beat.pressed = true;
            speak('SLAP THE DECK!', 900, RED);
            scoreBeat(0, 'NO SLAP', false);
            phase = 'resultDown';
            phaseT = 0;
          }
          break;
        case 'result':
          if (beat.kind === 'fall') {
            if (fall.k < 1) fall.k = Math.min(1, fall.k + dt / FALL_MS);
            if (phaseT >= RESULT_MS + 300) { phase = 'rise'; phaseT = 0; }
          } else if (phaseT >= (beat.kind === 'check' ? RESULT_MS + 400 : RESULT_MS)) nextBeat();
          break;
        case 'resultDown':
          if (phaseT >= RESULT_MS) { phase = 'rise'; phaseT = 0; }
          break;
        case 'rise':
          fall.k = Math.max(0, 1 - phaseT / 450);
          if (phaseT >= 450) { fall.k = 0; nextBeat(); }
          break;
        default:
          break;
      }
    }

    function render() {
      drawPit(g);
      // Instructor
      let maiPose = GUARD;
      let maiFall = null;
      if (beat?.kind === 'demo' && phase === 'demo') {
        const d = demoPose(beat.tech, phaseT);
        if (d.fall !== undefined) maiFall = d;
        else maiPose = d;
      } else if (beat?.kind === 'block' && (phase === 'windup' || phase === 'result')) {
        const k = Math.min(1, (phase === 'windup' ? phaseT : beat.dur) / beat.dur);
        maiPose = attackPose(beat.height, k, beat.feint);
      } else if (padPos) {
        maiPose = { lead: [9, 36], rear: [8, 38] };
      }
      const sweeping = beat?.kind === 'fall' && phase === 'sweep';
      const sweepK = sweeping ? Math.min(1, phaseT / beat.dur) : 0;
      if (maiFall && maiFall.fall > 0) {
        drawFallen(g, { ...mai, ...GUARD }, maiFall.fall, maiFall.slap ? 1 : 0);
      } else {
        drawFighter(g, {
          ...mai, ...maiPose,
          mouth: say.ms > 0,
          frontFoot: sweeping ? [lerp(8, 30, Math.sin(sweepK * Math.PI / 2)), GROUND - Math.round(Math.sin(sweepK * Math.PI) * 3)] : undefined
        });
      }
      if (padPos && beat?.kind === 'strike') {
        const pos = padMoveT > 0 && padFrom ? padFrom : padPos;
        drawPadHeld(g, mai, you.x, pos, Math.round(anim.pop));
      }

      // You
      const rec = anim.recoil > 0 ? -Math.round(Math.sin((anim.recoil / 400) * Math.PI) * 3) : 0;
      if (fall.k > 0) {
        drawFallen(g, { ...you, x: you.x + rec }, fall.k, fall.slap);
      } else {
        let pose = GUARD;
        if (anim.strike) pose = strikePose(anim.strike, anim.strikeT / STRIKE_ANIM_MS);
        else if (anim.block) pose = blockPose(anim.block, anim.blockT / BLOCK_ANIM_MS);
        drawFighter(g, { ...you, ...pose, x: you.x + rec });
      }
      if (anim.star > 0) impactStar(g, anim.starAt[0], anim.starAt[1], anim.starBig);

      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(1, Math.min(W - w - 1, mai.x - w + 8)), y: 4, tailX: mai.x - 2, color: say.color });
      }
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        else say.ms -= dt;
        render();
      }
    });
    setStatus(`MCMAP Tan Belt<span class="mg-step-hint">${practice ? 'Free practice.' : 'Training period, then the graded drill.'} Dexterity sets your timing (${(strikeWin / 1000).toFixed(2)} s to strike); strength is your power.</span>`);
  });
}

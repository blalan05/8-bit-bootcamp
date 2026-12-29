/**
 * Buddy aid, Tactical Combat Casualty Care. A Marine is down in the open under fire: hold D to drag him behind the
 * sandbags (standing still in the open gets him hit). Behind cover, read his body and work MARCH in order:
 * 1 tourniquet (bright blood spurting from a limb: Space twists the windlass, L locks it), 2 airway (blue lips,
 * snoring), 3 chest seal (bubbling chest wound, apply as the chest goes down), 4 pressure dressing (dark blood
 * oozing: hold Space for pressure), 5 hypothermia wrap (shivering). Wrong order or a treatment he does not need
 * wastes time. His life drains with every untreated wound; at zero he dies. Lose two of three and you fail.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const TREAT_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
const KEYS = ['KeyD', 'Space', 'KeyL', ...TREAT_KEYS];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const CAMO = '#6b7350';
const CAMO_SPOTS = ['#4a5236', '#8a7d5a', '#2e3424'];
const BOOT = '#6e5a3a';
const BLOOD = '#e0201c';
const BLOOD_D = '#6a0a0a';
/** The world is drawn at 2x: 80 x 40 world pixels; the HUD is drawn at 1x on top */
const SCALE = 2;
const WW = W / SCALE;
const G = 30;
const COVER_X = 22;
const WALL_X = 64;
const WALL_ROWS = 6;

const DRAG_SPEED = 0.005;
const STILL_HIT_MS = 1000;
const HIT_DAMAGE = 8;
const APPLY_MS = 900;
const TWISTS = 6;
const LOCK_MS = 2000;
const AIRWAY_MS = 1200;
const SEAL_MS = 800;
const DRESS_MS = 2500;
const WRAP_MS = 1000;
const MISTAKE_MS = 1000;
const BREATH_MS = 2400;
const END_MS = 2600;

/** MARCH order; drain is life per second while untreated */
const TREATS = [
  { id: 'tq', label: 'TQ', march: 'BLEEDING', drain: 4.5 },
  { id: 'airway', label: 'AIR', march: 'AIRWAY', drain: 2.2 },
  { id: 'seal', label: 'SEAL', march: 'BREATHING', drain: 2.2 },
  { id: 'dress', label: 'DRESS', march: 'CIRCULATION', drain: 0.9 },
  { id: 'wrap', label: 'WARM', march: 'HYPOTHERMIA', drain: 0.5 }
];
const TREAT = Object.fromEntries(TREATS.map((tr, i) => [tr.id, { ...tr, index: i }]));
const SKINS = ['#e0b08a', '#c08a60', '#8a5a3a', '#f0c8a0', '#6a4428'];

const limb = () => (Math.random() < 0.5 ? 'leg' : 'arm');
const PRACTICE = { start: 6, life: 90, fire: false, practice: true, injuries: () => [{ id: 'tq', limb: 'leg' }, { id: 'wrap' }] };
const RUN = [
  { start: -4, life: 85, fire: true, injuries: () => [{ id: 'tq', limb: 'leg' }, { id: 'wrap' }] },
  { start: 0, life: 82, fire: true, injuries: () => [{ id: 'tq', limb: 'arm' }, { id: 'seal' }] },
  { start: -8, life: 80, fire: true, injuries: () => [{ id: 'airway' }, { id: 'dress', limb: limb() }, { id: 'wrap' }] }
];

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runBuddyAid(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Buddy Aid',
      hint: '<strong>D</strong> drag to cover · <strong>1</strong>-<strong>5</strong> treat in MARCH order · <strong>Space</strong> twist or press · <strong>L</strong> lock the tourniquet'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const strT = clamp((speedFor(character, ['strength']) - 0.7) / 0.6, 0, 1);
    const dragSpeed = DRAG_SPEED * (1 + 0.4 * strT);
    const handMul = 1 - 0.3 * dexT;
    const drainMul = 1 - 0.25 * intT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let C = null;
    let runIdx = -1;
    let dHeld = false;
    let spaceHeld = false;
    const results = [];
    const parts = [];
    const shots = [];
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    function showBrief(title, lines, onReady) {
      phase = 'brief';
      brief = { onReady };
      setStatus(`${title}<span class="mg-step-hint">${lines.join('<br>')}</span>`);
      if (ui.progress) ui.progress.textContent = 'Instruction period';
      replyRow.innerHTML = '<button type="button" class="btn mg-reply">READY (Space)</button>';
      replyRow.querySelector('button').addEventListener('click', readyUp);
    }

    function readyUp() {
      if (phase !== 'brief' || !brief) return;
      const next = brief.onReady;
      brief = null;
      replyRow.innerHTML = '';
      next();
    }

    const TREAT_LINES = [
      '<strong>1 TQ</strong>: bright blood <strong>spurting</strong> from an arm or leg. Tap <strong>Space</strong> to twist the windlass until it stops, then <strong>L</strong> to lock it or it slips.',
      '<strong>2 AIR</strong>: <strong>blue lips</strong> and snoring. Nasal airway.',
      '<strong>3 SEAL</strong>: <strong>bubbling hole</strong> in the chest. Press it as the chest <strong>goes down</strong>.',
      '<strong>4 DRESS</strong>: dark blood <strong>oozing</strong>. <strong>Hold Space</strong> to keep pressure until it is wrapped.',
      '<strong>5 WARM</strong>: <strong>shivering</strong>. Hypothermia wrap.'
    ];

    function briefPractice() {
      showBrief('Buddy aid: care under fire', [
        'A Marine is down in the open. Under fire the best medicine is <strong>cover</strong>: <strong>hold D</strong> to drag him behind the sandbags. Stopping in the open gets him hit.',
        'Behind cover, read his body and work <strong>MARCH</strong> top to bottom, skipping what he does not have:',
        ...TREAT_LINES,
        'Wrong order or a treatment he does not need wastes time while he bleeds. Practice: no fire, he cannot die.'
      ], () => startCasualty(PRACTICE));
    }

    function briefRun() {
      showBrief('Buddy aid: three casualties', [
        'Three Marines down, one at a time, <strong>under fire</strong>. His life bar drains for every untreated wound. At zero he dies.',
        'Drag him to cover with <strong>D</strong>, then MARCH:',
        ...TREAT_LINES,
        '<strong>Lose two and you fail.</strong> Fast tourniquets and no wasted treatments score best.'
      ], () => {
        runIdx = 0;
        startCasualty(RUN[0]);
      });
    }

    function startCasualty(spec) {
      phase = 'cas';
      dHeld = false;
      spaceHeld = false;
      parts.length = 0;
      shots.length = 0;
      C = {
        spec, practice: !!spec.practice, fire: spec.fire, cx: spec.start, trail: spec.start,
        life: spec.life, injuries: spec.injuries().map(i => ({ ...i, done: false })),
        skin: SKINS[Math.floor(Math.random() * SKINS.length)],
        inCover: false, ms: 0, stillMs: 0, errors: 0, hits: 0, tqMs: null, action: null, lock: 0,
        dead: false, stable: false, endMs: 0, pulse: 0, drip: 0, shotMs: 400
      };
      speak(C.fire ? 'MARINE DOWN! DRAG HIM!' : 'DRAG HIM TO COVER.', 2200, C.fire ? RED : EYE);
    }

    const injury = id => C.injuries.find(i => i.id === id);
    const open = id => { const i = injury(id); return !!i && !i.done; };
    const exhaling = () => (C.ms % BREATH_MS) >= BREATH_MS / 2;

    function mistake(text) {
      C.errors++;
      C.lock = MISTAKE_MS;
      speak(text, 1600, RED);
    }

    function tryTreat(index) {
      if (C.dead || C.stable || C.action) return;
      if (C.lock > 0) return;
      if (!C.inCover) { mistake('COVER FIRST!'); return; }
      const tr = TREATS[index];
      const inj = injury(tr.id);
      if (!inj) { mistake('HE DOES NOT NEED THAT!'); return; }
      if (inj.done) { mistake('ALREADY DONE!'); return; }
      const earlier = TREATS.slice(0, index).find(e => open(e.id));
      if (earlier) { mistake(`${earlier.march} FIRST!`); return; }
      if (tr.id === 'seal' && !exhaling()) { mistake('ON THE EXHALE!'); return; }
      const ms = { tq: APPLY_MS, airway: AIRWAY_MS, seal: SEAL_MS, dress: 0, wrap: WRAP_MS }[tr.id] * handMul;
      C.action = { id: tr.id, stage: tr.id === 'tq' ? 'apply' : tr.id === 'dress' ? 'press' : 'work', ms: 0, need: ms, twists: 0 };
    }

    function complete(id) {
      injury(id).done = true;
      C.action = null;
      if (id === 'tq') C.tqMs = C.ms;
      const words = { tq: 'BLEEDING STOPPED.', airway: 'AIRWAY IN.', seal: 'CHEST SEALED.', dress: 'DRESSING ON.', wrap: 'WRAPPED.' };
      if (C.injuries.every(i => i.done)) {
        C.stable = true;
        C.endMs = END_MS;
        speak('STABLE. CASEVAC UP.', END_MS, EYE);
      } else speak(words[id], 1100);
    }

    function endCasualty() {
      if (C.practice) {
        briefRun();
        return;
      }
      const tqPenalty = C.tqMs === null ? 0 : 0.25 * clamp((C.tqMs - 12000) / 20000, 0, 1);
      const score = C.dead ? 0 : clamp(1 - 0.08 * C.errors - 0.05 * C.hits - tqPenalty, 0.55, 1);
      results.push({ dead: C.dead, errors: C.errors, hits: C.hits, tqMs: C.tqMs, score });
      runIdx++;
      if (runIdx < RUN.length) startCasualty(RUN[runIdx]);
      else finish();
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      for (const p of parts) {
        p.ms -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.grav ?? 0.00006) * dt;
        if (p.pool && p.y >= G) { p.ms = 0; C && (C.pool = (C.pool ?? 0) + 0.15); }
      }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].ms <= 0) parts.splice(i, 1);
      for (let i = shots.length - 1; i >= 0; i--) if ((shots[i].ms -= dt) <= 0) shots.splice(i, 1);
      if (phase !== 'cas' || !C) return;
      if (C.dead || C.stable) {
        C.endMs -= dt;
        updateFire(dt);
        if (C.endMs <= 0) endCasualty();
        return;
      }
      C.ms += dt;
      C.lock = Math.max(0, C.lock - dt);

      if (!C.inCover) {
        if (dHeld) {
          C.cx = Math.min(COVER_X, C.cx + dragSpeed * dt);
          C.stillMs = 0;
          if (C.cx >= COVER_X) {
            C.inCover = true;
            dHeld = false;
            speak(C.practice ? 'IN COVER. MARCH.' : 'IN COVER! MARCH!', 1500);
          }
        } else if (C.fire) {
          C.stillMs += dt;
          if (C.stillMs >= STILL_HIT_MS) {
            C.stillMs -= STILL_HIT_MS;
            C.life -= HIT_DAMAGE;
            C.hits++;
            speak('HE IS HIT! MOVE!', 1300, RED);
            burst(C.cx + 22, G - 7, BLOOD, 6);
          }
        }
      }

      const A = C.action;
      if (A) {
        A.ms += dt;
        if (A.stage === 'apply' && A.ms >= A.need) { A.stage = 'twist'; A.ms = 0; }
        else if (A.stage === 'lock' && A.ms >= LOCK_MS) {
          A.stage = 'twist';
          A.twists = Math.floor(TWISTS / 2);
          A.ms = 0;
          C.errors++;
          speak('IT SLIPPED! LOCK IT!', 1600, RED);
        } else if (A.stage === 'work' && A.ms >= A.need) complete(A.id);
        else if (A.stage === 'press') {
          if (spaceHeld) {
            A.held = (A.held ?? 0) + dt;
            if (A.held >= DRESS_MS * handMul) complete('dress');
          }
        }
      }

      let drain = 0;
      for (const inj of C.injuries) {
        if (inj.done) continue;
        let d = TREAT[inj.id].drain;
        if (inj.id === 'tq' && A && A.id === 'tq') d *= 1 - A.twists / TWISTS;
        if (inj.id === 'dress' && A && A.id === 'dress' && spaceHeld) d *= 0.3;
        drain += d;
      }
      C.life -= drain * (C.practice ? 0.4 : 1) * drainMul * dt / 1000;
      if (C.practice) C.life = Math.max(10, C.life);

      bleedFx(dt);
      updateFire(dt);
      if (!C.inCover) C.trail = Math.min(C.trail, C.cx);

      if (C.life <= 0) {
        C.life = 0;
        C.dead = true;
        C.action = null;
        C.endMs = END_MS;
        speak('HE IS GONE.', END_MS, RED);
      }
    }

    function burst(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        parts.push({ x, y, vx: (Math.random() - 0.5) * 0.02, vy: -0.012 - Math.random() * 0.015, ms: 500, color });
      }
    }

    function bleedFx(dt) {
      const tq = injury('tq');
      if (tq && !tq.done) {
        let k = 1;
        if (C.action?.id === 'tq') k = 1 - C.action.twists / TWISTS;
        C.pulse += dt;
        if (C.pulse >= 700) {
          C.pulse -= 700;
          const w = woundAt(tq.limb);
          const n = Math.round(5 * k);
          for (let i = 0; i < n; i++) {
            parts.push({ x: w.x, y: w.y - 1, vx: -0.002 + Math.random() * 0.006, vy: -0.022 * k - Math.random() * 0.006, ms: 1400, color: BLOOD, pool: true });
          }
        }
      }
      const dr = injury('dress');
      if (dr && !dr.done) {
        C.drip += dt;
        if (C.drip >= 900) {
          C.drip -= 900;
          const w = woundAt(dr.limb);
          parts.push({ x: w.x, y: w.y + 1, vx: 0, vy: 0.005, ms: 1400, color: BLOOD_D, pool: true });
        }
      }
    }

    function updateFire(dt) {
      if (!C.fire) return;
      C.shotMs -= dt;
      if (C.shotMs > 0) return;
      C.shotMs = 250 + Math.random() * 500;
      const exposed = !C.inCover && !C.dead && !C.stable;
      const ix = exposed ? clamp(C.cx - 8 + Math.random() * 30, -2, COVER_X) : WALL_X + 1 + Math.random() * 10;
      const iy = exposed ? G - 3 + Math.random() * 5 : G - 18;
      shots.push({ y0: 4 + Math.random() * 2, x1: ix, y1: iy, ms: 90 });
      for (let i = 0; i < 4; i++) {
        parts.push({ x: ix, y: iy, vx: (Math.random() - 0.5) * 0.015, vy: -0.012 - Math.random() * 0.01, ms: 450, color: exposed ? '#c8b48a' : '#d8c8a0', grav: 0.00006 });
      }
    }

    // ------------------------------------------------------------------ drawing

    function line(x0, y0, x1, y1, color, w = 1) {
      const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) px(g, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, color, w, w);
    }

    function camo(x, y, w, h, base = CAMO, spots = CAMO_SPOTS) {
      px(g, x, y, base, w, h);
      for (let yy = 0; yy < h; yy++) {
        for (let xx = 0; xx < w; xx++) {
          const ax = Math.round(x) + xx;
          const ay = y + yy;
          const hsh = (ax * 7 + ay * 13) % 11;
          if (hsh < 3) px(g, ax, ay, spots[hsh], 1, 1);
        }
      }
    }
    const backCamo = (x, y, w, h) => camo(x, y, w, h, '#545c3e', ['#3a412a', '#6e6446', '#242a1c']);

    function woundAt(which) {
      const x0 = Math.round(C.cx);
      return which === 'arm' ? { x: x0 + 18, y: G - 3 } : { x: x0 + 8, y: G - 5 };
    }

    function tqAt(which) {
      const x0 = Math.round(C.cx);
      return which === 'arm' ? { x: x0 + 24, y: G - 3, h: 3 } : { x: x0 + 13, y: G - 5, h: 5 };
    }

    function drawScene() {
      px(g, 0, 0, '#8a9aa8', WW, 20);
      px(g, 0, 17, '#4a5a3a', WW, 3);
      for (let x = 0; x < WW; x++) {
        const h = 1 + ((x * 7 + (x >> 2) * 3) % 5) + (Math.sin(x / 4) > 0.3 ? 1 : 0);
        px(g, x, 17 - h, x % 9 < 4 ? '#4a5a3a' : '#435234', 1, h);
      }
      px(g, 0, 20, '#8a7652', WW, 20);
      for (let i = 0; i < 24; i++) px(g, (i * 23) % WW, 21 + ((i * 7) % 18), '#7a6846', 1, 1);
      // Sandbag wall
      const ww = 12;
      for (let row = 0; row < WALL_ROWS; row++) {
        const y = G - 3 - row * 3;
        const off = row % 2 ? 2 : 0;
        for (let x = WALL_X + off - 2; x < WALL_X + ww; x += 4) {
          const bx = Math.max(WALL_X, x);
          const bw = Math.min(x + 4, WALL_X + ww) - bx;
          if (bw <= 1) continue;
          px(g, bx, y, '#7a6a4a', bw, 3);
          px(g, bx, y, '#b8a074', bw - 1, 2);
          px(g, bx + 1, y, '#c8b084', bw - 2, 1);
        }
      }
    }

    function drawCasualty() {
      const x0 = Math.round(C.cx);
      const inj = id => injury(id);
      const cold = inj('wrap') && !inj('wrap').done && !C.dead;
      const sx = cold && Math.floor(t / 90) % 2 ? 1 : 0;
      const X = x0 + sx;
      const skin = C.dead ? '#9a9a98' : C.skin;
      const phase01 = (C.ms % BREATH_MS) / BREATH_MS;
      const rise = C.dead ? 0 : Math.round(Math.sin(phase01 * Math.PI * 2) > 0 ? Math.sin(phase01 * Math.PI * 2) * 2 : 0);

      // Blood trail and pool
      if (!C.inCover || C.trail < x0) px(g, Math.round(C.trail) + 8, G, BLOOD_D, Math.max(0, x0 - Math.round(C.trail)), 1);
      const pool = Math.min(18, Math.round(C.pool ?? 0));
      if (pool > 0) px(g, x0 + 4, G, BLOOD_D, pool, 2);

      // Boots (toes up), trousers, belt
      px(g, X, G - 6, BOOT, 3, 6);
      px(g, X, G - 6, '#4a3c28', 3, 1);
      px(g, X - 1, G - 6, '#2a2218', 1, 6);
      camo(X + 3, G - 5, 12, 5);
      px(g, X + 15, G - 6, '#a08a5c', 1, 6);
      // Blouse with breathing
      camo(X + 16, G - 7, 11, 7);
      if (rise) camo(X + 18, G - 7 - rise, 7, rise);
      // Arm along the side, hand at the hip
      camo(X + 13, G - 3, 14, 3);
      px(g, X + 13, G - 3, '#4a5236', 14, 1);
      px(g, X + 11, G - 3, skin, 2, 2);
      // Neck and head, face up
      px(g, X + 27, G - 3, skin, 1, 2);
      px(g, X + 28, G - 5, skin, 5, 5);
      px(g, X + 28, G - 1, '#2a2018', 5, 1);
      px(g, X + 32, G - 5, '#2a2018', 1, 5);
      px(g, X + 30, G - 6, skin, 1, 1);
      const blue = inj('airway') && !inj('airway').done && !C.dead;
      px(g, X + 29, G - 5, blue ? '#4a6ae0' : '#9a5a4a', 1, 1);
      px(g, X + 31, G - 5, '#2a2018', 1, 1);

      // Wounds and treatments
      const tq = inj('tq');
      if (tq) {
        const w = woundAt(tq.limb);
        px(g, w.x + sx, w.y, '#8a0e0e', 2, 1);
        const A = C.action;
        const showTq = tq.done || (A?.id === 'tq' && A.stage !== 'apply');
        if (showTq) {
          const b = tqAt(tq.limb);
          px(g, b.x + sx, b.y, '#1c1c1c', 2, b.h);
          const tw = tq.done ? TWISTS : A.twists;
          if (tw % 2) px(g, b.x + sx, b.y - 3, '#3a3a3a', 1, 3);
          else px(g, b.x + sx - 1, b.y - 1, '#3a3a3a', 4, 1);
        }
      }
      const dr = inj('dress');
      if (dr) {
        const w = woundAt(dr.limb);
        if (dr.done) px(g, w.x + sx - 1, w.y, '#d8d4c0', 4, dr.limb === 'arm' ? 3 : 5);
        else px(g, w.x + sx, w.y, BLOOD_D, 2, 2);
      }
      const ch = inj('seal');
      if (ch) {
        const hx = X + 21;
        const hy = G - 7 - rise;
        if (ch.done) px(g, hx - 1, hy, '#c8d8e8', 4, 2);
        else {
          px(g, hx, hy, '#3a0606', 2, 1);
          if (!C.dead && exhaling()) {
            const f = Math.floor(t / 150) % 3;
            px(g, hx + (f % 2), hy - 1 - f, '#f0b0b8', 1, 1);
            px(g, hx + 1 - (f % 2), hy - 1, '#ffd8e0', 1, 1);
          }
        }
      }
      const aw = inj('airway');
      if (aw && !aw.done && !C.dead) {
        const f = Math.floor(t / 400) % 4;
        if (f < 3) px(g, X + 29 - f, G - 7 - f * 2, '#e8e8f0', 2, 1);
      }
      if (aw?.done) px(g, X + 30, G - 7, '#e08a3a', 1, 1);
      if (inj('wrap')?.done) {
        px(g, X + 2, G - 8, '#9aa2aa', 26, 8);
        for (let i = 0; i < 6; i++) px(g, X + 4 + i * 4, G - 8 + (i % 3) * 2, '#c8d0d8', 2, 1);
      }
      if (cold) {
        px(g, X - 2, G - 6, '#e8e8f0', 1, 2);
        px(g, X + 35, G - 5, '#e8e8f0', 1, 2);
      }
    }

    function drawRescuer() {
      const x0 = Math.round(C.cx);
      const HELMET = '#5c6440';
      if (!C.inCover) {
        const r = x0 + 37;
        const step = dHeld && Math.floor(t / 200) % 2 ? 1 : 0;
        camo(r - 1, G - 7, 2, 7);
        camo(r + 1 + step, G - 6, 2, 6);
        px(g, r - 2, G - 1, BOOT, 3, 1);
        px(g, r + 1 + step, G - 1, BOOT, 3, 1);
        camo(r - 3, G - 13, 5, 7);
        px(g, r - 5, G - 16, me.skin, 4, 4);
        px(g, r - 6, G - 17, HELMET, 6, 2);
        px(g, r - 5, G - 14, '#14141f', 1, 1);
        line(r - 3, G - 11, x0 + 29, G - 7, CAMO, 1);
        line(r - 2, G - 10, x0 + 30, G - 6, CAMO, 1);
        px(g, x0 + 28, G - 7, me.skin, 2, 1);
        return;
      }
      const kx = x0 + 18;
      const by = G - 3;
      backCamo(kx + 1, by - 6, 5, 4);
      px(g, kx + 5, by - 3, '#3a3020', 2, 1);
      backCamo(kx - 3, by - 13, 6, 8);
      px(g, kx - 3, by - 13, '#3a412a', 1, 8);
      px(g, kx - 4, by - 17, me.skinShade, 4, 4);
      px(g, kx - 5, by - 18, '#4a5234', 6, 2);
      px(g, kx - 4, by - 15, '#14141f', 1, 1);
    }

    function drawRescuerArms() {
      const x0 = Math.round(C.cx);
      const kx = x0 + 18;
      let target = null;
      const A = C.action;
      if (A && !C.dead) {
        const inj = injury(A.id);
        if (A.id === 'tq') {
          const b = tqAt(inj.limb);
          target = { x: b.x, y: b.y - (A.stage === 'twist' && A.twists % 2 ? 3 : 1) };
        } else if (A.id === 'dress') target = woundAt(inj.limb);
        else if (A.id === 'seal') target = { x: x0 + 21, y: G - 8 };
        else if (A.id === 'airway') target = { x: x0 + 30, y: G - 8 };
        else target = { x: x0 + 14 + Math.round(Math.sin(t / 120) * 6), y: G - 8 };
      }
      const sy = G - 14;
      if (target) {
        line(kx - 3, sy, target.x, target.y - 1, '#3a412a', 1);
        line(kx + 1, sy, target.x + 1, target.y - 1, '#3a412a', 1);
        px(g, target.x, target.y - 1, me.skin, 2, 1);
      } else {
        line(kx - 3, sy, kx - 5, G - 8, '#3a412a', 1);
        line(kx + 1, sy, kx + 2, G - 8, '#3a412a', 1);
        px(g, kx - 5, G - 8, me.skin, 1, 1);
        px(g, kx + 2, G - 8, me.skin, 1, 1);
      }
    }

    function render() {
      g.save();
      g.scale(SCALE, SCALE);
      drawScene();
      if (phase === 'cas' && C) {
        if (C.inCover) {
          drawRescuer();
          drawCasualty();
          drawRescuerArms();
        } else {
          drawCasualty();
          drawRescuer();
        }
        for (const p of parts) px(g, p.x, p.y, p.color, 1, 1);
        for (const s of shots) {
          const k = 1 - s.ms / 90;
          const ax = WW - 1 + (s.x1 - WW + 1) * Math.max(0, k - 0.25);
          const ay = s.y0 + (s.y1 - s.y0) * Math.max(0, k - 0.25);
          line(ax, ay, WW - 1 + (s.x1 - WW + 1) * k, s.y0 + (s.y1 - s.y0) * k, '#ffe08a', 1);
        }
      }
      g.restore();
      if (phase !== 'cas' || !C) return;

      // Life bar
      drawPixelText(g, 'LIFE', 2, 2, EYE);
      const lk = clamp(C.life / 100, 0, 1);
      px(g, 20, 2, EYE, 42, 5);
      px(g, 21, 3, lk < 0.3 ? RED : lk < 0.6 ? ACCENT : GO, Math.round(40 * lk), 3);

      // Action key box
      const A = C.action;
      if (!C.dead && !C.stable) {
        const ax = 142;
        if (!C.inCover) drawKeyBox(g, ax, 2, 'D', 'DRAG', dHeld ? GO : (Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0'));
        else if (A?.id === 'tq' && A.stage === 'twist') {
          drawKeyBox(g, ax, 2, 'SPACE', 'TWIST', ACCENT);
          for (let i = 0; i < TWISTS; i++) px(g, ax - 12 + i * 4, 18, i < A.twists ? GO : EYE, 3, 2);
        } else if (A?.id === 'tq' && A.stage === 'lock') drawKeyBox(g, ax, 2, 'L', 'LOCK', Math.floor(t / 150) % 2 ? GO : ACCENT);
        else if (A?.id === 'dress') {
          drawKeyBox(g, ax, 2, 'SPACE', 'HOLD', spaceHeld ? GO : ACCENT);
          px(g, ax - 14, 18, EYE, 28, 3);
          px(g, ax - 13, 19, GO, Math.round(26 * clamp((A.held ?? 0) / (DRESS_MS * handMul), 0, 1)), 1);
        } else if (A) {
          px(g, ax - 14, 4, EYE, 28, 3);
          px(g, ax - 13, 5, GO, Math.round(26 * clamp(A.ms / A.need, 0, 1)), 1);
        }
      }

      // Treatment keys
      TREATS.forEach((tr, i) => {
        const inj = injury(tr.id);
        let fill = ACCENT;
        if (inj?.done) fill = GO;
        else if (!C.inCover || C.action || C.lock > 0 || C.dead || C.stable) fill = GREY;
        drawKeyBox(g, 16 + i * 28, 64, String(i + 1), tr.label, fill);
      });

      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(66 - bw / 2, 1, 126 - bw);
        drawBubble(g, say.text, { x: bx, y: 11, color: say.color === RED ? '#b01010' : EYE, tailX: bx + 4 });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || phase !== 'cas' || !C) return;
      const head = C.practice ? 'Practice casualty' : `Casualty ${runIdx + 1} of ${RUN.length}`;
      let hint;
      const A = C.action;
      if (C.dead) hint = 'He bled out.';
      else if (C.stable) hint = 'Stable. CASEVAC inbound.';
      else if (!C.inCover) hint = `<strong>Hold D</strong> to drag him behind the sandbags.${C.fire ? ' Stop in the open and he gets hit.' : ''}`;
      else if (A?.id === 'tq' && A.stage === 'apply') hint = 'Tourniquet going on, high and tight...';
      else if (A?.id === 'tq' && A.stage === 'twist') hint = '<strong>Tap Space</strong> to twist the windlass until the spurting stops.';
      else if (A?.id === 'tq' && A.stage === 'lock') hint = '<strong>Press L</strong> to lock the windlass before it slips!';
      else if (A?.id === 'dress') hint = '<strong>Hold Space</strong>: keep pressure on the wound.';
      else if (A) hint = 'Working...';
      else hint = 'Read him: spurting, blue lips, bubbling chest, oozing, shivering. Treat with <strong>1</strong>-<strong>5</strong> in MARCH order.';
      setStatus(`${head}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        const saved = results.filter(r => !r.dead).length;
        const lost = results.length - saved;
        ui.progress.textContent = C.practice
          ? 'Instruction period · not scored'
          : `Life ${Math.max(0, Math.round(C.life))} · saved ${saved} · lost ${lost} · lose 2 and you fail`;
      }
      setMeter(ui, clamp(C.life / 100, 0, 1));
    }

    // ------------------------------------------------------------------ input

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if (phase !== 'cas' || !C || C.dead || C.stable) return;
      if (e.code === 'KeyD') {
        dHeld = !C.inCover;
        return;
      }
      const A = C.action;
      if (e.code === 'Space') {
        spaceHeld = true;
        if (A?.id === 'tq' && A.stage === 'twist') {
          A.twists++;
          if (A.twists >= TWISTS) { A.stage = 'lock'; A.ms = 0; }
        }
        return;
      }
      if (e.code === 'KeyL') {
        if (A?.id === 'tq' && A.stage === 'lock') complete('tq');
        return;
      }
      const idx = TREAT_KEYS.indexOf(e.code);
      if (idx >= 0) tryTreat(idx);
    };
    const onUp = (e) => {
      if (!KEYS.includes(e.code) || done) return;
      if (e.code === 'KeyD') dHeld = false;
      if (e.code === 'Space') {
        spaceHeld = false;
        const A = C?.action;
        if (A?.id === 'dress' && (A.held ?? 0) > 0) {
          A.held = 0;
          speak('KEEP PRESSURE!', 1300, RED);
        }
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefPractice();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        updateHud();
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const lost = results.filter(r => r.dead).length;
      const avg = results.reduce((s, r) => s + r.score, 0) / results.length;
      const failed = lost >= 2;
      const score = failed ? Math.min(avg, 0.3) : Math.max(avg, 0.5);
      const errors = results.reduce((s, r) => s + r.errors, 0);
      const tqs = results.filter(r => r.tqMs !== null && !r.dead).map(r => `${(r.tqMs / 1000).toFixed(0)} s`);
      setStatus(`${failed ? '<span style="color:#ff6b6b">FAILED: two Marines lost</span>' : lost ? 'Passed: one Marine lost' : 'All three Marines saved'}`
        + `<span class="mg-step-hint">${errors} wasted treatment${errors === 1 ? '' : 's'}${tqs.length ? ` · bleeding stopped at ${tqs.join(', ')}` : ''}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'PASSED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence'], {
          casualties: results.length, lost, saved: results.length - lost, errors, passed: !failed, score
        }));
      }, 2600);
    }
  });
}

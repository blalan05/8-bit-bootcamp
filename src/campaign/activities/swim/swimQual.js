/**
 * Swim Qualification (water survival, basic), three events in the pool:
 *  1. Tower: abandon-ship jump. Hold Space to take the position (hand over nose and mouth, arm
 *     across the chest, legs together), D to step off on "GO!", keep holding until you are under.
 *  2. Swim 50 m, down and back: J/L pull the left/right arm, alternating in rhythm (rushing
 *     splashes and slows you). Air runs down face-down; I breathes, but only as the right arm (L)
 *     pulls. W flip-turns over the T at the far end.
 *  3. Tread water ("four minutes"): alternate A/D kicks to keep your mouth above the surface
 *     without kicking yourself out of energy.
 * Strength sets stroke power, endurance sets how long your air and energy last.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, createBuffer, spriteFromRows, recruitColors, drawPixelText, clamp } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from '../games/processingStations.js';
import { drawCammieRecruit, CAMO, CAMO_TILE, FOOT_Y } from '../scenes/receivingScenes.js';
import { createSwimLane, SWIM_LANE, TREAD_MOUTH_H } from '../scenes/poolScenes.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyD', 'KeyJ', 'KeyL', 'KeyI', 'KeyW', 'KeyA'];
const EYE = '#14141f';
const RED = '#c82020';

const PLAT_Y = 34;
const WATER_Y = 58;
const EDGE_X = 24;
/** Feet this far below the surface puts the head under */
const BODY_H = 33;

/** One arm pull; pressing again before 70% of it is done counts as rushing */
const HALF_MS = 430;
const RUSH_LEFT = 0.3;
/** ms after a right-arm (L) pull (until the next pull) during which turning your head gets air */
const BREATH_WINDOW = 700;
const PRACTICE_STROKES = 6;
const PRACTICE_BREATHS = 2;
/** Tread drill: kicks while sculling before the timed tread starts */
const DRILL_KICKS = 6;
/** Treading above this wastes energy */
const TREAD_HIGH = 0.97;
/** Swim par: steady rhythm at average strength, breathing as needed */
const PAR_MS = 26000;
const TREAD_MS = 16000;

const pad = n => String(n).padStart(2, '0');

function buildTower() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#1b2238', W, WATER_Y);
  for (let x = 6; x < W; x += 32) {
    px(g, x, 1, '#f0e6b0', 4, 1);
    px(g, x - 1, 2, '#2c3450', 6, 1);
  }
  for (const x of [62, 118]) {
    px(g, x, 8, '#3d3d5c', 26, 16);
    px(g, x + 1, 9, '#2c4470', 24, 14);
    px(g, x + 12, 9, '#3d3d5c', 1, 14);
  }
  // Far wall tiles and gutter
  px(g, 0, WATER_Y - 8, '#8fb8d0', W, 6);
  g.fillStyle = '#6d97b2';
  for (let x = 0; x < W; x += 4) g.fillRect(x, WATER_Y - 8, 1, 6);
  px(g, 0, WATER_Y - 8, '#e4e8ec', W, 1);
  px(g, 0, WATER_Y - 2, '#0f1822', W, 2);

  // The tower: platform, rail, legs and ladder
  px(g, 0, PLAT_Y, '#d6dce2', EDGE_X + 6, 1);
  px(g, 0, PLAT_Y + 1, '#8a929a', EDGE_X + 6, 2);
  px(g, 0, PLAT_Y - 12, '#c8c8d0', 8, 1);
  px(g, 7, PLAT_Y - 12, '#7a828c', 1, 12);
  for (const x of [3, EDGE_X + 2]) px(g, x, PLAT_Y + 3, '#5d6670', 2, WATER_Y - PLAT_Y - 3);
  for (let y = PLAT_Y + 6; y < WATER_Y - 2; y += 4) px(g, 3, y, '#7a828c', EDGE_X + 1, 1);
  px(g, 34, PLAT_Y - 9, '#8a6a1a', 19, 9);
  px(g, 35, PLAT_Y - 8, '#ffd94a', 17, 7);
  drawPixelText(g, '10FT', 36, PLAT_Y - 7, EYE);

  // Deep water
  for (let y = WATER_Y; y < H; y++) {
    const k = (y - WATER_Y) / (H - WATER_Y);
    const c = [60 - 40 * k, 146 - 72 * k, 218 - 80 * k].map(v => Math.round(v));
    px(g, 0, y, `rgb(${c[0]}, ${c[1]}, ${c[2]})`, W, 1);
  }
  px(g, 0, WATER_Y, '#cdeeff', W, 1);
  return canvas;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runSwimStrokes(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Swim Qualification',
      hint: 'Tower: hold <strong>Space</strong> (position), <strong>D</strong> step off · Swim: <strong>J</strong>/<strong>L</strong> alternate arms, <strong>I</strong> breathe on the right-arm pull, <strong>W</strong> flip turn · Tread: hold <strong>Space</strong> (hands) + alternate <strong>A</strong>/<strong>D</strong> kicks.'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    const tower = buildTower();
    const figure = createBuffer(W, H);
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
    const colors = recruitColors(character);
    let lane = createSwimLane(character);
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const statT = keys => clamp((speedFor(character, keys) - 0.7) / 0.6, 0, 1);
    const endT = statT(['endurance']);
    const strT = statT(['strength']);
    const gain = 0.0165 * (0.85 + 0.3 * strT);
    const airDrainMs = 6500 + 4000 * endT;
    const kickCost = 0.025 * (1.3 - 0.6 * endT);

    const held = { Space: false };
    let t = 0;
    let phase = 'brief';
    let brief = null;
    let practice = null;
    let done = false;
    let fade = 0;
    const say = { text: '', ms: 0, color: EYE, x: 80 };
    const speak = (text, ms, color = EYE, x = 80) => Object.assign(say, { text, ms, color, x });
    const marks = { jump: 0, swim: 0, turn: 0, tread: 0 };

    // Tower
    const jump = {
      t: 0, step: 'edge', posAt: 0, heldFor: 0, goAt: 0, clearAt: 0, goDelay: 0, stepT: 0,
      y: 0, vy: 0, flail: false, splashed: false, faults: new Set(), underT: 0, drops: []
    };
    const jumpFault = (key, text, color = RED) => {
      if (jump.faults.has(key)) return;
      jump.faults.add(key);
      if (text) speak(text, 1300, color, 100);
      flashResult(ui, 'miss', text || 'FAULT');
    };

    // Swim
    let air = 1;
    let lastL = -9999;
    let lastArm = null;
    let breathTaken = true;
    let swimT = 0;
    let gasps = 0;
    let chokes = 0;
    let rushed = 0;
    let turnFaults = 0;
    let turned = false;

    // Tread
    const tread = { t: 0, h: 0.85, energy: 1, drill: 'scull', scullMs: 0, drillKicks: 0, doneAt: 0, lastSide: -1, lastKick: -9999, aboveMs: 0, underMs: 0, calmHint: 0 };

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    /** Instruction period: the instructor explains the next event, the game waits for READY. */
    function showBrief(title, lines, view, onReady) {
      phase = 'brief';
      brief = { view, onReady };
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

    function briefTower() {
      showBrief('Event 1 of 3: 10 ft tower', [
        'Abandon ship drill. You step off feet first and keep your body tight.',
        'On "ASSUME THE POSITION!" hold <strong>Space</strong>: hand over nose and mouth, arm across your chest, legs together.',
        'On "GO!" step off with <strong>D</strong>. Keep holding Space until you are under the water.'
      ], 'tower', () => {
        phase = 'tower';
        speak('STEP TO THE EDGE.', 1300, EYE, 100);
      });
    }

    function briefSwim() {
      showBrief('Event 2 of 3: 50 m swim, down and back', [
        'Pull with <strong>J</strong> (left arm) and <strong>L</strong> (right arm), one after the other. Let each pull finish: a steady rhythm is fastest, mashing splashes and stalls you.',
        'Your air runs down while your face is in the water. Breathe with <strong>I</strong> right after a right-arm pull (<strong>L</strong>), while the sparkle shows at your mouth.',
        'At the far end, flip turn with <strong>W</strong> when the T flashes. First, a short practice at the wall.'
      ], 'lane', () => {
        phase = 'practice';
        practice = { strokes: 0, breaths: 0, doneAt: 0 };
        speak('SHOW ME SIX STROKES.', 1500);
      });
    }

    function briefTread() {
      showBrief('Event 3 of 3: tread water', [
        'Hands and feet together. <strong>Hands:</strong> hold <strong>Space</strong> to scull (sweep your hands in and out). It keeps you steady and slows your sinking.',
        '<strong>Feet:</strong> tap <strong>A</strong> and <strong>D</strong> one after the other (an easy eggbeater kick) to lift yourself. About one kick a second is plenty.',
        'Keep the marker on the gauge in the green: mouth above the water. Red = mouth under. Yellow = too high, wasting energy.',
        'First a short drill, then four minutes for the record.'
      ], 'lane', () => {
        phase = 'treadPractice';
        Object.assign(tread, { t: 0, drill: 'scull', scullMs: 0, drillKicks: 0 });
        speak('HANDS FIRST. HOLD SPACE.', 1600);
      });
    }

    function resetLane() {
      lane = createSwimLane(character);
      air = 1;
      lastL = -9999;
      lastArm = null;
      breathTaken = true;
      turnFaults = 0;
      turned = false;
    }

    // ---------------------------------------------------------------- tower

    function updateTower(dt) {
      const j = jump;
      j.t += dt;
      if (j.step === 'edge' && j.t >= 1300) {
        j.step = 'position';
        j.posAt = j.t;
        speak('ASSUME THE POSITION!', 1600, EYE, 100);
      } else if (j.step === 'position') {
        j.heldFor = held.Space ? j.heldFor + dt : 0;
        if (!held.Space && j.t - j.posAt > 3200) jumpFault('position', 'POSITION, RECRUIT!');
        if (j.heldFor >= 700 && j.t - j.posAt >= 1400) {
          j.step = 'check';
          j.clearAt = j.t;
          j.goDelay = 1100 + Math.random() * 900;
          speak('CHECK BELOW. CLEAR.', 1100, EYE, 100);
        }
      } else if (j.step === 'check' && j.t - j.clearAt >= j.goDelay) {
        j.step = 'go';
        j.goAt = j.t;
        speak('GO!', 900, EYE, 100);
      } else if (j.step === 'go' && j.t - j.goAt > 1600) {
        jumpFault('late', 'GO! GO!');
      } else if (j.step === 'fall') {
        j.stepT += dt;
        if (!held.Space && !j.flail && j.y + PLAT_Y - BODY_H < WATER_Y) {
          j.flail = true;
          jumpFault('release', 'KEEP THE POSITION!');
        }
        const feet = PLAT_Y + j.y;
        if (feet < WATER_Y) j.vy += 0.00035 * dt;
        else {
          if (!j.splashed) {
            j.splashed = true;
            for (let i = 0; i < 14; i++) {
              j.drops.push({ x: EDGE_X + 14 + (Math.random() - 0.5) * 12, y: WATER_Y, vx: (Math.random() - 0.5) * 0.06, vy: -(0.05 + Math.random() * 0.1) * (j.flail ? 1.6 : 1), life: 900 });
            }
            if (j.flail) flashResult(ui, 'miss', 'SLAPPED THE WATER');
          }
          j.vy *= Math.exp(-dt / 400);
        }
        j.y += j.vy * dt;
        if (feet - BODY_H > WATER_Y + 1 || (feet >= WATER_Y && j.vy < 0.01)) {
          j.step = 'under';
          j.underT = 0;
        }
      } else if (j.step === 'under') {
        j.underT += dt;
        if (j.underT > 600) j.y += (WATER_Y + BODY_H - 8 - (PLAT_Y + j.y)) * Math.min(1, dt / 200);
        if (j.underT > 1500) {
          marks.jump = Math.max(0, 1 - 0.25 * jump.faults.size);
          if (!jump.faults.size) flashResult(ui, 'hit', 'GOOD JUMP');
          phase = 'toSwim';
          fade = 0;
        }
      }
      for (const d of j.drops) {
        d.vy += 0.0004 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      j.drops = j.drops.filter(d => d.life > 0 && d.y <= WATER_Y + 1);
    }

    function drawJumper() {
      const j = jump;
      const f = figure.ctx;
      f.globalCompositeOperation = 'source-over';
      f.clearRect(0, 0, W, H);
      const stepK = j.step === 'fall' || j.step === 'under' ? Math.min(1, j.stepT / 160) : 0;
      const cx = Math.round(EDGE_X - 6 + stepK * 14);
      drawCammieRecruit(f, camo, t, { x: cx, skin: colors.skin, stride: undefined, flinch: 0, sound: 0, dart: 0 });
      const top = FOOT_Y - 23;
      const inPosition = held.Space && !j.flail && j.step !== 'edge';
      if (inPosition || j.flail) {
        f.clearRect(cx - 7, top + 1, 2, 11);
        f.clearRect(cx + 5, top + 1, 2, 11);
        f.fillStyle = camo;
        if (j.flail) {
          const wave = Math.floor(t / 90) % 2;
          f.fillRect(cx - 8, top - 10 + wave, 2, 11);
          f.fillRect(cx + 6, top - 10 - wave, 2, 11);
          px(f, cx - 8, top - 12 + wave, colors.skin, 2, 2);
          px(f, cx + 6, top - 12 - wave, colors.skin, 2, 2);
        } else {
          // Right arm across the chest, left hand clamped over nose and mouth
          f.fillRect(cx - 6, top + 4, 11, 2);
          px(f, cx - 6, top + 6, 'rgba(0, 0, 0, 0.4)', 11, 1);
          px(f, cx + 4, top + 3, colors.skinShade, 2, 3);
          f.fillRect(cx - 4, top - 1, 2, 5);
          px(f, cx - 4, top + 4, 'rgba(0, 0, 0, 0.3)', 1, 2);
          px(f, cx - 3, top - 5, colors.skinShade, 3, 3);
          px(f, cx - 3, top - 4, 'rgba(0, 0, 0, 0.25)', 3, 1);
        }
      }
      if (j.step === 'fall' || j.step === 'under') {
        f.globalCompositeOperation = 'source-atop';
        f.fillStyle = 'rgba(28, 100, 180, 0.6)';
        f.fillRect(0, WATER_Y - (PLAT_Y + j.y - FOOT_Y), W, H);
        f.globalCompositeOperation = 'source-over';
      }
      g.drawImage(figure.canvas, 0, Math.round(PLAT_Y + j.y - FOOT_Y));
      if (j.step === 'under' && Math.floor(t / 120) % 2) {
        px(g, cx - 1, WATER_Y + 2 + ((t >> 5) % 6), '#d8f4ff', 1, 1);
        px(g, cx + 2, WATER_Y + 5 + ((t >> 6) % 5), '#d8f4ff', 1, 1);
      }
      for (const d of j.drops) px(g, Math.round(d.x), Math.round(d.y), '#e8f6ff', 1, 1);
    }

    // ----------------------------------------------------------------- swim

    function metersSwum() {
      const s = lane.s;
      const m = s.dir > 0 ? (s.x - SWIM_LANE.START) / SWIM_LANE.PX_PER_M : 25 + (SWIM_LANE.FAR - s.x) / SWIM_LANE.PX_PER_M;
      return clamp(m, 0, 50);
    }

    const breathOpen = () => lastArm === 'near' && !breathTaken && t - lastL <= BREATH_WINDOW;

    function updateSwim(dt) {
      const s = lane.s;
      const drill = phase === 'practice';
      if (!drill) swimT += dt;
      lane.update(dt);
      air = Math.max(0, air - dt / airDrainMs);
      if (air <= 0 && s.mode === 'swim') {
        // Recover: head up, a full breath, then carry on (costs time and score, not the swim)
        if (!drill) gasps++;
        air = 1;
        lane.stall(1200);
        lane.breathe();
        flashResult(ui, 'miss', 'OUT OF AIR');
        speak('BREATHE ON THE RIGHT PULL!', 1600, RED);
      }
      s.marker = s.mode === 'swim' && breathOpen() ? 'mouth' : null;

      if (drill) {
        const p = practice;
        if (!p.toldBreath && p.strokes >= PRACTICE_STROKES && p.breaths < PRACTICE_BREATHS) {
          p.toldBreath = true;
          speak('NOW BREATHE AFTER L.', 1500);
        }
        if (!p.doneAt && p.strokes >= PRACTICE_STROKES && p.breaths >= PRACTICE_BREATHS) {
          p.doneAt = t;
          flashResult(ui, 'hit', 'PRACTICE DONE');
          speak('GOOD. BACK TO THE WALL.', 1400);
        } else if (!p.doneAt && s.x >= SWIM_LANE.FLIP_X - 70) {
          p.doneAt = t;
          speak('THAT WILL DO. BACK TO THE WALL.', 1400);
        }
        if (p.doneAt && t - p.doneAt >= 1400) {
          phase = 'toStart';
          fade = 0;
        }
        return;
      }

      if (s.dir > 0 && !turned) {
        s.wallFlash = s.mode === 'swim' && s.x >= SWIM_LANE.FLIP_X - 22;
        if (s.mode === 'swim' && s.x >= SWIM_LANE.WALL_X) {
          turned = true;
          marks.turn = 0.3;
          lane.bump();
          flashResult(ui, 'miss', 'HIT THE WALL');
          speak('FLIP OVER THE T!', 1300, RED);
        }
      } else if (s.dir < 0 && s.mode === 'swim' && s.x <= SWIM_LANE.FINISH_X) {
        const timeScore = clamp(1 - Math.max(0, swimT - PAR_MS) / (PAR_MS * 0.8), 0.3, 1);
        marks.swim = Math.max(0, timeScore - 0.15 * gasps - 0.04 * chokes);
        flashResult(ui, 'hit', `50 M IN ${(swimT / 1000).toFixed(1)} S`);
        lane.startTread();
        tread.h = 0.85;
        briefTread();
      }
    }

    function pull(arm) {
      const s = lane.s;
      if (s.mode !== 'swim' || s.stallT > 0) return;
      if (arm !== lane.forwardArm()) {
        lane.splashArm();
        s.v *= 0.7;
        flashResult(ui, 'miss', 'ALTERNATE ARMS');
        return;
      }
      const left = lane.strokeLeft();
      lane.halfStroke(HALF_MS);
      if (left > RUSH_LEFT) {
        if (phase === 'swim') rushed++;
        s.v *= 0.6;
        air = Math.max(0, air - 0.02);
        lane.splashArm();
        flashResult(ui, 'miss', 'RUSHED: LET THE PULL FINISH');
      } else {
        lane.propel(gain);
        if (phase === 'practice') practice.strokes++;
      }
      lastArm = arm;
      if (arm === 'near') {
        lastL = t;
        breathTaken = false;
      }
    }

    function breathe() {
      const s = lane.s;
      if (s.mode !== 'swim' || s.stallT > 0) return;
      if (breathOpen()) {
        breathTaken = true;
        air = 1;
        s.v *= 0.88;
        lane.breathe();
        if (phase === 'practice') {
          practice.breaths++;
          flashResult(ui, 'hit', 'GOOD BREATH');
        }
      } else {
        if (phase === 'swim') chokes++;
        air = Math.max(0, air - 0.05);
        s.v *= 0.8;
        lane.choke();
        flashResult(ui, 'miss', 'MOUTHFUL: BREATHE RIGHT AFTER L');
      }
    }

    function flipTurn() {
      const s = lane.s;
      if (turned || s.dir < 0 || s.mode !== 'swim') return;
      if (s.x < SWIM_LANE.FLIP_X - 22) {
        if (phase === 'swim') turnFaults++;
        flashResult(ui, 'miss', 'NOT YET: FLIP OVER THE T');
        return;
      }
      turned = true;
      marks.turn = Math.max(0.4, 1 - 0.25 * turnFaults);
      lane.flip(true);
      flashResult(ui, 'hit', 'FLIP TURN');
    }

    // ---------------------------------------------------------------- tread

    function updateTread(dt) {
      const tr = tread;
      const drill = phase === 'treadPractice';
      tr.t += dt;
      lane.update(dt);
      const sculling = held.Space;
      lane.s.tread.sculling = sculling;
      const fatigue = 1 + (1 - tr.energy) * 0.6;
      const sink = (sculling ? 0.07 : 0.2) * fatigue;
      tr.h = clamp(tr.h - sink * dt / 1000, drill ? 0.35 : 0, 1.05);
      tr.energy = clamp(tr.energy + (sculling ? 0.04 : 0.06) * dt / 1000, 0, 1);
      if (drill && tr.drill === 'scull' && sculling) {
        tr.scullMs += dt;
        if (tr.scullMs >= 1500) {
          tr.drill = 'kick';
          flashResult(ui, 'hit', 'GOOD SCULL');
          speak('NOW KICK. A, D, A, D.', 1600);
        }
      }
      if (tr.h > TREAD_HIGH) {
        tr.energy = Math.max(0, tr.energy - 0.1 * dt / 1000);
        tr.calmHint = 900;
      }
      tr.calmHint = Math.max(0, tr.calmHint - dt);
      if (tr.h >= TREAD_MOUTH_H) {
        tr.aboveMs += dt;
        tr.underMs = 0;
      } else {
        tr.underMs += dt;
        if (tr.underMs >= 900) {
          tr.underMs = 0;
          lane.treadGasp();
          flashResult(ui, 'miss', 'SWALLOWED WATER');
        }
      }
      lane.s.tread.h = Math.min(1, tr.h);
      setMeter(ui, tr.energy);
      if (drill && tr.drill === 'done' && tr.t >= tr.doneAt + 1200) {
        Object.assign(tr, { t: 0, aboveMs: 0, underMs: 0, energy: 1, h: Math.max(tr.h, 0.8) });
        phase = 'tread';
        flashResult(ui, 'hit', 'FOR THE RECORD');
        speak('TREAD! FOUR MINUTES!', 1600);
      } else if (!drill && tr.t >= TREAD_MS) {
        marks.tread = clamp(tr.aboveMs / TREAD_MS, 0, 1);
        finish();
      }
    }

    function drawTreadGauge() {
      const x = 150;
      const y0 = 16;
      const hgt = 50;
      const yOf = h => Math.round(y0 + hgt - clamp(h, 0, 1) * hgt);
      px(g, x - 1, y0 - 1, 'rgba(10, 12, 24, 0.75)', 7, hgt + 2);
      px(g, x, yOf(1), '#c89a2a', 5, yOf(TREAD_HIGH) - yOf(1));
      px(g, x, yOf(TREAD_HIGH), '#3aa85a', 5, yOf(TREAD_MOUTH_H) - yOf(TREAD_HIGH));
      px(g, x, yOf(TREAD_MOUTH_H), '#a83a3a', 5, yOf(0) - yOf(TREAD_MOUTH_H));
      px(g, x - 2, yOf(tread.h) - 1, '#ffffff', 9, 2);
    }

    function kick(side) {
      const tr = tread;
      if (done) return;
      lane.kick(side);
      if (side === tr.lastSide) {
        tr.energy = Math.max(0, tr.energy - kickCost * 0.5);
        flashResult(ui, 'miss', 'ALTERNATE LEGS');
        return;
      }
      const frantic = t - tr.lastKick < 200;
      tr.lastSide = side;
      tr.lastKick = t;
      tr.energy = Math.max(0, tr.energy - kickCost * (frantic ? 2.2 : 1));
      tr.h += 0.08 * (0.5 + 0.5 * tr.energy);
      if (phase === 'treadPractice' && tr.drill === 'kick' && held.Space && ++tr.drillKicks >= DRILL_KICKS) {
        tr.drill = 'done';
        tr.doneAt = tr.t;
        flashResult(ui, 'hit', 'THAT IS TREADING');
      }
    }

    // ----------------------------------------------------------------- loop

    function updateHud() {
      if (done || phase === 'brief') return;
      if (phase === 'practice') {
        const p = practice;
        const [due, other] = lane.forwardArm() === 'near' ? ['L', 'J'] : ['J', 'L'];
        const hint = p.strokes < PRACTICE_STROKES
          ? `Pull <strong>${due}</strong>, <strong>${other}</strong>, <strong>${due}</strong>, <strong>${other}</strong>... Wait for each arm to finish before the next.`
          : 'Press <strong>L</strong>, then <strong>I</strong> while the sparkle shows at your mouth.';
        setStatus(`Practice: strokes ${Math.min(p.strokes, PRACTICE_STROKES)} / ${PRACTICE_STROKES} · breaths ${Math.min(p.breaths, PRACTICE_BREATHS)} / ${PRACTICE_BREATHS}<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Instruction period · not scored';
        setMeter(ui, air);
      } else if (phase === 'treadPractice') {
        const hint = tread.drill === 'scull'
          ? 'Hands: hold <strong>Space</strong> to scull. Watch your hands sweep and the sinking slow down.'
          : tread.drill === 'kick'
            ? `Keep holding <strong>Space</strong> and add easy kicks: <strong>A</strong>, <strong>D</strong>, <strong>A</strong>, <strong>D</strong> (${Math.min(tread.drillKicks, DRILL_KICKS)} / ${DRILL_KICKS})`
            : 'Good. Hands and feet together, that is treading water.';
        setStatus(`Tread drill<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Instruction period · not scored';
      } else if (phase === 'tower') {
        const j = jump;
        const hint = j.step === 'edge' ? 'Wait for the instructor.'
          : j.step === 'position' || j.step === 'check' ? 'Hold <strong>Space</strong>: hand over nose and mouth, arm across your chest, legs together.'
          : j.step === 'go' ? 'Step off: <strong>D</strong>. Keep holding Space.'
          : 'Hold the position until you are under.';
        setStatus(`Tower: abandon ship<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Event 1 of 3 · 10 ft tower';
      } else if (phase === 'swim') {
        const s = lane.s;
        const hint = s.dir > 0 && s.x >= SWIM_LANE.FLIP_X - 22 && !turned ? 'Over the T: flip turn, <strong>W</strong>!'
          : air < 0.3 ? 'Air low! Breathe (<strong>I</strong>) right after a right-arm pull (<strong>L</strong>).'
          : '<strong>J</strong>/<strong>L</strong> alternate arms, steady (not too fast). <strong>I</strong> breathe on the right-arm pull.';
        setStatus(`Swim: ${Math.floor(metersSwum())} / 50 m<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = `Event 2 of 3 · ${(swimT / 1000).toFixed(1)} s`;
        setMeter(ui, air);
      } else if (phase === 'tread') {
        const left = Math.max(0, Math.ceil((1 - tread.t / TREAD_MS) * 240));
        const hint = !held.Space ? 'Scull with your hands: hold <strong>Space</strong>.'
          : tread.calmHint > 0 ? 'Too high. Ease off the kicks, save your energy.'
          : tread.h < TREAD_MOUTH_H ? 'Mouth under! Kick (<strong>A</strong>/<strong>D</strong>).'
          : 'Hold <strong>Space</strong>, easy <strong>A</strong>/<strong>D</strong> kicks. Keep the marker in the green.';
        setStatus(`Tread water: ${Math.floor(left / 60)}:${pad(left % 60)}<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Event 3 of 3 · energy';
      }
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase === 'tower') updateTower(dt);
      else if (phase === 'toSwim') {
        fade += dt;
        lane.update(dt);
        if (fade >= 1000) briefSwim();
      } else if (phase === 'toStart') {
        fade += dt;
        if (fade >= 500 && !practice.reset) {
          practice.reset = true;
          resetLane();
        }
        lane.update(dt);
        if (fade >= 1000) {
          phase = 'swim';
          speak('SWIM! DOWN AND BACK!', 1500);
        }
      } else if (phase === 'practice' || phase === 'swim') updateSwim(dt);
      else if (phase === 'treadPractice' || phase === 'tread') updateTread(dt);
      else if (phase === 'brief' && brief?.view === 'lane') lane.update(dt);
      updateHud();
    }

    function render() {
      const towerView = phase === 'tower' || (phase === 'toSwim' && fade < 500) || (phase === 'brief' && brief?.view === 'tower');
      const treading = !towerView && lane.s.mode === 'tread';
      if (towerView) {
        g.drawImage(tower, 0, 0);
        drawJumper();
      } else {
        lane.render(g, { air, hud: !treading });
        if (treading) drawTreadGauge();
      }
      if (phase === 'toSwim' || phase === 'toStart') {
        g.fillStyle = `rgba(8, 10, 20, ${1 - Math.abs(fade - 500) / 500})`;
        g.fillRect(0, 0, W, H);
      }
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(1, Math.min(W - w - 1, say.x - w / 2)), y: phase === 'tower' ? 1 : 12, tailX: say.x, color: say.color });
      }
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.code === 'Space') held.Space = true;
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
      } else if (phase === 'tower') {
        if (e.code !== 'KeyD') return;
        const j = jump;
        if (j.step === 'go') {
          if (!held.Space) {
            j.flail = true;
            jumpFault('nopos', 'NO POSITION!');
          }
          j.step = 'fall';
          j.stepT = 0;
          j.vy = 0;
        } else if (j.step === 'edge' || j.step === 'position' || j.step === 'check') {
          jumpFault('early', 'WAIT FOR MY COMMAND!');
        }
      } else if (phase === 'swim' || phase === 'practice') {
        if (e.code === 'KeyL') pull('near');
        else if (e.code === 'KeyJ') pull('far');
        else if (e.code === 'KeyI') breathe();
        else if (e.code === 'KeyW') flipTurn();
      } else if (phase === 'tread' || phase === 'treadPractice') {
        if (e.code === 'KeyA') kick(0);
        else if (e.code === 'KeyD') kick(1);
      }
    };
    const onUp = (e) => {
      if (e.code === 'Space') held.Space = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefTower();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const score = 0.2 * marks.jump + 0.45 * marks.swim + 0.1 * marks.turn + 0.25 * marks.tread;
      speak('TIME! OUT OF THE POOL!', 1800);
      setStatus(`Swim qual complete · jump ${Math.round(marks.jump * 100)}% · 50 m in ${(swimT / 1000).toFixed(1)} s · ${gasps} out of air · tread ${Math.round(marks.tread * 100)}%`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'strength'], {
          ...marks, swimMs: Math.round(swimT), gasps, chokes, rushed, jumpFaults: [...jump.faults], score
        }));
      }, 2200);
    }
  });
}

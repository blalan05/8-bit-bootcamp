/**
 * Table 1 Qualification on the known-distance range. Same shooting as Snapping In: W A S D keep the post centred
 * in the rear sight, hold Space at the natural pause, hold L to squeeze (let go early = jerked shot). Added:
 * the range flag shows the wind (straight out = 10 mph, limp = calm); Q / E click the rear sight windage one mph
 * per click, and the box turns green when the clicks cancel the wind. Wind pushes the shot further at longer
 * yard lines and shifts during slow fire. Slow fire: the target is pulled and marked after every shot (spotter on
 * the hole). Rapid fire: 2 rounds in the magazine, R to reload when dry, all shots marked at the end.
 * Course: 200 yd standing, kneeling, kneeling rapid; 300 yd prone rapid; 500 yd prone. 20 shots, 100 points.
 * Expert 88, Sharpshooter 84, Marksman 76; below that the recruit is unqualified (UNSAT).
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors, clamp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyL', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyR'];
const HEAD = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';

const CX = 56;
const CY = 38;
const APERTURE = 26;
const RINGS = [5, 10, 15];
const PAPER = 21;
const BREATH_MS = 3600;
const BREATH_PX = 14;
const HOLD_MS = 4000;
const GASP_MS = 7000;
const SQUEEZE_MS = 500;
const JERK = [-7, 9];
const SLOW_CALL_MS = 1700;
const RAPID_CALL_MS = 350;
const STRING_CALL_MS = 2200;
const RELOAD_MS = 1800;
const ALIGN_OK = 2.5;
const ALIGN_MAX = 10;
const ALIGN_ERR = 1.5;
const WELD_SLIP = 7;
const HEAD_SPEED = 0.006;
const WOBBLE = { standing: 11, kneeling: 8, prone: 4.5 };
/** Target size on the sight picture and wind push per mph, by yard line */
const RANGE = { 200: { scale: 1, drift: 1.2, maxWind: 6 }, 300: { scale: 0.9, drift: 1.5, maxWind: 8 }, 500: { scale: 0.78, drift: 2, maxWind: 10 } };
const MAX_CLICKS = 12;
const WIND_SHIFT_MS = [7000, 11000];

const PRACTICE = [{ yd: 200, pos: 'prone', shots: 2, calm: true }];
const RECORD = [
  { yd: 200, pos: 'standing', shots: 3, ms: 30000 },
  { yd: 200, pos: 'kneeling', shots: 3, ms: 30000 },
  { yd: 200, pos: 'kneeling', shots: 5, ms: 25000, rapid: true, mag: 2 },
  { yd: 300, pos: 'prone', shots: 5, ms: 25000, rapid: true, mag: 2 },
  { yd: 500, pos: 'prone', shots: 4, ms: 40000 }
];
const MAX_POINTS = RECORD.reduce((a, s) => a + s.shots * 5, 0);
const BADGES = [
  { min: 0.88, name: 'EXPERT' },
  { min: 0.84, name: 'SHARPSHOOTER' },
  { min: 0.76, name: 'MARKSMAN' }
];
const WORDS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];

function scoreFor(pct) {
  if (pct < 0.76) return pct * 0.55;
  if (pct < 0.84) return 0.5 + (pct - 0.76) / 0.08 * 0.15;
  if (pct < 0.88) return 0.7 + (pct - 0.84) / 0.04 * 0.1;
  return 0.85 + (pct - 0.88) / 0.12 * 0.15;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runRifleQual(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Table 1 Qualification',
      hint: '<strong>Q</strong> / <strong>E</strong> windage · <strong>W A S D</strong> align · hold <strong>Space</strong> at the pause · hold <strong>L</strong> to squeeze · <strong>R</strong> reload'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const pauseLv = 0.12 + 0.06 * intT;
    const reloadMs = RELOAD_MS * (1 - 0.35 * dexT);
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let S = null;
    const shots = [];
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newCourse(plan) {
      const s = {
        plan, stageIdx: -1, points: 0, max: 0, clicks: 0, wind: 0, windShiftMs: 0,
        breathT: BREATH_MS * 0.25, holding: false, holdMs: 0, squeezing: false, squeeze: 0, callMs: 0, callKind: '',
        wobT: Math.random() * 10000, jerks: 0, misaligned: 0, windMisses: 0, aim: [0, 0], align: slipWeld(), driftA: Math.random() * 6.28
      };
      S = s;
      startStage(0);
      return s;
    }

    function startStage(i) {
      S.stageIdx = i;
      const st = cur();
      S.fired = 0;
      S.stageMs = st.ms ?? 0;
      S.mag = st.rapid ? st.mag : st.shots;
      S.spare = st.shots - S.mag;
      S.reloadMs = 0;
      S.holding = false;
      S.squeezing = false;
      S.squeeze = 0;
      S.wind = st.calm ? 0 : randomWind(st.yd);
      S.windShiftMs = shiftDelay();
      S.callMs = STRING_CALL_MS;
      S.callKind = 'start';
      const kind = st.rapid ? 'RAPID FIRE' : 'SLOW FIRE';
      speak(`${st.yd} YD. ${st.pos.toUpperCase()}. ${kind}.`, STRING_CALL_MS);
    }

    function randomWind(yd) {
      const m = RANGE[yd].maxWind;
      const v = Math.round(1 + Math.random() * (m - 1));
      return Math.random() < 0.5 ? -v : v;
    }

    const shiftDelay = () => WIND_SHIFT_MS[0] + Math.random() * (WIND_SHIFT_MS[1] - WIND_SHIFT_MS[0]);

    function slipWeld() {
      const a = Math.random() * Math.PI * 2;
      return [Math.cos(a) * WELD_SLIP, Math.sin(a) * WELD_SLIP];
    }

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

    function briefPractice() {
      showBrief('Rifle Range: sighting shots', [
        'Same fundamentals as snapping in: <strong>W A S D</strong> centre the post in the rear sight (ALIGN box green), <strong>hold Space</strong> at the natural pause (box green), <strong>hold L</strong> to squeeze with the post in the black. Let go of L early and you jerk the shot.',
        'New: <strong>wind</strong>. The range flag on the left shows it: limp is calm, straight out is 10 mph, and it points the way the wind blows. Wind pushes your shot that way, more at 500 yards than at 200.',
        'Click the rear sight into the wind with <strong>Q</strong> (left) and <strong>E</strong> (right): one click per mph. The WIND box turns <strong>green</strong> when your clicks cancel the wind. Watch the flag: the wind shifts.',
        'After each slow-fire shot the pits pull the target and mark it: a spotter disc on your hole. Practice: 2 sighting shots, prone, calm air.'
      ], () => {
        phase = 'practice';
        shots.length = 0;
        newCourse(PRACTICE);
      });
    }

    function briefRun() {
      showBrief('Table 1: for qualification', [
        '<strong>200 yards:</strong> 3 shots standing, 3 kneeling (slow fire), then 5 kneeling <strong>rapid fire</strong>. <strong>300 yards:</strong> 5 prone rapid fire. <strong>500 yards:</strong> 4 prone slow fire.',
        '<strong>Rapid fire:</strong> only 2 rounds in the first magazine. When it is empty, press <strong>R</strong> to reload. Shots are marked at the end of the string. Rounds not fired before time are misses.',
        `New wind at every string: read the flag and re-click before you shoot. 20 shots, ${MAX_POINTS} points. <strong>Expert 88</strong>, Sharpshooter 84, Marksman 76. <strong>Below 76 you are unqualified.</strong>`
      ], () => {
        phase = 'run';
        shots.length = 0;
        newCourse(RECORD);
      });
    }

    // ------------------------------------------------------------------ rules

    const cur = () => S.plan[S.stageIdx];
    const rng = () => RANGE[cur().yd];
    const breathLv = () => (S.holding ? S.heldLv : 0.5 - 0.5 * Math.cos(2 * Math.PI * S.breathT / BREATH_MS));
    const pauseGreen = () => !S.holding && S.callMs <= 0 && breathLv() < pauseLv;
    const shaking = () => S.holding && S.holdMs > HOLD_MS;
    const rings = () => RINGS.map(r => r * rng().scale);
    const ringFor = d => {
      const r = rings();
      return d <= r[0] ? 5 : d <= r[1] ? 4 : d <= r[2] ? 3 : 0;
    };
    const inBlack = () => Math.hypot(S.aim[0], S.aim[1]) <= rings()[0];
    const aligned = () => Math.hypot(S.align[0], S.align[1]) <= ALIGN_OK;
    const windOk = () => S.clicks === -S.wind;
    const windPush = () => (S.wind + S.clicks) * rng().drift;
    const empty = () => S.mag <= 0 && S.reloadMs <= 0;
    const held = new Set();

    function aimPoint() {
      const base = WOBBLE[cur().pos] * (1 - 0.35 * dexT);
      let amp = base * 2.2;
      if (S.holding) amp = S.holdMs <= HOLD_MS ? base * 0.4 : base * (0.4 + (S.holdMs - HOLD_MS) / 1000 * 0.9);
      const w = S.wobT / 1000;
      let x = amp * Math.sin(w * 1.3) + amp * 0.3 * Math.sin(w * 3.1);
      let y = amp * 0.6 * Math.sin(w * 2.6) + amp * 0.25 * Math.sin(w * 4.7);
      if (shaking()) {
        const s = Math.min(3, (S.holdMs - HOLD_MS) / 800);
        x += Math.sin(t * 0.09) * s;
        y += Math.cos(t * 0.11) * s;
      }
      y += (breathLv() - 0.05) * BREATH_PX;
      return [x, y];
    }

    function startHold() {
      if (S.holding || S.callMs > 0) return;
      S.heldLv = breathLv();
      S.holding = true;
      S.holdMs = 0;
      if (S.heldLv >= pauseLv) flashResult(ui, 'miss', 'HELD WITH AIR IN YOUR LUNGS');
    }

    function stopHold() {
      if (!S.holding) return;
      S.holding = false;
      S.breathT = Math.acos(clamp(1 - 2 * S.heldLv, -1, 1)) / (2 * Math.PI) * BREATH_MS;
    }

    function fire(jerked) {
      S.squeezing = false;
      S.squeeze = 0;
      if (S.mag <= 0) {
        speak(S.spare > 0 ? 'CLICK. RELOAD! PRESS R.' : 'CLICK. EMPTY.', 1200, RED);
        return;
      }
      S.mag--;
      const heldLv = S.holding ? S.heldLv : breathLv();
      const wasHolding = S.holding;
      const shook = shaking();
      const wasAligned = aligned();
      const windWrong = !windOk();
      const hit = [
        S.aim[0] + S.align[0] * ALIGN_ERR + (jerked ? JERK[0] : 0) + windPush(),
        S.aim[1] + S.align[1] * ALIGN_ERR + (jerked ? JERK[1] : 0)
      ];
      const pts = ringFor(Math.hypot(hit[0], hit[1]));
      shots.push({ x: hit[0], y: hit[1], pts, stage: S.stageIdx });
      S.fired++;
      S.points += pts;
      S.max += 5;
      if (jerked) S.jerks++;
      if (!wasAligned) S.misaligned++;
      if (windWrong && pts < 5) S.windMisses++;
      stopHold();
      const slip = slipWeld();
      S.align = clampAlign([S.align[0] + slip[0] * 0.7, S.align[1] + slip[1] * 0.7]);
      if (cur().rapid) {
        S.callMs = S.fired >= cur().shots ? STRING_CALL_MS : RAPID_CALL_MS;
        S.callKind = S.fired >= cur().shots ? 'string' : 'rapid';
        if (S.callKind === 'string') callString();
        else if (S.mag <= 0 && S.spare > 0) speak('DRY! RELOAD!', 900, RED);
        return;
      }
      S.callMs = SLOW_CALL_MS;
      S.callKind = 'slow';
      let tip = '';
      if (pts < 5) {
        if (jerked) tip = ' YOU JERKED IT.';
        else if (!wasAligned) tip = ' ALIGN YOUR SIGHTS.';
        else if (windWrong) tip = ' WATCH YOUR WIND.';
        else if (shook) tip = ' YOU WERE SHAKING.';
        else if (!wasHolding) tip = ' HOLD YOUR BREATH.';
        else if (heldLv >= pauseLv) tip = ' HOLD AT THE PAUSE.';
        else tip = ' WAIT FOR THE BLACK.';
      }
      speak(`${pts ? WORDS[pts] : 'MAGGIES DRAWERS. MISS'}.${tip}`, SLOW_CALL_MS + 300, pts >= 4 ? EYE : RED);
      flashResult(ui, pts >= 4 ? 'hit' : 'miss', pts ? `${pts} POINTS` : 'MISS');
    }

    function stringPoints() {
      return shots.filter(s => s.stage === S.stageIdx).reduce((a, s) => a + s.pts, 0);
    }

    function callString() {
      const p = stringPoints();
      const max = cur().shots * 5;
      speak(`STRING MARKED: ${p} OF ${max}.`, STRING_CALL_MS, p >= max * 0.8 ? EYE : RED);
      flashResult(ui, p >= max * 0.8 ? 'hit' : 'miss', `${p} OF ${max}`);
    }

    function nextStage() {
      S.holding = false;
      S.squeezing = false;
      S.squeeze = 0;
      if (S.stageIdx + 1 >= S.plan.length) return endCourse();
      startStage(S.stageIdx + 1);
    }

    function endCourse() {
      if (phase === 'practice') {
        speak('ON TARGET. NOW FOR QUALIFICATION.', 1600);
        S.over = true;
        S.nextMs = 1600;
      } else finish();
    }

    function clampAlign([x, y]) {
      const d = Math.hypot(x, y);
      return d > ALIGN_MAX ? [x / d * ALIGN_MAX, y / d * ALIGN_MAX] : [x, y];
    }

    function moveHead(dt) {
      S.driftA += (Math.random() - 0.5) * 0.004 * dt;
      const drift = (S.holding ? 0.0004 : 0.001) * dt;
      let [x, y] = [S.align[0] + Math.cos(S.driftA) * drift, S.align[1] + Math.sin(S.driftA) * drift];
      for (const code of held) {
        x += HEAD[code][0] * HEAD_SPEED * dt;
        y += HEAD[code][1] * HEAD_SPEED * dt;
      }
      S.align = clampAlign([x, y]);
    }

    function press(code) {
      if (S.over) return;
      if (HEAD[code]) held.add(code);
      else if (code === 'KeyQ') S.clicks = Math.max(-MAX_CLICKS, S.clicks - 1);
      else if (code === 'KeyE') S.clicks = Math.min(MAX_CLICKS, S.clicks + 1);
      else if (code === 'KeyR') {
        if (S.mag <= 0 && S.spare > 0 && S.reloadMs <= 0) S.reloadMs = reloadMs;
      } else if (code === 'Space') startHold();
      else if (code === 'KeyL' && S.callMs <= 0 && S.reloadMs <= 0) {
        S.squeezing = true;
        S.squeeze = 0;
      }
    }

    function release(code) {
      held.delete(code);
      if (S.over) return;
      if (code === 'Space') stopHold();
      else if (code === 'KeyL' && S.squeezing) fire(true);
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (S?.over && phase === 'practice') {
        S.nextMs -= dt;
        if (S.nextMs <= 0) briefRun();
        return;
      }
      if (!S || S.over || (phase !== 'practice' && phase !== 'run')) return;
      S.wobT += S.holding ? dt : dt * 1.8;
      if (S.holding) {
        S.holdMs += dt;
        if (S.holdMs >= GASP_MS) {
          stopHold();
          speak('BREATHE!', 1200, RED);
        }
      } else S.breathT = (S.breathT + dt) % BREATH_MS;
      S.aim = aimPoint();
      moveHead(dt);
      if (!cur().calm && !cur().rapid) {
        S.windShiftMs -= dt;
        if (S.windShiftMs <= 0) {
          const m = rng().maxWind;
          const step = (1 + Math.floor(Math.random() * 3)) * (Math.random() < 0.5 ? -1 : 1);
          S.wind = clamp(S.wind + step, -m, m);
          S.windShiftMs = shiftDelay();
        }
      }
      if (S.reloadMs > 0) {
        S.reloadMs -= dt;
        if (S.reloadMs <= 0) {
          S.mag = S.spare;
          S.spare = 0;
          speak('LOADED.', 700);
        }
      }
      if (S.callMs > 0) {
        S.callMs -= dt;
        if (S.callMs <= 0) {
          if (S.callKind === 'string' || (S.callKind === 'slow' && S.fired >= cur().shots)) nextStage();
          else if (S.callKind === 'timeout') nextStage();
        }
        if (S.callKind !== 'rapid') return;
      }
      if (cur().ms && S.callKind !== 'string' && S.callKind !== 'timeout') {
        S.stageMs -= dt;
        if (S.stageMs <= 0) {
          const left = cur().shots - S.fired;
          for (let i = 0; i < left; i++) {
            S.max += 5;
            shots.push({ x: 0, y: 0, pts: 0, stage: S.stageIdx, timeout: true });
          }
          S.fired = cur().shots;
          S.squeezing = false;
          S.holding = false;
          S.reloadMs = 0;
          S.callMs = STRING_CALL_MS;
          S.callKind = 'timeout';
          speak(`CEASE FIRE! ${left} NOT FIRED.`, STRING_CALL_MS, RED);
          flashResult(ui, 'miss', 'TIME');
          return;
        }
      }
      if (S.squeezing) {
        S.squeeze += dt / SQUEEZE_MS;
        if (S.squeeze >= 1) fire(false);
      }
    }

    // ------------------------------------------------------------------ render

    function circle(cx, cy, r, color) {
      r = Math.round(r);
      for (let y = -r; y <= r; y++) {
        const hw = Math.floor(Math.sqrt(r * r - y * y));
        px(g, Math.round(cx - hw), Math.round(cy + y), color, hw * 2 + 1, 1);
      }
    }

    /** Pits: slow fire pulls the target down and runs it back up with the spotter in */
    function pullOffset() {
      if (S.callKind !== 'slow' || S.callMs <= 0) return 0;
      const k = 1 - S.callMs / SLOW_CALL_MS;
      if (k < 0.3) return k / 0.3 * 46;
      if (k < 0.6) return 46;
      return (1 - (k - 0.6) / 0.4) * 46;
    }

    function render() {
      px(g, 0, 0, '#0c0c14', W, H);
      if (!S) return;
      const sc = rng().scale;
      const r = rings();
      const tx = CX - S.aim[0];
      const ty0 = CY - S.aim[1];
      const ty = ty0 + pullOffset();
      const ax = Math.round(CX + S.align[0]);
      const ay = Math.round(CY + S.align[1]);
      // Sky, berm and target frame through the aperture
      for (let y = -APERTURE; y <= APERTURE; y++) {
        const hw = Math.floor(Math.sqrt(APERTURE * APERTURE - y * y));
        const sy = ay + y;
        const field = sy > ty0 + 18 * sc ? '#6f8a48' : '#9cb8cf';
        px(g, ax - hw, sy, field, hw * 2 + 1, 1);
      }
      px(g, ax - APERTURE, Math.round(ty0 + 18 * sc), '#8a7a58', APERTURE * 2 + 1, 4);
      const paper = PAPER * sc;
      px(g, Math.round(tx - paper - 1), Math.round(ty - paper - 1), '#c8c0a0', Math.round(paper * 2 + 3), Math.round(paper * 2 + 3));
      circle(tx, ty, paper, '#f2ecd8');
      circle(tx, ty, r[2], '#e4dcc0');
      circle(tx, ty, r[1], '#d8cfae');
      circle(tx, ty, r[0], '#1a1a1a');
      ringLine(tx, ty, r[2]);
      ringLine(tx, ty, r[1]);
      // Berm in front hides the target when it is pulled
      px(g, ax - APERTURE, Math.round(ty0 + 22 * sc), '#6f8a48', APERTURE * 2 + 1, H);
      if (pullOffset() < 1) {
        const mine = shots.filter(s => !s.timeout && s.stage === S.stageIdx);
        const showAll = !cur().rapid || S.callKind === 'string' || S.callKind === 'timeout';
        mine.forEach((s, i) => {
          if (!showAll) return;
          const hx = Math.round(tx + s.x);
          const hy = Math.round(ty + s.y);
          if (i === mine.length - 1 && !cur().rapid) {
            const inBlk = Math.hypot(s.x, s.y) <= r[0];
            px(g, hx - 1, hy - 1, inBlk ? '#f0f0f0' : '#1a1a1a', 3, 3);
          } else px(g, hx, hy, s.pts === 5 ? '#f0f0f0' : RED, 1, 1);
        });
      }
      // Front sight post
      const blur = shaking() ? (Math.floor(t / 60) % 2) : 0;
      px(g, CX - 1 + blur, CY, '#202020', 3, H - CY);
      px(g, CX - 5 + blur, CY + 20, '#202020', 11, H - CY);
      // Mask outside the rear aperture, rim green when aligned
      for (let y = 0; y < H; y++) {
        const dy = y - ay;
        const hw = Math.abs(dy) <= APERTURE ? Math.floor(Math.sqrt(APERTURE * APERTURE - dy * dy)) : -1;
        if (hw < 0) px(g, 0, y, '#0c0c14', 104, 1);
        else {
          px(g, 0, y, '#0c0c14', ax - hw, 1);
          px(g, ax + hw + 1, y, '#0c0c14', 104 - ax - hw - 1, 1);
        }
      }
      const rim = aligned() ? GO : '#4a4a5a';
      for (let a = 0; a < 200; a++) {
        const k = a / 200 * Math.PI * 2;
        px(g, Math.round(ax + Math.cos(k) * (APERTURE + 1)), Math.round(ay + Math.sin(k) * (APERTURE + 1)), rim, 1, 1);
      }
      drawKeyBox(g, 13, 22, 'WASD', 'ALIGN', aligned() ? GO : ACCENT);
      drawInset();
      drawPanel();
      if (say.ms > 0 && say.text) drawBubble(g, say.text, { x: 1, y: 2, tailX: 5, color: say.color });
    }

    function ringLine(cx, cy, r) {
      for (let a = 0; a < 160; a++) {
        const k = a / 160 * Math.PI * 2;
        px(g, Math.round(cx + Math.cos(k) * r), Math.round(cy + Math.sin(k) * r), '#8a8270', 1, 1);
      }
    }

    function drawInset() {
      const x0 = 1;
      const y0 = 58;
      px(g, x0, y0, '#3a3a4a', 26, 21);
      px(g, x0 + 1, y0 + 1, '#7a9a58', 24, 19);
      px(g, x0 + 1, y0 + 15, '#6a5a40', 24, 5);
      const camo = '#5f7a34';
      const pos = cur().pos;
      if (pos === 'prone') {
        px(g, x0 + 5, y0 + 13, camo, 12, 3);
        px(g, x0 + 3, y0 + 14, '#3a2a1a', 3, 2);
        px(g, x0 + 16, y0 + 11, me.skin, 3, 3);
        px(g, x0 + 15, y0 + 10, '#4d5a28', 5, 1);
        px(g, x0 + 18, y0 + 13, '#2a2a2a', 7, 1);
      } else if (pos === 'kneeling') {
        px(g, x0 + 8, y0 + 12, '#3d4f22', 6, 3);
        px(g, x0 + 7, y0 + 13, '#3a2a1a', 2, 2);
        px(g, x0 + 11, y0 + 6, camo, 3, 7);
        px(g, x0 + 11, y0 + 3, me.skin, 3, 3);
        px(g, x0 + 10, y0 + 2, '#4d5a28', 5, 1);
        px(g, x0 + 13, y0 + 6, '#2a2a2a', 11, 1);
      } else {
        px(g, x0 + 10, y0 + 10, '#3d4f22', 4, 5);
        px(g, x0 + 9, y0 + 14, '#3a2a1a', 6, 1);
        px(g, x0 + 10, y0 + 4, camo, 4, 6);
        px(g, x0 + 10, y0 + 1, me.skin, 3, 3);
        px(g, x0 + 9, y0 + 1, '#4d5a28', 5, 1);
        px(g, x0 + 12, y0 + 4, '#2a2a2a', 12, 1);
      }
    }

    /** Range flag: angle from the pole shows strength, it streams the way the wind blows */
    function drawFlag(x, y) {
      px(g, x, y, '#c8c8d0', 1, 18);
      px(g, x - 1, y + 18, '#8a8a92', 3, 1);
      const v = S.wind;
      const k = Math.abs(v) / 10;
      const dir = v >= 0 ? 1 : -1;
      const a = k * Math.PI / 2;
      const flap = k > 0.05 ? Math.sin(t / (140 - 70 * k)) : 0;
      for (let i = 1; i <= 13; i++) {
        const ripple = flap * (i / 13) * 1.5;
        const fx = x + Math.round((Math.sin(a) * i + Math.cos(a) * ripple) * dir);
        const fy = y + Math.round(Math.cos(a) * i - Math.sin(a) * ripple);
        const thick = i < 5 ? 3 : i < 10 ? 2 : 1;
        px(g, fx, fy, i % 4 < 2 ? '#e03020' : '#f0f0f0', thick, thick);
      }
    }

    function drawPanel() {
      const bx = 131;
      if (S.holding) {
        drawKeyBox(g, bx, 1, 'SPACE', shaking() ? 'BREATHE!' : 'HOLDING', shaking() ? (Math.floor(t / 150) % 2 ? RED : ACCENT) : GO);
      } else drawKeyBox(g, bx, 1, 'SPACE', pauseGreen() ? 'HOLD' : 'BREATHE', pauseGreen() ? GO : ACCENT);
      px(g, 108, 17, EYE, 46, 3);
      if (S.holding) {
        const k = clamp(S.holdMs / GASP_MS, 0, 1);
        const okK = HOLD_MS / GASP_MS;
        px(g, 109, 18, k < okK ? GO : RED, Math.round(44 * k), 1);
        px(g, 109 + Math.round(44 * okK), 16, '#f0f0f0', 1, 5);
      } else {
        px(g, 109, 18, '#5a6a8a', Math.round(44 * breathLv()), 1);
        px(g, 109, 18, GO, Math.max(1, Math.round(44 * pauseLv)), 1);
      }
      // Trigger, or reload when dry
      if (S.reloadMs > 0) drawKeyBox(g, bx, 22, 'R', 'LOADING', '#8a8a9a');
      else if (empty() && S.spare > 0) drawKeyBox(g, bx, 22, 'R', 'RELOAD', Math.floor(t / 200) % 2 ? RED : ACCENT);
      else {
        const ready = inBlack() && aligned();
        const lFill = S.squeezing ? GO : S.callMs > 0 && S.callKind !== 'rapid' ? '#8a8a9a' : ready ? GO : ACCENT;
        drawKeyBox(g, bx, 22, 'L', S.squeezing || ready ? 'SQUEEZE' : 'AIM', lFill);
      }
      px(g, 108, 38, EYE, 46, 3);
      px(g, 109, 39, '#f0f0f0', Math.round(44 * clamp(S.squeeze, 0, 1)), 1);
      // Wind: flag and windage clicks
      drawFlag(14, 39);
      const clickWord = S.clicks === 0 ? 'WIND 0' : `${Math.abs(S.clicks)} ${S.clicks < 0 ? 'LEFT' : 'RIGHT'}`;
      drawKeyBox(g, 131, 43, 'Q E', clickWord, windOk() ? GO : ACCENT);
      // String card
      const st = cur();
      drawPixelText(g, `${st.yd} YD ${st.rapid ? 'RAPID' : 'SLOW'}`, 108, 62, '#f0f0f0');
      const magTxt = st.rapid ? ` MAG ${Math.max(0, S.mag)}` : '';
      drawPixelText(g, `${S.fired} OF ${st.shots}${magTxt}`, 108, 68, '#f0f0f0');
      drawPixelText(g, `${S.points} PTS`, 108, 74, ACCENT);
    }

    // ------------------------------------------------------------------ loop

    function windWords() {
      if (S.wind === 0) return 'Calm';
      return `Wind ${Math.abs(S.wind)} mph blowing ${S.wind > 0 ? 'left to right' : 'right to left'}`;
    }

    function hint() {
      if (!S) return '';
      if (S.over) return 'Course complete.';
      if (S.callKind === 'start' && S.callMs > 0) return `${windWords()}. Click your windage with <strong>Q</strong> / <strong>E</strong> now.`;
      if (S.callMs > 0 && S.callKind !== 'rapid') return S.callKind === 'slow' ? 'The pits are marking your shot...' : 'Marking the string...';
      if (S.reloadMs > 0) return 'Reloading...';
      if (empty() && S.spare > 0) return 'Magazine empty: press <strong>R</strong> to reload.';
      if (S.squeezing) return 'Squeezing: keep holding <strong>L</strong>.';
      if (shaking()) return 'You are shaking: let go of <strong>Space</strong> and breathe.';
      const wind = windOk() ? '' : `${windWords()}: <strong>Q</strong> / <strong>E</strong> until the WIND box is green. `;
      const align = aligned() ? '' : '<strong>W A S D</strong> to align the sights. ';
      if (S.holding) return wind + align + (inBlack() ? 'Post in the black: <strong>hold L</strong>.' : 'Wait for the post to settle in the black.');
      return wind + align + (pauseGreen() ? 'Natural pause: <strong>hold Space</strong>.' : 'Breathing... <strong>hold Space</strong> when the box turns green.');
    }

    function updateHud() {
      if (done || phase === 'brief' || !S) return;
      const st = cur();
      const head = phase === 'practice' ? 'Sighting shots: 200 yards prone'
        : `String ${S.stageIdx + 1} of ${S.plan.length}: ${st.yd} yards ${st.pos} ${st.rapid ? 'rapid' : 'slow'} fire`;
      setStatus(`${head}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${S.points} points so far · ${Math.max(0, S.stageMs / 1000).toFixed(0)} s left in this string · Expert 88, Marksman 76`;
      }
      setMeter(ui, phase === 'run' ? S.points / MAX_POINTS : 0);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if ((phase === 'practice' || phase === 'run') && S) press(e.code);
    };
    const onUp = (e) => {
      if (!KEYS.includes(e.code) || done) return;
      if ((phase === 'practice' || phase === 'run') && S) release(e.code);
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
      S.over = true;
      const pct = S.points / MAX_POINTS;
      const badge = BADGES.find(b => pct >= b.min);
      const score = scoreFor(pct);
      setStatus(`${badge ? `Qualified: <strong>${badge.name}</strong>` : '<span style="color:#ff6b6b">UNQUALIFIED</span>'} · ${S.points} of ${MAX_POINTS}`
        + `<span class="mg-step-hint">${S.jerks} jerked · ${S.misaligned} misaligned · ${S.windMisses} lost to wind</span>`);
      speak(badge ? `${badge.name}. ${S.points} POINTS.` : `UNQ. ${S.points} POINTS. YOU WILL REFIRE.`, 4000, badge ? EYE : RED);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity', 'intelligence'], {
          points: S.points, max: MAX_POINTS, badge: badge?.name ?? 'UNQUALIFIED', jerks: S.jerks,
          misaligned: S.misaligned, windMisses: S.windMisses, hits: shots.filter(s => s.pts === 5).length, total: shots.length, score
        }));
      }, 2600);
    }
  });
}

/**
 * Snapping In: dry fire through the rear sight aperture at a miniature barrel target, with the PMI calling
 * every shot. Sight alignment: the cheek weld drifts and slips after each shot, moving the rear aperture off the
 * post; W A S D re-centre it, and misalignment throws the shot off. Sight picture: the front sight post wobbles in a figure-eight (smaller with dexterity) and rides up and down
 * with your breathing. Hold Space at the natural pause (bottom of the exhale, box green) to stop the breathing
 * drift and shrink the wobble; hold too long and you start to shake. Hold L to squeeze (bar fills, the shot
 * breaks when full); let go early and you jerk the trigger, pulling the shot low and left.
 * Practice: 2 shots prone. Record: 4 prone, 4 kneeling, against the clock. Score per shot: black 1, 4 ring 0.6,
 * 3 ring 0.3, miss 0.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors, clamp, lerp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyL', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
const HEAD = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';

const CX = 60;
const CY = 40;
const APERTURE = 27;
const RINGS = [5, 10, 15];
const PAPER = 21;
const BREATH_MS = 3600;
const BREATH_PX = 14;
const HOLD_MS = 4000;
const GASP_MS = 7000;
const SQUEEZE_MS = 500;
const JERK = [-7, 9];
const CALL_MS = 1300;
const PRACTICE = [{ pos: 'prone', shots: 2 }];
const RECORD = [{ pos: 'prone', shots: 4, ms: 30000 }, { pos: 'kneeling', shots: 4, ms: 30000 }];
const WOBBLE = { prone: 4.5, kneeling: 8 };
const SHOT_SCORE = { 5: 1, 4: 0.6, 3: 0.3, 0: 0 };
const ALIGN_OK = 2.5;
const ALIGN_MAX = 10;
const ALIGN_ERR = 1.5;
const WELD_SLIP = 7;
const HEAD_SPEED = 0.006;

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runSteadyAim(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Snapping In',
      hint: '<strong>W A S D</strong> centre the post in the rear sight · hold <strong>Space</strong> at the natural pause (green) · hold <strong>L</strong> to squeeze with the post in the <strong>black</strong>'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const pauseLv = 0.12 + 0.06 * intT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let S = null;
    const shots = [];
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newString(plan) {
      return {
        plan, stageIdx: 0, fired: 0, stageMs: plan[0].ms ?? 0, points: 0, max: 0,
        breathT: BREATH_MS * 0.25, holding: false, holdMs: 0, squeezing: false, squeeze: 0, callMs: 0,
        wobT: Math.random() * 10000, jerks: 0, aim: [0, 0], align: slipWeld(), driftA: Math.random() * 6.28
      };
    }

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
      showBrief('Snapping In: BRASS', [
        'You are looking through the round <strong>rear sight</strong> at the <strong>front sight post</strong>. Two things must line up when the shot breaks:',
        '<strong>1. Sight alignment:</strong> the tip of the post centred in the rear sight. Your cheek weld drifts, and it slips after every shot: use <strong>W A S D</strong> to move your head until the rim and the ALIGN box turn <strong>green</strong>. Misaligned sights throw the shot off even if the post looks good on the target.',
        '<strong>2. Sight picture:</strong> the tip of the post in the <strong>black</strong> of the target.',
        'The post rides up and down with your breathing. <strong>Hold Space</strong> when the box turns <strong>green</strong> (bottom of the exhale, the natural pause): the drift stops and the wobble shrinks. Hold it more than about 4 seconds and you start to shake; let go to breathe again.',
        '<strong>Hold L</strong> to squeeze. The bar fills and the shot breaks when it is full. Let go early and you <strong>jerk</strong> the trigger: the shot goes low and left.',
        'The PMI calls every shot: black 5, then 4, 3, miss. Practice: 2 shots from prone.'
      ], () => {
        phase = 'practice';
        shots.length = 0;
        S = newString(PRACTICE);
        speak('PRONE. SNAP IN.', 1300);
      });
    }

    function briefRun() {
      showBrief('Snapping In: for the record', [
        `4 shots prone, then 4 kneeling. You get ${RECORD[0].ms / 1000} seconds per position; shots not fired in time are misses.`,
        'Kneeling wobbles more. Same fundamentals: align the sights, breathe, hold at the pause, post in the black, squeeze until it surprises you.'
      ], () => {
        phase = 'run';
        shots.length = 0;
        S = newString(RECORD);
        speak('PRONE. FOUR SHOTS. BEGIN.', 1400);
      });
    }

    // ------------------------------------------------------------------ rules

    const cur = () => S.plan[S.stageIdx];
    const breathLv = () => (S.holding ? S.heldLv : 0.5 - 0.5 * Math.cos(2 * Math.PI * S.breathT / BREATH_MS));
    const pauseGreen = () => !S.holding && S.callMs <= 0 && breathLv() < pauseLv;
    const shaking = () => S.holding && S.holdMs > HOLD_MS;
    const ringFor = d => (d <= RINGS[0] ? 5 : d <= RINGS[1] ? 4 : d <= RINGS[2] ? 3 : 0);
    const inBlack = () => Math.hypot(S.aim[0], S.aim[1]) <= RINGS[0];
    const aligned = () => Math.hypot(S.align[0], S.align[1]) <= ALIGN_OK;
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
      const heldLv = S.holding ? S.heldLv : breathLv();
      const wasHolding = S.holding;
      const shook = shaking();
      const wasAligned = aligned();
      const hit = [
        S.aim[0] + S.align[0] * ALIGN_ERR + (jerked ? JERK[0] : 0),
        S.aim[1] + S.align[1] * ALIGN_ERR + (jerked ? JERK[1] : 0)
      ];
      const pts = ringFor(Math.hypot(hit[0], hit[1]));
      shots.push({ x: hit[0], y: hit[1], pts, stage: S.stageIdx });
      S.fired++;
      S.points += pts;
      S.max += 5;
      if (jerked) S.jerks++;
      if (!wasAligned) S.misaligned = (S.misaligned ?? 0) + 1;
      S.squeezing = false;
      S.squeeze = 0;
      stopHold();
      const slip = slipWeld();
      S.align = clampAlign([S.align[0] + slip[0] * 0.7, S.align[1] + slip[1] * 0.7]);
      S.callMs = CALL_MS;
      const call = pts === 5 ? 'FIVE. IN THE BLACK.' : pts ? `${pts === 4 ? 'FOUR' : 'THREE'}.` : 'MISS.';
      let tip = '';
      if (pts < 5) {
        if (jerked) tip = ' YOU JERKED IT. SQUEEZE.';
        else if (!wasAligned) tip = ' ALIGN YOUR SIGHTS.';
        else if (shook) tip = ' YOU WERE SHAKING. BREATHE.';
        else if (!wasHolding) tip = ' HOLD YOUR BREATH.';
        else if (heldLv >= pauseLv) tip = ' HOLD AT THE PAUSE.';
        else tip = ' WAIT FOR THE BLACK.';
      }
      speak(call + tip, CALL_MS + 400, pts >= 4 ? EYE : RED);
      flashResult(ui, pts >= 4 ? 'hit' : 'miss', pts ? `${pts} POINTS` : 'MISS');
    }

    function nextStage() {
      S.holding = false;
      S.squeezing = false;
      S.squeeze = 0;
      if (S.stageIdx + 1 >= S.plan.length) return endString();
      S.stageIdx++;
      S.fired = 0;
      S.stageMs = cur().ms ?? 0;
      S.callMs = CALL_MS;
      speak(`${cur().pos.toUpperCase()}. FOUR SHOTS. BEGIN.`, 1400);
    }

    function endString() {
      if (phase === 'practice') {
        speak('GOOD. NOW FOR THE RECORD.', 1500);
        S.over = true;
        S.nextMs = 1500;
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
      else if (code === 'Space') startHold();
      else if (code === 'KeyL' && S.callMs <= 0) {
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
          speak('BREATHE, RECRUIT!', 1200, RED);
        }
      } else S.breathT = (S.breathT + dt) % BREATH_MS;
      S.aim = aimPoint();
      moveHead(dt);
      if (S.callMs > 0) {
        S.callMs -= dt;
        if (S.callMs <= 0 && S.fired >= cur().shots) nextStage();
        return;
      }
      if (cur().ms) {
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
          S.callMs = CALL_MS;
          speak(`TIME! CEASE FIRE. ${left} NOT FIRED.`, CALL_MS + 300, RED);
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
      for (let y = -r; y <= r; y++) {
        const hw = Math.floor(Math.sqrt(r * r - y * y));
        px(g, Math.round(cx - hw), Math.round(cy + y), color, hw * 2 + 1, 1);
      }
    }

    function render() {
      px(g, 0, 0, '#0c0c14', W, H);
      if (!S) return;
      // Through the aperture: grass, sky, the barrel and target, offset by where the rifle points
      const tx = CX - S.aim[0];
      const ty = CY - S.aim[1];
      const ax = Math.round(CX + S.align[0]);
      const ay = Math.round(CY + S.align[1]);
      for (let y = -APERTURE; y <= APERTURE; y++) {
        const hw = Math.floor(Math.sqrt(APERTURE * APERTURE - y * y));
        const sy = ay + y;
        const field = sy > ty + 26 ? '#6f8a48' : '#9cb8cf';
        px(g, ax - hw, sy, field, hw * 2 + 1, 1);
      }
      const barrelY = Math.round(ty + PAPER - 2);
      const barrelH = Math.max(0, ay + APERTURE + 1 - barrelY);
      px(g, Math.round(tx - 11), barrelY, '#b8742c', 23, barrelH);
      for (let y = barrelY + 5; y < barrelY + barrelH; y += 7) px(g, Math.round(tx - 11), y, '#8a5418', 23, 1);
      circle(tx, ty, PAPER, '#f2ecd8');
      circle(tx, ty, RINGS[2], '#e4dcc0');
      circle(tx, ty, RINGS[1], '#d8cfae');
      circle(tx, ty, RINGS[0], '#1a1a1a');
      ringLine(tx, ty, RINGS[2]);
      ringLine(tx, ty, RINGS[1]);
      // Shot holes from this position
      for (const s of shots) {
        if (s.timeout || s.stage !== S.stageIdx) continue;
        px(g, Math.round(tx + s.x), Math.round(ty + s.y), s.pts === 5 ? '#f0f0f0' : RED, 1, 1);
      }
      // Front sight post: its tip is the aim point
      const blur = shaking() ? (Math.floor(t / 60) % 2) : 0;
      px(g, CX - 1 + blur, CY, '#202020', 3, H - CY);
      px(g, CX - 5 + blur, CY + 20, '#202020', 11, H - CY);
      // Mask outside the rear aperture, then its rim: green when the post is centred
      for (let y = 0; y < H; y++) {
        const dy = y - ay;
        const hw = Math.abs(dy) <= APERTURE ? Math.floor(Math.sqrt(APERTURE * APERTURE - dy * dy)) : -1;
        if (hw < 0) px(g, 0, y, '#0c0c14', 106, 1);
        else {
          px(g, 0, y, '#0c0c14', ax - hw, 1);
          px(g, ax + hw + 1, y, '#0c0c14', 106 - ax - hw - 1, 1);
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
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: 1, y: 2, tailX: 5, color: say.color });
      }
    }

    function ringLine(cx, cy, r) {
      for (let a = 0; a < 160; a++) {
        const k = a / 160 * Math.PI * 2;
        px(g, Math.round(cx + Math.cos(k) * r), Math.round(cy + Math.sin(k) * r), '#8a8270', 1, 1);
      }
    }

    /** Small picture of the recruit in position and the PMI beside him */
    function drawInset() {
      const x0 = 1;
      const y0 = 58;
      px(g, x0, y0, '#3a3a4a', 32, 21);
      px(g, x0 + 1, y0 + 1, '#7a9a58', 30, 19);
      px(g, x0 + 1, y0 + 15, '#6a5a40', 30, 5);
      const camo = '#5f7a34';
      if (cur().pos === 'prone') {
        px(g, x0 + 9, y0 + 13, camo, 12, 3);
        px(g, x0 + 7, y0 + 14, '#3a2a1a', 3, 2);
        px(g, x0 + 20, y0 + 11, me.skin, 3, 3);
        px(g, x0 + 19, y0 + 10, '#4d5a28', 5, 1);
        px(g, x0 + 22, y0 + 13, '#2a2a2a', 9, 1);
      } else {
        px(g, x0 + 12, y0 + 12, '#3d4f22', 6, 3);
        px(g, x0 + 11, y0 + 13, '#3a2a1a', 2, 2);
        px(g, x0 + 15, y0 + 6, camo, 3, 7);
        px(g, x0 + 15, y0 + 3, me.skin, 3, 3);
        px(g, x0 + 14, y0 + 2, '#4d5a28', 5, 1);
        px(g, x0 + 17, y0 + 6, '#2a2a2a', 13, 1);
      }
      // PMI kneeling behind with campaign cover
      px(g, x0 + 3, y0 + 9, '#a08a60', 3, 6);
      px(g, x0 + 3, y0 + 6, '#a07050', 3, 3);
      px(g, x0 + 2, y0 + 5, '#6a5030', 5, 1);
      px(g, x0 + 3, y0 + 4, '#6a5030', 3, 1);
    }

    function drawPanel() {
      const bx = 133;
      // Breath box and gauge
      if (S.holding) {
        drawKeyBox(g, bx, 3, 'SPACE', shaking() ? 'BREATHE!' : 'HOLDING', shaking() ? (Math.floor(t / 150) % 2 ? RED : ACCENT) : GO);
      } else drawKeyBox(g, bx, 3, 'SPACE', pauseGreen() ? 'HOLD' : 'BREATHE', pauseGreen() ? GO : ACCENT);
      px(g, 110, 19, EYE, 46, 4);
      if (S.holding) {
        const k = clamp(S.holdMs / GASP_MS, 0, 1);
        const okK = HOLD_MS / GASP_MS;
        px(g, 111, 20, k < okK ? GO : RED, Math.round(44 * k), 2);
        px(g, 111 + Math.round(44 * okK), 18, '#f0f0f0', 1, 6);
      } else {
        px(g, 111, 20, '#5a6a8a', Math.round(44 * breathLv()), 2);
        px(g, 111, 20, GO, Math.max(1, Math.round(44 * pauseLv)), 1);
      }
      // Squeeze box and bar
      const ready = inBlack() && aligned();
      const lFill = S.squeezing ? GO : S.callMs > 0 ? '#8a8a9a' : ready ? GO : ACCENT;
      drawKeyBox(g, bx, 26, 'L', S.squeezing || ready ? 'SQUEEZE' : 'AIM', lFill);
      px(g, 110, 42, EYE, 46, 4);
      px(g, 111, 43, '#f0f0f0', Math.round(44 * clamp(S.squeeze, 0, 1)), 2);
      // Shot card for this position
      const cx = 120;
      const cy = 63;
      const k = 13 / PAPER;
      circle(cx, cy, 13, '#f2ecd8');
      circle(cx, cy, Math.round(RINGS[2] * k), '#e4dcc0');
      circle(cx, cy, Math.round(RINGS[1] * k), '#d8cfae');
      circle(cx, cy, Math.round(RINGS[0] * k), '#1a1a1a');
      for (const s of shots) {
        if (s.timeout || s.stage !== S.stageIdx) continue;
        const sx = clamp(Math.round(cx + s.x * k), cx - 14, cx + 14);
        const sy = clamp(Math.round(cy + s.y * k), cy - 14, cy + 14);
        px(g, sx, sy, s.pts === 5 ? '#f0f0f0' : RED, 1, 1);
      }
      const stageShots = shots.filter(s => s.stage === S.stageIdx);
      const pts = stageShots.reduce((a, s) => a + s.pts, 0);
      drawPixelText(g, cur().pos === 'prone' ? 'PRONE' : 'KNEEL', 136, 52, '#f0f0f0');
      drawPixelText(g, `${S.fired} OF ${cur().shots}`, 136, 60, '#f0f0f0');
      drawPixelText(g, `${pts} PTS`, 136, 68, ACCENT);
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (!S) return '';
      if (S.over) return 'String complete.';
      if (S.callMs > 0) return 'The PMI is calling your shot...';
      if (S.squeezing) return 'Squeezing: keep holding <strong>L</strong> until the shot breaks.';
      if (shaking()) return 'You are shaking: let go of <strong>Space</strong> and breathe.';
      const align = aligned() ? '' : 'Sights not aligned: <strong>W A S D</strong> to centre the post in the rear sight. ';
      if (S.holding) return align + (inBlack() ? 'Post in the black: <strong>hold L</strong> to squeeze.' : 'Holding your breath. Wait for the post to settle in the black, then <strong>hold L</strong>.');
      return align + (pauseGreen() ? 'Natural pause: <strong>hold Space</strong> now.' : 'Breathing... <strong>hold Space</strong> when the box turns <strong>green</strong>.');
    }

    function updateHud() {
      if (done || phase === 'brief' || !S) return;
      setStatus(`${phase === 'practice' ? 'Practice: prone' : `For the record: ${cur().pos}`}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${S.points} / ${S.max} points · ${Math.max(0, S.stageMs / 1000).toFixed(0)} s left in this position`;
      }
      setMeter(ui, S.max ? S.points / S.max : 1);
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
      const score = shots.length ? shots.reduce((a, s) => a + SHOT_SCORE[s.pts], 0) / shots.length : 0;
      const fives = shots.filter(s => s.pts === 5).length;
      setStatus(`Snapping in complete · ${S.points} / ${S.max} points · ${fives} in the black · ${S.misaligned ?? 0} misaligned · ${S.jerks} jerked`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity', 'intelligence'], {
          hits: fives, total: shots.length, points: S.points, max: S.max, jerks: S.jerks, misaligned: S.misaligned ?? 0, score
        }));
      }, 1800);
    }
  });
}

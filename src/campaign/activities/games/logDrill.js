/**
 * Log Drills: five recruits under one log, the D.I. calling the movements and the team counting
 * the reps. You are on the front end.
 *  Log up / right shoulder: I on the count. Overhead press and curls: I up, K down, on the beat.
 *  Squats: S down, W up. Log to waist / log down: K.
 * Off-beat, wrong or missed inputs tilt the log toward your end; too much and the team drops it
 * ("DROP IT! AGAIN!"). A tired teammate on the tail end lags and the log sags there: Space sounds
 * off the count and pulls the team back in step (limited calls, more with leadership).
 * Strength is your stamina: each rep drains it, and a tired lifter has a narrower timing window.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, clamp, lerp, easeInOut } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';

const W = 160;
const KEYS = ['Space', 'KeyI', 'KeyK', 'KeyS', 'KeyW'];
const CAPS = { KeyI: 'I', KeyK: 'K', KeyS: 'S', KeyW: 'W' };
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GOOD = '#6dff8a';

const BEAT_MS = 800;
/** Inputs this far from a beat still count as an attempt at it (off the beat) */
const OFF_MS = 420;
const MOVE_MS = 300;
const LANE_AHEAD = 2400;
const COUNTS = ['ONE!', 'TWO!', 'THREE!', 'FOUR!', 'FIVE!', 'SIX!'];

/** Hand height on the log for each position; squat lowers the whole lifter */
const POSE = {
  ground: { logY: 67, squat: 8 },
  waist: { logY: 58, squat: 0 },
  chest: { logY: 51, squat: 0 },
  shoulder: { logY: 47, squat: 0 },
  overhead: { logY: 33, squat: 0 },
  squat: { logY: 53, squat: 6 }
};
const LIFTER_X = [34, 52, 70, 88, 106];
const LOG_X0 = 26;
const LOG_X1 = 114;
const DI_X = 142;
const TEAM_COLORS = [null, ['#c89070', '#3a2a1a'], ['#8a5a3a', '#1a1410'], ['#e0b890', '#8a6a3a'], ['#6a4028', '#14100c']];

function buildScript(practice) {
  const beats = [];
  const says = [];
  const lags = [];
  let t = 900;
  let rep = 0;
  const say = (text, ms = 1500) => { says.push({ t, text }); t += ms; };
  const beat = (key, pose, repId = -1, count = '') => {
    beats.push({ t, key, pose, rep: repId, count, state: null, judgedAt: 0 });
    t += BEAT_MS;
  };
  const exercise = (name, n, upKey, upPose, downKey, downPose, lagAt = -1) => {
    say(`${name}!`, 1500);
    for (let i = 0; i < n; i++) {
      if (i === lagAt) lags.push(t);
      beat(upKey, upPose, rep, COUNTS[i]);
      beat(downKey, downPose, rep);
      rep++;
    }
    t += 400;
  };
  say('LOG... UP!', 1100);
  beat('KeyI', 'waist');
  say('RIGHT SHOULDER!', 1100);
  beat('KeyI', 'shoulder');
  t += 300;
  if (practice) {
    exercise('OVERHEAD PRESS', 4, 'KeyI', 'overhead', 'KeyK', 'shoulder', 1);
  } else {
    exercise('OVERHEAD PRESS', 6, 'KeyI', 'overhead', 'KeyK', 'shoulder', 3);
    exercise('SQUATS', 6, 'KeyS', 'squat', 'KeyW', 'shoulder', 2);
    say('LOG TO WAIST!', 1100);
    beat('KeyK', 'waist');
    t += 300;
    exercise('CURLS', 6, 'KeyI', 'chest', 'KeyK', 'waist', 1);
  }
  say('LOG... DOWN!', 1100);
  beat('KeyK', 'ground');
  return { beats, says, lags, end: t + 900, reps: rep };
}

function drawLifter(g, x, handY, squat, colors, { you = false, droop = 0, shake = 0, t = 0 } = {}) {
  const hipY = 61 + squat + droop;
  const shY = 50 + squat + droop;
  const headY = 43 + squat + droop;
  const trousers = '#4d5a28';
  const shirt = you ? '#5f7a34' : '#556b2f';
  if (squat > 0) {
    const kneeX = x + 2 + Math.round(squat / 2);
    const kneeY = Math.round((hipY + 72) / 2);
    drawLine(g, x - 1, hipY, kneeX, kneeY, trousers, 2);
    drawLine(g, kneeX, kneeY, x - 1, 71, trousers, 2);
  } else {
    px(g, x - 2, hipY, trousers, 2, 72 - hipY);
    px(g, x + 1, hipY, trousers, 2, 72 - hipY);
  }
  px(g, x - 2, 71, '#2a2420', 3, 1);
  px(g, x + 1, 71, '#2a2420', 3, 1);
  px(g, x - 2, shY, shirt, 5, hipY - shY + 1);
  px(g, x - 2, headY, colors.skin, 5, 6);
  px(g, x - 2, headY, colors.hair, 5, 2);
  px(g, x + 2, headY + 3, EYE, 1, 1);
  if (droop > 0 && Math.floor(t / 300) % 2) px(g, x - 3, headY + 2 + ((t >> 6) % 4), '#bfe8ff', 1, 1);
  const jit = shake ? Math.round(Math.sin(t * 0.08) * shake) : 0;
  return { shoulder: [x, shY + 1], hand: [x + 1 + jit, handY + 1] };
}

function drawArm(g, arm, color) {
  const [sx, sy] = arm.shoulder;
  const [hx, hy] = arm.hand;
  const ex = Math.round((sx + hx) / 2) + 3;
  const ey = Math.round((sy + hy) / 2);
  drawLine(g, sx, sy, ex, ey, color, 2);
  drawLine(g, ex, ey, hx, hy, color, 2);
}

function buildField() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = 80;
  const g = c.getContext('2d');
  for (let y = 0; y < 50; y++) {
    const k = y / 50;
    px(g, 0, y, `rgb(${Math.round(110 + 60 * k)}, ${Math.round(160 + 40 * k)}, ${Math.round(210 + 20 * k)})`, W, 1);
  }
  for (let x = 0; x < W; x += 6) {
    const h = 6 + ((x * 37) % 7);
    px(g, x, 50 - h, '#3d5a2a', 7, h);
    px(g, x + 2, 50 - h - 2, '#4a6a32', 3, 2);
  }
  px(g, 0, 50, '#7a8a4a', W, 16);
  px(g, 0, 66, '#d8c08a', W, 14);
  g.fillStyle = '#c8b07a';
  for (let x = 0; x < W; x += 5) g.fillRect(x + ((x * 7) % 3), 68 + ((x * 3) % 9), 2, 1);
  return c;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runLogTeamLift(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Log Drills',
      hint: 'On the beat: <strong>I</strong> up / <strong>K</strong> down (press, curls, log up/down) · <strong>S</strong> down / <strong>W</strong> up (squats) · <strong>Space</strong> sound off when a teammate lags'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    const field = buildField();
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const statT = keys => clamp((speedFor(character, keys) - 0.7) / 0.6, 0, 1);
    const strT = statT(['strength']);
    const leadT = statT(['leadership']);
    const beatCost = 0.024 * (1.3 - 0.6 * strT);
    // Always at least one sound-off per scripted lag
    const maxCalls = Math.max(buildScript(false).lags.length, 2 + Math.round(2 * leadT));
    const you = recruitColors(character);
    const team = TEAM_COLORS.map((c, i) => (i === 0 ? you : { skin: c[0], hair: c[1] }));

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let script = buildScript(true);
    let run = null;
    const newRun = () => ({
      st: 0, tilt: 0, teamTilt: 0, lag: false, lagIdx: 0, calls: phase === 'run' ? maxCalls : 99,
      stamina: 1, dropT: 0, drops: 0, dirty: new Set(), clean: 0, lastSay: -1, lastBeat: -1, wasted: 0
    });
    run = newRun();
    const diSay = { text: '', ms: 0, color: EYE };
    const teamSay = { text: '', ms: 0 };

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
      showBrief('Log drills', [
        'Five recruits, one log. You are on the front end. The D.I. calls the movement, the team counts the reps, and everyone moves on the count.',
        'Watch the beat lane at the top left: press the key as its box reaches the line. <strong>I</strong> lifts (log up, to the shoulder, press up, curl up), <strong>K</strong> lowers. Squats: <strong>S</strong> down, <strong>W</strong> up.',
        'Early, late or wrong moves tilt the log down on your end. Too much tilt and the team drops it.',
        'When a teammate gets tired and lags, the log sags on his end: press <strong>Space</strong> to sound off the count and pull everyone back in step.',
        'Short practice first: log up, right shoulder, four presses.'
      ], () => {
        phase = 'practice';
        script = buildScript(true);
        run = newRun();
      });
    }

    function briefRun() {
      showBrief('Log drills: for the record', [
        'Overhead press, squats, curls: six reps each. Every clean rep counts, drops cost you.',
        `You have the voice for ${maxCalls} sound-offs. Save them for when a teammate actually lags.`,
        'Your strength runs down with every rep. Tired arms make the timing tighter.'
      ], () => {
        phase = 'run';
        script = buildScript(false);
        run = newRun();
      });
    }

    // ---------------------------------------------------------------- timing

    const windowMs = () => 140 + 110 * run.stamina;

    function teamPose() {
      let from = POSE.ground;
      let to = POSE.ground;
      let at = -Infinity;
      for (const b of script.beats) {
        if (b.t > run.st) break;
        from = to;
        to = POSE[b.pose];
        at = b.t;
      }
      const k = easeInOut(clamp((run.st - at) / MOVE_MS, 0, 1));
      return { logY: lerp(from.logY, to.logY, k), squat: lerp(from.squat, to.squat, k) };
    }

    function addTilt(amount, text) {
      run.tilt += amount;
      flashResult(ui, 'miss', text);
    }

    function judge(b, result) {
      b.state = result;
      b.judgedAt = t;
      if (b.rep >= 0 && result !== 'hit') run.dirty.add(b.rep);
      if (b.rep >= 0) run.stamina = Math.max(0, run.stamina - beatCost * (b.pose === 'overhead' ? 1.5 : 1));
    }

    function press(code) {
      if (run.dropT > 0) return;
      let best = null;
      for (const b of script.beats) {
        if (b.state) continue;
        const d = Math.abs(run.st - b.t);
        if (d <= OFF_MS && (!best || d < Math.abs(run.st - best.t))) best = b;
      }
      if (!best) {
        addTilt(0.1, 'WAIT FOR THE COUNT');
        return;
      }
      const d = run.st - best.t;
      if (code !== best.key) {
        judge(best, 'wrong');
        addTilt(0.3, 'WRONG MOVE');
      } else if (Math.abs(d) <= windowMs()) {
        judge(best, 'hit');
        run.tilt = Math.max(0, run.tilt - 0.15);
      } else {
        judge(best, 'off');
        addTilt(0.3, d < 0 ? 'EARLY' : 'LATE');
      }
    }

    function soundOff() {
      if (run.dropT > 0) return;
      if (run.calls <= 0) {
        flashResult(ui, 'miss', 'NO VOICE LEFT');
        return;
      }
      if (phase === 'run') run.calls--;
      teamSay.text = 'SOUND OFF! ONE! TWO!';
      teamSay.ms = 1000;
      if (run.lag) {
        run.lag = false;
        run.teamTilt = 0;
        flashResult(ui, 'hit', 'BACK IN STEP');
      } else {
        run.wasted++;
        flashResult(ui, 'miss', 'NOBODY WAS LAGGING');
      }
    }

    function drop() {
      run.drops += phase === 'run' ? 1 : 0;
      run.dropT = 1700;
      run.tilt = 0;
      run.teamTilt = 0;
      run.lag = false;
      const near = script.beats.find(b => b.rep >= 0 && Math.abs(b.t - run.st) < BEAT_MS * 2);
      if (near) run.dirty.add(near.rep);
      diSay.text = 'DROP IT! AGAIN!';
      diSay.ms = 1500;
      diSay.color = RED;
      flashResult(ui, 'miss', 'LOG DROPPED');
    }

    function updatePlay(dt) {
      if (run.dropT > 0) {
        run.dropT -= dt;
        return;
      }
      run.st += dt;
      const s = run.st;
      script.says.forEach((sy, i) => {
        if (i > run.lastSay && s >= sy.t) {
          run.lastSay = i;
          diSay.text = sy.text;
          diSay.ms = 1300;
          diSay.color = EYE;
          run.stamina = Math.min(1, run.stamina + 0.08);
        }
      });
      script.beats.forEach((b, i) => {
        if (i > run.lastBeat && s >= b.t) {
          run.lastBeat = i;
          if (b.count) {
            teamSay.text = b.count;
            teamSay.ms = 450;
          }
        }
        if (!b.state && s > b.t + OFF_MS) {
          judge(b, 'miss');
          addTilt(0.4, 'MISSED THE COUNT');
        }
      });
      if (run.lagIdx < script.lags.length && s >= script.lags[run.lagIdx]) {
        run.lagIdx++;
        run.lag = true;
      }
      if (run.lag) run.teamTilt += dt * 0.00028;
      run.tilt = Math.max(0, run.tilt - dt * 0.00015);
      if (run.tilt >= 1 || run.teamTilt >= 1) drop();
      if (s >= script.end) {
        if (phase === 'practice') {
          diSay.text = 'GOOD. NOW FOR REAL.';
          diSay.ms = 1500;
          briefRun();
        } else finish();
      }
    }

    // ---------------------------------------------------------------- render

    function drawBeatLane() {
      px(g, 2, 2, 'rgba(10, 12, 24, 0.75)', 72, 11);
      px(g, 10, 2, ACCENT, 1, 11);
      for (const b of script.beats) {
        const ahead = b.t - run.st;
        const flash = b.state && t - b.judgedAt < 350;
        if (ahead > LANE_AHEAD || (b.state && !flash) || ahead < -OFF_MS) continue;
        const x = Math.round(10 + Math.max(0, ahead) * (60 / LANE_AHEAD));
        const bg = flash ? (b.state === 'hit' ? GOOD : RED) : '#3d3d5c';
        px(g, x - 4, 3, bg, 9, 9);
        px(g, x - 3, 4, flash ? bg : '#1e1e30', 7, 7);
        drawPixelText(g, CAPS[b.key], x - 1, 5, flash ? EYE : '#e8e8f0');
      }
    }

    function render() {
      g.drawImage(field, 0, 0);
      const dropped = run.dropT > 0;
      const pose = dropped ? POSE.ground : teamPose();
      const sag0 = run.tilt * 7;
      const sag1 = run.teamTilt * 7;
      const y0 = pose.logY + (dropped ? 0 : sag0);
      const y1 = pose.logY + (dropped ? 0 : sag1);
      const logAt = x => lerp(y0, y1, (x - LOG_X0) / (LOG_X1 - LOG_X0));

      // D.I.
      px(g, DI_X - 2, 61, '#4d5a28', 2, 11);
      px(g, DI_X + 1, 61, '#4d5a28', 2, 11);
      px(g, DI_X - 3, 50, '#c8b890', 7, 12);
      px(g, DI_X - 2, 44, '#c89070', 5, 6);
      px(g, DI_X - 5, 43, '#8a6a3a', 11, 1);
      px(g, DI_X - 2, 40, '#8a6a3a', 5, 3);
      px(g, DI_X - 3, 51, '#b8a880', 1, 9);
      px(g, DI_X + 3, 51, '#b8a880', 1, 9);

      const arms = LIFTER_X.map((x, i) => drawLifter(g, x, Math.round(logAt(x)), pose.squat, team[i], {
        you: i === 0,
        droop: i === 4 && run.lag ? 1 : 0,
        shake: i === 0 && run.stamina < 0.3 ? 1 : 0,
        t
      }));

      // The log
      for (let x = LOG_X0; x <= LOG_X1; x++) {
        const y = Math.round(logAt(x));
        px(g, x, y - 2, '#8a6038', 1, 2);
        px(g, x, y, '#6a4428', 1, 2);
        if ((x * 7) % 11 === 0) px(g, x, y - 1, '#5a3a20', 2, 1);
      }
      for (const [x, y] of [[LOG_X0, y0], [LOG_X1, y1]]) {
        px(g, x - 1, Math.round(y) - 2, '#c8a070', 2, 4);
        px(g, x - 1, Math.round(y) - 1, '#9a7448', 1, 2);
      }
      arms.forEach((a, i) => drawArm(g, a, i === 0 ? '#5f7a34' : '#556b2f'));

      // You marker
      const headY = 43 + pose.squat;
      px(g, LIFTER_X[0] - 1, headY - 6, ACCENT, 3, 1);
      px(g, LIFTER_X[0], headY - 5, ACCENT, 1, 1);

      if (phase === 'practice' || phase === 'run') {
        drawBeatLane();
        const calls = phase === 'run' ? `VOICE ${run.calls}` : '';
        if (calls) drawPixelText(g, calls, 4, 16, '#e8e8f0');
      }
      if (teamSay.ms > 0 && teamSay.text) {
        const w = textWidth(teamSay.text) + 5;
        drawBubble(g, teamSay.text, { x: clamp(70 - w / 2, 1, W - w - 1), y: 22, tailX: 60 });
      }
      if (diSay.ms > 0 && diSay.text) {
        const w = textWidth(diSay.text) + 5;
        drawBubble(g, diSay.text, { x: Math.max(78, W - w - 2), y: 1, tailX: DI_X, color: diSay.color });
      }
    }

    // ------------------------------------------------------------------ loop

    function updateHud() {
      if (done || phase === 'brief') return;
      const next = script.beats.find(b => !b.state);
      const lagHint = run.lag ? 'A teammate is lagging, the log is sagging on his end! <strong>Space</strong> to sound off.' : '';
      if (phase === 'practice') {
        const hint = lagHint || (next ? `Press <strong>${CAPS[next.key]}</strong> as the box reaches the yellow line.` : 'Log down.');
        setStatus(`Practice<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Instruction period · not scored';
      } else {
        const clean = [...Array(script.reps).keys()]
          .filter(r => !run.dirty.has(r) && script.beats.filter(b => b.rep === r).every(b => b.state === 'hit')).length;
        run.clean = clean;
        const hint = lagHint || (run.tilt > 0.5 ? 'The log is tilting on your end! Hit the count.' : 'Move on the count. Watch the beat lane.');
        setStatus(`Log drills<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = `Clean reps ${clean} / ${script.reps} · drops ${run.drops}`;
      }
      setMeter(ui, run.stamina);
    }

    function update(dt) {
      t += dt;
      diSay.ms -= dt;
      teamSay.ms -= dt;
      if (phase === 'practice' || phase === 'run') updatePlay(dt);
      updateHud();
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
      } else if (phase === 'practice' || phase === 'run') {
        if (e.code === 'Space') soundOff();
        else press(e.code);
      }
    };
    window.addEventListener('keydown', onDown);

    briefPractice();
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
      updateHud();
      const score = clamp(run.clean / script.reps - 0.1 * run.drops, 0, 1);
      diSay.text = run.drops ? 'GET IT TOGETHER.' : score >= 0.85 ? 'OUTSTANDING. LOG DOWN.' : 'LOG DOWN. TIGHTEN UP.';
      diSay.ms = 2000;
      diSay.color = EYE;
      setStatus(`Log drills complete · ${run.clean} / ${script.reps} clean reps · ${run.drops} drops · ${run.wasted} wasted sound-offs`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['strength', 'leadership'], {
          clean: run.clean, reps: script.reps, drops: run.drops, wastedCalls: run.wasted, score
        }));
      }, 2000);
    }
  });
}

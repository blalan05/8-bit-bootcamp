/**
 * Three-mile pacing run, side-scrolling past the airfield fence. Alternate A / D to stride:
 * your rhythm sets your pace. Run faster than you can sustain and your breath drains; empty
 * it and you are sucking wind. The drill instructor runs your target pace — stay with him.
 * Along the way: a side stitch (ease off until it clears), a recruit falling out (pace him
 * back in for leadership, or leave him), and the final kick where saved breath becomes speed.
 */
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, shade } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from '../games/processingStations.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const ZERO_RED = '#c82020';
const SHIRT = '#6a7040';
const SHORTS = '#2e3a22';
const SHOE = '#e8e8e0';
const DI_COVER = '#a07a44';

export const RUN_MILES = 3;
/** One game second is this many seconds on the real clock. */
const TIME_SCALE = 20;
const PX_PER_MILE = 2400;
const PLAYER_X = 62;
const PLAYER_LANE = 68;
const FASTEST = 5;
const SLOWEST = 11;
const WALK_PACE = 15;
const IDLE_MS = 900;
const WINDED_MS = 3000;
const STITCH_CLEAR_MS = 2500;
const STITCH_MAX_MS = 12000;
const HELP_MILES = 0.3;
const KICK_MILES = 0.25;
const CHOICE_MS = 3500;
const KEYS = { left: 'KeyA', right: 'KeyD', help: 'Space' };

export const formatClock = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const formatPace = (minPerMile) => formatClock(minPerMile * 60);

/** Side-view runner in PT gear, facing right; feet at `fy`. */
function drawRunner(g, x, fy, frame, colors, opts = {}) {
  x = Math.round(x);
  fy = Math.round(fy);
  const skin = colors.skin;
  const lean = opts.hunch ? 1 : 0;
  px(g, x - 3, fy, 'rgba(0, 0, 0, 0.3)', 7, 1);
  // Legs
  const [a, b] = frame ? [[2, 0], [-2, -1]] : [[-2, 0], [2, -1]];
  drawLine(g, x, fy - 6, x + a[0], fy + a[1] - 1, shade(skin, 0.9));
  drawLine(g, x, fy - 6, x + b[0], fy + b[1] - 1, skin);
  px(g, x + a[0], fy + a[1] - 1, SHOE, 2, 1);
  px(g, x + b[0], fy + b[1] - 1, SHOE, 2, 1);
  px(g, x - 2, fy - 8, opts.shorts ?? SHORTS, 4, 2);
  // Torso, arm
  px(g, x - 2 + lean, fy - 13, opts.shirt ?? SHIRT, 4, 5);
  if (opts.hunch) px(g, x + 1, fy - 9, skin, 1, 2);
  else px(g, x + (frame ? 2 : -2) + lean, fy - 12, skin, 1, 3);
  // Head
  const hx = x - 2 + lean * 2;
  const hy = fy - 17;
  px(g, hx, hy, skin, 4, 4);
  px(g, hx, hy, opts.cover ? DI_COVER : colors.hair ?? '#3a2a1a', 4, 1);
  px(g, hx + 3, hy + 1, EYE);
  if (opts.cover) {
    px(g, hx - 2, hy, DI_COVER, 8, 1);
    px(g, hx + 1, hy - 2, DI_COVER, 2, 2);
    px(g, hx, hy - 1, shade(DI_COVER, 0.8), 4, 1);
  }
  if (opts.sweat) px(g, hx - 1, hy + 1 + (Math.floor(opts.t / 140) % 3), '#9ad0ff');
}

function drawSky(g, t) {
  px(g, 0, 0, '#9ec8e8', W, 34);
  px(g, 0, 26, '#b8d8ee', W, 8);
  // Airliner climbing out of the airfield now and then
  const cycle = (t / 1000) % 22;
  if (cycle < 9) {
    const k = cycle / 9;
    const x = Math.round(-20 + k * 200);
    const y = Math.round(24 - k * 20);
    px(g, x, y, '#f4f4f4', 10, 2);
    px(g, x + 8, y - 1, '#f4f4f4', 3, 1);
    px(g, x + 3, y - 2, '#d0d0d8', 3, 2);
    px(g, x, y - 2, '#c82020', 2, 2);
  }
}

/** Parallax strip that repeats every `period` px; `draw(x)` paints one tile at x. */
function strip(scroll, factor, period, draw) {
  const off = -((scroll * factor) % period);
  for (let x = off - period; x < W + period; x += period) draw(Math.round(x));
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @param {{ title?: string, label?: string }} [opts]
 * @returns {Promise<{ realSeconds: number, splits: number[], helped: boolean|null, stitch: boolean, winded: number, sustainPace: number }>}
 */
export function runPaceRun(container, character, { title = '3-Mile Run', label = 'run' } = {}) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title,
      hint: 'Alternate <strong>A</strong> / <strong>D</strong> to stride; your rhythm is your pace. Stay in the green band (run with the D.I.). Faster drains breath; empty breath and you are sucking wind.'
    });
    const { stage, status } = mountStage(ui);
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');
    const undeclare = declarePadKeys([KEYS.left, KEYS.right, KEYS.help]);
    const g = stage.ctx;
    const colors = recruitColors(character);
    const statT = (speedFor(character, ['endurance']) - 0.7) / 0.6;
    const sustain = 8 - statT * 1.5;
    const band = [sustain - 0.4, sustain + 0.6];

    const pack = Array.from({ length: 7 }, (_, i) => ({
      pace: sustain - 0.6 + Math.random() * 1.9,
      miles: (Math.random() - 0.5) * 0.02,
      lane: [58, 62, 72, 76, 60, 74, 64][i],
      phase: Math.random() * 300,
      colors: { skin: shade('#c89070', 0.6 + Math.random() * 0.6), hair: '#2a1a10' }
    }));
    const di = { miles: 0.004, lane: 60 };

    let t = 0;
    let miles = 0;
    let realSec = 0;
    let scroll = 0;
    let lastKey = null;
    let lastPressT = -9999;
    let interval = 520;
    let stride = 0;
    let stumble = 0;
    let breath = 1;
    let winded = 0;
    let windedCount = 0;
    let pace = WALK_PACE;
    let started = false;
    let done = false;
    const splits = [];
    const diSays = { text: '', color: EYE, ms: 0 };
    const say = (text, ms, color = EYE) => Object.assign(diSays, { text, ms, color });

    const stitchAt = 0.9 + Math.random() * 0.5;
    const stitch = { state: 'pending', easy: 0, ms: 0 };
    const fallAt = 1.85 + Math.random() * 0.35;
    const fall = { state: 'pending', ms: 0, until: 0, buddy: null };
    let helped = null;
    let kickCalled = false;

    function setStatus(html) {
      if (status.dataset.html === html) return;
      status.dataset.html = html;
      status.innerHTML = html;
    }

    function onPress(code) {
      if (done) return;
      if (code === KEYS.help) {
        if (fall.state === 'choice') helpHim();
        return;
      }
      if (!started) started = true;
      if (code === lastKey) {
        stumble = 400;
        say('LEFT, RIGHT!', 600, ZERO_RED);
        flashResult(ui, 'miss', 'STUMBLE');
      } else {
        const gap = t - lastPressT;
        if (gap < 1200) interval = interval * 0.6 + gap * 0.4;
        else interval = 520;
      }
      lastKey = code;
      lastPressT = t;
      stride = 1 - stride;
    }

    function helpHim() {
      fall.state = 'helping';
      fall.until = miles + HELP_MILES;
      helped = true;
      replyRow.innerHTML = '';
      say('BRING HIM IN!', 1200);
      flashResult(ui, 'hit', 'PACING HIM IN');
    }

    const onKey = (e) => {
      if (![KEYS.left, KEYS.right, KEYS.help].includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) onPress(e.code);
    };
    window.addEventListener('keydown', onKey);
    replyRow.addEventListener('click', (e) => {
      if (e.target.closest('[data-help]')) helpHim();
    });

    function tappedPace() {
      if (!started || t - lastPressT > IDLE_MS) return WALK_PACE;
      const gapNow = Math.max(interval, (t - lastPressT) * 0.8);
      return Math.max(FASTEST, Math.min(SLOWEST, 5 + (gapNow - 120) / 400 * 6));
    }

    function update(dt) {
      const sec = dt / 1000;
      let p = tappedPace();
      if (stumble > 0) { p = Math.max(p, sustain + 2.5); stumble -= dt; }
      if (winded > 0) { p = Math.max(p, sustain + 1.5); winded -= dt; }
      if (fall.state === 'helping') p = Math.max(p, sustain + 0.6);
      pace += (p - pace) * Math.min(1, sec * 4);

      // Breath: faster than sustainable drains it, slower recovers
      const kick = miles >= RUN_MILES - KICK_MILES;
      let drain = pace < sustain ? (sustain - pace) * 0.18 : -((pace - sustain) * 0.08 + 0.02);
      if (drain > 0 && stitch.state === 'active') drain *= 2;
      if (drain > 0 && kick) drain *= 0.5;
      breath = Math.max(0, Math.min(1, breath - drain * sec));
      if (breath <= 0 && winded <= 0) {
        winded = WINDED_MS;
        windedCount++;
        say('YOU ARE SUCKING WIND!', 1500, ZERO_RED);
        flashResult(ui, 'miss', 'WINDED');
      }

      if (started) {
        const realDt = sec * TIME_SCALE;
        realSec += realDt;
        const before = miles;
        miles = Math.min(RUN_MILES, miles + realDt / 60 / pace);
        scroll += (miles - before) * PX_PER_MILE;
        for (const r of pack) r.miles += realDt / 60 / r.pace;
        di.miles += realDt / 60 / sustain;
        for (let m = 1; m <= RUN_MILES; m++) {
          if (before < m && miles >= m) {
            splits.push(realSec);
            if (m < RUN_MILES) {
              say(`MILE ${m}! ${formatClock(realSec)}`, 1400);
              flashResult(ui, 'wait', `MILE ${m}: ${formatClock(realSec - (splits[m - 2] ?? 0))}`);
            }
          }
        }
      }

      // Side stitch
      if (stitch.state === 'pending' && miles >= stitchAt) {
        stitch.state = 'active';
        say('PUSH THROUGH IT!', 1200);
        flashResult(ui, 'miss', 'SIDE STITCH');
      } else if (stitch.state === 'active') {
        stitch.ms += dt;
        if (pace >= sustain + 0.3 && pace < WALK_PACE) stitch.easy += dt;
        if (stitch.easy >= STITCH_CLEAR_MS || stitch.ms >= STITCH_MAX_MS) {
          stitch.state = 'cleared';
          if (stitch.ms >= STITCH_MAX_MS) breath = Math.max(0, breath - 0.3);
          flashResult(ui, 'hit', 'STITCH GONE');
        }
      }

      // A recruit falls out beside you
      if (fall.state === 'pending' && miles >= fallAt) {
        fall.state = 'choice';
        fall.ms = 0;
        fall.buddy = { miles: miles + 0.004, lane: 72, colors: { skin: shade('#c89070', 0.8), hair: '#2a1a10' } };
        replyRow.innerHTML = '<button type="button" class="btn btn-secondary mg-reply" data-help>Pace him in (Space)</button>';
      } else if (fall.state === 'choice') {
        fall.ms += dt;
        fall.buddy.miles += sec * TIME_SCALE / 60 / (sustain + 3);
        if (fall.ms >= CHOICE_MS) {
          fall.state = 'left';
          helped = false;
          replyRow.innerHTML = '';
        }
      } else if (fall.state === 'helping') {
        fall.buddy.miles = miles + 0.0015;
        if (miles >= fall.until) {
          fall.state = 'done';
          say('GOOD. HE IS BACK.', 1200);
          flashResult(ui, 'hit', 'HE MADE IT');
        }
      } else if (fall.state === 'left' || fall.state === 'done') {
        fall.buddy.miles += sec * TIME_SCALE / 60 / (fall.state === 'left' ? sustain + 3 : sustain + 0.4);
      }

      if (!kickCalled && kick) {
        kickCalled = true;
        say('FINAL KICK! EVERYTHING!', 1500, ZERO_RED);
        flashResult(ui, 'hit', 'FINAL KICK');
      }

      // Pace-setter chatter
      if (started && diSays.ms <= 0 && Math.floor(t / 4000) !== Math.floor((t - dt) / 4000)) {
        const gap = di.miles - miles;
        if (gap > 0.008) say('CATCH UP!', 1000);
        else if (gap < -0.008) say('EASY! PACE YOURSELF!', 1200);
        else say('GOOD PACE!', 900);
      }
      diSays.ms -= dt;

      if (miles >= RUN_MILES && !done) finish();
    }

    function render() {
      drawSky(g, t);
      // Hangars and the tower beyond the fence
      strip(scroll, 0.15, 90, x => {
        px(g, x, 22, '#8a8e96', 30, 12);
        px(g, x + 2, 20, '#9a9ea6', 26, 2);
        px(g, x + 50, 14, '#a8a8a0', 4, 20);
        px(g, x + 48, 11, '#5a6a7a', 8, 4);
      });
      px(g, 0, 34, '#c8b88a', W, 4);
      strip(scroll, 0.4, 70, x => {
        px(g, x + 10, 22, '#6a4a2a', 2, 16);
        for (const [dx, dy, w] of [[-4, 21, 5], [2, 20, 6], [-3, 19, 4], [1, 18, 5]]) px(g, x + 10 + dx, dy, '#3a7a3a', w, 1);
      });
      // Chain-link fence
      px(g, 0, 38, 'rgba(160, 168, 176, 0.35)', W, 12);
      strip(scroll, 0.7, 12, x => px(g, x, 37, '#8a9098', 1, 14));
      px(g, 0, 37, '#a0a8b0', W, 1);
      px(g, 0, 50, '#5a7a3a', W, 4);
      // Road
      px(g, 0, 54, '#55585e', W, H - 54);
      px(g, 0, 54, '#6a6e74', W, 1);
      strip(scroll, 1, 24, x => px(g, x, 67, '#c8b850', 10, 1));

      // Mile markers and the finish
      for (let m = 1; m <= RUN_MILES; m++) {
        const x = Math.round(PLAYER_X + (m - miles) * PX_PER_MILE);
        if (x < -20 || x > W + 20) continue;
        if (m === RUN_MILES) {
          px(g, x, 40, '#e8e8e0', 1, 30);
          px(g, x + 18, 40, '#e8e8e0', 1, 30);
          px(g, x, 40, '#c82020', 19, 6);
          drawPixelText(g, 'FINISH', x + 2, 40, '#f8f8f0');
        } else {
          px(g, x, 44, '#8a8a8a', 1, 10);
          px(g, x - 4, 40, '#f0f0e8', 9, 7);
          drawPixelText(g, String(m), x - 1, 41, EYE);
        }
      }

      const others = [
        ...pack.map(r => ({ ...r, kind: 'pack' })),
        { ...di, kind: 'di' },
        ...(fall.buddy ? [{ ...fall.buddy, kind: 'buddy' }] : []),
        { miles, lane: PLAYER_LANE, kind: 'you' }
      ].sort((a, b) => a.lane - b.lane);
      for (const r of others) {
        const x = r.kind === 'you' ? PLAYER_X : PLAYER_X + (r.miles - miles) * PX_PER_MILE;
        if (x < -10 || x > W + 10) continue;
        if (r.kind === 'you') {
          drawRunner(g, x, r.lane, stride, colors, { hunch: stitch.state === 'active', sweat: breath < 0.35, t });
          px(g, x - 1, r.lane - 22 - (Math.floor(t / 300) % 2), '#ffd94a', 3, 1);
          px(g, x, r.lane - 21 - (Math.floor(t / 300) % 2), '#ffd94a');
        } else {
          const frame = started ? Math.floor((t + (r.phase ?? 0)) / 180) % 2 : 0;
          const hunch = r.kind === 'buddy' && fall.state !== 'done' && fall.state !== 'helping';
          drawRunner(g, x, r.lane, frame, r.colors ?? colors, { cover: r.kind === 'di', hunch, sweat: r.kind === 'buddy', t });
        }
      }

      // Pace bar: right is faster; green band is the target
      const px0 = 34;
      const pw = 92;
      const toX = p => Math.round(px0 + pw - (Math.min(SLOWEST, Math.max(FASTEST, p)) - FASTEST) / (SLOWEST - FASTEST) * pw);
      px(g, px0 - 1, 1, 'rgba(0, 0, 0, 0.5)', pw + 2, 7);
      px(g, px0, 3, '#4a4e54', pw, 3);
      px(g, toX(band[1]), 3, '#3aa04a', toX(band[0]) - toX(band[1]), 3);
      px(g, toX(sustain), 2, '#6dff8a', 1, 5);
      const mx = toX(pace);
      px(g, mx - 1, 1, pace < band[0] ? '#ff6b6b' : '#f8f8f0', 3, 7);
      drawPixelText(g, 'PACE', 4, 2, '#f8f8f0');

      if (diSays.ms > 0) {
        const dx = PLAYER_X + (di.miles - miles) * PX_PER_MILE;
        const w = textWidth(diSays.text) + 5;
        const x = Math.max(1, Math.min(W - w - 1, Math.round(dx - w / 2)));
        drawBubble(g, diSays.text, { x, y: 12, tailX: Math.max(x + 2, Math.min(x + w - 3, Math.round(dx))), color: diSays.color });
      }
    }

    function updateHud() {
      if (done) return;
      const paceText = pace >= WALK_PACE - 0.1 ? 'walking' : `${formatPace(pace)} /mi`;
      let note = '';
      if (!started) note = 'Start striding: A, D, A, D...';
      else if (winded > 0) note = 'Sucking wind: slow down and recover';
      else if (stitch.state === 'active') note = 'Side stitch: ease off below the D.I.\'s pace until it clears';
      else if (fall.state === 'choice') note = 'A recruit is falling out beside you';
      else if (fall.state === 'helping') note = 'Pacing him in: steady, do not drop him';
      else if (miles >= RUN_MILES - KICK_MILES) note = 'Final kick: spend your breath';
      setStatus(`${miles.toFixed(2)} mi · ${paceText} · ${formatClock(realSec)}<span class="mg-step-hint">${note}</span>`);
      if (ui.progress) ui.progress.textContent = `Breath ${Math.round(breath * 100)}%`;
      setMeter(ui, breath);
    }

    function finish() {
      done = true;
      replyRow.innerHTML = '';
      say(`TIME! ${formatClock(realSec)}`, 3000);
      setStatus(`Finished: ${formatClock(realSec)} · splits ${splits.map((s, i) => formatClock(s - (splits[i - 1] ?? 0))).join(' / ')}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        resolve({
          realSeconds: realSec, splits, helped, stitch: stitch.state !== 'pending', winded: windedCount,
          sustainPace: sustain, label
        });
      }, 1800);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        if (!done) update(dt);
        else diSays.ms -= dt;
        updateHud();
        render();
      }
    });
    render();
  });
}

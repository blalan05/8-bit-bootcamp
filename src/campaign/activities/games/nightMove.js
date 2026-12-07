/**
 * Night infiltration course. A 100 m lane at night: rush the open ground, low crawl under the wire, come up and
 * over the logs, and stay below the machine-gun tracers. Hold W to move; S drops a posture (rush, high crawl,
 * low crawl), E comes up one. When a flare pops you have a moment to hit the deck; once it lights, anything
 * that moves or stands is spotted and sent back ten meters. Snagging the wire rattles the cans and brings a flare.
 * Tracers through a rushing Marine, three times spotted, or the clock running out is a failure.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const WW = 80;
const G = 32;
const MPX = 4;
const PLAYER_SX = 18;
const KEYS = ['KeyW', 'KeyS', 'KeyE', 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const CAMO = '#4a5236';
const CAMO_L = '#6b7350';
const HELMET = '#3a4030';
const BOOT = '#2a2a22';
const RIFLE = '#141414';

const POSTURES = ['low', 'high', 'rush'];
const SPEED = { rush: 4, high: 1.6, low: 0.85 };
const POSTURE_NAME = { rush: 'RUSH', high: 'HIGH CRAWL', low: 'LOW CRAWL' };
const CHANGE_MS = 300;
const SNAG_MS = 1500;
const CUE_MS = 900;
const LIT_MS = 4200;
const GRACE_MS = 150;
const FLARE_GAP = [6000, 11000];
const SPOT_BACK = 10;
const LOG_STOP = 1.8;
const SPOT_LIMIT = 3;
const COURSE_MS = 130000;

const RUN_COURSE = {
  length: 100,
  wires: [[12, 20], [55, 64], [89, 95]],
  fires: [[32, 47], [73, 86]],
  logs: [29, 69]
};
const PRACTICE_COURSE = {
  length: 32,
  wires: [[5, 11]],
  fires: [[16, 24]],
  logs: [13],
  flareAt: 19
};

const rand = (a, b) => a + Math.random() * (b - a);

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runNightMove(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Night Infiltration',
      hint: '<strong>W</strong> move · <strong>S</strong> get lower · <strong>E</strong> come up · freeze in the light'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const speedMul = 1 + 0.15 * dexT;
    const courseMs = COURSE_MS * (1 + 0.1 * dexT);
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let N = null;
    const held = { KeyW: false };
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

    const RULES = [
      '<strong>Hold W</strong> to move. <strong>S</strong> gets lower, <strong>E</strong> comes up: <strong>rush</strong> (fast), <strong>high crawl</strong>, <strong>low crawl</strong> (slow, flat).',
      '<strong>Wire</strong>: low crawl under it. Anything higher snags and rattles the cans, and that brings a flare.',
      '<strong>Logs</strong>: come up to a rush (E) to get over.',
      '<strong>Red tracers</strong>: machine-gun fire at chest height. Crawl under it. Rush through it and you are hit.',
      '<strong>Flare</strong>: you hear the POP, then it lights. Get down (S) and let go of W. In the light, anything moving or standing is <strong>spotted</strong> and sent back ten meters.'
    ];

    function briefPractice() {
      showBrief('Night infiltration: walk-through', [
        ...RULES,
        'Walk-through: a short lane with one wire, one log, one fire lane and one flare. No clock.'
      ], () => startLane(true));
    }

    function briefRun() {
      showBrief('Night infiltration: the course', [
        `100 meters in <strong>${Math.round(courseMs / 1000)} seconds</strong>. Rush the open ground; crawl only where you have to.`,
        ...RULES,
        `Flares go up at random. <strong>${SPOT_LIMIT} times spotted</strong>, a tracer hit, or the clock running out is a <strong>failure</strong>.`
      ], () => startLane(false));
    }

    function startLane(isPractice) {
      practice = isPractice;
      phase = 'play';
      const course = isPractice ? PRACTICE_COURSE : RUN_COURSE;
      N = {
        course,
        pos: 0,
        posture: 'rush',
        changeMs: 0,
        snagMs: 0,
        moved: false,
        blocked: false,
        spotted: 0,
        snags: 0,
        left: courseMs,
        flare: { phase: 'idle', ms: 0, next: rand(...FLARE_GAP), spotted: false, x: 0 },
        flaredOnce: false,
        over: false
      };
      speak(isPractice ? 'MOVE OUT, RECRUIT.' : 'GO! GO! GO!', 1400);
    }

    const inSpan = (spans, m, pad = 0) => spans.some(([a, b]) => m >= a - pad && m <= b + pad);
    const spanAhead = (spans, m, reach) => spans.find(([a, b]) => m < b && m >= a - reach);
    const logAhead = (m, reach) => N.course.logs.find(x => m <= x && m >= x - reach);

    // ------------------------------------------------------------------ flares

    function startCue() {
      const F = N.flare;
      if (F.phase !== 'idle') return;
      F.phase = 'cue';
      F.ms = 0;
      F.spotted = false;
      F.x = rand(46, 70);
      speak('POP!', 900, RED);
    }

    function updateFlare(dt) {
      const F = N.flare;
      if (F.phase === 'idle') {
        if (practice) {
          if (!N.flaredOnce && N.pos >= N.course.flareAt) { N.flaredOnce = true; startCue(); }
        } else {
          F.next -= dt;
          if (F.next <= 0) startCue();
        }
        return;
      }
      F.ms += dt;
      if (F.phase === 'cue' && F.ms >= CUE_MS) {
        F.phase = 'lit';
        F.ms = 0;
      } else if (F.phase === 'lit') {
        if (!F.spotted && F.ms >= GRACE_MS && (N.moved || N.posture === 'rush' || N.changeMs > 0)) spotted();
        if (F.ms >= LIT_MS) {
          F.phase = 'idle';
          F.next = rand(...FLARE_GAP);
        }
      }
    }

    function spotted() {
      N.flare.spotted = true;
      if (practice) {
        speak('SPOTTED! GET DOWN AND FREEZE!', 1800, RED);
        N.pos = Math.max(0, N.pos - 5);
        return;
      }
      N.spotted++;
      N.pos = Math.max(0, N.pos - SPOT_BACK);
      N.snagMs = 0;
      N.posture = 'low';
      speak(N.spotted >= SPOT_LIMIT ? 'SPOTTED AGAIN! YOU ARE DONE!' : 'YOU ARE DEAD, RECRUIT! BACK TEN!', 1800, RED);
      if (N.spotted >= SPOT_LIMIT) end('spotted');
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'play' || !N) return;
      if (N.over) {
        if (practice && N.afterMs > 0) {
          N.afterMs -= dt;
          if (N.afterMs <= 0) briefRun();
        }
        return;
      }
      N.moved = false;
      N.blocked = false;
      if (!practice) {
        N.left -= dt;
        if (N.left <= 0) { N.left = 0; end('time'); return; }
      }
      if (N.changeMs > 0) N.changeMs -= dt;
      else if (N.snagMs > 0) {
        N.snagMs -= dt;
        if (held.KeyW) N.moved = true;
      } else if (held.KeyW) move(dt);
      updateFlare(dt);
      if (N.pos >= N.course.length) end('finish');
    }

    function move(dt) {
      const c = N.course;
      let next = N.pos + SPEED[N.posture] * speedMul * dt / 1000;
      if (N.posture !== 'rush') {
        for (const x of c.logs) {
          if (N.pos <= x - LOG_STOP && next > x - LOG_STOP) { next = x - LOG_STOP; N.blocked = true; }
        }
      }
      if (N.posture !== 'low' && inSpan(c.wires, next)) {
        N.snagMs = SNAG_MS;
        N.snags++;
        N.moved = true;
        speak('SNAGGED! GET LOW!', 1500, RED);
        startCue();
        return;
      }
      if (N.posture === 'rush' && inSpan(c.fires, next)) {
        if (practice) {
          const zone = c.fires.find(([a, b]) => next >= a && next <= b);
          N.pos = zone[0] - 1.5;
          speak('YOU WOULD BE HIT! CRAWL UNDER THE FIRE!', 2000, RED);
          return;
        }
        N.pos = next;
        speak('YOU ARE HIT! GET OFF MY COURSE!', 2200, RED);
        end('hit');
        return;
      }
      if (next > N.pos) N.moved = true;
      N.pos = next;
    }

    function shiftPosture(dir) {
      const i = POSTURES.indexOf(N.posture) + dir;
      if (i < 0 || i >= POSTURES.length || N.snagMs > 0) return;
      if (dir > 0 && inSpan(N.course.wires, N.pos)) {
        speak('NOT UNDER THE WIRE!', 1200, RED);
        return;
      }
      N.posture = POSTURES[i];
      N.changeMs = CHANGE_MS;
    }

    /** The key to press now: [code label, verb, html hint] */
    function advice() {
      const F = N.flare;
      const c = N.course;
      if (F.phase === 'lit' && !F.spotted) return ['FREEZE', 'Flare! <strong>Let go of W</strong> and stay down until it burns out.'];
      if (F.phase === 'cue') {
        return N.posture === 'rush'
          ? ['S', 'Flare popped! <strong>S</strong>: get down before it lights.']
          : ['FREEZE', 'Flare popped! <strong>Let go of W</strong> before it lights.'];
      }
      if (N.snagMs > 0) return ['S', 'Snagged in the wire. When you come free, <strong>S</strong> to low crawl.'];
      const wire = spanAhead(c.wires, N.pos, 2.5);
      if (wire && N.posture !== 'low') return ['S', 'Wire ahead: <strong>S</strong> down to a low crawl.'];
      const fire = spanAhead(c.fires, N.pos, 3);
      if (fire && N.posture === 'rush') return ['S', 'Tracers ahead: <strong>S</strong> down to a crawl.'];
      if (logAhead(N.pos, LOG_STOP + 1) !== undefined && N.posture !== 'rush' && !inSpan(c.wires, N.pos)) return ['E', 'Log: <strong>E</strong> up to a rush and go over.'];
      if (!wire && !fire && N.posture !== 'rush' && !inSpan(c.wires, N.pos) && !inSpan(c.fires, N.pos)) {
        return ['E', 'Open ground: <strong>E</strong> up to a rush and move.'];
      }
      if (inSpan(c.fires, N.pos) && N.posture === 'low') return ['W', 'Under the fire. A <strong>high crawl</strong> is faster and still under it. <strong>Hold W</strong>.'];
      return ['W', '<strong>Hold W</strong> to move.'];
    }

    // ------------------------------------------------------------------ drawing (world at 2x)

    const toSx = m => PLAYER_SX + (m - N.pos) * MPX;

    function drawWorld() {
      px(g, 0, 0, '#2a3450', WW, G);
      px(g, 0, 0, '#222a44', WW, 8);
      px(g, 51, 3, '#d8d8c8', 3, 1);
      px(g, 50, 4, '#d8d8c8', 5, 3);
      px(g, 51, 7, '#d8d8c8', 3, 1);
      px(g, 51, 4, '#b8b8a8', 1, 1);
      px(g, 53, 6, '#b8b8a8', 1, 1);
      // Treeline far off, slow parallax
      for (let i = 0; i < 30; i++) {
        const tx = ((i * 9 - N.pos * 0.6) % 270 + 270) % 270 - 10;
        if (tx > WW) continue;
        const th = 4 + ((i * 5) % 4);
        px(g, tx, G - 6 - th, '#1e2a1e', 6, th + 6);
      }
      px(g, 0, G - 4, '#2a3424', WW, 4);
      px(g, 0, G, '#6a5e44', WW, 40 - G);
      for (let m = Math.floor(N.pos - 12); m < N.pos + 32; m++) {
        const sx = Math.round(toSx(m));
        const r = ((m * 7919) % 13 + 13) % 13;
        px(g, sx + (r % 2), G + 1 + (r % 6), '#5a4e38', 1, 1);
        if (r === 3) px(g, sx, G - 1, '#4a5a34', 1, 1);
      }
      // Finish stakes
      const fx = Math.round(toSx(N.course.length));
      px(g, fx, G - 7, '#d8d0b0', 1, 7);
      px(g, fx + 1, G - 7, '#ff6060', 2, 2);
      // Logs
      for (const x of N.course.logs) {
        const sx = Math.round(toSx(x));
        px(g, sx - 3, G - 2, '#5a3e24', 7, 2);
        px(g, sx - 2, G - 4, '#5a3e24', 5, 2);
        px(g, sx - 3, G - 2, '#7a5a34', 7, 1);
        px(g, sx - 2, G - 4, '#7a5a34', 5, 1);
        px(g, sx + 3, G - 2, '#9a7a54', 1, 2);
        px(g, sx + 2, G - 4, '#9a7a54', 1, 2);
      }
      // Wire: pickets and concertina coils, low enough that only a low crawl fits under
      for (const [a, b] of N.course.wires) {
        const s0 = Math.round(toSx(a));
        const s1 = Math.round(toSx(b));
        if (s1 < -2 || s0 > WW + 2) continue;
        px(g, s0, G - 4, '#8a9098', s1 - s0 + 1, 1);
        for (let m = a; m <= b; m += 2) px(g, Math.round(toSx(m)), G - 5, '#5a4a34', 1, 5);
        for (let m = a + 0.5; m < b; m += 1) {
          const sx = Math.round(toSx(m));
          px(g, sx, G - 4, '#b0b8c0', 1, 1);
          px(g, sx - 1, G - 3, '#8a9098', 1, 1);
          px(g, sx + 1, G - 3, '#8a9098', 1, 1);
        }
        for (let m = a + 1; m < b; m += 3) {
          const sx = Math.round(toSx(m));
          px(g, sx, G - 3, '#a0a070', 1, 1);
        }
      }
    }

    function drawMarine() {
      const x = PLAYER_SX;
      const moving = N.moved && !N.blocked;
      const f = moving ? Math.floor(t / 140) % 2 : 0;
      const shake = N.snagMs > 0 ? Math.floor(t / 70) % 2 : 0;
      const p = N.changeMs > 0 ? 'high' : N.posture;
      if (p === 'rush') {
        px(g, x - 2 + f, G - 4, CAMO, 1, 4);
        px(g, x + 1 - f, G - 4, CAMO, 1, 4);
        px(g, x - 3 + f, G - 1, BOOT, 2, 1);
        px(g, x - f, G - 1, BOOT, 2, 1);
        px(g, x - 2, G - 8, CAMO, 4, 4);
        px(g, x - 1, G - 7, CAMO_L, 1, 1);
        px(g, x - 2, G - 5, BOOT, 4, 1);
        px(g, x + 1, G - 10, me.skin, 2, 2);
        px(g, x, G - 11, HELMET, 4, 2);
        px(g, x + 1, G - 7, RIFLE, 5, 1);
        px(g, x + 2, G - 6, CAMO, 1, 1);
      } else if (p === 'high') {
        px(g, x - 4 + shake, G - 4, CAMO, 7, 2);
        px(g, x - 3 + shake, G - 4, CAMO_L, 1, 1);
        px(g, x - 5 + f + shake, G - 2, CAMO, 2, 2);
        px(g, x - 6 + shake, G - 1, BOOT, 1, 1);
        px(g, x + 2 - f + shake, G - 2, CAMO, 1, 2);
        px(g, x + 3 + shake, G - 5, me.skin, 2, 2);
        px(g, x + 3 + shake, G - 6, HELMET, 3, 1);
        px(g, x + 1 + shake, G - 2, RIFLE, 4, 1);
      } else {
        px(g, x - 5 + shake, G - 2, CAMO, 9, 2);
        px(g, x - 3 + shake, G - 2, CAMO_L, 2, 1);
        px(g, x - 6 + shake, G - 1, BOOT, 1, 1);
        px(g, x + 2 + f + shake, G - 3, CAMO, 1, 1);
        px(g, x + 4 + shake, G - 2, me.skin, 1, 1);
        px(g, x + 3 + shake, G - 3, HELMET, 3, 1);
        px(g, x + 4 + f + shake, G - 1, RIFLE, 4, 1);
      }
      if (N.snagMs > 0) {
        px(g, x + 2 + shake * 2, G - 6, '#a0a070', 1, 1);
        px(g, x - 2 - shake * 2, G - 6, '#a0a070', 1, 1);
      }
    }

    function drawDarkness() {
      const F = N.flare;
      let a = 0.5;
      if (F.phase === 'lit') {
        const k = F.ms / LIT_MS;
        a = k < 0.75 ? 0.04 : 0.04 + (k - 0.75) / 0.25 * 0.46;
      }
      g.fillStyle = `rgba(4, 8, 24, ${a})`;
      g.fillRect(0, 0, WW, 40);
    }

    function drawGlow() {
      const F = N.flare;
      // Tracers: red streaks down each fire lane at chest height
      for (const [a, b] of N.course.fires) {
        const len = b - a;
        for (let i = 0; i < 4; i++) {
          const m = b - ((t * 0.03 + i * len / 4) % len);
          const sx = Math.round(toSx(m));
          if (sx < -4 || sx > WW) continue;
          const y = G - 7 - (i % 2);
          px(g, sx, y, '#ff5030', 4, 1);
          px(g, sx, y, '#ffd0a0', 1, 1);
        }
        const gx = Math.round(toSx(b + 2));
        if (gx < WW + 2 && gx > -4) {
          px(g, gx - 2, G - 3, '#5a5038', 5, 3);
          if (Math.floor(t / 90) % 2) px(g, gx - 3, G - 6, '#ffd060', 2, 1);
        }
      }
      if (F.phase === 'cue') {
        const k = F.ms / CUE_MS;
        const y = Math.round(G - 4 - k * 26);
        px(g, F.x, y, '#ffe8a0', 1, 2);
        px(g, F.x, y + 2, '#a08050', 1, 3);
      } else if (F.phase === 'lit') {
        const k = F.ms / LIT_MS;
        const fx = Math.round(F.x - k * 6 + Math.sin(F.ms / 300) * 1.5);
        const fy = Math.round(4 + k * 12);
        px(g, fx - 2, fy - 3, '#c8c8c0', 5, 1);
        px(g, fx - 2, fy - 2, '#a0a098', 1, 2);
        px(g, fx + 2, fy - 2, '#a0a098', 1, 2);
        px(g, fx, fy, '#ffffff', 1, 1);
        px(g, fx - 1, fy, '#fff0a0', 1, 1);
        px(g, fx + 1, fy, '#fff0a0', 1, 1);
        px(g, fx, fy + 1, '#fff0a0', 1, 1);
        px(g, fx + 1, fy + 2, '#8a8a80', 1, 3);
      }
    }

    function drawHud() {
      const c = N.course;
      // Lane bar
      px(g, 2, 2, EYE, 62, 5);
      px(g, 3, 3, '#3a3a4a', 60, 3);
      for (const [a, b] of c.wires) px(g, 3 + Math.round(a / c.length * 60), 3, '#8a9098', Math.max(1, Math.round((b - a) / c.length * 60)), 3);
      for (const [a, b] of c.fires) px(g, 3 + Math.round(a / c.length * 60), 3, '#a03020', Math.max(1, Math.round((b - a) / c.length * 60)), 3);
      for (const x of c.logs) px(g, 3 + Math.round(x / c.length * 60), 3, '#7a5a34', 1, 3);
      px(g, 3 + Math.round(clamp(N.pos / c.length, 0, 1) * 59), 1, GO, 2, 7);
      drawPixelText(g, `${Math.floor(N.pos)} M`, 67, 2, '#e8e8f0');
      if (!practice) {
        const s = Math.ceil(N.left / 1000);
        const tx = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        drawPixelText(g, tx, W - textWidth(tx) - 2, 2, s <= 15 ? RED : '#e8e8f0');
        const sp = `SPOTTED ${N.spotted} OF ${SPOT_LIMIT}`;
        drawPixelText(g, sp, W - textWidth(sp) - 2, 9, N.spotted ? RED : '#e8e8f0');
      }
      // Posture and keys
      drawPixelText(g, POSTURE_NAME[N.posture], 2, 72, '#e8e8f0');
      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      const frozen = key === 'FREEZE';
      drawKeyBox(g, 94, 64, 'S', 'DOWN', key === 'S' ? blink : GREY);
      drawKeyBox(g, 116, 64, 'E', 'UP', key === 'E' ? blink : GREY);
      drawKeyBox(g, 141, 64, 'W', frozen ? 'FREEZE' : 'MOVE', frozen ? (held.KeyW ? RED : GO) : N.moved ? GO : key === 'W' ? blink : GREY);
    }

    function render() {
      if (phase === 'brief' || !N) {
        px(g, 0, 0, '#0a0e1c', W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      drawWorld();
      drawDarkness();
      g.globalAlpha = N.flare.phase === 'lit' ? 1 : 0.8;
      const hop = N.posture === 'rush' && N.course.logs.some(x => Math.abs(N.pos + 0.5 - x) < 1.4) ? 4 : 0;
      g.translate(0, -hop);
      drawMarine();
      g.translate(0, hop);
      g.globalAlpha = 1;
      drawGlow();
      g.restore();
      if (practice) {
        const labels = [
          ...N.course.wires.map(([a, b]) => [(a + b) / 2, 'WIRE: LOW CRAWL', 40]),
          ...N.course.fires.map(([a, b]) => [(a + b) / 2, 'FIRE: CRAWL', 40]),
          ...N.course.logs.map(x => [x, 'LOG: UP', 28])
        ];
        for (const [m, text, ly] of labels) {
          const sx = Math.round(toSx(m) * 2 - textWidth(text) / 2);
          if (sx > -60 && sx < W) drawPixelText(g, text, sx, ly, '#e8e8f0');
        }
      }
      drawHud();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(PLAYER_SX * 2 - 6, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 14, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(PLAYER_SX * 2, bx + 2, bx + bw - 3) });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || phase !== 'play' || !N) return;
      const head = practice ? 'Walk-through: night infiltration' : 'Night infiltration course';
      setStatus(`${head}<span class="mg-step-hint">${advice()[1]}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · no clock'
          : `${Math.floor(N.pos)} of ${N.course.length} m · spotted ${N.spotted} of ${SPOT_LIMIT} · ${Math.ceil(N.left / 1000)} s left`;
      }
      setMeter(ui, practice ? N.pos / N.course.length : clamp(N.left / courseMs, 0, 1));
    }

    // ------------------------------------------------------------------ input

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (phase !== 'play' || !N || N.over || e.repeat) return;
      if (e.code === 'KeyW') held.KeyW = true;
      else if (e.code === 'KeyS') shiftPosture(-1);
      else if (e.code === 'KeyE') shiftPosture(1);
    };
    const onUp = (e) => {
      if (e.code in held) held[e.code] = false;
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

    function end(reason) {
      if (N.over) return;
      N.over = true;
      held.KeyW = false;
      if (practice) {
        speak('GOOD. NOW FOR REAL.', 1600);
        N.afterMs = 1800;
        return;
      }
      finish(reason);
    }

    function finish(reason) {
      if (done) return;
      done = true;
      const passed = reason === 'finish';
      const timeK = clamp(N.left / courseMs, 0, 1);
      const score = passed
        ? clamp(0.8 + timeK - 0.12 * N.spotted - 0.04 * N.snags, 0.5, 1)
        : reason === 'time' ? clamp(N.pos / N.course.length, 0, 1) * 0.4 : reason === 'hit' ? 0.15 : 0.25;
      const why = { hit: 'Hit by the tracers', spotted: `Spotted ${SPOT_LIMIT} times`, time: 'The course closed before you got through' }[reason];
      if (reason === 'time') speak('TIME! GET OFF MY COURSE!', 2400, RED);
      if (passed) speak('THROUGH THE WIRE. GOOD.', 2400);
      setStatus(`${passed ? 'Through the course' : `<span style="color:#ff6b6b">FAILED: ${why}</span>`}`
        + `<span class="mg-step-hint">Spotted ${N.spotted} · snagged ${N.snags} · ${Math.ceil(N.left / 1000)} s left</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity'], { passed, reason, spotted: N.spotted, snags: N.snags, score }));
      }, 2600);
    }
  });
}

/**
 * Bayonet Course: side-view assault lane. The recruit runs on his own with rifle and fixed bayonet.
 * Each dummy type calls for one technique: standing torso = J straight thrust, dummy hanging at an
 * angle = L slash, head-high dummy = I butt stroke, dummy in a pit = K downward thrust. Its key box
 * turns green when it is in reach; correct key = lunge and strike. Early = stab air, wrong technique =
 * glance off (both lock you out briefly), no press = run past it (missed). Heavy sandbag dummies need
 * the key tapped again to drive it through unless you are strong. Low wall / log: W on green.
 * Practice = four stations (one per technique), then the timed lane. Score = clean kills + time.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, clamp, lerp } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyW', 'KeyJ', 'KeyL', 'KeyI', 'KeyK'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const POST = '#6a4428';
const SACK = '#c8a868';
const SACK_DARK = '#a08048';
const HEAVY = '#7a6a48';
const STEEL = '#d8d8e0';
const RIFLE = '#1c1c26';

const GROUND = 68;
const START_X = 20;
const RUN_SPEED = 0.05;
const PROMPT_DIST = 56;
const LUNGE_MS = 110;
const STRIKE_MS = 300;
const LOCK_MS = 450;
const CRASH_MS = 1100;
const MISS_PAST = 5;
const PAR_MS = 16000;

const TECH = {
  thrust: { key: 'KeyJ', label: 'J', verb: 'THRUST', name: 'straight thrust', reach: 14, call: 'STRAIGHT THRUST!' },
  slash: { key: 'KeyL', label: 'L', verb: 'SLASH', name: 'slash', reach: 13, call: 'SLASH!' },
  butt: { key: 'KeyI', label: 'I', verb: 'BUTT', name: 'butt stroke', reach: 9, call: 'BUTT STROKE!' },
  pit: { key: 'KeyK', label: 'K', verb: 'DOWN', name: 'downward thrust', reach: 11, call: 'DOWNWARD THRUST!' }
};
const TECH_BY_KEY = Object.fromEntries(Object.entries(TECH).map(([id, t]) => [t.key, id]));

const d = (tech, x, heavy = false) => ({ kind: 'dummy', tech, x, heavy });
const hop = (id, x) => ({ kind: 'hop', id, x, w: id === 'wall' ? 5 : 6, h: id === 'wall' ? 9 : 5, land: 16 });

const PRACTICE = [d('thrust', 70), d('slash', 120), d('butt', 170), d('pit', 220)];
const PRACTICE_END = 260;
const COURSE = [
  d('thrust', 90), d('thrust', 136, true), d('slash', 182), d('butt', 226),
  hop('wall', 270),
  d('pit', 318), d('thrust', 362), d('slash', 406), d('thrust', 452, true),
  hop('log', 496),
  d('butt', 544), d('pit', 588), d('slash', 632), d('thrust', 678, true)
];
const FINISH_X = 720;

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runBayonetCourse(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Bayonet Course',
      hint: 'Press the dummy\'s key when its box turns <strong>green</strong>: <strong>J</strong> thrust · <strong>L</strong> slash · <strong>I</strong> butt stroke · <strong>K</strong> downward thrust · <strong>W</strong> over walls'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const strT = clamp((speedFor(character, ['strength']) - 0.7) / 0.6, 0, 1);
    const zone = Math.round(22 + 10 * dexT);
    const heavyTaps = strT >= 0.75 ? 0 : strT >= 0.4 ? 1 : 2;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let run = newRun([], PRACTICE_END, true);
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newRun(course, end, stations) {
      return {
        course: course.map(o => ({ ...o, clean: true, state: 'up' })),
        end, stations, oi: 0, x: START_X, lift: 0, mode: 'run', modeT: 0, lockMs: 0,
        anim: null, strike: null, taps: 0, time: 0, kills: 0, missed: 0, fumbles: 0, crashes: 0
      };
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
      showBrief('Bayonet Course: techniques', [
        'Rifle with fixed bayonet. Each kind of dummy takes one technique:',
        '<strong>J</strong> straight thrust: standing dummy on a post. <strong>L</strong> slash: dummy hanging out at an angle. <strong>I</strong> butt stroke: head-high dummy. <strong>K</strong> downward thrust: dummy lying in a pit.',
        'Practice: you stop at each of the four stations. The D.I. calls the technique; press its key.'
      ], () => {
        phase = 'practice';
        run = newRun(PRACTICE, PRACTICE_END, true);
        speak('FORWARD! MOVE!', 1100);
      });
    }

    function briefRun() {
      const heavy = heavyTaps === 0
        ? 'Dark <strong>sandbag</strong> dummies are heavy, but you are strong enough to drive straight through.'
        : `Dark <strong>sandbag</strong> dummies are heavy: the bayonet sticks. Tap the key ${heavyTaps === 1 ? 'once more' : 'twice more'} to drive it through (strength).`;
      showBrief('Bayonet Course: for the record', [
        'Now at a run. As you close on a dummy its key box appears; press it when it turns <strong>green</strong> (in reach). Early = you stab air. Wrong technique = it glances off. Too late = you run past it.',
        heavy,
        `A low wall and a log are in the lane: <strong>W</strong> on green. Par ${PAR_MS / 1000} s; score is clean kills plus time.`
      ], () => {
        phase = 'run';
        run = newRun(COURSE, FINISH_X, false);
        speak('FIX BAYONETS! GO!', 1200);
      });
    }

    // ------------------------------------------------------------------ rules

    const current = () => run.course[run.oi];
    const contactX = o => (o.kind === 'dummy' ? o.x - TECH[o.tech].reach : o.x - 5);
    const distTo = o => contactX(o) - run.x;
    const promptShown = o => o && (run.mode === 'wait' || run.mode === 'stuck' || run.mode === 'crash'
      || (run.mode === 'run' && distTo(o) <= PROMPT_DIST));
    const isGreen = o => o && run.lockMs <= 0
      && (run.mode === 'wait' || run.mode === 'stuck' || (run.mode === 'run' && distTo(o) <= zone && distTo(o) >= -MISS_PAST));

    function setMode(mode) {
      run.mode = mode;
      run.modeT = 0;
    }

    function fumble(o, text) {
      o.clean = false;
      if (phase === 'run') run.fumbles++;
      run.lockMs = LOCK_MS;
      flashResult(ui, 'miss', text);
    }

    function press(code) {
      const o = current();
      if (!o || !promptShown(o) || run.mode === 'crash' || run.mode === 'lunge' || run.mode === 'strike' || run.mode === 'cross') return;
      if (run.mode === 'stuck') {
        if (code !== TECH[o.tech].key) return;
        run.taps--;
        run.strike.drive = 1;
        if (run.taps <= 0) {
          setMode('strike');
          speak('KILL!', 700);
        }
        return;
      }
      if (run.lockMs > 0) return;
      if (o.kind === 'hop') {
        if (code !== 'KeyW') return fumble(o, 'WRONG KEY: W');
        if (!isGreen(o)) return fumble(o, 'TOO EARLY: WAIT FOR GREEN');
        run.oi++;
        run.anim = { x0: run.x, x1: o.x + o.w + o.land, ms: 450, arc: o.id === 'wall' ? 12 : 8 };
        setMode('cross');
        return;
      }
      const tech = TECH[o.tech];
      const pressed = TECH_BY_KEY[code];
      if (!pressed) return;
      if (pressed !== o.tech) {
        if (run.mode === 'wait') {
          o.clean = false;
          flashResult(ui, 'miss', `WRONG TECHNIQUE: ${tech.label} ${tech.verb}`);
          return;
        }
        return fumble(o, `GLANCED OFF: THIS ONE IS ${tech.label} ${tech.verb}`);
      }
      if (!isGreen(o)) return fumble(o, 'STABBED AIR: WAIT FOR GREEN');
      run.strike = { tech: o.tech, x0: run.x, drive: 0 };
      setMode('lunge');
    }

    function finishDummy(o, killed) {
      o.state = killed ? 'down' : 'missed';
      if (killed) {
        if (phase === 'run') run.kills += o.clean ? 1 : 0;
        flashResult(ui, 'hit', o.clean ? 'CLEAN KILL' : 'KILL');
      }
      run.oi++;
      run.strike = null;
      setMode('run');
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'practice' && phase !== 'run') return;
      const R = run;
      R.time += dt;
      R.modeT += dt;
      R.lockMs -= dt;
      const o = current();

      if (R.mode === 'run') {
        R.x += RUN_SPEED * dt;
        if (o?.kind === 'dummy') {
          if (R.stations && R.x >= contactX(o)) {
            R.x = contactX(o);
            setMode('wait');
            speak(`${TECH[o.tech].call} ${TECH[o.tech].label}!`, 1400);
          } else if (R.x > contactX(o) + MISS_PAST) {
            o.clean = false;
            if (phase === 'run') R.missed++;
            speak('YOU MISSED HIM!', 900, RED);
            flashResult(ui, 'miss', 'RAN PAST IT');
            finishDummy(o, false);
          }
        } else if (o?.kind === 'hop' && R.x >= contactX(o)) {
          o.clean = false;
          if (phase === 'run') R.crashes++;
          R.x = contactX(o);
          setMode('crash');
          speak('W! OVER IT!', 1200, RED);
          flashResult(ui, 'miss', 'RAN INTO IT');
        }
      } else if (R.mode === 'lunge') {
        R.x = lerp(R.strike.x0, contactX(o), clamp(R.modeT / LUNGE_MS, 0, 1));
        if (R.modeT >= LUNGE_MS) {
          R.x = contactX(o);
          if (o.heavy && heavyTaps > 0) {
            R.taps = heavyTaps;
            setMode('stuck');
            speak('DRIVE IT THROUGH!', 1200, RED);
          } else {
            setMode('strike');
            speak('KILL!', 600);
          }
        }
      } else if (R.mode === 'stuck') {
        R.strike.drive = Math.max(0, R.strike.drive - dt / 200);
      } else if (R.mode === 'strike' && R.modeT >= STRIKE_MS) {
        finishDummy(o, true);
      } else if (R.mode === 'crash' && R.modeT >= CRASH_MS) {
        setMode('wait');
      } else if (R.mode === 'cross') {
        const a = R.anim;
        const p = clamp(R.modeT / a.ms, 0, 1);
        R.x = lerp(a.x0, a.x1, p);
        R.lift = a.arc * Math.sin(Math.PI * p);
        if (p >= 1) {
          R.lift = 0;
          setMode('run');
        }
      }

      if (R.x >= R.end && R.mode === 'run') {
        if (phase === 'practice') {
          speak('GOOD. NOW AT A RUN.', 1500);
          briefRun();
        } else finish();
      }
    }

    // ------------------------------------------------------------------ render

    /** Rifle pose for a technique at progress k (0..1 out, held, back) */
    function riflePose(x, base) {
      const port = { butt: [x - 3, base - 6], muzzle: [x + 6, base - 15] };
      const s = run.strike;
      if (!s || !['lunge', 'stuck', 'strike'].includes(run.mode)) return port;
      const ends = {
        thrust: { butt: [x - 1, base - 10], muzzle: [x + 10, base - 10] },
        slash: { butt: [x - 1, base - 14], muzzle: [x + 9, base - 4] },
        butt: { butt: [x + 7, base - 17], muzzle: [x - 5, base - 7] },
        pit: { butt: [x, base - 14], muzzle: [x + 7, base - 2] }
      }[s.tech];
      let k;
      if (run.mode === 'lunge') k = clamp(run.modeT / LUNGE_MS, 0, 1) * 0.6;
      else if (run.mode === 'stuck') k = 0.85 + 0.15 * s.drive;
      else k = run.modeT < STRIKE_MS * 0.5 ? 1 : 1 - (run.modeT - STRIKE_MS * 0.5) / (STRIKE_MS * 0.5);
      const pre = s.tech === 'slash' ? { butt: [x - 2, base - 8], muzzle: [x + 3, base - 21] } : port;
      const from = run.mode === 'lunge' ? pre : port;
      return {
        butt: [lerp(from.butt[0], ends.butt[0], k), lerp(from.butt[1], ends.butt[1], k)],
        muzzle: [lerp(from.muzzle[0], ends.muzzle[0], k), lerp(from.muzzle[1], ends.muzzle[1], k)]
      };
    }

    function drawMarine(x) {
      x = Math.round(x);
      const base = Math.round(GROUND - run.lift);
      const camo = '#5f7a34';
      const dark = '#3d4f22';
      if (run.mode === 'crash') {
        px(g, x - 7, base - 3, camo, 10, 3);
        px(g, x + 3, base - 4, me.skin, 3, 3);
        px(g, x + 2, base - 5, '#4d5a28', 5, 2);
        const blink = Math.floor(t / 150) % 2;
        px(g, x + 1 + blink * 3, base - 9, ACCENT, 2, 2);
        return;
      }
      const moving = run.mode === 'run';
      const s = moving ? Math.round(Math.sin(t * 0.025) * 2) : 0;
      const lean = ['lunge', 'stuck', 'strike'].includes(run.mode) ? 1 : 0;
      drawLine(g, x, base - 6, x - 2 + s, base - 1, dark, 2);
      drawLine(g, x, base - 6, x + 2 - s + lean, base - 1, dark, 2);
      px(g, x - 2 + lean, base - 12, camo, 4, 7);
      px(g, x - 1 + lean, base - 15, me.skin, 3, 3);
      px(g, x - 2 + lean, base - 16, '#4d5a28', 5, 2);
      const r = riflePose(x + lean, base);
      const [bx, by] = r.butt;
      const [mx, my] = r.muzzle;
      drawLine(g, Math.round(bx), Math.round(by), Math.round(mx), Math.round(my), RIFLE, 2);
      const len = Math.hypot(mx - bx, my - by) || 1;
      const ux = (mx - bx) / len;
      const uy = (my - by) / len;
      drawLine(g, Math.round(mx), Math.round(my), Math.round(mx + ux * 4), Math.round(my + uy * 4), STEEL, 1);
      // Hands on the rifle
      px(g, Math.round(lerp(bx, mx, 0.35)) - 1, Math.round(lerp(by, my, 0.35)) - 1, me.skin, 2, 2);
      px(g, Math.round(lerp(bx, mx, 0.7)) - 1, Math.round(lerp(by, my, 0.7)) - 1, me.skin, 2, 2);
    }

    function drawDummy(o, sx) {
      const x = sx(o.x);
      if (x < -30 || x > W + 30) return;
      const down = o.state === 'down';
      const struck = run.mode === 'strike' && current() === o ? Math.sin(Math.PI * clamp(run.modeT / STRIKE_MS, 0, 1)) : 0;
      const sack = o.heavy ? HEAVY : SACK;
      const shift = down ? 3 : Math.round(struck * 2);
      if (o.tech === 'thrust') {
        px(g, x, GROUND - 20, POST, 2, 20);
        if (down) {
          px(g, x - 2, GROUND - 4, sack, 8, 4);
        } else {
          px(g, x - 3 + shift, GROUND - 17, sack, o.heavy ? 9 : 7, 10);
          px(g, x - 3 + shift, GROUND - 13, o.heavy ? '#5a4a30' : SACK_DARK, o.heavy ? 9 : 7, 1);
          px(g, x - 3 + shift, GROUND - 10, o.heavy ? '#5a4a30' : SACK_DARK, o.heavy ? 9 : 7, 1);
        }
      } else if (o.tech === 'slash') {
        px(g, x + 6, GROUND - 26, POST, 2, 26);
        px(g, x - 3, GROUND - 26, POST, 11, 2);
        if (down) {
          px(g, x - 3, GROUND - 3, sack, 8, 3);
        } else {
          px(g, x - 2, GROUND - 24, '#c8b080', 1, 4);
          for (let i = 0; i < 12; i++) px(g, x - 4 + Math.round(i * 0.5) + shift, GROUND - 20 + i, sack, 4, 1);
        }
      } else if (o.tech === 'butt') {
        px(g, x + 1, GROUND - 26, POST, 2, 26);
        if (down) {
          px(g, x - 3, GROUND - 4, sack, 7, 4);
        } else {
          px(g, x - 2 + shift, GROUND - 25, sack, 6, 6);
          px(g, x - 2 + shift, GROUND - 19, SACK_DARK, 6, 1);
          px(g, x - 1 + shift, GROUND - 18, sack, 4, 5);
        }
      } else {
        px(g, x - 7, GROUND, '#3a2a1a', 16, 5);
        px(g, x - 9, GROUND - 1, '#a89868', 3, 1);
        px(g, x + 9, GROUND - 1, '#a89868', 3, 1);
        px(g, x - 5, GROUND + 1, down ? SACK_DARK : sack, 12, 3);
        px(g, x + 5, GROUND, down ? SACK_DARK : sack, 3, 3);
      }
      if (struck > 0.3) {
        for (const [dx, dy] of [[-3, -2], [3, -3], [0, -5], [-4, 2], [4, 1]]) px(g, x + dx, GROUND - 12 + dy - (o.tech === 'pit' ? -10 : o.tech === 'butt' ? 9 : 0), '#e8d8a8', 1, 1);
      }
      if (o.state === 'missed') px(g, x - 1, GROUND - 30, RED, 3, 3);
    }

    function drawHop(o, sx) {
      const x = sx(o.x);
      if (x < -20 || x > W + 20) return;
      if (o.id === 'wall') {
        px(g, x, GROUND - o.h, '#8a8070', o.w, o.h);
        px(g, x, GROUND - o.h, '#a8a090', o.w, 1);
      } else {
        px(g, x - 2, GROUND - o.h, '#6a4a2a', o.w + 4, o.h);
        px(g, x - 2, GROUND - o.h, '#8a6a40', o.w + 4, 1);
      }
    }

    function render() {
      const camX = Math.max(0, Math.round(run.x - 40));
      for (let y = 0; y < 44; y++) {
        const k = y / 44;
        px(g, 0, y, `rgb(${Math.round(lerp(120, 200, k))}, ${Math.round(lerp(170, 215, k))}, ${Math.round(lerp(215, 225, k))})`, W, 1);
      }
      px(g, 0, 44, '#8a9a6a', W, 12);
      for (let x = 0; x < W; x++) {
        const wx = x + camX * 0.3;
        const h = 8 + Math.round(5 * Math.sin(wx * 0.03) + 3 * Math.sin(wx * 0.07));
        px(g, x, 44 - h, '#8a9a6a', 1, h);
        const h2 = 4 + Math.round(4 * Math.sin((x + camX * 0.6) * 0.05 + 1));
        px(g, x, 50 - h2, '#6a7a4a', 1, h2 + 6);
      }
      px(g, 0, 56, '#7a8a4a', W, GROUND - 56);
      px(g, 0, GROUND, '#8a7050', W, H - GROUND);
      g.fillStyle = '#6a5038';
      for (let x = -(camX % 7); x < W; x += 7) g.fillRect(x, GROUND + 3 + ((x + camX) % 5), 2, 1);
      const sx = wx => Math.round(wx - camX);

      px(g, sx(run.end), GROUND - 24, '#c8c8d0', 1, 24);
      px(g, sx(run.end) + 1, GROUND - 24, RED, 8, 5);

      for (const o of run.course) {
        if (o.kind === 'dummy') drawDummy(o, sx);
        else drawHop(o, sx);
      }
      drawMarine(sx(run.x));

      const o = current();
      if (promptShown(o)) {
        const cx = clamp(sx(o.x), 20, W - 20);
        const green = isGreen(o);
        const fill = run.lockMs > 0 ? '#ff7a7a' : green ? GO : ACCENT;
        if (o.kind === 'hop') drawKeyBox(g, cx, 22, 'W', green ? 'NOW!' : o.id === 'wall' ? 'VAULT' : 'JUMP', fill);
        else if (run.mode === 'stuck') {
          drawKeyBox(g, cx, 22, TECH[o.tech].label, 'DRIVE!', GO);
          for (let i = 0; i < run.taps; i++) px(g, cx - 4 + i * 5, 39, EYE, 3, 3);
        } else {
          drawKeyBox(g, cx, 22, TECH[o.tech].label, green ? 'NOW!' : TECH[o.tech].verb, fill);
        }
      }

      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        const ax = sx(run.x);
        drawBubble(g, say.text, { x: clamp(ax - w / 2, 1, W - w - 1), y: 2, tailX: ax, color: say.color });
      }
    }

    // ------------------------------------------------------------------ loop

    const dummyTotal = () => run.course.filter(o => o.kind === 'dummy').length;

    function hint() {
      const o = current();
      if (!o) return 'Sprint to the flag!';
      if (run.mode === 'crash') return 'You ran into it. Get up...';
      if (run.mode === 'lunge' || run.mode === 'strike') return 'Kill!';
      if (run.mode === 'stuck') return `The bayonet is stuck in the sandbag: tap <strong>${TECH[o.tech].label}</strong> to drive it through.`;
      if (o.kind === 'hop') return `${o.id === 'wall' ? 'Low wall' : 'Log'}: <strong>W</strong> when the box turns <strong>green</strong>.`;
      const tech = TECH[o.tech];
      if (run.mode === 'wait') return `Station: <strong>${tech.label}</strong> ${tech.name}.`;
      return `Next: ${o.heavy ? 'heavy sandbag ' : ''}dummy, <strong>${tech.label}</strong> ${tech.name}. Press when the box turns <strong>green</strong>.`;
    }

    function updateHud() {
      if (done || phase === 'brief') return;
      setStatus(`${phase === 'practice' ? 'Practice stations' : 'Bayonet Course'}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${(run.time / 1000).toFixed(1)} s / par ${PAR_MS / 1000} s · clean kills ${run.kills} / ${dummyTotal()}`;
      }
      setMeter(ui, phase === 'run' ? clamp(1 - run.time / (PAR_MS * 1.6), 0, 1) : 1);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if (phase === 'practice' || phase === 'run') press(e.code);
    };
    window.addEventListener('keydown', onDown);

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
      const total = dummyTotal();
      const hops = run.course.filter(o => o.kind === 'hop');
      const hopsClean = hops.filter(o => o.clean).length;
      const timeScore = clamp(1 - Math.max(0, run.time - PAR_MS) / (PAR_MS * 0.6) * 0.7, 0.3, 1);
      const score = 0.6 * (run.kills / total) + 0.1 * (hopsClean / hops.length) + 0.3 * timeScore;
      speak(score >= 0.85 ? 'OUTSTANDING! KILL!' : score >= 0.5 ? 'FINISHED. MORE AGGRESSION!' : 'YOU MISSED HALF THE ENEMY!', 1800);
      setStatus(`Bayonet Course complete · ${(run.time / 1000).toFixed(1)} s (par ${PAR_MS / 1000}) · ${run.kills} of ${total} clean kills · ${run.missed} missed`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['strength', 'dexterity'], {
          ms: Math.round(run.time), kills: run.kills, total, missed: run.missed, fumbles: run.fumbles, crashes: run.crashes, score
        }));
      }, 1800);
    }
  });
}

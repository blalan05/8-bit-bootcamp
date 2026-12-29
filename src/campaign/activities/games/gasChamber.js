/**
 * Confidence chamber (CS gas). Don and clear the field protective mask in 9 seconds: hold your breath (hold Space),
 * seat it (E), tighten the straps (W x3), clear it (C), check the seal (K), then breathe (let go of Space).
 * Inside: side to side on the D.I.'s cadence (A / D), break the seal on command (hold B two seconds with your
 * breath held, then clear and check again), remove the mask (R) and sound off a General Order (1 / 2 / 3) while
 * it burns, then file out with your arms out (hold A and D, W to walk) without touching your face.
 * Every breath of gas fills the BURN meter; at the top you panic and bolt, and that is a failure.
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
const ANSWER_KEYS = ['Digit1', 'Digit2', 'Digit3'];
const FACE_KEYS = ['KeyE', 'KeyW', 'KeyC', 'KeyK', 'KeyB', 'KeyR'];
const KEYS = ['Space', ...FACE_KEYS, 'KeyA', 'KeyD', ...ANSWER_KEYS];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const MASK = '#2c302c';
const MASK_L = '#3c423a';
const LENS = '#8aa0b0';
const FILTER = '#4a5038';
const CAMO = '#6b7350';
const CX = 46;

const DON_MS = 9000;
const STRAPS = 3;
const HOLD_MS = 15000;
const BREAK_MS = 2000;
const BEAT_MS = 900;
const BEAT_WINDOW = 600;
const REPS = 8;
const QUESTION_MS = 8000;
const STALL_MS = 6000;
const BURN_GAS = 5;
const BURN_UNMASKED_HELD = 3;
const COUGH = 14;
const MISS_BURN = 4;
const TOUCH_BURN = 10;
const EXIT_X0 = 52;
const DOOR_X = 146;
const EXIT_AT = 138;
const WALK_PX = 0.05;

const ORDERS = [
  { q: 'WHAT IS YOUR FIRST GENERAL ORDER?', choices: ['To take charge of this post and all government property in view.', 'To walk my post in a military manner, keeping always on the alert.', 'To quit my post only when properly relieved.'] },
  { q: 'WHAT IS YOUR SECOND GENERAL ORDER?', choices: ['To walk my post in a military manner, keeping always on the alert, and observing everything that takes place within sight or hearing.', 'To report all violations of orders I am instructed to enforce.', 'To give the alarm in case of fire or disorder.'] },
  { q: 'WHAT IS YOUR FOURTH GENERAL ORDER?', choices: ['To repeat all calls from any post more distant from the guardhouse than my own.', 'To quit my post only when properly relieved.', 'To salute all officers and all colors and standards not cased.'] },
  { q: 'WHAT IS YOUR SIXTH GENERAL ORDER?', choices: ['To receive, obey, and pass on to the sentry who relieves me all orders from the commanding officer.', 'To talk to no one except in the line of duty.', 'To call the corporal of the guard in any case not covered by instructions.'] }
];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function prepare(item) {
  const order = shuffle(item.choices.map((c, i) => ({ c, ok: i === 0 })));
  return { q: item.q, shown: order.map(o => o.c), answer: order.findIndex(o => o.ok) };
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runGasChamber(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Gas Chamber',
      hint: '<strong>Space</strong> hold breath · <strong>E</strong> seat · <strong>W</strong> straps · <strong>C</strong> clear · <strong>K</strong> check · <strong>B</strong> break seal · <strong>R</strong> remove'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS.filter(c => !ANSWER_KEYS.includes(c))); // answers are tappable buttons
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-exam-answers"></div><div class="mg-reply-row"></div>');
    const answersEl = ui.main.querySelector('.mg-exam-answers');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = clamp((speedFor(character, ['endurance']) - 0.7) / 0.6, 0, 1);
    const burnMul = 1 - 0.35 * endT;
    const holdMs = HOLD_MS * (1 + 0.4 * endT);
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let S = null;
    const held = { Space: false, KeyB: false, KeyA: false, KeyD: false, KeyW: false };
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    function showBrief(title, lines, onReady) {
      phase = 'brief';
      brief = { onReady };
      answersEl.innerHTML = '';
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

    const DON_LINES = [
      '<strong>1. Hold Space</strong>: hold your breath and close your eyes. Keep holding until the mask is cleared and checked.',
      '<strong>2. E</strong>: seat the mask, chin first.',
      `<strong>3. W</strong> x${STRAPS}: tighten the straps. Loose straps leave a gap at the cheek.`,
      '<strong>4. C</strong>: clear it. Blow hard to push the air (and any gas) out of the mask.',
      '<strong>5. K</strong>: check the seal. Cover the inlet and breathe in: a good seal sucks the mask against your face.',
      '<strong>6. Let go of Space</strong>: breathe.'
    ];

    function briefPractice() {
      showBrief('Gas chamber: don and clear', [
        'Before the chamber you learn to don the field protective mask. In the chamber you get <strong>9 seconds</strong>.',
        ...DON_LINES,
        'Practice: clean air, no clock.'
      ], () => startStage('don'));
    }

    function briefRun() {
      showBrief('Gas chamber: CS', [
        '<strong>GAS GAS GAS</strong>: don and clear in 9 seconds, same six steps.',
        'Side to side: turn your head with <strong>A</strong> / <strong>D</strong> on the D.I.\'s count to prove the seal.',
        '<strong>BREAK YOUR SEAL</strong>: hold your breath (Space), <strong>hold B</strong> two seconds to lift the mask, then clear (C), check (K) and breathe.',
        '<strong>REMOVE YOUR MASK</strong> (R) and sound off the General Order he asks for (<strong>1</strong> / <strong>2</strong> / <strong>3</strong>). You cannot hold your breath forever.',
        '<strong>EXIT</strong>: arms out (<strong>hold A and D</strong>), <strong>W</strong> to walk out. Touch your face (E C K B R) and it burns worse.',
        'Every breath of gas fills <strong>BURN</strong>. At the top you panic and bolt: <strong>failure</strong>.'
      ], () => {
        practice = false;
        S.burn = 0;
        S.peak = 0;
        S.errors = 0;
        startStage('don');
      });
    }

    function freshMask() {
      return { on: false, straps: 0, dirty: false, checked: false, lifted: false, suckMs: 0, puffMs: 0 };
    }

    function startStage(id) {
      phase = 'play';
      if (!S) S = { burn: 0, peak: 0, errors: 0, holdLeft: holdMs, coughMs: 0, x: EXIT_X0 };
      S.stage = id;
      S.ms = 0;
      if (id === 'don') {
        S.mask = freshMask();
        S.gas = !practice;
        S.donMs = 0;
        speak(practice ? 'DON YOUR MASK.' : 'GAS! GAS! GAS!', 1800, practice ? EYE : RED);
      } else if (id === 'exercise') {
        S.rep = 0;
        S.beatMs = -600;
        S.beatHit = false;
        S.head = 0;
        speak('SIDE TO SIDE! READY!', 1500);
      } else if (id === 'break') {
        S.broke = false;
        S.bMs = 0;
        speak('BREAK YOUR SEAL!', 1800);
      } else if (id === 'unmask') {
        S.qs = shuffle(ORDERS).slice(0, 2).map(prepare);
        S.qIdx = 0;
        S.asked = false;
        S.pick = null;
        speak('REMOVE YOUR MASK!', 1800);
      } else if (id === 'exit') {
        S.x = EXIT_X0;
        answersEl.innerHTML = '';
        speak('EXIT! ARMS OUT! EYES OPEN!', 2000);
      }
    }

    const M = () => S.mask;
    const sealed = () => M().on && M().straps >= STRAPS && !M().lifted;
    const exposed = () => S.gas && !held.Space && (!M().on || M().dirty || M().lifted || M().straps < STRAPS);

    function mistake(text, burn = 0) {
      S.errors++;
      speak(text, 1500, RED);
      if (burn && S.gas) addBurn(burn);
    }

    function addBurn(n) {
      S.burn = Math.min(100, S.burn + n * burnMul);
      S.peak = Math.max(S.peak, S.burn);
    }

    function cough() {
      if (!S.gas) return;
      S.coughMs = 900;
      addBurn(COUGH);
    }

    /** The next thing to do, for the key box and the status line */
    function nextStep() {
      const m = M();
      const st = S.stage;
      if (st === 'don' || st === 'break') {
        if (st === 'break' && !S.broke) {
          if (!held.Space) return { key: 'SPACE', verb: 'HOLD', text: 'Hold your breath: <strong>hold Space</strong>.' };
          return { key: 'B', verb: 'HOLD', text: '<strong>Hold B</strong> two seconds: lift the mask and let the gas in.' };
        }
        if (!m.on) {
          if (!held.Space) return { key: 'SPACE', verb: 'HOLD', text: 'Hold your breath: <strong>hold Space</strong>.' };
          return { key: 'E', verb: 'SEAT', text: '<strong>E</strong>: seat the mask, chin first.' };
        }
        if (m.straps < STRAPS) return { key: 'W', verb: `STRAP ${m.straps}`, text: `<strong>W</strong>: tighten the straps (${m.straps} of ${STRAPS}).` };
        if (m.dirty || (st === 'don' && !m.cleared)) return { key: 'C', verb: 'CLEAR', text: '<strong>C</strong>: clear the mask.' };
        if (!m.checked) return { key: 'K', verb: 'CHECK', text: '<strong>K</strong>: check the seal.' };
        if (held.Space) return { key: 'SPACE', verb: 'LET GO', text: 'Sealed. <strong>Let go of Space</strong> and breathe.' };
        return null;
      }
      if (st === 'unmask') {
        if (m.on) return { key: 'R', verb: 'REMOVE', text: '<strong>R</strong>: remove your mask.' };
        return null;
      }
      return null;
    }

    function stageDone() {
      const m = M();
      if (S.stage === 'don') return m.on && sealed() && !m.dirty && m.cleared && m.checked && !held.Space;
      if (S.stage === 'break') return S.broke && sealed() && !m.dirty && m.checked && !held.Space;
      return false;
    }

    function advance() {
      if (S.stage === 'don') {
        if (!practice && S.donMs > DON_MS) {
          S.errors++;
          speak('TOO SLOW! GOOD SEAL THOUGH.', 1600, RED);
        } else speak(practice ? 'GOOD SEAL.' : 'GOOD SEAL. MOVE IN.', 1400);
        if (practice) {
          S.pauseMs = 1600;
          S.after = () => briefRun();
        } else {
          S.pauseMs = 1600;
          S.after = () => startStage('exercise');
        }
      } else if (S.stage === 'break') {
        speak('GOOD. STAND BY.', 1300);
        S.pauseMs = 1400;
        S.after = () => startStage('unmask');
      }
      S.stage += '-done';
    }

    // ------------------------------------------------------------------ input actions

    function faceKey(code) {
      const m = M();
      const st = S.stage;
      if (st === 'exit') { S.errors++; addBurn(TOUCH_BURN); speak('DO NOT TOUCH YOUR FACE!', 1500, RED); return; }
      if (st === 'exercise' || st.endsWith('-done')) return;
      if (st === 'unmask') {
        if (code === 'KeyR' && m.on) {
          m.on = false;
          m.dirty = false;
          S.ms = 0;
          if (!held.Space) cough();
        } else if (code !== 'KeyR') mistake('MASK OFF. HANDS DOWN.');
        return;
      }
      if (code === 'KeyR') { mistake('NOT YET!', COUGH); return; }
      if (code === 'KeyB') return;
      if (st === 'break' && !S.broke) { mistake('BREAK YOUR SEAL FIRST!'); return; }
      if (code === 'KeyE') {
        if (m.on) return;
        if (!held.Space) { if (practice) mistake('HOLD YOUR BREATH FIRST!'); else cough(); }
        m.on = true;
        m.straps = 0;
        m.dirty = S.gas;
        m.cleared = false;
        m.checked = false;
        return;
      }
      if (!m.on) { mistake('SEAT THE MASK FIRST!'); return; }
      if (code === 'KeyW') {
        m.straps = Math.min(STRAPS, m.straps + 1);
        m.cleared = false;
        m.checked = false;
      } else if (code === 'KeyC') {
        m.puffMs = 400;
        m.cleared = true;
        m.dirty = S.gas && m.straps < STRAPS;
        m.checked = false;
      } else if (code === 'KeyK') {
        if (m.straps < STRAPS) mistake('LEAK! TIGHTEN YOUR STRAPS!');
        else if (m.dirty || (st === 'don' && !m.cleared)) mistake('CLEAR IT FIRST!');
        else {
          m.checked = true;
          m.suckMs = 700;
        }
      }
    }

    function spaceUp() {
      if (!S || phase !== 'play' || S.pauseMs > 0) return;
      if (S.stage !== 'don' && S.stage !== 'break') return;
      const m = M();
      if (practice) {
        if (m.on && !(sealed() && m.checked)) mistake('TOO EARLY! FINISH THE MASK.');
      } else if (exposedOnInhale()) cough();
    }

    const exposedOnInhale = () => S.gas && (!M().on || M().dirty || M().lifted || M().straps < STRAPS);

    function answer(i) {
      if (S.stage !== 'unmask' || !S.asked || S.pick !== null) return;
      if (held.Space) { speak('SOUND OFF! I CANT HEAR YOU!', 1300, RED); return; }
      const q = S.qs[S.qIdx];
      S.pick = i;
      S.ms = 0;
      if (i === q.answer) speak('GET OUT OF MY CHAMBER!', 1500);
      else {
        S.errors++;
        speak('WRONG! AGAIN!', 1400, RED);
      }
      renderAnswers();
    }

    function renderAnswers() {
      if (S.stage !== 'unmask' || !S.asked) { answersEl.innerHTML = ''; return; }
      const q = S.qs[S.qIdx];
      answersEl.innerHTML = q.shown.map((c, i) => {
        let cls = '';
        if (S.pick !== null) cls = i === q.answer ? 'mg-exam-ans--hit' : i === S.pick ? 'mg-exam-ans--miss' : '';
        return `<button type="button" class="btn btn-secondary mg-exam-ans ${cls}" data-i="${i}"><span class="mg-exam-key">${i + 1}</span><span>${c}</span></button>`;
      }).join('');
      answersEl.querySelectorAll('button').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.i))));
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'play' || !S) return;
      S.ms += dt;
      const m = M();
      m.suckMs = Math.max(0, m.suckMs - dt);
      m.puffMs = Math.max(0, m.puffMs - dt);
      S.coughMs = Math.max(0, S.coughMs - dt);

      if (S.pauseMs > 0) {
        S.pauseMs -= dt;
        if (S.pauseMs <= 0) { const f = S.after; S.after = null; f(); }
        return;
      }

      // Breath hold runs out
      if (held.Space) {
        S.holdLeft -= dt;
        if (S.holdLeft <= 0) {
          held.Space = false;
          speak('YOU HAD TO BREATHE!', 1300, RED);
          if (exposedOnInhale()) cough();
        }
      } else S.holdLeft = Math.min(holdMs, S.holdLeft + dt * 2);

      // Gas exposure
      if (S.gas && S.stage !== 'outside') {
        if (exposed()) addBurn(BURN_GAS * dt / 1000);
        else if (!m.on && held.Space) addBurn(BURN_UNMASKED_HELD * dt / 1000);
      }

      const st = S.stage;
      const stalled = (st === 'break' && !S.broke && !held.KeyB) || (st === 'unmask' && m.on);
      if (stalled && S.ms >= STALL_MS) {
        S.ms = 0;
        S.errors++;
        speak(st === 'break' ? 'BREAK YOUR SEAL! NOW!' : 'MASK OFF! NOW!', 1500, RED);
      }
      if (st === 'don') {
        S.donMs += dt;
        if (stageDone()) advance();
      } else if (st === 'break') {
        if (!S.broke && held.KeyB && held.Space) {
          m.lifted = true;
          m.dirty = true;
          m.checked = false;
          S.bMs += dt;
          if (S.bMs >= BREAK_MS) {
            S.broke = true;
            m.lifted = false;
            speak('RESEAL! CLEAR AND CHECK!', 1600);
          }
        } else if (!S.broke && held.KeyB && !held.Space) {
          m.lifted = true;
          m.dirty = true;
        } else if (!S.broke && m.lifted) {
          m.lifted = false;
          if (S.bMs > 0) speak('TWO SECONDS! AGAIN!', 1300, RED);
          S.bMs = 0;
        }
        if (stageDone()) advance();
      } else if (st === 'exercise') {
        S.beatMs += dt;
        const want = S.rep % 2 ? 'KeyA' : 'KeyD';
        if (S.beatMs >= BEAT_WINDOW && !S.beatHit && S.beatMs - dt < BEAT_WINDOW) {
          S.beatHit = true;
          S.errors++;
          addBurn(MISS_BURN);
          speak('KEEP UP!', 900, RED);
        }
        if (S.beatMs >= BEAT_MS) {
          S.beatMs -= BEAT_MS;
          S.rep++;
          S.beatHit = false;
          if (S.rep >= REPS) {
            S.stage = 'exercise-done';
            S.pauseMs = 900;
            S.after = () => startStage('break');
          }
        }
        S.want = want;
      } else if (st === 'unmask') {
        if (!m.on && !S.asked && S.ms >= 700) {
          S.asked = true;
          S.ms = 0;
          speak(S.qs[S.qIdx].q, 3000);
          renderAnswers();
        } else if (S.asked && S.pick === null && S.ms >= QUESTION_MS) {
          S.errors++;
          S.pick = -1;
          S.ms = 0;
          speak('SOUND OFF! AGAIN!', 1400, RED);
          renderAnswers();
        } else if (S.asked && S.pick !== null && S.ms >= 1400) {
          const right = S.pick === S.qs[S.qIdx].answer;
          if (right || S.qIdx >= S.qs.length - 1) {
            startStage('exit');
          } else {
            S.qIdx++;
            S.pick = null;
            S.ms = 0;
            speak(S.qs[S.qIdx].q, 3000);
            renderAnswers();
          }
        }
      } else if (st === 'exit') {
        const arms = held.KeyA && held.KeyD;
        if (held.KeyW) {
          if (arms) S.x += WALK_PX * dt;
          else if (!S.armsWarned) {
            S.armsWarned = true;
            S.errors++;
            speak('ARMS OUT!', 1200, RED);
          }
        } else S.armsWarned = false;
        if (S.x >= EXIT_AT) {
          S.stage = 'outside';
          S.gas = false;
          speak('FRESH AIR. FACE THE WIND.', 2000);
          S.pauseMs = 2200;
          S.after = () => finish(false);
        }
      } else if (st === 'outside') {
        S.burn = Math.max(0, S.burn - 20 * dt / 1000);
      }

      if (S.burn >= 100 && !practice) {
        speak('HE IS BOLTING!', 2000, RED);
        finish(true);
      }
    }

    // ------------------------------------------------------------------ drawing

    function drawChamber(table = true) {
      px(g, 0, 0, '#7a7a72', W, H);
      for (let y = 4; y < 66; y += 6) {
        px(g, 0, y, '#6c6c64', W, 1);
        for (let x = (y / 6) % 2 ? 0 : 6; x < W; x += 12) px(g, x, y, '#6c6c64', 1, 6);
      }
      px(g, 0, 66, '#55554e', W, 14);
      if (!table) return;
      // Table with the CS capsule burner
      px(g, 84, 58, '#5a4a34', 14, 2);
      px(g, 86, 60, '#4a3c2a', 1, 8);
      px(g, 95, 60, '#4a3c2a', 1, 8);
      px(g, 88, 53, '#8a8a8a', 6, 5);
      px(g, 88, 53, '#a8a8a8', 6, 1);
      if (S?.gas || S?.stage === 'outside') {
        for (let i = 0; i < 6; i++) {
          const k = ((t / 1600) + i / 6) % 1;
          px(g, 90 + Math.sin(t / 400 + i) * 3, 52 - k * 30, '#e8ecd8', 2, 2);
        }
      }
    }

    /** Row spans [dy, halfWidth] for a rounded shape centred on hx */
    function rows(hx, y, spans, color) {
      for (const [dy, hw, n = 1] of spans) px(g, hx - hw, y + dy, color, hw * 2, n);
    }

    function drawRecruitBust() {
      const m = M();
      const shake = S.coughMs > 0 ? (Math.floor(t / 60) % 2 ? 1 : -1) : 0;
      const turn = S.stage === 'exercise' ? S.head : 0;
      const hx = CX + shake + turn;
      const skin = me.skin;
      // Shoulders and blouse
      px(g, CX - 24, 60, CAMO, 48, 20);
      for (let i = 0; i < 44; i++) px(g, CX - 24 + ((i * 13) % 48), 60 + ((i * 7) % 20), i % 3 ? '#4a5236' : '#8a7d5a', 2, 1);
      px(g, CX - 6, 46, skin, 12, 14);
      px(g, CX - 6, 48, me.skinShade, 12, 2);
      px(g, CX - 7, 59, '#4a5236', 5, 3);
      px(g, CX + 2, 59, '#4a5236', 5, 3);
      // Head (shaved)
      rows(hx, 12, [[0, 7], [1, 9], [2, 10], [3, 11, 30], [33, 10], [34, 8], [35, 6]], skin);
      rows(hx, 12, [[0, 7], [1, 9], [2, 10]], me.hairShade);
      px(g, hx - 12, 28, skin, 1, 7);
      px(g, hx + 11, 28, skin, 1, 7);
      px(g, hx - 12, 30, me.skinShade, 1, 3);
      px(g, hx + 11, 30, me.skinShade, 1, 3);
      if (!m.on) {
        const eyesClosed = held.Space;
        const burning = S.burn > 30 && S.gas;
        px(g, hx - 8, 25, me.skinShade, 6, 1);
        px(g, hx + 2, 25, me.skinShade, 6, 1);
        if (eyesClosed) {
          px(g, hx - 7, 29, EYE, 5, 1);
          px(g, hx + 2, 29, EYE, 5, 1);
        } else {
          px(g, hx - 7, 28, burning ? '#f0b0a8' : '#f8f8f0', 5, 3);
          px(g, hx + 2, 28, burning ? '#f0b0a8' : '#f8f8f0', 5, 3);
          px(g, hx - 5, 28, burning ? '#902020' : EYE, 2, 3);
          px(g, hx + 4, 28, burning ? '#902020' : EYE, 2, 3);
          if (burning) {
            px(g, hx - 7, 32 + (Math.floor(t / 300) % 4), '#8ac0f0', 1, 2);
            px(g, hx + 6, 32 + (Math.floor(t / 340) % 4), '#8ac0f0', 1, 2);
            px(g, hx - 2, 40 + (Math.floor(t / 260) % 4), '#c8d8c0', 1, 2);
          }
        }
        px(g, hx - 1, 31, me.skinShade, 2, 6);
        px(g, hx - 2, 36, me.skinShade, 4, 1);
        if (held.Space) px(g, hx - 3, 42, '#7a3a2a', 6, 1);
        else {
          px(g, hx - 3, 41, '#7a3a2a', 6, 3);
          px(g, hx - 2, 42, '#3a1a14', 4, 1);
        }
      }
      if (m.on) drawMask(hx, m);
      if (S.coughMs > 0) drawPixelText(g, 'COUGH', hx + 14, 44 + shake, '#f8f8f0');
    }

    /** M50 field protective mask, front view */
    function drawMask(hx, m) {
      const y0 = m.lifted ? 15 : 21;
      const sk = m.suckMs > 0 ? 1 : 0;
      const tight = m.straps >= STRAPS;
      const strap = '#1c1e1c';
      // Head harness: tightened straps run up over the crown; loose ones hang
      const pairs = [[-7, 0, -3, -8], [-11, 3, -7, -6], [-11, 10, -10, -3]];
      pairs.forEach(([sx, sy, ex, ey], i) => {
        const on = m.straps > i;
        for (const s of [-1, 1]) {
          for (let k = 0; k <= 8; k++) {
            const f = k / 8;
            const x = on ? sx + (ex - sx) * f : sx - 2 * f;
            const y = on ? sy + (ey - sy) * f : sy + 7 * f;
            px(g, Math.round(hx + s * x - (s > 0 ? 1 : 0)), Math.round(y0 + y), strap, 1, 1);
          }
        }
      });
      if (m.straps >= 1) px(g, hx - 3, y0 - 9, strap, 6, 1);
      // Facepiece: wide across the eyes, tapering to the chin
      const face = [[0, 8], [1, 10], [2, 11, 11], [13, 11 - sk, 3], [16, 10 - sk, 2], [18, 8 - sk, 3], [21, 7, 2], [23, 5, 2]];
      rows(hx, y0, face, MASK);
      rows(hx, y0, [[1, 9], [2, 10]], MASK_L);
      px(g, hx - 11, y0 + 2, MASK_L, 1, 11);
      // Lenses
      const lens = m.dirty && S.gas ? '#b8b890' : LENS;
      for (const lx of [-9, 2]) {
        px(g, hx + lx, y0 + 3, '#111311', 7, 8);
        px(g, hx + lx + 1, y0 + 4, lens, 5, 6);
        px(g, hx + lx + 1, y0 + 4, '#d0e0ea', 2, 1);
        px(g, hx + lx + 1, y0 + 5, '#d0e0ea', 1, 1);
      }
      px(g, hx - 2, y0 + 5, MASK_L, 4, 6);
      // Cheek filter canisters
      for (const s of [-1, 1]) {
        const fx = s < 0 ? hx - 16 : hx + 11;
        px(g, fx, y0 + 12, '#1c1e1c', 5, 9);
        px(g, fx, y0 + 13, FILTER, 5, 7);
        px(g, fx, y0 + 13, '#6a7056', 5, 1);
        px(g, fx + 1, y0 + 15, '#3a3e2c', 3, 1);
        px(g, fx + 1, y0 + 17, '#3a3e2c', 3, 1);
      }
      // Voicemitter and outlet valve cover
      px(g, hx - 3, y0 + 13, '#1c1e1c', 6, 4);
      px(g, hx - 2, y0 + 14, '#4a4e48', 4, 2);
      px(g, hx - 3, y0 + 18, '#1c1e1c', 6, 5);
      for (let k = 0; k < 2; k++) px(g, hx - 2, y0 + 19 + k * 2, '#4a4e48', 4, 1);
      if (!tight) {
        // Cheek gap where the seal is not seated
        px(g, hx + 10, y0 + 6, me.skin, 2, 7);
        if (S.gas) px(g, hx + 12 + (Math.floor(t / 200) % 2), y0 + 6 + (Math.floor(t / 150) % 6), '#e8ecd8', 1, 1);
      }
      if (m.lifted) {
        px(g, hx - 6, y0 + 25, me.skin, 12, 4);
        px(g, hx - 3, y0 + 26, '#7a3a2a', 6, 1);
        if (S.gas) px(g, hx - 7 + (Math.floor(t / 120) % 14), y0 + 26, '#e8ecd8', 1, 1);
      }
      if (m.puffMs > 0) {
        const k = 1 - m.puffMs / 400;
        px(g, hx - 1, y0 + 24 + Math.round(k * 5), '#f8f8f0', 2, 2);
        px(g, hx - 4 - Math.round(k * 3), y0 + 24 + Math.round(k * 4), '#e8e8e0', 2, 1);
        px(g, hx + 3 + Math.round(k * 3), y0 + 24 + Math.round(k * 4), '#e8e8e0', 2, 1);
      }
    }

    function drawDI(x) {
      // Campaign cover (Smokey Bear) over his mask
      px(g, x - 8, 13, '#6a4a24', 16, 2);
      px(g, x - 4, 8, '#8a6a3a', 8, 5);
      px(g, x - 1, 8, '#6a4a24', 2, 2);
      px(g, x - 5, 12, '#4a3418', 10, 1);
      px(g, x - 5, 15, MASK, 10, 9);
      px(g, x - 4, 16, LENS, 3, 3);
      px(g, x + 1, 16, LENS, 3, 3);
      px(g, x - 7, 19, FILTER, 2, 4);
      px(g, x + 5, 19, FILTER, 2, 4);
      px(g, x - 1, 21, '#1c1e1c', 2, 3);
      // Cammies, arms at his sides
      px(g, x - 8, 24, CAMO, 16, 19);
      for (let i = 0; i < 16; i++) px(g, x - 8 + ((i * 5) % 16), 24 + ((i * 7) % 19), i % 2 ? '#4a5236' : '#8a7d5a', 2, 1);
      px(g, x - 10, 25, CAMO, 2, 15);
      px(g, x + 8, 25, CAMO, 2, 15);
      px(g, x - 10, 40, '#8a6a4a', 2, 2);
      px(g, x + 8, 40, '#8a6a4a', 2, 2);
      px(g, x - 8, 40, '#2a2a22', 16, 2);
      px(g, x - 7, 42, CAMO, 6, 22);
      px(g, x + 1, 42, CAMO, 6, 22);
      px(g, x - 7, 62, '#3a2e22', 6, 4);
      px(g, x + 1, 62, '#3a2e22', 6, 4);
    }

    function drawExit() {
      drawChamber(false);
      // Door to the outside
      px(g, DOOR_X, 6, '#3a3a34', 13, 60);
      px(g, DOOR_X + 1, 7, '#b8d0e0', 11, 59);
      px(g, DOOR_X + 1, 50, '#8ab070', 11, 16);
      drawDI(18);
      const x = Math.round(S.x);
      const arms = held.KeyA && held.KeyD;
      const step = held.KeyW && arms && Math.floor(t / 180) % 2;
      const sore = S.burn > 30 && S.gas;
      // Head, shaved, eyes streaming
      px(g, x - 4, 9, me.hairShade, 8, 2);
      px(g, x - 4, 11, me.skin, 8, 11);
      px(g, x - 3, 15, sore ? '#c03030' : EYE, 2, 1);
      px(g, x + 1, 15, sore ? '#c03030' : EYE, 2, 1);
      if (sore) {
        px(g, x - 3, 16 + (Math.floor(t / 300) % 3), '#8ac0f0', 1, 1);
        px(g, x + 2, 16 + (Math.floor(t / 340) % 3), '#8ac0f0', 1, 1);
      }
      px(g, x - 1, 19, '#7a3a2a', 3, 1);
      px(g, x - 2, 22, me.skin, 4, 2);
      // Blouse, arms out like wings or down at the sides
      px(g, x - 8, 24, CAMO, 16, 19);
      for (let i = 0; i < 16; i++) px(g, x - 8 + ((i * 5) % 16), 24 + ((i * 7) % 19), i % 2 ? '#4a5236' : '#8a7d5a', 2, 1);
      if (arms) {
        px(g, x - 22, 25, CAMO, 14, 3);
        px(g, x + 8, 25, CAMO, 14, 3);
        px(g, x - 24, 25, me.skin, 2, 3);
        px(g, x + 22, 25, me.skin, 2, 3);
      } else {
        px(g, x - 10, 25, CAMO, 2, 15);
        px(g, x + 8, 25, CAMO, 2, 15);
        px(g, x - 10, 40, me.skin, 2, 2);
        px(g, x + 8, 40, me.skin, 2, 2);
      }
      px(g, x - 8, 40, '#2a2a22', 16, 2);
      px(g, x - 7 + (step ? 1 : 0), 42, CAMO, 6, 22);
      px(g, x + 1 - (step ? 1 : 0), 42, CAMO, 6, 22);
      px(g, x - 7 + (step ? 1 : 0), 62, '#3a2e22', 6, 4);
      px(g, x + 1 - (step ? 1 : 0), 62, '#3a2e22', 6, 4);
      drawKeyBox(g, 74, 65, 'A D', 'ARMS', arms ? GO : ACCENT);
      drawKeyBox(g, 100, 65, 'W', 'WALK', held.KeyW && arms ? GO : ACCENT);
    }

    function drawHaze() {
      if (!S.gas) return;
      g.fillStyle = 'rgba(232, 236, 210, 0.22)';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 18; i++) {
        const x = (i * 37 + t / 30) % (W + 20) - 10;
        const y = 10 + ((i * 23) % 60) + Math.sin(t / 700 + i) * 3;
        g.fillStyle = 'rgba(240, 244, 225, 0.18)';
        g.fillRect(Math.round(x), Math.round(y), 10, 3);
      }
    }

    function drawHud() {
      drawPixelText(g, 'BURN', 2, 2, EYE);
      const k = S.burn / 100;
      px(g, 20, 2, EYE, 34, 5);
      px(g, 21, 3, k > 0.7 ? RED : k > 0.4 ? ACCENT : GO, Math.round(32 * k), 3);
      if (held.Space) {
        drawPixelText(g, 'HOLD', 2, 9, EYE);
        const hk = clamp(S.holdLeft / holdMs, 0, 1);
        px(g, 20, 9, EYE, 34, 5);
        px(g, 21, 10, hk < 0.25 ? RED : '#8ac0f0', Math.round(32 * hk), 3);
      }
      if (S.stage === 'don' && !practice) {
        const left = Math.max(0, (DON_MS - S.donMs) / 1000);
        const tx = left.toFixed(1);
        drawPixelText(g, tx, 2, 16, left <= 0 ? RED : EYE);
      }
      if (S.stage === 'break' && held.KeyB && !S.broke) {
        px(g, 123, 56, EYE, 34, 4);
        px(g, 124, 57, GO, Math.round(32 * clamp(S.bMs / BREAK_MS, 0, 1)), 2);
      }
      const step = nextStep();
      if (step && !S.stage.endsWith('-done')) {
        drawKeyBox(g, 140, 62, step.key, step.verb, Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0');
      }
      if (S.stage === 'exercise') {
        const want = S.want ?? 'KeyD';
        const live = S.beatMs >= 0 && S.beatMs < BEAT_WINDOW && !S.beatHit;
        drawKeyBox(g, 123, 62, 'A', 'LEFT', want === 'KeyA' ? (live ? GO : ACCENT) : GREY);
        drawKeyBox(g, 146, 62, 'D', 'RIGHT', want === 'KeyD' ? (live ? GO : ACCENT) : GREY);
        drawPixelText(g, `${Math.min(S.rep + 1, REPS)} OF ${REPS}`, 123, 54, EYE);
      }
    }

    function render() {
      if (phase === 'brief' || !S) {
        px(g, 0, 0, '#7a7a72', W, H);
        return;
      }
      if (S.stage === 'exit' || S.stage === 'outside') {
        drawExit();
        drawHaze();
      } else {
        drawChamber();
        drawDI(108);
        drawRecruitBust();
        drawHaze();
      }
      drawHud();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(W - bw - 2, 1, W - bw - 1);
        const outside = S.stage === 'exit' || S.stage === 'outside';
        drawBubble(g, say.text, { x: bx, y: outside ? 1 : 30, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(outside ? 18 : 108, bx + 2, bx + bw - 3) });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || phase !== 'play' || !S) return;
      const heads = {
        don: practice ? 'Practice: don and clear' : 'GAS GAS GAS: don and clear in 9 seconds',
        exercise: 'Side to side', break: 'Break your seal', unmask: 'Remove your mask', exit: 'Exit the chamber', outside: 'Outside'
      };
      const head = heads[S.stage.replace('-done', '')] ?? '';
      let hint = nextStep()?.text ?? '';
      if (S.stage === 'exercise') hint = `Turn your head on his count: <strong>${S.want === 'KeyA' ? 'A' : 'D'}</strong> when the box goes green.`;
      if (S.stage === 'unmask' && S.asked) hint = `<strong>${S.qs[S.qIdx].q.toLowerCase().replace(/^./, c => c.toUpperCase())}</strong> Answer with <strong>1</strong>, <strong>2</strong> or <strong>3</strong>.`;
      if (S.stage === 'exit') hint = '<strong>Hold A and D</strong> (arms out) and <strong>W</strong> to walk out. Hands off your face.';
      setStatus(`${head}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · clean air'
          : `Burn ${Math.round(S.burn)} · ${S.errors} mistake${S.errors === 1 ? '' : 's'} · burn 100 and you panic`;
      }
      setMeter(ui, 1 - S.burn / 100);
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
      if (phase !== 'play' || !S) return;
      if (e.code in held) held[e.code] = true;
      const st = S.stage;
      if (st === 'exercise' && (e.code === 'KeyA' || e.code === 'KeyD')) {
        if (e.code === S.want && S.beatMs >= 0 && S.beatMs < BEAT_WINDOW && !S.beatHit) {
          S.beatHit = true;
          S.head = e.code === 'KeyA' ? -3 : 3;
        } else if (!S.beatHit) {
          S.errors++;
          addBurn(MISS_BURN);
          S.beatHit = true;
          speak('ON MY COUNT!', 900, RED);
        }
        return;
      }
      if (FACE_KEYS.includes(e.code)) {
        if (e.code === 'KeyW' && st === 'exit') return;
        if (e.code === 'KeyB' && st === 'break') return;
        faceKey(e.code);
        return;
      }
      const ai = ANSWER_KEYS.indexOf(e.code);
      if (ai >= 0) answer(ai);
    };
    const onUp = (e) => {
      if (!(e.code in held) || done) return;
      const was = held[e.code];
      held[e.code] = false;
      if (e.code === 'Space' && was) spaceUp();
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

    function finish(panicked) {
      if (done) return;
      done = true;
      const peakK = clamp((S.peak - 50) / 50, 0, 1);
      const score = panicked ? 0.2 : clamp(1 - 0.07 * S.errors - 0.4 * peakK, 0.5, 1);
      setStatus(`${panicked ? '<span style="color:#ff6b6b">FAILED: you panicked and bolted</span>' : 'Through the chamber'}`
        + `<span class="mg-step-hint">Peak burn ${Math.round(S.peak)} · ${S.errors} mistake${S.errors === 1 ? '' : 's'}</span>`);
      if (ui.progress) ui.progress.textContent = panicked ? 'FAILED' : 'PASSED';
      setMeter(ui, score);
      answersEl.innerHTML = '';
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance'], { panicked, peakBurn: Math.round(S.peak), errors: S.errors, score }));
      }, 2600);
    }
  });
}

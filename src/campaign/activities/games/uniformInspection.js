/**
 * Battalion Commander's inspection. Part 1, square away: the recruit stands in front of the mirror in the service
 * "C" uniform; some things are out of regulation and only the drawing shows which. W / S move the highlight from
 * cover to shoes (or click), Space fixes the highlighted part (fixing a correct part wastes time).
 * Part 2, the inspection: the inspecting officer marches up and halts. Any key while you should be standing fast
 * is eyeballing (gig). INSPECTION ARMS: hold Space to come to port arms, let go when his hand strikes the rifle
 * (early = rifle on the deck, 2 gigs; late = fighting him for it, 1 gig). He asks your rifle serial number and one
 * more question (1 / 2 / 3), and gigs every discrepancy you missed. Three or more gigs fails the inspection.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage, canvasPoint } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const ANSWER_KEYS = ['Digit1', 'Digit2', 'Digit3'];
const KEYS = ['KeyW', 'KeyS', 'Space', ...ANSWER_KEYS];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const KHAKI = '#cdb98c';
const KHAKI_D = '#a8946a';
const GREEN = '#4b5a3c';
const GREEN_D = '#3a4730';
const CREASE = '#66764f';
const BLACK = '#18181c';
const BRASS = '#f4cc48';
const BRASS_DULL = '#8a7a44';
const BELT = '#b8a070';
const CX = 50;
const OFFICER_STOP = 84;

const FIX_MS = 700;
const SQUARE_MS = 35000;
const PRACTICE_FAULTS = 2;
const RECORD_FAULTS = 4;
const ARMS_LATE_MS = 1500;
const STRIKE_MOVE_MS = 320;
const RELEASE_MS = 300;
const QUESTION_MS = 8000;
const CALL_MS = 1500;
const FAIL_GIGS = 3;
const HINT_MS = 20000;

/** Inspectable parts, top to bottom; fault text is what the officer calls out */
const PARTS = [
  { id: 'cover', name: 'COVER', fault: 'COVER NOT SQUARE', rect: [CX - 7, 2, 14, 6] },
  { id: 'collar', name: 'COLLAR EMBLEMS', fault: 'EMBLEM CROOKED', rect: [CX - 9, 18, 18, 4] },
  { id: 'nametag', name: 'NAME TAG', fault: 'NAME TAG CROOKED', rect: [CX - 10, 21, 8, 4] },
  { id: 'ribbons', name: 'RIBBONS', fault: 'RIBBONS CROOKED', rect: [CX + 2, 21, 9, 4] },
  { id: 'sleeve', name: 'SLEEVE', fault: 'IRISH PENNANT', rect: [CX - 15, 24, 4, 8] },
  { id: 'pockets', name: 'POCKETS', fault: 'POCKET UNBUTTONED', rect: [CX - 10, 24, 21, 9] },
  { id: 'gigline', name: 'GIG LINE', fault: 'GIG LINE OFF', rect: [CX - 1, 33, 5, 5] },
  { id: 'buckle', name: 'BELT BUCKLE', fault: 'BRASS TARNISHED', rect: [CX - 3, 38, 6, 6] },
  { id: 'belt', name: 'BELT TIP', fault: 'BELT TIP TOO LONG', rect: [CX + 3, 39, 8, 4] },
  { id: 'trousers', name: 'TROUSERS', fault: 'NO CREASE', rect: [CX - 10, 46, 21, 24] },
  { id: 'shoes', name: 'SHOES', fault: 'SHOES NOT SHINED', rect: [CX - 12, 72, 25, 6] }
];
const PART = Object.fromEntries(PARTS.map(p => [p.id, p]));

const QUESTIONS = [
  { q: 'What is your fifth General Order?', choices: ['To quit my post only when properly relieved.', 'To give the alarm in case of fire or disorder.', 'To talk to no one except in the line of duty.'] },
  { q: 'What are the Marine Corps Core Values?', choices: ['Honor, Courage, Commitment.', 'Honor, Courage, Integrity.', 'Duty, Honor, Country.'] },
  { q: 'Maximum effective range of your rifle at a point target?', choices: ['550 meters.', '500 meters.', '800 meters.'] },
  { q: 'What rank wears one chevron with crossed rifles?', choices: ['Lance Corporal.', 'Private First Class.', 'Corporal.'] },
  { q: 'What is the Marine Corps birthday?', choices: ['10 November 1775.', '10 November 1776.', '4 July 1776.'] },
  { q: 'What is your third General Order?', choices: ['To report all violations of orders I am instructed to enforce.', 'To repeat all calls from any post more distant from the guardhouse than my own.', 'To call the Corporal of the Guard in any case not covered by instructions.'] }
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

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runInspection(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Uniform Inspection',
      hint: '<strong>W</strong> / <strong>S</strong> pick a part (or click) · <strong>Space</strong> fix it · then stand fast: <strong>Space</strong> only when the officer calls for it'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS.filter(c => !ANSWER_KEYS.includes(c))); // answers are tappable buttons
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-exam-answers"></div><div class="mg-reply-row"></div>');
    const answersEl = ui.main.querySelector('.mg-exam-answers');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const ldrT = clamp((speedFor(character, ['leadership']) - 0.7) / 0.6, 0, 1);
    const fixMs = FIX_MS * (1 - 0.3 * dexT);
    const squareMs = SQUARE_MS * (1 + 0.3 * intT);
    const releaseMs = RELEASE_MS * (1 + 0.6 * ldrT);
    const me = recruitColors(character);
    const serial = String(5000000 + Math.floor(Math.random() * 4999999));

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let M = null;
    let I = null;
    let sel = 0;
    let practice = true;
    const gigs = [];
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

    function briefPractice() {
      showBrief('Inspection: square away', [
        'You are in front of the mirror in the service uniform. Some things are <strong>out of regulation</strong>: only your eyes can tell which. Look for anything crooked, open, loose, dull or missing.',
        '<strong>W</strong> / <strong>S</strong> move the yellow highlight from cover to shoes (or click a part). <strong>Space</strong> fixes the highlighted part. Fixing something that was already right wastes time.',
        `Know your rifle serial number: <strong>${serial}</strong>. The officer will ask.`,
        `Practice: ${PRACTICE_FAULTS} things are wrong. No clock.`
      ], () => startMirror(PRACTICE_FAULTS, 0));
    }

    function briefArmsDrill() {
      showBrief('Inspection: inspection arms', [
        'When the officer halts in front of you he commands <strong>INSPECTION ARMS</strong>. <strong>Hold Space</strong> to bring the rifle to port arms and keep holding.',
        'He looks you over, then his hand <strong>strikes the rifle</strong>. Let go of Space right then. Let go early and your rifle hits the deck. Hold on too long and you are fighting him for it.',
        'Everything else: <strong>eyes front, stand fast</strong>. Pressing anything he did not ask for is eyeballing him. Practice: one rep.'
      ], () => startInspection(true));
    }

    function briefRun() {
      showBrief('Battalion Commander\'s inspection', [
        `Square away: <strong>${RECORD_FAULTS}</strong> discrepancies, ${Math.round(squareMs / 1000)} seconds before the officer arrives.`,
        `Then the inspection: inspection arms, your rifle serial number (<strong>${serial}</strong>), one knowledge question (<strong>1</strong> / <strong>2</strong> / <strong>3</strong>), and he gigs every discrepancy you missed.`,
        `<strong>${FAIL_GIGS} gigs and you fail the inspection.</strong> No gigs is outstanding.`
      ], () => {
        practice = false;
        gigs.length = 0;
        startMirror(RECORD_FAULTS, squareMs);
      });
    }

    // ------------------------------------------------------------------ part 1: mirror

    function startMirror(count, ms) {
      phase = 'mirror';
      const faults = new Set(shuffle(PARTS.map(p => p.id)).slice(0, count));
      M = { faults, ms, left: ms, fixing: null, wrongFixes: 0, fixed: 0, endMs: 0, over: false, flash: null, age: 0, hinted: false };
      sel = 0;
      speak(ms ? 'OFFICER IS COMING!' : 'SQUARE AWAY.', 1800);
    }

    function fix() {
      if (!M || M.over || M.fixing) return;
      M.fixing = { id: PARTS[sel].id, ms: 0 };
    }

    function finishFix() {
      const id = M.fixing.id;
      M.fixing = null;
      if (M.faults.has(id)) {
        M.faults.delete(id);
        M.fixed++;
        M.flash = { id, ms: 700, ok: true };
        flashResult(ui, 'hit', 'SQUARED AWAY');
        if (M.faults.size === 0) endMirror();
      } else {
        M.wrongFixes++;
        M.flash = { id, ms: 700, ok: false };
        flashResult(ui, 'miss', 'NOTHING WRONG THERE');
      }
    }

    function endMirror() {
      M.over = true;
      M.endMs = 1200;
      speak(M.ms ? 'ATTENTION ON DECK!' : 'SQUARED AWAY.', 1200);
    }

    // ------------------------------------------------------------------ part 2: inspection

    function startInspection(drill) {
      phase = 'inspect';
      const qs = drill ? [] : [
        { ...prepare({ q: 'What is your rifle serial number?', choices: [serial, nearSerial(1), nearSerial(2)] }), serial: true },
        prepare(QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)])
      ];
      I = {
        drill, stage: drill ? 'armsCall' : 'approach', ms: 0, ox: drill ? OFFICER_STOP : 175, rifle: 'order',
        holding: false, lookMs: 900 + Math.random() * 800, eyeballed: false, qs, qIdx: 0, pick: null, callList: [], callIdx: 0
      };
      if (drill) speak('INSPECTION ARMS!', 1200);
      else speak('', 0);
    }

    function nearSerial(k) {
      const d = serial.split('');
      const i = 3 + ((k * 2) % 4);
      d[i] = String((Number(d[i]) + k + 2) % 10);
      if (k === 2) [d[5], d[6]] = [d[6], d[5] === d[6] ? String((Number(d[5]) + 1) % 10) : d[5]];
      const s = d.join('');
      return s === serial ? String(Number(serial) + 11) : s;
    }

    function gig(reason, n = 1) {
      for (let i = 0; i < n; i++) gigs.push(reason);
    }

    function goStage(name) {
      I.stage = name;
      I.ms = 0;
    }

    function eyeball() {
      if (I.drill) {
        speak('EYES FRONT. STAND FAST.', 1200, RED);
        return;
      }
      if (I.eyeballed) return;
      I.eyeballed = true;
      gig('EYEBALLING');
      speak('EYEBALLING ME, RECRUIT? GIG!', 1500, RED);
      flashResult(ui, 'miss', 'GIG: EYEBALLING');
    }

    function inspectDown(code) {
      const st = I.stage;
      if (code === 'Space' && st === 'armsCall') {
        I.holding = true;
        I.rifle = 'port';
        goStage('look');
        return;
      }
      if (ANSWER_KEYS.includes(code) && st === 'question' && I.pick === null) {
        answer(ANSWER_KEYS.indexOf(code));
        return;
      }
      if (code === 'Space' && (st === 'look' || st === 'strike')) return;
      eyeball();
    }

    function inspectUp(code) {
      if (code !== 'Space' || !I.holding) return;
      I.holding = false;
      if (I.stage === 'look' || (I.stage === 'strike' && I.ms < STRIKE_MOVE_MS)) dropRifle();
      else if (I.stage === 'strike') {
        I.rifle = 'officer';
        flashResult(ui, 'hit', 'CLEAN');
        goStage('rifle');
      }
    }

    function dropRifle() {
      I.rifle = 'deck';
      if (I.drill) I.drillMiss = true;
      else gig('DROPPED RIFLE', 2);
      speak(I.drill ? 'YOU LET GO EARLY! WAIT FOR MY HAND!' : 'YOUR RIFLE IS ON MY DECK! TWO GIGS!', 1800, RED);
      flashResult(ui, 'miss', I.drill ? 'TOO EARLY' : 'GIG x2: RIFLE DROPPED');
      goStage('dropped');
    }

    function answer(i) {
      const q = I.qs[I.qIdx];
      I.pick = i;
      const ok = i === q.answer;
      if (!ok) gig(i < 0 ? 'NO ANSWER' : 'WRONG ANSWER');
      speak(ok ? 'CORRECT.' : `${i < 0 ? 'SOUND OFF' : 'WRONG'}! GIG!`, 1200, ok ? EYE : RED);
      flashResult(ui, ok ? 'hit' : 'miss', ok ? 'CORRECT' : 'GIG');
      renderAnswers();
      goStage('answered');
    }

    function renderAnswers() {
      const q = I?.qs[I.qIdx];
      if (!q || (I.stage !== 'question' && I.stage !== 'answered')) {
        if (answersEl.innerHTML) answersEl.innerHTML = '';
        return;
      }
      const html = q.shown.map((c, i) => {
        let cls = '';
        if (I.pick !== null && i === q.answer) cls = 'mg-exam-ans--hit';
        else if (I.pick === i) cls = 'mg-exam-ans--miss';
        return `<button type="button" class="btn btn-secondary mg-exam-ans ${cls}" data-i="${i}"><span class="mg-exam-key">${i + 1}</span><span>${escapeHtml(c)}</span></button>`;
      }).join('');
      if (answersEl.dataset.html === html) return;
      answersEl.dataset.html = html;
      answersEl.innerHTML = html;
      answersEl.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        if (I.stage === 'question' && I.pick === null) answer(Number(b.dataset.i));
      }));
    }

    function askNext() {
      I.pick = null;
      speak(I.qs[I.qIdx].serial ? 'SERIAL NUMBER!' : 'SOUND OFF!', 1400);
      goStage('question');
      renderAnswers();
    }

    function updateInspection(dt) {
      I.ms += dt;
      const st = I.stage;
      if (st === 'approach') {
        I.ox = Math.max(OFFICER_STOP, I.ox - dt * 0.04);
        if (I.ox <= OFFICER_STOP && I.ms > 400) {
          speak('INSPECTION ARMS!', 1200);
          goStage('armsCall');
        }
      } else if (st === 'armsCall') {
        if (I.ms >= ARMS_LATE_MS) {
          if (!I.drill) gig('SLOW TO INSPECTION ARMS');
          speak(I.drill ? 'HOLD SPACE! PORT ARMS!' : 'INSPECTION ARMS MEANS NOW! GIG!', 1400, RED);
          if (I.drill) I.ms = 0;
          else {
            I.rifle = 'officer';
            goStage('rifle');
          }
        }
      } else if (st === 'look') {
        if (I.ms >= I.lookMs) goStage('strike');
      } else if (st === 'strike') {
        if (I.ms >= STRIKE_MOVE_MS + releaseMs && I.holding) {
          I.holding = false;
          I.rifle = 'officer';
          if (I.drill) I.drillMiss = true;
          else gig('WOULD NOT LET GO');
          speak(I.drill ? 'LET GO WHEN MY HAND HITS IT!' : 'LET GO OF MY RIFLE! GIG!', 1500, RED);
          flashResult(ui, 'miss', I.drill ? 'TOO LATE' : 'GIG: LATE');
          goStage('rifle');
        }
      } else if (st === 'dropped') {
        if (I.ms >= 1800) {
          I.rifle = 'officer';
          goStage('rifle');
        }
      } else if (st === 'rifle') {
        if (I.ms >= 900) {
          if (I.drill && I.drillMiss) {
            I.drillMiss = false;
            I.rifle = 'order';
            I.lookMs = 900 + Math.random() * 800;
            speak('AGAIN. INSPECTION ARMS!', 1400);
            goStage('armsCall');
          } else if (I.drill) {
            I.rifle = 'order';
            goStage('done');
            I.endMs = 1500;
            speak('GOOD. THAT IS INSPECTION ARMS.', 1500);
          } else askNext();
        }
      } else if (st === 'question') {
        if (I.ms >= QUESTION_MS) answer(-1);
      } else if (st === 'answered') {
        if (I.ms >= 1300) {
          answersEl.innerHTML = '';
          answersEl.dataset.html = '';
          if (I.qIdx === 0) {
            I.rifle = 'order';
            I.callList = [...M.faults].map(id => PART[id].fault);
            I.callIdx = 0;
            goStage('uniform');
            I.ms = CALL_MS;
          } else {
            goStage('verdict');
            const n = gigs.length;
            speak(n === 0 ? 'OUTSTANDING, RECRUIT.' : n < FAIL_GIGS ? `${n} GIG${n > 1 ? 'S' : ''}. CARRY ON.` : `${n} GIGS. YOU FAILED MY INSPECTION.`, 2600, n < FAIL_GIGS ? EYE : RED);
          }
        }
      } else if (st === 'uniform') {
        if (I.ms >= CALL_MS) {
          if (I.callIdx < I.callList.length) {
            const reason = I.callList[I.callIdx++];
            gig(reason);
            speak(`${reason}. GIG!`, CALL_MS, RED);
            flashResult(ui, 'miss', `GIG: ${reason}`);
            I.ms = 0;
          } else if (I.callIdx === I.callList.length && !I.uniformDone) {
            I.uniformDone = true;
            if (!I.callList.length) speak('SHARP UNIFORM.', CALL_MS);
            I.ms = I.callList.length ? CALL_MS : 0;
          } else {
            I.qIdx = 1;
            askNext();
          }
        }
      } else if (st === 'verdict') {
        if (I.ms >= 2600) finish();
      } else if (st === 'done') {
        I.endMs -= dt;
        if (I.endMs <= 0) briefRun();
      }
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase === 'mirror' && M) {
        if (M.flash) {
          M.flash.ms -= dt;
          if (M.flash.ms <= 0) M.flash = null;
        }
        if (M.over) {
          M.endMs -= dt;
          if (M.endMs <= 0 && !M.ended) {
            M.ended = true;
            if (practice) briefArmsDrill();
            else startInspection(false);
          }
          return;
        }
        if (M.fixing) {
          M.fixing.ms += dt;
          if (M.fixing.ms >= fixMs) finishFix();
        }
        if (M.ms) {
          M.left -= dt;
          if (M.left <= 0) endMirror();
        } else {
          M.age += dt;
          if (M.age >= HINT_MS && !M.hinted && M.faults.size) {
            M.hinted = true;
            speak(`CHECK YOUR ${PART[[...M.faults][0]].name.toUpperCase()}.`, 2500);
          }
        }
      } else if (phase === 'inspect' && I) updateInspection(dt);
    }

    // ------------------------------------------------------------------ drawing

    function drawRecruit(faults, rifle) {
      const has = id => faults.has(id);
      // Cover: garrison cover, tilted when out of regulation
      for (let i = 0; i < 12; i++) {
        const dy = has('cover') ? Math.round((11 - i) / 11 * 2) : 0;
        px(g, CX - 6 + i, 3 + dy, GREEN, 1, 3);
        px(g, CX - 6 + i, 3 + dy, GREEN_D, 1, 1);
      }
      // Head and neck
      px(g, CX - 4, 6, me.skin, 9, 10);
      px(g, CX - 4, 6, me.skinShade, 9, 1);
      px(g, CX - 5, 9, me.skinShade, 1, 3);
      px(g, CX + 5, 9, me.skinShade, 1, 3);
      px(g, CX - 2, 10, BLACK, 1, 1);
      px(g, CX + 2, 10, BLACK, 1, 1);
      px(g, CX - 1, 13, me.skinShade, 3, 1);
      px(g, CX - 2, 16, me.skin, 5, 2);
      // Shirt, sleeves, arms at attention
      px(g, CX - 11, 18, KHAKI, 23, 23);
      px(g, CX - 14, 18, KHAKI, 3, 10);
      px(g, CX + 12, 18, KHAKI, 3, 10);
      px(g, CX - 14, 27, KHAKI_D, 3, 1);
      px(g, CX + 12, 27, KHAKI_D, 3, 1);
      px(g, CX - 14, 28, me.skin, 3, 15);
      px(g, CX + 12, 28, me.skin, 3, 15);
      px(g, CX - 14, 42, me.skinShade, 3, 2);
      px(g, CX + 12, 42, me.skinShade, 3, 2);
      // Open collar and collar emblems
      px(g, CX - 1, 18, me.skin, 3, 2);
      px(g, CX, 20, me.skin, 1, 1);
      for (let k = 0; k < 4; k++) {
        px(g, CX - 5 + k, 18 + k, KHAKI_D, 1, 1);
        px(g, CX + 5 - k, 18 + k, KHAKI_D, 1, 1);
      }
      px(g, CX - 8, 19, BLACK, 2, 2);
      if (has('collar')) {
        px(g, CX + 6, 19, BLACK, 1, 1);
        px(g, CX + 7, 20, BLACK, 1, 1);
        px(g, CX + 8, 21, BLACK, 1, 1);
      } else px(g, CX + 6, 19, BLACK, 2, 2);
      // Name tag (wearer's right) and ribbons (wearer's left)
      if (has('nametag')) {
        px(g, CX - 9, 23, BLACK, 3, 2);
        px(g, CX - 6, 22, BLACK, 3, 2);
      } else px(g, CX - 9, 22, BLACK, 6, 2);
      px(g, CX - 8, has('nametag') ? 23 : 22, '#e8e8e8', 1, 1);
      px(g, CX - 5, 22, '#e8e8e8', 1, 1);
      const ribbonY = [22, 22, 22];
      if (has('ribbons')) ribbonY[0] = 23;
      if (has('ribbons')) ribbonY[1] = 22;
      if (has('ribbons')) ribbonY[2] = 21;
      [['#c83030', '#e8c040'], ['#2e7a3a', '#e8e8e8'], ['#3050a0', '#c83030']].forEach(([a, b], i) => {
        px(g, CX + 3 + i * 2, ribbonY[i], a, 1, 2);
        px(g, CX + 4 + i * 2, ribbonY[i], b, 1, 2);
      });
      // Pockets with flaps and buttons
      for (const [x, side] of [[CX - 9, 'r'], [CX + 3, 'l']]) {
        px(g, x, 27, KHAKI_D, 1, 6);
        px(g, x + 6, 27, KHAKI_D, 1, 6);
        px(g, x, 32, KHAKI_D, 7, 1);
        const open = has('pockets') && side === 'l';
        if (open) {
          px(g, x, 24, KHAKI_D, 7, 1);
          px(g, x + 1, 25, KHAKI, 5, 1);
          px(g, x, 26, '#8a7650', 7, 1);
          px(g, x + 3, 28, KHAKI_D, 1, 1);
        } else {
          px(g, x, 25, KHAKI_D, 7, 1);
          px(g, x, 26, KHAKI_D, 1, 1);
          px(g, x + 6, 26, KHAKI_D, 1, 1);
          px(g, x + 3, 26, '#7a6a48', 1, 1);
        }
      }
      // Irish pennant: loose thread off the sleeve hem
      if (has('sleeve')) {
        px(g, CX - 13, 28, '#f2e6c0', 1, 1);
        px(g, CX - 12, 29, '#f2e6c0', 1, 1);
        px(g, CX - 13, 30, '#f2e6c0', 1, 1);
        px(g, CX - 13, 31, '#f2e6c0', 1, 1);
      }
      // Gig line: shirt placket over the buckle edge and fly
      const plX = has('gigline') ? CX + 2 : CX;
      px(g, plX, 21, KHAKI_D, 1, 18);
      for (let y = 23; y < 39; y += 5) px(g, plX - 1, y, '#7a6a48', 1, 1);
      // Belt, buckle, tip
      px(g, CX - 11, 39, BELT, 23, 3);
      const tipLen = has('belt') ? 8 : 3;
      px(g, CX + 2, 39, '#8a744a', tipLen, 3);
      px(g, CX + 2 + tipLen, 39, BRASS, 1, 3);
      px(g, CX - 2, 38, has('buckle') ? BRASS_DULL : BRASS, 4, 5);
      if (!has('buckle')) px(g, CX - 1, 39, '#fff4b0', 1, 1);
      // Trousers, crease, fly
      px(g, CX - 10, 42, GREEN, 21, 31);
      px(g, CX, 52, GREEN_D, 1, 21);
      px(g, CX, 43, GREEN_D, 1, 7);
      if (has('trousers')) {
        px(g, CX - 7, 50, GREEN_D, 2, 1);
        px(g, CX + 4, 58, GREEN_D, 2, 1);
        px(g, CX - 4, 63, GREEN_D, 2, 1);
        px(g, CX + 6, 66, GREEN_D, 2, 1);
      } else {
        px(g, CX - 5, 44, CREASE, 1, 28);
        px(g, CX + 5, 44, CREASE, 1, 28);
      }
      // Shoes
      px(g, CX - 11, 73, BLACK, 10, 4);
      px(g, CX + 2, 73, BLACK, 10, 4);
      if (has('shoes')) {
        px(g, CX - 9, 74, '#5a5a60', 2, 1);
        px(g, CX + 6, 75, '#5a5a60', 3, 1);
        px(g, CX - 5, 75, '#4a4a50', 2, 1);
      } else {
        px(g, CX - 8, 74, '#f0f0f0', 2, 1);
        px(g, CX + 5, 74, '#f0f0f0', 2, 1);
      }
      drawRifle(rifle);
    }

    function drawRifle(rifle) {
      const R = '#2a2a2e';
      if (rifle === 'order') {
        px(g, CX - 17, 32, R, 2, 45);
        px(g, CX - 18, 50, R, 1, 6);
        px(g, CX - 18, 70, R, 4, 7);
      } else if (rifle === 'port') {
        for (let k = 0; k <= 34; k++) px(g, CX + 12 - Math.round(k * 0.62), 50 - k, R, 2, 2);
        px(g, CX + 1, 33, R, 3, 5);
      } else if (rifle === 'deck') {
        px(g, CX + 14, 76, R, 30, 2);
        px(g, CX + 40, 75, R, 5, 3);
      }
    }

    function drawOfficer(ox, armOut) {
      const x = Math.round(ox);
      const step = I && I.stage === 'approach' && I.ox > OFFICER_STOP ? Math.floor(t / 180) % 2 : 0;
      const skin = '#c08a60';
      px(g, x - 3, 1, '#3e4a30', 9, 3);
      px(g, x - 3, 1, '#4e5c3c', 9, 1);
      px(g, x + 1, 2, BRASS, 1, 1);
      px(g, x - 4, 4, BLACK, 7, 1);
      px(g, x - 2, 5, skin, 6, 8);
      px(g, x - 3, 8, skin, 1, 2);
      px(g, x - 1, 13, skin, 4, 3);
      px(g, x - 4, 16, KHAKI, 11, 25);
      px(g, x - 3, 17, '#d8d8e0', 2, 2);
      px(g, x + 4, 17, '#d8d8e0', 2, 2);
      px(g, x - 4, 39, BELT, 11, 2);
      px(g, x - 3, 41, GREEN, 9, 32);
      if (step) {
        px(g, x - 5, 60, GREEN, 4, 13);
        px(g, x - 7, 73, BLACK, 6, 4);
        px(g, x + 2, 73, BLACK, 6, 4);
      } else px(g, x - 5, 73, BLACK, 11, 4);
      if (armOut) {
        const reach = armOut;
        px(g, x - 4 - reach, 29, KHAKI, reach, 3);
        px(g, x - 6 - reach, 29, skin, 2, 3);
      } else {
        px(g, x, 20, KHAKI_D, 3, 10);
        px(g, x, 30, skin, 3, 12);
      }
      if (I?.rifle === 'officer') {
        px(g, x - 8, 14, '#2a2a2e', 2, 34);
        px(g, x - 9, 30, '#2a2a2e', 1, 6);
        px(g, x - 7, 26, skin, 4, 3);
      }
    }

    function outline(r, color) {
      const [x, y, w, h] = r;
      px(g, x - 1, y - 1, color, w + 2, 1);
      px(g, x - 1, y + h, color, w + 2, 1);
      px(g, x - 1, y - 1, color, 1, h + 2);
      px(g, x + w, y - 1, color, 1, h + 2);
    }

    function render() {
      if (phase === 'mirror' || (phase === 'brief' && M && !I)) renderMirror();
      else if (I) renderInspection();
      else {
        px(g, 0, 0, '#3a3e4a', W, H);
        drawRecruit(new Set(), 'order');
      }
    }

    function renderMirror() {
      px(g, 0, 0, '#3a3e4a', W, H);
      px(g, 22, 0, '#8a7050', 56, H);
      px(g, 24, 0, '#a8b8c8', 52, H);
      px(g, 24, 0, '#b8c8d8', 6, H);
      drawRecruit(M.faults, 'none');
      if (!M.over) {
        const p = PARTS[sel];
        if (M.fixing) {
          outline(p.rect, GO);
          px(g, p.rect[0], p.rect[1] + p.rect[3] + 1, EYE, p.rect[2], 2);
          px(g, p.rect[0], p.rect[1] + p.rect[3] + 1, GO, Math.round(p.rect[2] * clamp(M.fixing.ms / fixMs, 0, 1)), 2);
        } else outline(p.rect, Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0');
      }
      if (M.hinted && M.faults.size && !M.over && Math.floor(t / 300) % 2) outline(PART[[...M.faults][0]].rect, RED);
      if (M.flash) outline(PART[M.flash.id].rect, M.flash.ok ? GO : RED);
      drawKeyBox(g, 98, 3, 'W S', 'PICK', ACCENT);
      drawKeyBox(g, 132, 3, 'SPACE', 'FIX', M.fixing ? '#8a8a9a' : GO);
      if (M.ms) {
        const k = clamp(M.left / M.ms, 0, 1);
        px(g, 82, 22, EYE, 76, 3);
        px(g, 83, 23, k < 0.25 ? RED : ACCENT, Math.round(74 * k), 1);
      }
      const label = PARTS[sel].name;
      const lw = textWidth(label) + 4;
      px(g, W - lw - 1, 70, EYE, lw, 9);
      drawPixelText(g, label, W - lw + 1, 72, ACCENT);
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        drawBubble(g, say.text, { x: W - bw - 1, y: 30, tailX: W - bw + 4 });
      }
    }

    function renderInspection() {
      px(g, 0, 0, '#5a6470', W, 60);
      px(g, 0, 60, '#7a6a52', W, 20);
      for (let x = 0; x < W; x += 16) px(g, x, 60, '#6a5a44', 1, 20);
      // Recruits on either side in the rank
      for (const rx of [8, 142]) {
        px(g, rx - 4, 18, KHAKI, 10, 23);
        px(g, rx - 2, 6, '#a07a5a', 6, 10);
        px(g, rx - 3, 3, GREEN, 8, 3);
        px(g, rx - 3, 41, GREEN, 8, 32);
        px(g, rx - 4, 73, BLACK, 10, 4);
      }
      drawRecruit(M.faults, I.rifle === 'officer' ? 'none' : I.rifle);
      let arm = 0;
      if (I.stage === 'strike') arm = Math.round(clamp(I.ms / STRIKE_MOVE_MS, 0, 1) * (I.ox - CX - 4));
      drawOfficer(I.ox, arm);
      if (I.stage === 'strike' && I.ms >= STRIKE_MOVE_MS && I.ms < STRIKE_MOVE_MS + 120) {
        px(g, CX + 2, 26, '#ffffff', 4, 1);
        px(g, CX + 3, 24, '#ffffff', 1, 5);
      }
      // Key boxes for what is allowed now
      const st = I.stage;
      if (st === 'armsCall') drawKeyBox(g, 120, 50, 'SPACE', 'HOLD', Math.floor(t / 200) % 2 ? GO : ACCENT);
      else if (st === 'look' || st === 'strike') drawKeyBox(g, 120, 50, 'SPACE', I.ms >= STRIKE_MOVE_MS && st === 'strike' ? 'LET GO' : 'HOLD', st === 'strike' && I.ms >= STRIKE_MOVE_MS ? GO : ACCENT);
      else if (st === 'question' || st === 'answered') {
        const q = I.qs[I.qIdx];
        for (let i = 0; i < 3; i++) {
          let fill = ACCENT;
          if (I.pick !== null) fill = i === q.answer ? GO : i === I.pick ? RED : '#8a8a9a';
          drawKeyBox(g, 104 + i * 14, 62, String(i + 1), '', fill);
        }
        const k = st === 'question' ? clamp(1 - I.ms / QUESTION_MS, 0, 1) : 0;
        px(g, 96, 73, EYE, 44, 3);
        px(g, 97, 74, k < 0.3 ? RED : ACCENT, Math.round(42 * k), 1);
      } else drawKeyBox(g, 120, 62, 'STAND', 'FAST', '#8a8a9a');
      if (gigs.length && !I.drill) {
        const gt = `GIGS ${gigs.length}`;
        px(g, 1, 1, EYE, textWidth(gt) + 4, 9);
        drawPixelText(g, gt, 3, 3, gigs.length >= FAIL_GIGS ? RED : ACCENT);
      }
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(Math.round(I.ox) + 2, CX + 14, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 1, tailX: clamp(Math.round(I.ox), bx + 2, bx + bw - 3) });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || phase === 'brief') return;
      if (phase === 'mirror' && M) {
        const head = practice ? 'Practice: square away' : 'Square away before the officer arrives';
        let hint = M.fixing ? 'Fixing...' : `Looking at: <strong>${PARTS[sel].name.toLowerCase()}</strong>. Is it right? <strong>Space</strong> to fix, <strong>W</strong> / <strong>S</strong> to look elsewhere.`;
        if (M.over) hint = practice ? 'Squared away.' : 'The officer is here.';
        setStatus(`${head}<span class="mg-step-hint">${hint} Rifle serial: <strong>${serial}</strong></span>`);
        if (ui.progress) {
          ui.progress.textContent = practice
            ? `Instruction period · ${M.faults.size} left to find`
            : `${Math.max(0, M.left / 1000).toFixed(0)} s until the officer arrives · ${M.wrongFixes} wasted fixes`;
        }
        setMeter(ui, M.ms ? M.left / M.ms : 1);
        return;
      }
      if (phase === 'inspect' && I) {
        const st = I.stage;
        let hint = 'Eyes front. Stand fast. Do not touch anything.';
        if (st === 'armsCall') hint = '<strong>Hold Space</strong>: port arms.';
        else if (st === 'look') hint = 'Keep holding <strong>Space</strong>. Wait for his hand.';
        else if (st === 'strike') hint = I.ms >= STRIKE_MOVE_MS ? '<strong>Let go of Space!</strong>' : 'Keep holding...';
        else if (st === 'question' || st === 'answered') hint = `<strong>${escapeHtml(I.qs[I.qIdx].q)}</strong> Answer with <strong>1</strong>, <strong>2</strong> or <strong>3</strong>.`;
        const head = I.drill ? 'Practice: inspection arms' : 'Battalion Commander\'s inspection';
        setStatus(`${head}<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = I.drill ? 'Instruction period · not scored' : `${gigs.length} gig${gigs.length === 1 ? '' : 's'} · ${FAIL_GIGS} gigs and you fail`;
        setMeter(ui, I.drill ? 1 : clamp(1 - gigs.length / FAIL_GIGS, 0, 1));
      }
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
      if (phase === 'mirror' && M && !M.over) {
        if (e.code === 'KeyW' && !M.fixing) sel = (sel + PARTS.length - 1) % PARTS.length;
        else if (e.code === 'KeyS' && !M.fixing) sel = (sel + 1) % PARTS.length;
        else if (e.code === 'Space') fix();
        return;
      }
      if (phase === 'inspect' && I && I.stage !== 'done' && I.stage !== 'verdict') inspectDown(e.code);
    };
    const onUp = (e) => {
      if (!KEYS.includes(e.code) || done) return;
      if (phase === 'inspect' && I) inspectUp(e.code);
    };
    const onClick = (e) => {
      if (phase !== 'mirror' || !M || M.over || M.fixing || done) return;
      const p = canvasPoint(stage.canvas, e);
      const hits = PARTS.map((part, i) => ({ part, i })).filter(({ part }) => {
        const [x, y, w, h] = part.rect;
        return p.x >= x - 1 && p.x <= x + w && p.y >= y - 1 && p.y <= y + h;
      });
      if (!hits.length) return;
      hits.sort((a, b) => a.part.rect[2] * a.part.rect[3] - b.part.rect[2] * b.part.rect[3]);
      sel = hits[0].i;
      fix();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    stage.canvas.addEventListener('click', onClick);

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
      const n = gigs.length;
      const passed = n < FAIL_GIGS;
      const score = n === 0 ? 1 : passed ? 1 - n * 0.2 : Math.max(0, 0.4 - (n - FAIL_GIGS) * 0.1);
      const counts = {};
      gigs.forEach(r => { counts[r] = (counts[r] ?? 0) + 1; });
      const list = Object.entries(counts).map(([r, c]) => (c > 1 ? `${r.toLowerCase()} x${c}` : r.toLowerCase())).join(', ');
      setStatus(`${passed ? (n ? 'Passed inspection' : 'Outstanding: no gigs') : '<span style="color:#ff6b6b">FAILED INSPECTION</span>'} · ${n} gig${n === 1 ? '' : 's'}`
        + `<span class="mg-step-hint">${list || 'Nothing to gig.'} · ${M.fixed} fixed in the mirror · ${M.wrongFixes} wasted fixes</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        stage.canvas.removeEventListener('click', onClick);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership', 'intelligence'], {
          gigs: n, passed, reasons: gigs.slice(), fixed: M.fixed, wrongFixes: M.wrongFixes,
          found: M.fixed, total: RECORD_FAULTS, score
        }));
      }, 2600);
    }
  });
}

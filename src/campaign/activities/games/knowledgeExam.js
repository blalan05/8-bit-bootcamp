/**
 * Knowledge Exam: written test in the Lecture Hall with a D.I. proctor pacing the front.
 * Section 1: all 11 General Orders, each with its key phrase blanked out; the wrong choices are near misses,
 * so only the exact wording passes. Section 2: recruit knowledge (rank insignia drawn on the board, history,
 * leadership traits, rifle facts). Keys 1-4 answer; every question is timed (Intelligence adds time) and a
 * timeout counts as wrong. A wrong answer shows the correct one. Pass mark is 80 percent: below that the
 * exam is UNSAT. General Orders count 1.5x a knowledge question.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp } from '../lib/pixelArt.js';
import { drawPixelText, textWidth, drawBubble } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const ANSWER_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const NUMPAD = { Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
const KEYS = [...ANSWER_KEYS, 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';

const BX = 60;
const BW = 92;
const BCX = BX + BW / 2;
const DI_MIN = 12;
const DI_MAX = 44;

const QUESTION_MS = 15000;
const HIT_HOLD_MS = 900;
const MISS_HOLD_MS = 6000;
const PASS_MARK = 0.8;
const ORDER_WEIGHT = 1.5;
const KNOWLEDGE_COUNT = 8;
const RANK_COUNT = 2;

/** text: the order with ___ where the blank goes; answer first, then near misses */
const GENERAL_ORDERS = [
  { text: 'To take charge of this post and all government property ___.', choices: ['in view', 'in sight', 'on my post', 'within my area'] },
  { text: 'To walk my post in a military manner, ___, and observing everything that takes place within sight or hearing.', choices: ['keeping always on the alert', 'always keeping on the alert', 'keeping alert at all times', 'staying always on the alert'] },
  { text: 'To report all violations of orders ___.', choices: ['I am instructed to enforce', 'I am ordered to enforce', 'I am required to enforce', 'I am instructed to obey'] },
  { text: 'To repeat all calls from any post ___ than my own.', choices: ['more distant from the guardhouse', 'nearer to the guardhouse', 'farther from the guard shack', 'more distant from the command post'] },
  { text: 'To quit my post only when ___.', choices: ['properly relieved', 'officially relieved', 'properly dismissed', 'relieved by the Sergeant of the Guard'] },
  { text: 'To receive, obey, and pass on to the sentry who relieves me all orders from the Commanding Officer, Officer of the Day, ___ only.', choices: ['Officers, and Noncommissioned Officers of the guard', 'Officers, and Staff Noncommissioned Officers of the guard', 'and all Officers of the guard', 'Officers, and the Corporal of the Guard'] },
  { text: 'To talk to no one ___.', choices: ['except in the line of duty', 'except on official business', 'unless spoken to by an officer', 'except in the course of duty'] },
  { text: 'To give the alarm in case of ___.', choices: ['fire or disorder', 'fire or attack', 'fire or emergency', 'disorder or alarm'] },
  { text: 'To call the Corporal of the Guard in any case ___.', choices: ['not covered by instructions', 'not covered by orders', 'not covered by my general orders', 'not covered by regulations'] },
  { text: 'To salute all officers and all colors and standards ___.', choices: ['not cased', 'when uncased', 'not furled', 'on display'] },
  { text: 'To be especially watchful at night, and during the time for challenging, to challenge all persons on or about my post, and to allow ___.', choices: ['no one to pass without proper authority', 'no one to pass without proper identification', 'no one to enter without proper authority', 'no one to pass without the countersign'] }
];

/** Rank insignia: chevrons, rockers under the crossed rifles, rifles from Lance Corporal up */
const RANKS = [
  { name: 'Private First Class', chev: 1, rock: 0, rifles: false },
  { name: 'Lance Corporal', chev: 1, rock: 0, rifles: true },
  { name: 'Corporal', chev: 2, rock: 0, rifles: true },
  { name: 'Sergeant', chev: 3, rock: 0, rifles: true },
  { name: 'Staff Sergeant', chev: 3, rock: 1, rifles: true },
  { name: 'Gunnery Sergeant', chev: 3, rock: 2, rifles: true }
];

const KNOWLEDGE = [
  { q: 'The Marine Corps birthday is:', choices: ['10 November 1775', '10 November 1776', '13 October 1775', '4 July 1776'], board: 'HISTORY' },
  { q: 'The Marine Corps was born at:', choices: ['Tun Tavern, Philadelphia', 'Independence Hall, Philadelphia', 'Faneuil Hall, Boston', 'Fraunces Tavern, New York'], board: 'HISTORY' },
  { q: 'Who is considered the first Commandant of the Marine Corps?', choices: ['Samuel Nicholas', 'Archibald Henderson', 'John A. Lejeune', 'Lewis B. Puller'], board: 'HISTORY' },
  { q: 'In the Eagle, Globe and Anchor, the globe stands for:', choices: ['worldwide service', 'the United States', 'the Navy', 'amphibious landings'], board: 'EMBLEM' },
  { q: 'Which of these is NOT one of the 14 leadership traits?', choices: ['Confidence', 'Tact', 'Bearing', 'Endurance'], board: 'LEADERSHIP' },
  { q: 'Which of these IS one of the 14 leadership traits?', choices: ['Unselfishness', 'Ambition', 'Charisma', 'Obedience'], board: 'LEADERSHIP' },
  { q: 'Maximum effective range of the M16A4 at a point target:', choices: ['550 meters', '500 meters', '600 meters', '800 meters'], board: 'M16A4' },
  { q: 'Maximum range of the M16A4 round:', choices: ['3,600 meters', '2,600 meters', '1,800 meters', '800 meters'], board: 'M16A4' },
  { q: 'Caliber of the M16A4:', choices: ['5.56 mm', '7.62 mm', '.45 caliber', '9 mm'], board: 'M16A4' },
  { q: 'Cyclic rate of fire of the M16A4:', choices: ['700 to 970 rounds per minute', '45 rounds per minute', '90 rounds per minute', '300 rounds per minute'], board: 'M16A4' }
];

const PRACTICE = [
  { q: 'The Marine Corps Core Values are:', choices: ['Honor, Courage, Commitment', 'Honor, Courage, Integrity', 'Duty, Honor, Country', 'Loyalty, Duty, Respect'], board: 'CORE VALUES', section: 'Practice' },
  { q: 'Semper Fidelis means:', choices: ['Always Faithful', 'Always Ready', 'Always Forward', 'Faithful Unto Death'], board: 'MOTTO', section: 'Practice' }
];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Fix the answer position: choices shuffled, correct index recorded */
function prepare(item) {
  const order = shuffle(item.choices.map((c, i) => ({ c, ok: i === 0 })));
  return { ...item, shown: order.map(o => o.c), answer: order.findIndex(o => o.ok) };
}

function rankQuestion(rank) {
  const i = RANKS.indexOf(rank);
  const near = RANKS.filter(r => r !== rank).sort((a, b) => Math.abs(RANKS.indexOf(a) - i) - Math.abs(RANKS.indexOf(b) - i));
  return { q: 'Name the rank on the board:', choices: [rank.name, ...near.slice(0, 3).map(r => r.name)], board: 'RANK', rank };
}

function buildExam() {
  const orders = GENERAL_ORDERS.map((o, i) => ({ ...o, order: i + 1, section: 'Section 1: General Orders', weight: ORDER_WEIGHT }));
  const ranks = shuffle(RANKS).slice(0, RANK_COUNT).map(rankQuestion);
  const facts = shuffle(KNOWLEDGE).slice(0, KNOWLEDGE_COUNT - RANK_COUNT);
  const knowledge = shuffle([...ranks, ...facts]).map(k => ({ ...k, section: 'Section 2: Recruit Knowledge', weight: 1 }));
  return [...orders, ...knowledge].map(prepare);
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runKnowledgeExam(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Knowledge Exam',
      hint: '<strong>1</strong> to <strong>4</strong> answer (or click) · every question is timed · pass mark 80 percent'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(['Space']); // answers are tappable buttons
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-exam-answers"></div><div class="mg-reply-row"></div>');
    const answersEl = ui.main.querySelector('.mg-exam-answers');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const questionMs = QUESTION_MS * (1 + 0.4 * intT);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let R = null;
    const di = { x: 30, dir: 1, stopMs: 0, say: '', sayMs: 0 };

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
      showBrief('Knowledge Exam: Lecture Hall', [
        'Read the question, then press <strong>1</strong>, <strong>2</strong>, <strong>3</strong> or <strong>4</strong> (or click an answer). The right answer turns green; a wrong one turns red and the correct answer is shown.',
        'Every question has a clock on the board. If it runs out, the answer counts as wrong.',
        'Practice: two questions, untimed and not scored.'
      ], () => startRun('practice', PRACTICE.map(prepare)));
    }

    function briefRun() {
      showBrief('Knowledge Exam: for the record', [
        '<strong>Section 1:</strong> all 11 General Orders. Each has a phrase missing; pick the exact words. The wrong choices are close, so every word matters.',
        `<strong>Section 2:</strong> ${KNOWLEDGE_COUNT} recruit knowledge questions: rank insignia, history, leadership, your rifle.`,
        `${Math.round(questionMs / 1000)} seconds per question. General Orders count one and a half times. <strong>Pass mark 80 percent</strong>: below it, you fail the exam.`
      ], () => startRun('run', buildExam()));
    }

    function startRun(kind, questions) {
      phase = kind;
      R = { questions, idx: 0, ms: 0, pick: null, holdMs: 0, earned: 0, max: 0, correct: 0, ordersCorrect: 0, timeouts: 0, over: false, endMs: 0 };
      questions.forEach(q => { R.max += q.weight ?? 1; });
      speakDi(kind === 'practice' ? 'BEGIN.' : 'PENCILS DOWN. BEGIN.', 1400);
      renderQuestion();
    }

    const cur = () => R?.questions[R.idx];

    function speakDi(text, ms) {
      di.say = text;
      di.sayMs = ms;
    }

    // ------------------------------------------------------------------ question HTML

    function questionText(q, blankClass) {
      if (!q.text) return escapeHtml(q.q);
      const [pre, post] = q.text.split('___');
      const fill = R.pick === null ? '&nbsp;'.repeat(12) : escapeHtml(q.shown[q.answer]);
      return `General Order ${q.order}: ${escapeHtml(pre)}<span class="mg-exam-blank ${blankClass}">${fill}</span>${escapeHtml(post)}`;
    }

    function renderQuestion() {
      const q = cur();
      if (!q) return;
      const blankClass = R.pick !== null ? 'mg-exam-blank--hit' : '';
      const head = `${q.section ?? ''} · question ${R.idx + 1} of ${R.questions.length}`;
      let note = '';
      if (R.pick !== null && R.pick !== q.answer) {
        note = `<br><span style="color:${RED}">D.I.: ${R.pick < 0 ? 'TOO SLOW! ' : 'WRONG! '}The answer is "${escapeHtml(q.shown[q.answer])}". Press Space to go on.</span>`;
      }
      setStatus(`<span class="mg-step-hint">${head}</span>${questionText(q, blankClass)}<span class="mg-step-hint">${note}</span>`);
      answersEl.innerHTML = q.shown.map((c, i) => {
        let cls = '';
        if (R.pick !== null) {
          if (i === q.answer) cls = 'mg-exam-ans--hit';
          else if (i === R.pick) cls = 'mg-exam-ans--miss';
        }
        return `<button type="button" class="btn btn-secondary mg-exam-ans ${cls}" data-i="${i}"><span class="mg-exam-key">${i + 1}</span><span>${escapeHtml(c)}</span></button>`;
      }).join('');
      answersEl.querySelectorAll('button').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.i))));
    }

    // ------------------------------------------------------------------ rules

    function answer(i) {
      if (!R || R.over || R.pick !== null || (phase !== 'practice' && phase !== 'run')) return;
      const q = cur();
      R.pick = i;
      const ok = i === q.answer;
      if (ok) {
        R.correct++;
        if (q.text) R.ordersCorrect++;
        R.earned += q.weight ?? 1;
        R.holdMs = HIT_HOLD_MS;
        speakDi(Math.random() < 0.5 ? 'CORRECT.' : 'GOOD.', 800);
        flashResult(ui, 'hit', 'CORRECT');
      } else {
        if (i < 0) R.timeouts++;
        R.holdMs = MISS_HOLD_MS;
        di.stopMs = 2400;
        speakDi(i < 0 ? 'PENCILS UP! TOO SLOW!' : 'WRONG, RECRUIT!', 2200);
        flashResult(ui, 'miss', i < 0 ? 'TIME' : 'WRONG');
      }
      renderQuestion();
    }

    function nextQuestion() {
      R.idx++;
      R.ms = 0;
      R.pick = null;
      if (R.idx >= R.questions.length) {
        R.over = true;
        R.endMs = 1200;
        answersEl.innerHTML = '';
        speakDi('PENCILS UP!', 1400);
        return;
      }
      const prev = R.questions[R.idx - 1];
      if (cur().section !== prev.section) speakDi('SECTION TWO. BEGIN.', 1400);
      renderQuestion();
    }

    function update(dt) {
      t += dt;
      di.sayMs -= dt;
      if (di.stopMs > 0) di.stopMs -= dt;
      else {
        di.x += di.dir * dt * 0.012;
        if (di.x > DI_MAX) di.dir = -1;
        if (di.x < DI_MIN) di.dir = 1;
      }
      if (!R || (phase !== 'practice' && phase !== 'run')) return;
      if (R.over) {
        R.endMs -= dt;
        if (R.endMs <= 0 && !R.ended) {
          R.ended = true;
          if (phase === 'practice') briefRun();
          else finish();
        }
        return;
      }
      if (R.pick !== null) {
        R.holdMs -= dt;
        if (R.holdMs <= 0) nextQuestion();
        return;
      }
      if (phase === 'run') {
        R.ms += dt;
        if (R.ms >= questionMs) answer(-1);
      }
    }

    // ------------------------------------------------------------------ render

    function drawChevrons(rank, cx, top) {
      const GOLD = '#e0b84a';
      const BACK = '#a02020';
      const bottom = top + (rank.chev - 1) * 3 + 8 + (rank.rifles ? 5 : 0) + rank.rock * 3;
      px(g, cx - 14, top - 1, BACK, 29, bottom - top + 2);
      for (let c = 0; c < rank.chev; c++) {
        for (let dx = -12; dx <= 12; dx++) {
          const y = top + c * 3 + Math.round(Math.abs(dx) * 0.5);
          px(g, cx + dx, y, GOLD, 1, 2);
        }
      }
      let y0 = top + (rank.chev - 1) * 3 + 8;
      if (rank.rifles) {
        for (let k = 0; k < 7; k++) {
          const ry = y0 + Math.round(k * 0.6);
          px(g, cx - 3 + k, ry, '#f0e0a0', 1, 1);
          px(g, cx + 3 - k, ry, '#f0e0a0', 1, 1);
        }
        y0 += 5;
      }
      for (let r = 0; r < rank.rock; r++) {
        for (let dx = -12; dx <= 12; dx++) {
          const y = y0 + r * 3 + Math.round((1 - (dx / 12) ** 2) * 3) - 3;
          px(g, cx + dx, y, GOLD, 1, 2);
        }
      }
    }

    function drawDi(x) {
      const bx = Math.round(x);
      px(g, bx - 5, 18, '#8a6a3a', 11, 1);
      px(g, bx - 2, 15, '#a07a44', 5, 3);
      px(g, bx - 1, 14, '#a07a44', 3, 1);
      px(g, bx - 2, 19, '#c89870', 5, 4);
      px(g, bx - 4, 23, '#c8b48a', 9, 9);
      px(g, bx - 4, 30, '#2a2a20', 9, 1);
      px(g, bx - 3, 31, '#3a4a2a', 7, 9);
      px(g, bx - 3, 40, EYE, 3, 2);
      px(g, bx + 1, 40, EYE, 3, 2);
    }

    function render() {
      px(g, 0, 0, '#46505a', W, H);
      px(g, 0, 42, '#5a4a3a', W, H - 42);
      // Board with the clock bar under it
      px(g, BX - 2, 2, '#6a4a2a', BW + 4, 32);
      px(g, BX, 4, '#24382c', BW, 28);
      const q = (phase === 'practice' || phase === 'run') && R && !R.over ? cur() : null;
      if (q) {
        if (q.rank) drawChevrons(q.rank, BCX, 6);
        else {
          const label = q.text ? `GENERAL ORDER ${q.order}` : q.board;
          drawPixelText(g, label, BCX - Math.round(textWidth(label) / 2), 22, '#e8e8e0');
          if (q.text) drawPixelText(g, 'EVERY WORD', BCX - Math.round(textWidth('EVERY WORD') / 2), 14, '#a8b8a8');
        }
        const frac = phase === 'run' ? clamp(1 - R.ms / questionMs, 0, 1) : 1;
        px(g, BX, 35, EYE, BW, 3);
        px(g, BX + 1, 36, frac < 0.3 && Math.floor(t / 200) % 2 ? RED : (frac < 0.3 ? '#c84040' : ACCENT), Math.round((BW - 2) * frac), 1);
      } else {
        drawPixelText(g, 'LECTURE HALL', BCX - Math.round(textWidth('LECTURE HALL') / 2), 15, '#e8e8e0');
      }
      drawDi(di.x);
      if (di.sayMs > 0 && di.say) {
        const bw = textWidth(di.say) + 6;
        const bx = clamp(Math.round(di.x) - 12, 1, W - bw - 1);
        drawBubble(g, di.say, { x: bx, y: 3, tailX: Math.round(di.x) });
      }
      // Desks and recruits from behind; you are center
      for (const dx of [20, 80, 140]) {
        px(g, dx - 12, 56, '#7a5a3a', 24, 3);
        px(g, dx - 5, 46, dx === 80 ? '#5a6a3a' : '#4a5a32', 10, 10);
        px(g, dx - 3, 42, '#c89870', 6, 5);
        px(g, dx - 3, 42, '#8a6a50', 6, 1);
      }
      // Answer keys
      for (let i = 0; i < 4; i++) {
        let fill = ACCENT;
        if (q && R.pick !== null) {
          if (i === q.answer) fill = GO;
          else if (i === R.pick) fill = RED;
          else fill = '#8a8a9a';
        }
        drawKeyBox(g, 50 + i * 20, 66, String(i + 1), '', fill);
      }
      if (q && R.pick !== null && R.pick !== q.answer) drawKeyBox(g, 140, 64, 'SPACE', 'NEXT', GO);
    }

    // ------------------------------------------------------------------ loop

    function updateHud() {
      if (done || phase === 'brief' || !R) return;
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${R.correct} right · ${R.idx + (R.pick !== null ? 1 : 0) - R.correct} wrong · pass mark 80 percent`;
      }
      setMeter(ui, R.idx / R.questions.length);
    }

    const onDown = (e) => {
      const code = e.code in NUMPAD ? ANSWER_KEYS[NUMPAD[e.code]] : e.code;
      if (!KEYS.includes(code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (code === 'Space') readyUp();
        return;
      }
      if (!R || R.over) return;
      if (code === 'Space') {
        if (R.pick !== null && R.pick !== cur()?.answer) R.holdMs = 0;
        return;
      }
      answer(ANSWER_KEYS.indexOf(code));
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
      const pct = R.max ? R.earned / R.max : 0;
      const passed = pct >= PASS_MARK;
      const score = passed ? 0.5 + (pct - PASS_MARK) / (1 - PASS_MARK) * 0.5 : pct * 0.55;
      // A failed exam rounds down so it never displays the pass mark
      const shownPct = passed ? Math.round(pct * 100) : Math.min(Math.floor(pct * 100 + 1e-9), Math.round(PASS_MARK * 100) - 1);
      if (ui.progress) ui.progress.textContent = `${R.correct} right · ${R.questions.length - R.correct} wrong · ${passed ? 'PASSED' : 'FAILED'}`;
      setMeter(ui, 1);
      setStatus(`${passed ? 'PASSED' : '<span style="color:#ff6b6b">FAILED</span>'} · ${shownPct} percent (pass 80) · ${R.correct} of ${R.questions.length} correct${R.timeouts ? ` · ${R.timeouts} out of time` : ''}`);
      speakDi(passed ? 'YOU PASSED. BARELY HUMAN.' : 'FAILED! YOU WILL STUDY!', 1800);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence'], {
          percent: shownPct, passed, correct: R.correct, total: R.questions.length,
          timeouts: R.timeouts, orders: R.ordersCorrect, score
        }));
      }, 2200);
    }
  });
}

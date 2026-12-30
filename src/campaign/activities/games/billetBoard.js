/**
 * Battalion Commander's Inspection. Company office. You stand at attention while the battalion
 * commander asks and the sergeant major watches. Wait until he finishes, then sound off with 1-4.
 * The hatch opens behind you. Looking back is a gig. The lesson is one question and one hatch,
 * and a miss starts it again. The test is six questions. Three gigs fails.
 * Intelligence sets the answer window. Leadership shortens the time the hatch stays open.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const ACCENT = '#ffd94a';
const RED = '#ff6b6b';
const KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyS', 'Space'];
const NUMPAD = { Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
const GIGS_FAIL = 3;
const SPEAK_MS = 1700;
const HOLD_MS = 900;

const LESSON = {
  q: 'What is the Marine Corps motto?',
  choices: ['Semper Fidelis', 'Semper Paratus', 'Semper Fortis', 'Always Ready']
};

const BANK = [
  { q: 'What are the three core values?', choices: ['Honor, Courage, Commitment', 'Honor, Courage, Integrity', 'Duty, Honor, Country', 'Loyalty, Courage, Commitment'] },
  { q: 'What does JJ DID TIE BUCKLE stand for?', choices: ['The 14 leadership traits', 'The 11 general orders', 'The three core values', 'The chain of command'] },
  { q: 'The first general order: government property...', choices: ['in view', 'in sight', 'on my post', 'within my area'] },
  { q: 'You quit your post only when...', choices: ['properly relieved', 'officially relieved', 'properly dismissed', 'relieved by the Sergeant of the Guard'] },
  { q: 'A rifle in the squad bay is in...', choices: ['Condition 4', 'Condition 1', 'Condition 3', 'Condition 2'] },
  { q: 'What is the purpose of the Crucible?', choices: ['To test core values under stress', 'Extra physical training', 'Punishment before graduation', 'Preparation for family day'] },
  { q: 'Semper Fidelis means...', choices: ['Always Faithful', 'Always Ready', 'Always Forward', 'Faithful Unto Death'] },
  { q: 'You give the alarm in case of...', choices: ['fire or disorder', 'fire or attack', 'fire or emergency', 'disorder or alarm'] }
];

function shuffle(list) {
  const a = list.slice();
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
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runBilletBoard(container, character) {
  const intT = avgStatT(character, ['intelligence']);
  const leadT = avgStatT(character, ['leadership']);
  const answerMs = Math.round(6000 + 5000 * intT);
  const hatchMs = Math.round(3200 - 1000 * leadT);
  const colors = recruitColors(character);

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: "Battalion Commander's Inspection",
      hint: 'Wait until he finishes. <strong>1</strong> to <strong>4</strong> sound off. <strong>S</strong> looks back. Eyes front while the hatch is open.'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-exam-answers"></div><div class="mg-reply-row"></div>');
    const answersEl = ui.main.querySelector('.mg-exam-answers');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    let phase = 'brief';
    let brief = null;
    let done = false;
    let practice = true;
    let t = 0;
    let B = null;
    const say = { text: '', ms: 0 };
    const speak = (text, ms) => Object.assign(say, { text, ms });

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

    function briefLesson() {
      showBrief('Inspection: the lesson', [
        'He asks. Stand fast until he finishes, then sound off with <strong>1</strong> to <strong>4</strong>.',
        'The hatch opens behind you. <strong>S</strong> looks back. Eyes front.',
        'One question. A miss, and he asks again. Nothing counts.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief("Battalion Commander's Inspection", [
        'Six questions. Wait until he finishes, then sound off.',
        'Answering early, looking back, a wrong answer, or a timeout is a gig. Three gigs fails.',
        `About ${Math.round(answerMs / 1000)} seconds to answer. The hatch stays open about ${(hatchMs / 1000).toFixed(1)} seconds.`
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      t = 0;
      say.text = '';
      say.ms = 0;
      const questions = isPractice ? [prepare(LESSON)] : shuffle(BANK).slice(0, 6).map(prepare);
      B = {
        questions,
        index: 0,
        gigs: 0,
        correct: 0,
        stage: 'speak',
        ms: 0,
        hatch: 0,
        looked: false,
        pick: null,
        hold: 0,
        over: false,
        after: 0
      };
      replyRow.innerHTML = '';
      ask();
    }

    const cur = () => B.questions[B.index];

    function ask() {
      B.stage = 'speak';
      B.ms = SPEAK_MS;
      B.hatch = 0;
      B.looked = false;
      B.pick = null;
      B.hold = 0;
      answersEl.innerHTML = '';
      speak('RECRUIT.', 900);
      paintQuestion();
    }

    function openAnswers() {
      B.stage = 'answer';
      B.ms = answerMs;
      const distract = practice ? false : (B.index === 1 || B.index === 4);
      if (distract) B.hatch = hatchMs;
      speak('ANSWER.', 700);
      paintQuestion();
    }

    function paintQuestion() {
      const q = cur();
      if (!q || B.over) return;
      const head = practice
        ? 'Lesson · nothing counts'
        : `Question ${B.index + 1} of ${B.questions.length} · Gigs ${B.gigs} of ${GIGS_FAIL}`;
      let line = escapeHtml(q.q);
      if (B.stage === 'speak') line += '<span class="mg-step-hint">He is asking. Stand fast.</span>';
      else if (B.stage === 'hold') line += `<span class="mg-step-hint">${B.pick === q.answer ? 'Correct.' : 'Wrong.'}</span>`;
      else if (B.hatch > 0) line += '<span class="mg-step-hint">The hatch is open. Eyes front.</span>';
      else line += '<span class="mg-step-hint">Sound off.</span>';
      setStatus(`<span class="mg-step-hint">${head}</span>${line}`);
      if (B.stage !== 'answer' && B.stage !== 'hatch' && B.stage !== 'hold') {
        answersEl.innerHTML = '';
        return;
      }
      answersEl.innerHTML = q.shown.map((c, i) => {
        let cls = '';
        if (B.pick !== null) {
          if (i === q.answer) cls = 'mg-exam-ans--hit';
          else if (i === B.pick) cls = 'mg-exam-ans--miss';
        }
        return `<button type="button" class="btn btn-secondary mg-exam-ans ${cls}" data-i="${i}"><span class="mg-exam-key">${i + 1}</span><span>${escapeHtml(c)}</span></button>`;
      }).join('');
      answersEl.querySelectorAll('button').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.i))));
    }

    function gig(why) {
      if (practice) {
        speak('AGAIN.', 800);
        return;
      }
      B.gigs += 1;
      speak(why, 800);
      if (B.gigs >= GIGS_FAIL) finish('gigs');
    }

    /** Restart the question but keep the correction on screen. */
    function askAgain(why) {
      ask();
      speak(why, 800);
    }

    function answer(i) {
      if (phase !== 'play' || !B || B.over || done) return;
      if (B.stage === 'speak') {
        if (practice) {
          askAgain('STAND FAST.');
        } else {
          gig('STAND FAST.');
          if (!B.over) askAgain('STAND FAST.');
        }
        return;
      }
      if (B.stage !== 'answer' || B.pick !== null) return;
      const q = cur();
      B.pick = i;
      const ok = i === q.answer;
      if (ok) {
        B.correct += 1;
        speak('GOOD.', 700);
      } else if (practice) {
        speak('AGAIN.', 800);
      } else {
        gig('WRONG.');
      }
      B.hold = HOLD_MS;
      B.stage = 'hold';
      B.hatch = 0;
      paintQuestion();
      if (B.over) return;
    }

    function lookBack() {
      if (phase !== 'play' || !B || B.over || done) return;
      if (B.hatch <= 0 && B.stage !== 'hatch') return;
      B.looked = true;
      if (practice) {
        speak('EYES FRONT.', 900);
        B.stage = 'again';
        B.hold = 900;
        B.hatch = 0;
        answersEl.innerHTML = '';
        return;
      }
      gig('EYES FRONT.');
      B.hatch = 0;
      if (!B.over) paintQuestion();
    }

    function nextAfterHold() {
      if (practice) {
        if (B.pick === cur().answer && B.stage === 'hold') {
          B.stage = 'hatch';
          B.hatch = hatchMs;
          B.looked = false;
          answersEl.innerHTML = '';
          speak('HATCH.', 700);
          setStatus('Lesson · nothing counts<span class="mg-step-hint">The hatch is open. Eyes front.</span>');
          return;
        }
        ask();
        return;
      }
      B.index += 1;
      if (B.index >= B.questions.length) finish('done');
      else ask();
    }

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (!B || phase !== 'play') return;
      if (B.over) {
        if (practice && B.after > 0) {
          B.after -= dt;
          if (B.after <= 0) briefTest();
        }
        return;
      }
      if (B.stage === 'speak') {
        B.ms -= dt;
        if (B.ms <= 0) openAnswers();
        return;
      }
      if (B.stage === 'answer') {
        B.ms -= dt;
        if (B.hatch > 0) {
          B.hatch -= dt;
          if (B.hatch <= 0) {
            B.hatch = 0;
            paintQuestion();
          }
        }
        if (B.ms <= 0) {
          if (practice) {
            askAgain('AGAIN.');
          } else {
            gig('TOO SLOW.');
            if (!B.over) {
              B.index += 1;
              if (B.index >= B.questions.length) finish('done');
              else askAgain('TOO SLOW.');
            }
          }
        }
        return;
      }
      if (B.stage === 'hold' || B.stage === 'again') {
        B.hold -= dt;
        if (B.hold <= 0) {
          if (B.stage === 'again') ask();
          else nextAfterHold();
        }
        return;
      }
      if (B.stage === 'hatch') {
        B.hatch -= dt;
        if (B.hatch <= 0) {
          B.hatch = 0;
          B.over = true;
          B.after = 1200;
          speak('GOOD.', 800);
          answersEl.innerHTML = '';
          setStatus('Lesson complete<span class="mg-step-hint">Eyes front. The inspection is next.</span>');
        }
      }
    }

    function drawOffice() {
      px(g, 0, 0, '#d8cbb4', W, 52);
      px(g, 0, 52, '#8d7a62', W, 28);
      px(g, 0, 50, '#6e5c48', W, 3);
      px(g, 108, 8, '#c4b49a', 28, 22);
      px(g, 110, 10, '#efe6d4', 24, 18);
      px(g, 121, 10, '#c4b49a', 2, 18);
      px(g, 110, 18, '#c4b49a', 24, 2);
      const open = B && B.hatch > 0;
      px(g, 6, 14, '#5a4634', 18, 38);
      if (open) {
        px(g, 8, 16, '#2a3340', 14, 34);
        px(g, 12, 28, '#c4a882', 6, 6);
        px(g, 11, 34, '#4e5840', 8, 12);
      } else {
        px(g, 8, 16, '#7a6248', 14, 34);
        px(g, 18, 32, '#d8c070', 2, 2);
      }
      px(g, 46, 40, '#6a4e34', 70, 14);
      px(g, 46, 40, '#8a6844', 70, 3);
      px(g, 50, 54, '#5a402c', 4, 10);
      px(g, 108, 54, '#5a402c', 4, 10);
    }

    function drawOfficer(x, y, coat, legs) {
      px(g, x - 4, y, '#3e4a30', 9, 3);
      px(g, x - 3, y + 3, '#c4a07a', 7, 6);
      px(g, x - 5, y + 9, coat, 11, 12);
      px(g, x - 1, y + 10, '#e8e0d0', 3, 3);
      if (legs) {
        px(g, x - 4, y + 21, '#3a4030', 4, 10);
        px(g, x + 1, y + 21, '#3a4030', 4, 10);
        px(g, x - 5, y + 30, '#1c1c22', 5, 2);
        px(g, x + 1, y + 30, '#1c1c22', 5, 2);
      }
    }

    function drawRecruit() {
      const x = 80;
      const y = 60;
      const look = B && B.looked && (B.hatch > 0 || B.stage === 'again' || say.text === 'EYES FRONT.');
      px(g, x - 6, y - 2, '#4a5a2e', 12, 4);
      px(g, x - 5, y + 2, colors.skinShade || colors.skin, 10, 6);
      if (look) {
        px(g, x - 9, y + 2, colors.skin, 5, 6);
        px(g, x - 8, y + 4, EYE, 1, 1);
      }
      px(g, x - 7, y + 8, '#4e5840', 14, 12);
      px(g, x - 6, y + 20, '#3a4030', 5, 6);
      px(g, x + 1, y + 20, '#3a4030', 5, 6);
      px(g, x - 1, y - 5, ACCENT, 3, 2);
    }

    function render() {
      drawOffice();
      if (phase === 'brief' || !B) {
        drawOfficer(78, 22, '#cbb98a', false);
        drawOfficer(146, 22, '#b7a478', true);
        return;
      }
      drawOfficer(78, 22, '#cbb98a', false);
      drawOfficer(146, 22, '#b7a478', true);
      drawRecruit();
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(26, 70 - w / 2), y: 6, tailX: 78, color: EYE });
      }
      const tag = practice ? 'LESSON' : `GIG ${B.gigs}`;
      drawPixelText(g, tag, W - textWidth(tag) - 3, 3, B.gigs ? RED : EYE);
      if (!practice && B.stage === 'answer') {
        const k = Math.max(0, B.ms / answerMs);
        px(g, 48, 74, EYE, 64, 4);
        px(g, 49, 75, k < 0.25 ? RED : ACCENT, Math.round(62 * k), 2);
      }
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : `Gigs ${B.gigs} of ${GIGS_FAIL}`;
      }
      const total = practice ? 2 : B.questions.length;
      const at = practice ? (B.stage === 'hatch' ? 1 : 0) : B.index;
      setMeter(ui, at / total);
    }

    const onDown = (e) => {
      if (e.code === 'Space') {
        if (phase === 'brief' && !e.repeat) {
          e.preventDefault();
          readyUp();
        }
        return;
      }
      if (e.repeat || done) return;
      if (e.code === 'KeyS') {
        e.preventDefault();
        lookBack();
        return;
      }
      let i = -1;
      if (e.code.startsWith('Digit')) i = Number(e.code.slice(5)) - 1;
      else if (NUMPAD[e.code] !== undefined) i = NUMPAD[e.code];
      if (i < 0 || i > 3) return;
      e.preventDefault();
      answer(i);
    };
    window.addEventListener('keydown', onDown);

    briefLesson();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done && phase !== 'brief') update(dt);
        updateHud();
        render();
      }
    });

    function finish(reason) {
      if (done || !B || B.over) return;
      B.over = true;
      done = true;
      answersEl.innerHTML = '';
      const score = reason === 'gigs' ? 0.32 : B.gigs === 0 ? 0.92 : B.gigs === 1 ? 0.74 : 0.6;
      const why = reason === 'gigs'
        ? 'Three gigs. The inspection is over'
        : B.gigs === 0
          ? 'Clean inspection. You sounded off and kept your eyes front'
          : B.gigs === 1
            ? 'One gig. The inspection is still a pass'
            : 'Two gigs. The inspection is still a pass';
      const failed = reason === 'gigs';
      setStatus(`${failed ? `<span style="color:${RED}">FAILED: ${why}</span>` : 'Inspection complete'}`
        + `<span class="mg-step-hint">${why}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership', 'intelligence'], {
          passed: !failed,
          reason,
          score,
          gigs: B.gigs,
          correct: B.correct
        }));
      }, 2400);
    }
  });
}

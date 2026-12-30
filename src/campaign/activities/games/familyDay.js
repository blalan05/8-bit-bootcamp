/**
 * Family Day. The depot, the day before graduation. Your family waits at the gate.
 * A and D walk. They follow. Get too far ahead and they stop. At a stop they ask one question.
 * The lesson is the walk to the Parade Deck. A miss, and they ask again. Nothing counts.
 * The test is the Chow Hall, the barracks, then back to the gate before liberty ends.
 * Walking off without them or a wrong answer is a gig. Three gigs fails. Leadership sets
 * how far ahead you can get before they fall behind.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';

const W = 160;
const H = 80;
const WORLD = 520;
const EYE = '#14141f';
const ACCENT = '#ffd94a';
const RED = '#ff6b6b';
const KEYS = ['KeyA', 'KeyD', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'];
const NUMPAD = { Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
const GIGS_FAIL = 3;
const YOU_SPEED = 40;
const KIN_SPEED = 32;
const CLOCK_MS = 70000;

const STOPS = [
  { id: 'gate', x: 36, label: 'GATE' },
  { id: 'deck', x: 168, label: 'DECK' },
  { id: 'chow', x: 300, label: 'CHOW' },
  { id: 'bay', x: 432, label: 'BAY' }
];

const QUESTIONS = {
  deck: {
    q: 'What did you do on the Parade Deck?',
    choices: ['Close order drill', 'Rifle qualification', 'The swim qualification', 'Chow']
  },
  chow: {
    q: 'What is the rule in the Chow Hall?',
    choices: ['Eat, then stay until the table is done', 'Eat as fast as you can and leave', 'Talk through the meal', 'Skip chow if you are late']
  },
  bay: {
    q: 'What stays ready in the squad bay?',
    choices: ['Your rack and your footlocker', 'Your rifle on the rack, loaded', 'Civilian clothes in the footlocker', 'The hatch left open']
  }
};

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
export function runFamilyDay(container, character) {
  const leadT = avgStatT(character, ['leadership']);
  const leash = Math.round(32 + 20 * leadT);
  const colors = recruitColors(character);
  const home = getCharacterHometown(character);
  const from = home ? home.city : 'home';

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Family Day',
      hint: '<strong>A</strong> and <strong>D</strong> walk. Your family follows. Stay close. At a stop, <strong>1</strong> to <strong>4</strong> answer.'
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
    const held = { a: false, d: false };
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
      showBrief('Family Day: the lesson', [
        `Your family came from ${escapeHtml(from)}. They are waiting at the gate.`,
        '<strong>A</strong> and <strong>D</strong> walk. They follow. If you get too far ahead, they stop.',
        'Walk them to the Parade Deck. They ask one question. A miss, and they ask again. Nothing counts.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Family Day', [
        'The rest of the visit: the Chow Hall, the barracks, then back to the gate.',
        'Stay with them. A wrong answer, or walking off without them, is a gig. Three gigs fails.',
        `Liberty ends in ${Math.round(CLOCK_MS / 1000)} seconds. Be at the gate with them.`
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      t = 0;
      say.text = '';
      say.ms = 0;
      held.a = false;
      held.d = false;
      const x = isPractice ? 52 : 168;
      B = {
        x,
        dir: 1,
        kin: [
          { x: x - 10, shirt: '#c45a4a', hair: '#3a2a22' },
          { x: x - 20, shirt: '#3a6a9a', hair: '#6a4a30' }
        ],
        goal: isPractice ? 'deck' : 'chow',
        gigs: 0,
        clock: CLOCK_MS,
        waiting: false,
        asked: false,
        question: null,
        pick: null,
        over: false,
        after: 0
      };
      replyRow.innerHTML = '';
      answersEl.innerHTML = '';
      paintWalk();
    }

    function stopOf(id) {
      return STOPS.find(s => s.id === id);
    }

    function kinGap() {
      return Math.max(...B.kin.map(k => Math.abs(B.x - k.x)));
    }

    function withFamily() {
      return kinGap() <= leash;
    }

    function paintWalk() {
      if (!B || B.over) return;
      const stop = stopOf(B.goal);
      const head = practice ? 'Lesson · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL} · ${Math.ceil(B.clock / 1000)} s`;
      let line = practice ? 'Walk them to the Parade Deck.' : `Walk them to the ${stop.label === 'BAY' ? 'barracks' : stop.label === 'CHOW' ? 'Chow Hall' : 'gate'}.`;
      if (B.waiting) line = 'They stopped. Go back for them.';
      else if (!withFamily()) line = 'They are falling behind.';
      setStatus(`<span class="mg-step-hint">${head}</span>${line}`);
    }

    function paintQuestion() {
      const q = B.question;
      const head = practice ? 'Lesson · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL}`;
      setStatus(`<span class="mg-step-hint">${head}</span>${escapeHtml(q.q)}`);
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
        speak('WAIT.', 800);
        return;
      }
      B.gigs += 1;
      speak(why, 800);
      if (B.gigs >= GIGS_FAIL) finish('gigs');
    }

    function ask() {
      B.asked = true;
      B.question = prepare(QUESTIONS[B.goal]);
      B.pick = null;
      speak('ASK.', 700);
      paintQuestion();
    }

    function answer(i) {
      if (phase !== 'play' || !B || B.over || done || !B.question || B.pick !== null) return;
      B.pick = i;
      const ok = i === B.question.answer;
      paintQuestion();
      if (practice) {
        if (ok) {
          speak('GOOD.', 700);
          B.after = 900;
          B.over = true;
        } else {
          speak('AGAIN.', 800);
          B.pick = null;
          B.question = prepare(QUESTIONS[B.goal]);
          paintQuestion();
        }
        return;
      }
      if (!ok) gig('WRONG.');
      else speak('GOOD.', 700);
      if (B.over) return;
      B.after = 800;
      B.asked = 'hold';
    }

    function advanceGoal() {
      answersEl.innerHTML = '';
      B.question = null;
      B.pick = null;
      B.asked = false;
      if (B.goal === 'chow') B.goal = 'bay';
      else if (B.goal === 'bay') B.goal = 'gate';
      paintWalk();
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
      if (B.asked === 'hold') {
        B.after -= dt;
        if (B.after <= 0) advanceGoal();
        return;
      }
      if (B.question) return;

      if (!practice) {
        B.clock -= dt;
        if (B.clock <= 0) {
          finish('late');
          return;
        }
      }

      const move = (held.d ? 1 : 0) - (held.a ? 1 : 0);
      if (move) {
        B.dir = move;
        B.x = Math.max(16, Math.min(WORLD - 16, B.x + move * YOU_SPEED * dt / 1000));
      }

      const gap = kinGap();
      if (gap > leash) {
        if (!B.waiting) {
          B.waiting = true;
          gig(practice ? 'WAIT.' : 'WAIT.');
        }
      } else if (B.waiting && gap <= leash * 0.55) {
        B.waiting = false;
      }

      if (!B.waiting) {
        let lead = B.x;
        for (const k of B.kin) {
          const target = lead - B.dir * 12;
          const dx = target - k.x;
          if (Math.abs(dx) > 2) k.x += Math.sign(dx) * KIN_SPEED * dt / 1000;
          lead = k.x;
        }
      }

      const stop = stopOf(B.goal);
      if (!B.asked && Math.abs(B.x - stop.x) < 12 && withFamily() && !B.waiting) {
        if (B.goal === 'gate') finish('done');
        else ask();
      }
      if (!B.question) paintWalk();
    }

    function camX() {
      if (!B) return 0;
      return Math.max(0, Math.min(WORLD - W, B.x - 70));
    }

    function drawWorld(cam) {
      px(g, 0, 0, '#8eb4d4', W, 36);
      px(g, 0, 36, '#6a8a4a', W, 16);
      px(g, 0, 52, '#6a6e74', W, 28);
      for (const stop of STOPS) {
        const x = Math.round(stop.x - cam);
        if (x < -30 || x > W + 10) continue;
        if (stop.id === 'gate') {
          px(g, x - 10, 18, '#5a4634', 4, 34);
          px(g, x + 8, 18, '#5a4634', 4, 34);
          px(g, x - 10, 16, '#8a6844', 22, 4);
        } else {
          px(g, x - 16, 20, '#c4b49a', 34, 32);
          px(g, x - 16, 18, '#8a6844', 34, 4);
          px(g, x - 4, 36, '#5a4634', 8, 16);
        }
        const label = stop.label;
        drawPixelText(g, label, x - textWidth(label) / 2, 8, EYE);
      }
    }

    function drawPerson(x, y, shirt, hair, mark) {
      const sx = Math.round(x);
      px(g, sx - 3, y, hair, 7, 3);
      px(g, sx - 3, y + 3, '#d0a070', 6, 5);
      px(g, sx - 4, y + 8, shirt, 8, 8);
      px(g, sx - 3, y + 16, '#3a3a42', 3, 6);
      px(g, sx + 1, y + 16, '#3a3a42', 3, 6);
      if (mark) px(g, sx - 1, y - 3, ACCENT, 3, 2);
    }

    function render() {
      const cam = camX();
      drawWorld(cam);
      if (phase === 'brief' || !B) return;
      const ordered = [
        ...B.kin.map(k => ({ x: k.x, shirt: k.shirt, hair: k.hair, mark: false })),
        { x: B.x, shirt: '#4e5840', hair: colors.hair || '#3a2a22', mark: true }
      ].sort((a, b) => a.x - b.x);
      for (const p of ordered) drawPerson(p.x - cam, 48, p.shirt, p.hair, p.mark);
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(2, B.x - cam - w / 2), y: 22, tailX: B.x - cam, color: EYE });
      }
      const tag = practice ? 'LESSON' : `GIG ${B.gigs}`;
      drawPixelText(g, tag, W - textWidth(tag) - 3, 70, B.gigs ? RED : '#f0f0e8');
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      if (ui.progress) {
        ui.progress.textContent = practice ? 'Instruction period · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL}`;
      }
      const order = practice ? ['deck'] : ['chow', 'bay', 'gate'];
      const at = Math.max(0, order.indexOf(B.goal));
      setMeter(ui, at / order.length);
    }

    const onDown = (e) => {
      if (e.code === 'Space') {
        if (phase === 'brief' && !e.repeat) {
          e.preventDefault();
          readyUp();
        }
        return;
      }
      if (e.code === 'KeyA') { held.a = true; e.preventDefault(); return; }
      if (e.code === 'KeyD') { held.d = true; e.preventDefault(); return; }
      if (e.repeat || done) return;
      let i = -1;
      if (e.code.startsWith('Digit')) i = Number(e.code.slice(5)) - 1;
      else if (NUMPAD[e.code] !== undefined) i = NUMPAD[e.code];
      if (i < 0 || i > 3) return;
      e.preventDefault();
      answer(i);
    };
    const onUp = (e) => {
      if (e.code === 'KeyA') held.a = false;
      if (e.code === 'KeyD') held.d = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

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
      const failed = reason === 'gigs' || reason === 'late';
      const score = failed ? 0.32 : B.gigs === 0 ? 0.92 : B.gigs === 1 ? 0.74 : 0.6;
      const why = reason === 'late'
        ? 'Liberty ended before you reached the gate'
        : reason === 'gigs'
          ? 'Three gigs. The visit is over'
          : B.gigs === 0
            ? 'You showed them the depot and brought them back'
            : B.gigs === 1
              ? 'One gig. The visit is still a pass'
              : 'Two gigs. The visit is still a pass';
      setStatus(`${failed ? `<span style="color:${RED}">FAILED: ${why}</span>` : 'Family Day complete'}`
        + `<span class="mg-step-hint">${why}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership'], {
          passed: !failed,
          reason,
          score,
          gigs: B.gigs
        }));
      }, 2400);
    }
  });
}

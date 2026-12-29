/**
 * Warrior's Breakfast. The chow hall after the Crucible, the first meal nobody rushes. A serving line advances
 * on its own: hold Space while a pan is in front of you to take a serving, or let it pass. The hold has to be
 * finished; letting go early knocks the tray, and the third spill ends it. The tray holds six. W goes back once
 * for whatever you skipped. Then you sit. Each serving comes off the tray with a slow Space tap. A fast tap is
 * the old habit and does not count. Eat what you took. Getting up (E) with food you could still finish fails.
 * Endurance steadies the hold and, when it is very low, caps what you can get down.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const WW = 80;
const KEYS = ['Space', 'KeyW', 'KeyE'];
const EYE = '#14141f';
const TXT = '#2a2418';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const GOLD = '#e8c040';
const CAMO = '#4e5840';
const CAMO_D = '#3a4030';
const SKIN_D = '#8a6040';
const TRAY = '#d8d4cc';
const COUNTER = '#c5ced2';

const PASS_MS = 3900;
const ZONE = [28, 50];
const TRAY_MAX = 6;
const SPILL_LIMIT = 3;
const BITE_GAP = 950;
const ASK_MS = 3400;

const FOODS = [
  { id: 'eggs', name: 'EGGS', color: '#f0dc60' },
  { id: 'bacon', name: 'BACON', color: '#c45840' },
  { id: 'cakes', name: 'CAKES', color: '#e4b468' },
  { id: 'links', name: 'LINKS', color: '#a04830' },
  { id: 'bread', name: 'BISCUIT', color: '#f0d8a8' },
  { id: 'fruit', name: 'FRUIT', color: '#e04848' },
  { id: 'juice', name: 'JUICE', color: '#f0a030' },
  { id: 'coffee', name: 'COFFEE', color: '#4a3028' }
];

const TALK = ['WORTH IT.', 'PASS THE JUICE.', 'LEGS ARE SHOT.', 'GO AHEAD.'];

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runWarriorBreakfast(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: "Warrior's Breakfast",
      hint: '<strong>Hold Space</strong> to take a serving · at the table tap <strong>Space</strong> slowly · <strong>W</strong> seconds once · <strong>E</strong> gets up'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = avgStatT(character, ['endurance']);
    const holdNeed = Math.round(860 - 380 * endT);
    const capacity = endT >= 0.35 ? TRAY_MAX : TRAY_MAX - 1;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let B = null;
    const held = { Space: false };
    const say = { text: '', ms: 0, who: 'you' };
    const speak = (text, ms, who = 'you') => Object.assign(say, { text, ms, who });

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
      'Nobody is calling the line, and nobody is timing your meal. The pans just come by.',
      '<strong>Hold Space</strong> while a pan is in front of you. The hold has to finish. Let go early and you knock the tray. <strong>Three spills</strong> and the meal is over.',
      'The tray holds <strong>six</strong>. Let a pan pass and you skip it. At the end of the line, <strong>W</strong> goes back once for what you skipped.',
      'Then sit. Tap <strong>Space</strong> to eat, slower than boot camp taught you. A fast tap does not count. Eat what you took.',
      '<strong>E</strong> gets up. Getting up while you could still eat fails the meal. Endurance steadies your hands.'
    ];

    function briefPractice() {
      showBrief("Warrior's Breakfast: the line", [
        ...RULES,
        'One pan, so you can feel the hold. Then one bite at the table. Nothing counts.'
      ], () => start(true));
    }

    function briefRun() {
      showBrief("Warrior's Breakfast", [
        'Eggs, bacon, cakes, links, biscuit, fruit, juice, coffee. Take what you will finish.',
        ...RULES
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      B = {
        mode: 'line',
        stations: isPractice ? [FOODS[0]] : FOODS.slice(),
        index: 0,
        panMs: isPractice ? PASS_MS * 0.48 : 0,
        holdMs: 0,
        wasSpace: false,
        took: false,
        tray: [],
        spills: 0,
        eaten: 0,
        rushed: 0,
        lastBite: -9999,
        secondsUsed: false,
        askMs: ASK_MS,
        shake: 0,
        waitMs: 0,
        talked: 0,
        over: false,
        afterMs: 0
      };
      replyRow.innerHTML = '';
      setStatus('...');
      speak(isPractice ? 'HOLD IT STEADY.' : 'TAKE YOUR TIME, MARINE.', 1600, 'cook');
    }

    const food = () => B.stations[B.index];
    const panX = () => {
      if (practice && B.mode === 'line') return 36;
      const u = clamp(B.panMs / PASS_MS, 0, 1);
      return Math.round(84 - u * 76);
    };
    const inZone = () => {
      const x = panX();
      return x >= ZONE[0] && x <= ZONE[1];
    };

    function knock() {
      B.holdMs = 0;
      B.shake = 420;
      if (practice) {
        speak('EASY. HOLD IT THROUGH.', 1200, 'cook');
        return;
      }
      B.spills++;
      speak(B.spills >= SPILL_LIMIT ? 'ON THE DECK.' : 'EASY.', 1200, 'cook');
      if (B.spills >= SPILL_LIMIT) end('spill');
    }

    function take() {
      if (B.tray.length >= TRAY_MAX) {
        speak('TRAY IS FULL.', 1000, 'cook');
        B.took = true;
        return;
      }
      B.tray.push(food());
      B.took = true;
      B.holdMs = holdNeed;
    }

    function nextPan() {
      B.index++;
      B.panMs = 0;
      B.holdMs = 0;
      B.took = false;
      B.wasSpace = false;
      if (B.index >= B.stations.length) {
        if (!practice && B.tray.length < TRAY_MAX && !B.secondsUsed) B.mode = 'ask';
        else B.mode = 'sit';
      }
    }

    function skippedFoods() {
      const have = new Set(B.tray.map(f => f.id));
      const left = FOODS.filter(f => !have.has(f.id));
      return left.length ? left : FOODS.slice(0, 2);
    }

    // ------------------------------------------------------------------ update

    function updateLine(dt) {
      const space = held.Space;
      if (inZone() && !B.took) {
        if (space) {
          B.holdMs += dt;
          if (B.holdMs >= holdNeed) take();
        } else if (B.wasSpace && B.holdMs > 50) knock();
      } else if (!space) B.holdMs = 0;
      B.wasSpace = space;
      if (B.over) return;

      if (practice) {
        if (B.took) {
          B.waitMs += dt;
          if (B.waitMs > 700) {
            B.mode = 'sit';
            B.lastBite = -9999;
          }
        }
        return;
      }
      B.panMs += B.took ? dt * 2.4 : dt;
      if (B.panMs >= PASS_MS) nextPan();
    }

    function updateAsk(dt) {
      B.askMs -= dt;
      if (held.KeyW) goBack();
      if (B.mode === 'ask' && B.askMs <= 0) B.mode = 'sit';
    }

    function updateSit(dt) {
      if (B.eaten >= B.tray.length || B.eaten >= capacity) {
        B.waitMs += dt;
        if (B.waitMs > 800) end(B.eaten === 0 ? 'empty' : 'done');
        return;
      }
      if (practice && B.eaten >= 1) {
        B.waitMs += dt;
        if (B.waitMs > 600) end('done');
      }
    }

    function goBack() {
      if (B.mode !== 'ask' || B.secondsUsed || B.tray.length >= TRAY_MAX) return;
      B.secondsUsed = true;
      B.mode = 'line';
      B.stations = skippedFoods();
      B.index = 0;
      B.panMs = 0;
      B.holdMs = 0;
      B.took = false;
      speak('GO AHEAD.', 1000, 'cook');
    }

    function bite() {
      if (B.mode !== 'sit' || B.over) return;
      if (B.eaten >= B.tray.length || B.eaten >= capacity) return;
      if (t - B.lastBite < BITE_GAP) {
        B.rushed++;
        speak('SLOWER.', 800, 'you');
        return;
      }
      B.lastBite = t;
      B.eaten++;
      B.waitMs = 0;
      if (B.eaten >= capacity && B.eaten < B.tray.length) speak('YOU ARE FULL.', 1400, 'you');
      else if (B.talked < TALK.length && B.eaten % 2 === 0) speak(TALK[B.talked++], 1200, 'rios');
    }

    function getUp() {
      if (B.mode !== 'sit' || B.over || practice) return;
      const room = B.eaten < capacity && B.eaten < B.tray.length;
      if (room) end('bail');
      else end(B.eaten === 0 ? 'empty' : 'done');
    }

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (!B || B.over) {
        if (B?.over && practice && B.afterMs > 0) {
          B.afterMs -= dt;
          if (B.afterMs <= 0) briefRun();
        }
        return;
      }
      if (phase !== 'play') return;
      if (B.shake > 0) B.shake -= dt;
      if (B.mode === 'line') updateLine(dt);
      else if (B.mode === 'ask') updateAsk(dt);
      else updateSit(dt);
    }

    function advice() {
      if (!B) return ['', ''];
      if (B.mode === 'ask') return ['KeyW', 'End of the line. <strong>W</strong> goes back for seconds, once. Wait and you sit down.'];
      if (B.mode === 'sit') {
        if (B.eaten >= B.tray.length) return ['', 'Tray is clear.'];
        if (B.eaten >= capacity) return ['', 'You are full. What is left stays on the tray.'];
        if (t - B.lastBite < BITE_GAP && B.rushed) return ['Space', '<strong>Slower.</strong> Wait, then tap Space.'];
        return ['Space', practice
          ? 'One bite. <strong>Tap Space</strong>, then wait. A fast tap does not count.'
          : 'Tap <strong>Space</strong> to eat. Wait between bites. <strong>E</strong> gets up.'];
      }
      if (inZone() && !B.took) {
        return ['Space', B.holdMs > 40
          ? '<strong>Keep holding Space</strong> until it locks on.'
          : 'Pan is here. <strong>Hold Space</strong> through the take. Do not tap.'];
      }
      return ['', 'Let the line come to you. Hold Space only while the pan is in front of you.'];
    }

    // ------------------------------------------------------------------ drawing (world at 2x)

    function drawRoom(sit) {
      px(g, 0, 0, '#efe6d4', WW, 40);
      px(g, 0, 0, '#e4d8c0', WW, 8);
      px(g, 4, 2, '#c8dcec', 14, 8);
      px(g, 5, 3, '#f4f8fc', 12, 6);
      px(g, 22, 3, '#f8f4ea', 8, 1);
      px(g, 0, 28, '#b0a898', WW, 12);
      if (!sit) {
        px(g, 0, 16, COUNTER, WW, 8);
        px(g, 0, 16, '#e8eef0', WW, 2);
        px(g, 0, 23, '#8a98a0', WW, 1);
      } else {
        px(g, 8, 20, '#c8b498', 64, 6);
        px(g, 10, 26, '#a89070', 2, 8);
        px(g, 68, 26, '#a89070', 2, 8);
      }
    }

    function drawCook(x) {
      px(g, x, 10, '#f4f4f0', 8, 3);
      px(g, x + 1, 9, '#f4f4f0', 6, 1);
      px(g, x + 2, 13, SKIN_D, 4, 2);
      px(g, x + 1, 15, '#f0f0f0', 6, 5);
    }

    function drawMarine(x, feet, skin, opts = {}) {
      const bob = opts.walk ? Math.floor(t / 180) % 2 : 0;
      const sh = B && B.shake > 0 ? Math.floor(t / 40) % 2 : 0;
      px(g, x + bob + sh, feet - 2, CAMO_D, 2, 2);
      px(g, x + 3 - bob + sh, feet - 2, CAMO_D, 2, 2);
      px(g, x + sh, feet - 8, CAMO, 6, 6);
      px(g, x + 1 + sh, feet - 7, GOLD, 2, 1);
      px(g, x - 2 + sh, feet - 8, CAMO, 2, 4);
      px(g, x + 6 + sh, feet - 8, CAMO, 2, 3);
      px(g, x + 1 + sh, feet - 11, skin, 4, 3);
      px(g, x + sh, feet - 12, CAMO_D, 6, 2);
      if (opts.tray && B.tray.length) {
        px(g, x + 8, 18, TRAY, 12, 3);
        B.tray.slice(0, 6).forEach((f, i) => {
          px(g, x + 9 + (i % 3) * 3, 19 - Math.floor(i / 3), f.color, 2, 1);
        });
      }
      if (opts.mark) {
        px(g, x + 1, feet - 15, ACCENT, 4, 1);
        px(g, x + 2, feet - 14, ACCENT, 2, 1);
      }
    }

    function drawSeated(x, skin, opts = {}) {
      px(g, x, 18, CAMO, 7, 4);
      px(g, x + 1, 16, skin, 4, 2);
      px(g, x, 15, CAMO_D, 6, 2);
      px(g, x + 2, 17, GOLD, 1, 1);
      if (opts.mark) {
        px(g, x + 1, 12, ACCENT, 4, 1);
        px(g, x + 2, 13, ACCENT, 2, 1);
      }
    }

    function drawPan(x, item) {
      if (x < -8 || x > WW + 4) return;
      px(g, x, 17, '#f4f4f4', 14, 6);
      px(g, x, 17, '#9aa4a8', 14, 1);
      px(g, x + 1, 19, item.color, 12, 3);
      px(g, x + 2, 20, '#ffffff', 2, 1);
    }

    function drawLine() {
      drawRoom(false);
      drawCook(48);
      if (B.mode === 'line' && food()) drawPan(panX(), food());
      drawMarine(8, 28, me.skin, { tray: true, mark: true, walk: false });
      if (practice && B.mode === 'line') {
        const label = 'HOLD SPACE';
        drawPixelText(g, label, 40 - textWidth(label) / 2, 8, TXT);
      }
    }

    function drawTable() {
      drawRoom(true);
      drawSeated(14, '#9a6a48');
      drawSeated(28, me.skin, { mark: true });
      drawSeated(42, '#6a4a30');
      drawSeated(56, '#d0a070');
      const left = B.tray.slice(B.eaten);
      const n = Math.min(left.length, 6);
      const x0 = 31 - Math.floor(((n - 1) * 4 + 3) / 2);
      left.slice(0, 6).forEach((f, i) => px(g, x0 + i * 4, 21, f.color, 3, 2));
      if (practice) {
        const label = 'SLOW TAP';
        drawPixelText(g, label, 40 - textWidth(label) / 2, 6, TXT);
      }
    }

    function drawHud() {
      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      drawPixelText(g, 'TRAY', 2, 2, TXT);
      for (let i = 0; i < TRAY_MAX; i++) {
        const f = B.tray[i];
        px(g, 24 + i * 8, 2, EYE, 7, 5);
        if (f) px(g, 25 + i * 8, 3, i < B.eaten ? '#6a6a62' : f.color, 5, 3);
      }
      if (!practice) {
        const sp = `SPILL ${B.spills}`;
        drawPixelText(g, sp, W - textWidth(sp) - 2, 2, B.spills ? RED : TXT);
      }
      if (B.mode === 'line' && inZone() && !B.took) {
        const k = clamp(B.holdMs / holdNeed, 0, 1);
        px(g, 46, 50, EYE, 52, 5);
        px(g, 47, 51, k >= 1 ? GO : ACCENT, Math.round(50 * k), 3);
      }
      const boxes = B.mode === 'sit'
        ? [
          ['SPC', 'EAT', key === 'Space' ? blink : B.eaten > 0 ? GO : GREY],
          ['E', 'UP', GREY]
        ]
        : [
          ['SPC', 'TAKE', (inZone() && held.Space) ? GO : key === 'Space' ? blink : GREY],
          ['W', 'MORE', B.mode === 'ask' ? blink : GREY]
        ];
      let x = 100;
      for (const [kk, verb, fill] of boxes) {
        const w = Math.max(textWidth(kk), textWidth(verb)) + 6;
        drawKeyBox(g, x + w / 2, 64, kk, verb, fill);
        x += w + 4;
      }
    }

    function render() {
      if (phase === 'brief' || !B) {
        px(g, 0, 0, '#efe6d4', W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      if (B.mode === 'sit') drawTable();
      else drawLine();
      g.restore();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const sx = say.who === 'cook' ? 100 : say.who === 'rios' ? 40 : 28;
        const bx = clamp(sx, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 16, color: EYE, tailX: clamp(sx, bx + 2, bx + bw - 3) });
      }
      drawHud();
    }

    function updateHud() {
      if (done || phase !== 'play' || !B) return;
      const head = practice ? "Walk-through: chow hall" : B.mode === 'sit' ? 'At the table' : 'Serving line';
      const item = B.mode === 'line' && food() ? food().name : '';
      setStatus(`${head}${item ? `: ${item}` : ''}<span class="mg-step-hint">${advice()[1]}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : B.mode === 'sit'
            ? `Eaten ${B.eaten} of ${B.tray.length} · stomach ${B.eaten} of ${capacity}`
            : `Tray ${B.tray.length} of ${TRAY_MAX} · spills ${B.spills} of ${SPILL_LIMIT}`;
      }
      const meter = B.mode === 'sit'
        ? (B.tray.length ? B.eaten / B.tray.length : 0)
        : B.tray.length / TRAY_MAX;
      setMeter(ui, clamp(meter, 0, 1));
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (e.repeat || !B || B.over) return;
      if (e.code === 'Space') {
        held.Space = true;
        if (B.mode === 'sit') bite();
      } else if (e.code === 'KeyW') {
        held.KeyW = true;
        goBack();
      }
      else if (e.code === 'KeyE') getUp();
    };
    const onUp = (e) => {
      if (e.code === 'Space') held.Space = false;
      if (e.code === 'KeyW') held.KeyW = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefPractice();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done && phase !== 'brief') update(dt);
        updateHud();
        render();
      }
    });

    function end(reason) {
      if (B.over) return;
      B.over = true;
      held.Space = false;
      if (practice) {
        speak('GOOD. NOW THE MEAL.', 1500, 'cook');
        B.afterMs = 1700;
        return;
      }
      finish(reason);
    }

    function finish(reason) {
      if (done) return;
      done = true;
      const leftovers = Math.max(0, Math.min(B.tray.length, capacity) - B.eaten) + Math.max(0, B.tray.length - capacity);
      const filled = B.eaten / TRAY_MAX;
      const failed = reason === 'spill' || reason === 'bail' || reason === 'empty';
      const score = failed
        ? (reason === 'spill' ? 0.28 : reason === 'bail' ? 0.32 : 0.2)
        : clamp(0.56 + 0.30 * filled - 0.08 * B.spills - 0.035 * Math.min(B.rushed, 5) - 0.07 * leftovers, 0, 1);
      const why = {
        spill: 'Three spills. Food on the deck',
        bail: 'You got up with food you could still eat',
        empty: 'You took nothing',
        done: leftovers ? `Full, with ${leftovers} left on the tray` : 'You ate what you took'
      }[reason];
      setStatus(`${failed ? `<span style="color:#ff6b6b">FAILED: ${why}</span>` : 'Breakfast done'}`
        + `<span class="mg-step-hint">${why} · took ${B.tray.length} · ate ${B.eaten} · spills ${B.spills} · rushed ${B.rushed}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance'], {
          passed: !failed && score >= 0.5,
          reason,
          score,
          took: B.tray.length,
          eaten: B.eaten,
          spills: B.spills,
          rushed: B.rushed,
          leftovers
        }));
      }, 2400);
    }
  });
}

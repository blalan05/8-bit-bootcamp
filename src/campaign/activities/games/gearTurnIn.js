/**
 * Gear Turn-In. Supply counter after the Crucible. The issue sheet says what you signed for.
 * The lesson walks two lines so the rules are clear. The card does not: every line stays open,
 * the bag is mixed, and you pick the line you are signing. A shovel is not an e-tool, a letter
 * is not gear, and one line is short. The clerk's clock covers the whole card.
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
const KEYS = ['Space', 'KeyA', 'KeyD', 'KeyE', 'KeyW', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
const EYE = '#14141f';
const TXT = '#2a2418';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const WALL = '#e4d8c4';
const COUNTER = '#8d7968';
const FLOOR = '#c2b49e';

const LINES = [
  { id: 'canteen', name: 'CANTEEN', need: 2, have: 2 },
  { id: 'flak', name: 'FLAK', need: 1, have: 1 },
  { id: 'mags', name: 'MAGS', need: 3, have: 3 },
  { id: 'etool', name: 'ETOOL', need: 1, have: 1 },
  { id: 'socks', name: 'SOCKS', need: 2, have: 1 }
];

const shuffle = arr => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runGearTurnIn(container, character) {
  const intT = avgStatT(character, ['intelligence']);
  const cardMs = Math.round(38000 + 14000 * intT);
  const me = recruitColors(character);

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Gear Turn-In',
      hint: '<strong>A</strong> / <strong>D</strong> bag · <strong>Space</strong> counter · <strong>E</strong> back · <strong>1</strong>-<strong>5</strong> line · <strong>W</strong> sign'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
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
      showBrief('Gear Turn-In: the lesson', [
        'The sheet is what you signed for. <strong>A</strong> and <strong>D</strong> pick a piece in the bag. <strong>Space</strong> sets one on the counter. <strong>E</strong> takes the last one back. <strong>W</strong> signs the line.',
        'The letter is yours. It does not go on the counter.',
        'If the bag has less than the sheet, sign what you have. That reports the shortage. Padding the pile voids the line.',
        'Two lines. Nothing counts, and he will not let you out until both are right.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Gear Turn-In', [
        'The card is not in sheet order. Every line stays open. <strong>1</strong> to <strong>5</strong> picks the line you are signing.',
        'The bag is mixed. Only the gear for the line you picked goes on the counter. Anything else comes back with <strong>E</strong>.',
        'A shovel is in the bag. It is not an e-tool. The letter stays yours.',
        'One line is short. Sign what you have, and only after that piece is out of the bag.',
        'The clerk waits for the whole card. When his bar fills, he takes it.'
      ], () => start(false));
    }

    function freshLines(isPractice) {
      if (isPractice) {
        return [
          { id: 'canteen', name: 'CANTEEN', need: 1, have: 1, signed: false },
          { id: 'socks', name: 'SOCKS', need: 2, have: 1, signed: false }
        ];
      }
      return LINES.map(l => ({ ...l, signed: false }));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      const lines = freshLines(isPractice);
      B = {
        lines,
        extras: { shovel: isPractice ? 0 : 1, letter: 1 },
        index: 0,
        lineSel: 0,
        bagOrder: shuffle(isPractice ? ['canteen', 'letter'] : ['socks', 'shovel', 'mags', 'letter', 'flak', 'etool', 'canteen']),
        pile: [],
        sel: 0,
        idle: 0,
        faults: 0,
        missedShort: false,
        voided: false,
        shortOk: false,
        over: false,
        afterMs: 0
      };
      replyRow.innerHTML = '';
      setStatus('...');
    }

    const line = () => B.lines[practice ? B.index : B.lineSel];

    function bagSlots() {
      if (!B || B.over) return [];
      const slots = [];
      const order = practice
        ? [line()?.id, 'letter'].filter(Boolean)
        : B.bagOrder;
      for (const id of order) {
        if (id === 'letter' || id === 'shovel') {
          if (B.extras[id] > 0) slots.push({ id, name: id.toUpperCase(), n: B.extras[id] });
          continue;
        }
        const ln = B.lines.find(l => l.id === id);
        if (!ln || ln.have <= 0) continue;
        if (practice && ln.id !== line()?.id) continue;
        slots.push({ id, name: ln.name, n: ln.have });
      }
      return slots;
    }

    function clampSel() {
      const n = bagSlots().length;
      if (n === 0) B.sel = 0;
      else if (B.sel >= n) B.sel = n - 1;
    }

    function giveBack(id) {
      if (id === 'letter' || id === 'shovel') B.extras[id] += 1;
      else {
        const ln = B.lines.find(l => l.id === id);
        if (ln) ln.have += 1;
      }
    }

    function returnPile() {
      for (const id of B.pile) giveBack(id);
      B.pile = [];
      clampSel();
    }

    function take(id) {
      if (id === 'letter' || id === 'shovel') B.extras[id] -= 1;
      else {
        const ln = B.lines.find(l => l.id === id);
        if (ln) ln.have -= 1;
      }
    }

    function nextPracticeLine() {
      B.pile = [];
      B.index += 1;
      B.sel = 0;
      if (B.index >= B.lines.length) endLesson();
    }

    function endLesson() {
      B.over = true;
      B.afterMs = 1500;
      speak('GOOD. NOW THE CARD.', 1400);
    }

    function pickLine(n) {
      if (practice || B.over) return;
      if (n < 0 || n >= B.lines.length) return;
      B.idle = 0;
      if (B.lines[n].signed) { speak('ALREADY SIGNED.', 900); return; }
      B.lineSel = n;
    }

    function put() {
      if (phase !== 'play' || !B || B.over) return;
      const slot = bagSlots()[B.sel];
      if (!slot) return;
      B.idle = 0;
      take(slot.id);
      B.pile.push(slot.id);
      clampSel();
    }

    function undo() {
      if (phase !== 'play' || !B || B.over || !B.pile.length) return;
      B.idle = 0;
      giveBack(B.pile.pop());
      clampSel();
    }

    function nudge(dir) {
      if (phase !== 'play' || !B || B.over) return;
      const n = bagSlots().length;
      if (n <= 1) return;
      B.idle = 0;
      B.sel = (B.sel + dir + n) % n;
    }

    function closeLine() {
      const cur = line();
      cur.signed = true;
      B.pile = B.pile.filter(id => id !== cur.id);
      if (practice) {
        nextPracticeLine();
        return;
      }
      const open = B.lines.findIndex(l => !l.signed);
      if (open < 0) finish('done');
      else if (B.lines[B.lineSel].signed) B.lineSel = open;
      clampSel();
    }

    function sign() {
      if (phase !== 'play' || !B || B.over) return;
      const cur = line();
      if (!cur || cur.signed) { speak('PICK AN OPEN LINE.', 1000); return; }
      B.idle = 0;
      const correct = B.pile.filter(id => id === cur.id).length;
      const fakes = B.pile.filter(id => id !== cur.id);
      if (fakes.some(id => id === 'letter' || id === 'shovel') && correct === 0) {
        speak('THAT IS YOURS.', 1100);
        if (practice) returnPile();
        else finish('void');
        return;
      }
      if (fakes.length) {
        speak(fakes.some(id => id === 'letter' || id === 'shovel') ? 'YOU SIGNED FOR IT.' : 'ONE LINE AT A TIME.', 1200);
        if (practice) returnPile();
        else if (fakes.some(id => id === 'letter' || id === 'shovel')) finish('void');
        return;
      }
      if (correct === 0) {
        speak(`SHEET SAYS ${cur.need}.`, 1000);
        return;
      }
      if (correct < cur.need && cur.have > 0) {
        speak('IT IS STILL IN THE BAG.', 1100);
        return;
      }
      if (correct < cur.need) {
        B.shortOk = true;
        speak('SHORT ONE.', 900);
        closeLine();
        return;
      }
      closeLine();
    }

    function clerkTakesCard() {
      returnPile();
      for (const ln of B.lines) {
        if (ln.signed) continue;
        if (ln.have < ln.need) B.missedShort = true;
        else B.faults += 1;
      }
      speak('TIME.', 900);
      finish('done');
    }

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (!B || B.over) {
        if (B?.over && practice && B.afterMs > 0) {
          B.afterMs -= dt;
          if (B.afterMs <= 0) briefTest();
        }
        return;
      }
      if (phase !== 'play' || practice) return;
      if (say.ms <= 0) {
        B.idle += dt;
        if (B.idle >= cardMs) clerkTakesCard();
      }
    }

    function advice() {
      if (!B || B.over) return ['', ''];
      const cur = line();
      if (!cur) return ['', ''];
      const slot = bagSlots()[B.sel];
      const selected = slot ? `${slot.name}, ${slot.n} in the bag` : 'bag empty';
      const correct = B.pile.filter(id => id === cur.id).length;
      const mixed = B.pile.some(id => id !== cur.id);
      const ready = !mixed && (correct === cur.need || (correct > 0 && cur.have === 0 && correct < cur.need));
      const key = ready ? 'KeyW' : 'Space';
      if (practice && cur.id === 'canteen') {
        return [key, `Sheet says 1 canteen. Put the canteen up and sign. The letter stays. Selected <strong>${selected}</strong>.`];
      }
      if (practice) {
        return [key, `Sheet says 2 socks. The bag has 1. Put it up and sign the shortage. Selected <strong>${selected}</strong>.`];
      }
      return [key, `Line <strong>${B.lineSel + 1} ${cur.name}</strong>, sheet says ${cur.need}. Bag: <strong>${selected}</strong>. 1-5 picks a line.`];
    }

    function drawItem(id, x, y) {
      if (id === 'canteen') {
        px(g, x + 2, y, '#244030', 3, 1);
        px(g, x + 1, y + 1, '#3d7a48', 5, 6);
        px(g, x + 2, y + 2, '#b8d0c0', 1, 2);
      } else if (id === 'flak') {
        px(g, x, y + 1, '#8a7048', 8, 5);
        px(g, x + 1, y + 2, '#5c4630', 2, 3);
        px(g, x + 5, y + 2, '#5c4630', 2, 3);
      } else if (id === 'mags') {
        px(g, x + 2, y, '#1c1c1c', 3, 6);
        px(g, x + 3, y, '#8a8a8a', 1, 2);
      } else if (id === 'etool') {
        px(g, x + 3, y + 2, '#6a5840', 1, 5);
        px(g, x + 1, y, '#3f5a34', 5, 3);
      } else if (id === 'shovel') {
        px(g, x + 3, y + 2, '#6a5840', 1, 5);
        px(g, x, y, '#7a5230', 6, 3);
      } else if (id === 'socks') {
        px(g, x + 1, y + 1, '#e6d4b4', 2, 5);
        px(g, x + 4, y + 1, '#e6d4b4', 2, 5);
        px(g, x + 1, y + 1, '#c4a888', 2, 1);
        px(g, x + 4, y + 1, '#c4a888', 2, 1);
      } else {
        px(g, x + 1, y + 1, '#f7f4ee', 6, 5);
        px(g, x + 2, y + 3, '#c8b89a', 4, 1);
      }
    }

    function drawRoom() {
      px(g, 0, 0, WALL, WW, 40);
      px(g, 0, 0, '#d9cdb8', WW, 12);
      px(g, 0, 14, COUNTER, WW, 6);
      px(g, 0, 14, '#c4b4a4', WW, 1);
      px(g, 0, 20, FLOOR, WW, 20);
    }

    function drawClerk(x) {
      px(g, x + 1, 4, '#8a6840', 6, 2);
      px(g, x + 2, 6, '#c49870', 4, 3);
      px(g, x + 1, 9, '#d8c8a4', 6, 5);
    }

    function drawRecruit(x, feet, skin) {
      px(g, x, feet - 2, '#3a4030', 2, 2);
      px(g, x + 3, feet - 2, '#3a4030', 2, 2);
      px(g, x, feet - 8, '#4e5840', 6, 6);
      px(g, x + 1, feet - 7, '#e8c040', 2, 1);
      px(g, x + 1, feet - 11, skin, 4, 3);
      px(g, x, feet - 13, '#3a4030', 6, 2);
      px(g, x + 1, feet - 16, ACCENT, 4, 1);
      px(g, x + 2, feet - 15, ACCENT, 2, 1);
    }

    function drawSheet() {
      if (practice) {
        const cur = line();
        if (!cur) return;
        drawPixelText(g, cur.name, 4, 2, TXT);
        const got = B.pile.filter(id => id === cur.id).length;
        for (let i = 0; i < cur.need; i++) {
          px(g, 4 + i * 5, 8, EYE, 4, 3);
          if (i < got) px(g, 5 + i * 5, 9, GO, 2, 1);
        }
        return;
      }
      // Card sheet is drawn in screen space so five lines fit.
    }

    function drawWorld() {
      drawRoom();
      drawClerk(68);
      drawSheet();
      if (practice) B.pile.forEach((id, i) => drawItem(id, 8 + (i % 7) * 8, 15));
      drawRecruit(practice ? 2 : 70, practice ? 36 : 13, me.skin);
      if (!practice) B.pile.forEach((id, i) => drawItem(id, 42 + (i % 4) * 8, 15));
      const slots = bagSlots();
      const gap = slots.length > 5 ? 10 : 12;
      slots.forEach((slot, i) => {
        const x = (practice ? 12 : 4) + i * gap;
        if (i === B.sel) px(g, x - 1, 21, ACCENT, 9, 10);
        px(g, x, 22, '#d9cbb6', 8, 8);
        drawItem(slot.id, x, 22);
        if (slot.n > 1) drawPixelText(g, String(slot.n), x + 5, 22, TXT);
      });
    }

    function drawHud() {
      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(40, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 22, color: EYE, tailX: clamp(78, bx + 2, bx + bw - 3) });
      } else if (practice && B && !B.over && B.index < B.lines.length) {
        const tag = line().id === 'canteen' ? 'THE CANTEEN' : 'SAY SO';
        drawPixelText(g, tag, (W - textWidth(tag)) / 2, 20, TXT);
      }
      if (!practice && B && !B.over && B.idle > 4000) {
        const k = clamp((B.idle - 4000) / (cardMs - 4000), 0, 1);
        px(g, 86, 4, EYE, 70, 4);
        px(g, 87, 5, k > 0.7 ? '#ff8a4a' : ACCENT, Math.round(68 * k), 2);
      }
      drawKeyBox(g, 108, 64, 'SPC', 'PUT', key === 'Space' ? blink : GREY);
      drawKeyBox(g, 140, 64, 'W', 'SIGN', key === 'KeyW' ? blink : GREY);
    }

    function render() {
      if (phase === 'brief' || !B) {
        px(g, 0, 0, WALL, W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      drawWorld();
      g.restore();
      if (!practice) {
        B.lines.forEach((ln, i) => {
          const y = 2 + i * 7;
          const on = i === B.lineSel && !ln.signed;
          if (on) px(g, 1, y - 1, ACCENT, 72, 7);
          const col = ln.signed ? '#2f6a40' : TXT;
          drawPixelText(g, `${i + 1} ${ln.name} ${ln.need}`, 3, y, col);
          if (ln.signed) drawPixelText(g, 'OK', 62, y, '#2f6a40');
        });
      }
      drawHud();
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      const cur = line();
      if (!cur) return;
      const hint = advice()[1];
      const open = B.lines.filter(l => !l.signed).length;
      const head = practice ? `Lesson: ${cur.name}` : `Line ${B.lineSel + 1} of 5: ${cur.name}`;
      setStatus(`${head}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : `${open} line${open === 1 ? '' : 's'} open · pile ${B.pile.filter(id => id === cur.id).length}`;
      }
      setMeter(ui, practice ? B.index / B.lines.length : 1 - open / B.lines.length);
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
      if (e.code === 'Space') put();
      else if (e.code === 'KeyA') nudge(-1);
      else if (e.code === 'KeyD') nudge(1);
      else if (e.code === 'KeyE') undo();
      else if (e.code === 'KeyW') sign();
      else if (e.code.startsWith('Digit')) pickLine(Number(e.code.slice(5)) - 1);
    };
    const onUp = () => {};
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
      if (reason === 'void') B.voided = true;
      const unsigned = B.lines.filter(l => !l.signed).length;
      const score = B.voided ? 0.32
        : B.missedShort ? 0.38
          : B.faults <= 0 && unsigned === 0 ? 0.9
            : B.faults === 1 && unsigned === 0 ? 0.74
              : unsigned + B.faults <= 2 ? 0.55
                : 0.4;
      const why = B.voided
        ? 'He voided the card. You signed for gear that was not yours'
        : B.missedShort
          ? 'The shortage never got signed'
          : unsigned > 0
            ? `${unsigned} line${unsigned === 1 ? '' : 's'} left unsigned`
            : B.faults <= 0
              ? 'Every line signed. The shortage is on the card'
              : 'A line was left short with gear still in the bag';
      const failed = score < 0.5;
      setStatus(`${failed ? `<span style="color:#ff6b6b">FAILED: ${why}</span>` : 'Gear turned in'}`
        + `<span class="mg-step-hint">${why}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence'], {
          passed: !failed,
          reason,
          score,
          faults: B.faults,
          voided: B.voided,
          shortOk: B.shortOk,
          missedShort: B.missedShort
        }));
      }, 2400);
    }
  });
}

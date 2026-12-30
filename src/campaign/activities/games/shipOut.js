/**
 * Ship Out. Pre-combat checks on the way out. What you need first comes out first:
 * water, ammunition, first aid, then comms. A and D pick from the pile. Space packs.
 * The lesson lays the four checks out in order. A miss, and the sergeant has you do it again.
 * The test mixes the pile with a sock and a letter, then the deck calls boats away.
 * A wrong piece, a decoy, or moving before the call is a gig. Three gigs fails.
 * Intelligence sets the pack clock. Leadership sets the launch window.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT, intelWindowBonus } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const ACCENT = '#ffd94a';
const RED = '#ff6b6b';
const KEYS = ['KeyA', 'KeyD', 'Space'];
const GIGS_FAIL = 3;
const ORDER = ['water', 'ammo', 'aid', 'comms'];

const ITEMS = {
  water: { label: 'WATER', color: '#3a7ab0' },
  ammo: { label: 'AMMO', color: '#6a5a30' },
  aid: { label: 'AID', color: '#c8c8c0' },
  comms: { label: 'COMMS', color: '#3a4a3a' },
  sock: { label: 'SOCK', color: '#8a8a7a' },
  letter: { label: 'LETTER', color: '#efe6d4' }
};

const SKINS = {
  wwii: { sky: '#6a8aaa', deck: '#6a5a48', rail: '#3a3228', title: 'TRANSPORT' },
  korea: { sky: '#7a90a8', deck: '#5a5850', rail: '#2e2c28', title: 'LANDING CRAFT' },
  vietnam: { sky: '#8aaa78', deck: '#4a5a38', rail: '#2a3220', title: 'HELO DECK' },
  iraq: { sky: '#c4b48a', deck: '#8a7a58', rail: '#4a4030', title: 'STAGING' },
  tripoli: { sky: '#d0c090', deck: '#a89060', rail: '#5a4830', title: 'ALEXANDRIA' },
  belleau: { sky: '#8a9aaa', deck: '#5a5648', rail: '#322e28', title: 'TRANSPORT' },
  nicaragua: { sky: '#6a9a68', deck: '#4a5a38', rail: '#2a3220', title: 'CAMP' },
  somalia: { sky: '#c8b888', deck: '#8a7850', rail: '#4a3c28', title: 'STAGING' },
  mackie: { sky: '#7a8a98', deck: '#5a5c60', rail: '#2c2e32', title: 'USS GALENA' },
  quick: { sky: '#5aa0c0', deck: '#9a8a60', rail: '#4a4028', title: 'GUANTANAMO' },
  daly: { sky: '#b0a080', deck: '#7a6a58', rail: '#3e342a', title: 'PEKING' },
  cukela: { sky: '#3a4458', deck: '#4a4a38', rail: '#26261c', title: 'FOREST ROAD' },
  howard: { sky: '#7aa088', deck: '#4e5a3a', rail: '#2a3220', title: 'CHU LAI' },
  dunham: { sky: '#c8b890', deck: '#8a7a58', rail: '#4a4030', title: 'HUSAYBAH' },
  meyer: { sky: '#8090a8', deck: '#7a6c58', rail: '#3e362c', title: 'CAMP JOYCE' }
};
SKINS.basilone = SKINS.wwii;
SKINS.lucas = SKINS.wwii;
SKINS.lopez = SKINS.korea;

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runShipOut(container, character) {
  const intT = avgStatT(character, ['intelligence']);
  const leadT = avgStatT(character, ['leadership']);
  const packMs = Math.round(28000 + 16000 * intT);
  let launchMs = Math.round(2200 + 1800 * leadT);
  const colors = recruitColors(character);
  const skin = SKINS[character?.campaign?.campaignId] || SKINS.wwii;

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Ship Out',
      hint: '<strong>A</strong> and <strong>D</strong> pick from the pile. <strong>Space</strong> packs. What you need first comes out first: water, ammunition, first aid, comms. Then stand fast and <strong>Space</strong> on boats away.'
    });
    launchMs = Math.round(launchMs * intelWindowBonus(ui, 'word is they hold the call. Extra time to move out.'));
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
      showBrief('Ship Out: the lesson', [
        'What you need first comes out first.',
        'Pack <strong>water</strong>, then <strong>ammunition</strong>, then <strong>first aid</strong>, then <strong>comms</strong>.',
        '<strong>A</strong> and <strong>D</strong> pick. <strong>Space</strong> packs. A miss, and you do it again. Nothing counts.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Ship Out', [
        'The pile is mixed. A sock and a letter are not part of the check.',
        'Pack water, ammunition, first aid, then comms.',
        `About ${Math.round(packMs / 1000)} seconds to pack. Then stand fast. Space on boats away.`,
        'A wrong piece, a decoy, moving before the call, or running out of time is a gig. Three gigs fails.'
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      t = 0;
      say.text = '';
      say.ms = 0;
      const pile = isPractice ? ORDER.slice() : shuffle([...ORDER, 'sock', 'letter']);
      B = {
        pile,
        sel: 0,
        packed: [],
        gigs: 0,
        clock: packMs,
        stage: 'pack',
        launch: 0,
        called: false,
        over: false,
        after: 0
      };
      replyRow.innerHTML = '';
      speak('CHECK YOUR GEAR.', 1000);
      paint();
    }

    function paint() {
      if (!B || B.over) return;
      const head = practice ? 'Lesson · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL} · ${Math.ceil(Math.max(0, B.clock) / 1000)} s`;
      let line = 'Pack water, ammunition, first aid, then comms.';
      if (B.stage === 'stand') line = 'Kit packed. Stand fast.';
      if (B.stage === 'launch') line = 'Boats away. Space.';
      const next = ORDER[B.packed.length];
      if (B.stage === 'pack' && next) line = `Next: ${ITEMS[next].label}.`;
      setStatus(`<span class="mg-step-hint">${head}</span>${line}`);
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

    function resetLesson() {
      B.pile = ORDER.slice();
      B.sel = 0;
      B.packed = [];
      B.stage = 'pack';
      paint();
    }

    function pack() {
      if (phase !== 'play' || !B || B.over || done) return;
      if (B.stage === 'stand') {
        if (practice) {
          speak('STAND FAST.', 800);
          return;
        }
        gig('STAND FAST.');
        return;
      }
      if (B.stage === 'launch') {
        B.called = true;
        speak('BOATS AWAY.', 700);
        B.over = true;
        if (practice) B.after = 1200;
        else finish('done');
        return;
      }
      const id = B.pile[B.sel];
      if (!id) return;
      const want = ORDER[B.packed.length];
      if (id !== want) {
        if (practice) {
          speak('AGAIN.', 800);
          resetLesson();
        } else {
          gig(id === 'sock' || id === 'letter' ? 'NOT THE CHECK.' : 'WRONG ORDER.');
        }
        return;
      }
      B.pile.splice(B.sel, 1);
      B.packed.push(id);
      if (B.sel >= B.pile.length) B.sel = Math.max(0, B.pile.length - 1);
      speak(ITEMS[id].label, 500);
      if (B.packed.length >= ORDER.length) {
        B.stage = 'stand';
        B.launch = practice ? 1400 : 1600;
        speak('STAND BY.', 900);
      }
      paint();
    }

    function nudge(dir) {
      if (phase !== 'play' || !B || B.over || B.stage !== 'pack' || B.pile.length < 2) return;
      B.sel = (B.sel + dir + B.pile.length) % B.pile.length;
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
      if (!practice && B.stage === 'pack') {
        B.clock -= dt;
        if (B.clock <= 0) {
          gig('TOO SLOW.');
          if (!B.over) B.clock = packMs;
        }
        paint();
      }
      if (B.stage === 'stand') {
        B.launch -= dt;
        if (B.launch <= 0) {
          B.stage = 'launch';
          B.launch = launchMs;
          speak('BOATS AWAY.', 900);
          paint();
        }
      } else if (B.stage === 'launch') {
        B.launch -= dt;
        if (B.launch <= 0) {
          if (practice) {
            speak('AGAIN.', 800);
            B.stage = 'stand';
            B.launch = 1400;
          } else {
            gig('TOO SLOW.');
            if (!B.over) {
              // Stand by again so the correction is readable before the next call.
              B.stage = 'stand';
              B.launch = 1600;
            }
          }
          paint();
        }
      }
    }

    function drawDeck() {
      px(g, 0, 0, skin.sky, W, 28);
      px(g, 0, 28, skin.deck, W, 52);
      px(g, 0, 26, skin.rail, W, 3);
      px(g, 0, 70, skin.rail, W, 2);
      drawPixelText(g, skin.title, 4, 4, '#f0f0e8');
      px(g, 118, 32, colors.skin, 6, 5);
      px(g, 116, 37, '#4e5840', 10, 10);
      px(g, 117, 47, '#3a4030', 4, 6);
      px(g, 122, 47, '#3a4030', 4, 6);
    }

    function render() {
      drawDeck();
      if (phase === 'brief' || !B) return;
      B.packed.forEach((id, i) => {
        const x = 8 + i * 22;
        px(g, x, 34, ITEMS[id].color, 18, 12);
        drawPixelText(g, ITEMS[id].label, x + 1, 37, EYE);
      });
      B.pile.forEach((id, i) => {
        const x = 6 + (i % 6) * 25;
        const y = 54;
        px(g, x, y, ITEMS[id].color, 22, 14);
        if (i === B.sel && B.stage === 'pack') {
          px(g, x - 1, y - 1, ACCENT, 24, 1);
          px(g, x - 1, y + 14, ACCENT, 24, 1);
        }
        drawPixelText(g, ITEMS[id].label, x + 2, y + 4, EYE);
      });
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(2, 110 - w / 2), y: 12, tailX: 120, color: EYE });
      }
      const tag = practice ? 'LESSON' : `GIG ${B.gigs}`;
      drawPixelText(g, tag, W - textWidth(tag) - 3, 4, B.gigs ? RED : '#f0f0e8');
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      if (ui.progress) {
        ui.progress.textContent = practice ? 'Instruction period · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL}`;
      }
      setMeter(ui, B.stage === 'pack' ? B.packed.length / ORDER.length : 1);
    }

    const onDown = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        if (phase === 'brief') readyUp();
        else pack();
        return;
      }
      if (e.repeat || done) return;
      if (e.code === 'KeyA') { e.preventDefault(); nudge(-1); }
      if (e.code === 'KeyD') { e.preventDefault(); nudge(1); }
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
      if (done || !B) return;
      if (B.over && reason !== 'done') return;
      B.over = true;
      done = true;
      const failed = reason === 'gigs';
      const score = failed ? 0.32 : B.gigs === 0 ? 0.92 : B.gigs === 1 ? 0.74 : 0.6;
      const why = failed
        ? 'Three gigs. The unit moves without a clean check'
        : B.gigs === 0
          ? 'Clean check. The kit is packed and the boats are away'
          : B.gigs === 1
            ? 'One gig. The check is still a pass'
            : 'Two gigs. The check is still a pass';
      setStatus(`${failed ? `<span style="color:${RED}">FAILED: ${why}</span>` : 'Ship out complete'}`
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
          gigs: B.gigs
        }));
      }, 2400);
    }
  });
}

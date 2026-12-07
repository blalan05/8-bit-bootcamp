/**
 * PFT plank: hold a straight line from shoulders to heels. The hips wander and, as you tire,
 * sag harder; tap W to bring them up and S to bring them down. Out of the band too long and
 * the D.I. calls it. 3:45 on the real clock is the max.
 */
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, shade, spriteFromRows } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from '../games/processingStations.js';
import { drawDrillInstructor, CAMO, CAMO_TILE } from '../scenes/receivingScenes.js';
import { formatClock } from './pftRun.js';

const W = 160;
const EYE = '#14141f';
const ZERO_RED = '#c82020';
const SHIRT = '#6a7040';
const SHORTS = '#2e3a22';
const SHOE = '#e8e8e0';

/** Game seconds; x6 on the real clock, so 37.5 s = 3:45. */
export const PLANK_MAX_S = 37.5;
export const PLANK_SCALE = 6;
const GOOD_BAND = 0.3;
const BREAK_BAND = 0.7;
const BREAK_MS = 1000;
const NUDGE = 0.55;
const SHOUT_COOLDOWN_MS = 1400;
const KEYS = { up: 'KeyW', down: 'KeyS' };

const SHOULDER = [64, 60];
const FEET = [114, 69];

function drawField(g) {
  px(g, 0, 0, '#9ec8e8', W, 30);
  px(g, 0, 22, '#b8d8ee', W, 8);
  px(g, 0, 30, '#c8b88a', W, 3);
  px(g, 0, 33, '#6a8a3a', W, 47);
  for (let i = 0; i < 90; i++) px(g, (i * 41) % W, 34 + ((i * 23) % 46), i % 2 ? '#5a7a32' : '#7a9a4a');
}

/** Recruit in a forearm plank, head left; `h` lifts (pike) or drops (sag) the hips. */
function drawPlank(g, colors, h, shake, t) {
  const j = shake > 0 ? Math.round(Math.sin(t / 30) * shake) : 0;
  const [sx, sy] = [SHOULDER[0], SHOULDER[1] + j];
  const [fx, fy] = FEET;
  const hx = Math.round((sx + fx) / 2) + 2;
  const hy = Math.round((sy + fy) / 2 - h * 9) + j;
  px(g, sx - 6, 71, 'rgba(0, 0, 0, 0.25)', fx - sx + 10, 2);
  // Forearm flat on the deck, upper arm straight down
  px(g, sx - 1, 70, colors.skin, 10, 2);
  px(g, sx, sy + 1, SHIRT, 3, 70 - sy - 1);
  // Legs: hips to heels
  for (let d = 0; d < 3; d++) drawLine(g, hx, hy + d - 1, fx, fy - 2 + Math.min(d, 1), d === 0 ? shade(colors.skin, 0.9) : colors.skin);
  px(g, hx - 3, hy - 2, SHORTS, 7, 4);
  px(g, fx - 1, fy - 2, SHOE, 3, 3);
  // Torso: shoulders to hips
  for (let d = 0; d < 4; d++) drawLine(g, sx, sy - 2 + d, hx - 2, hy - 2 + d, d === 0 ? shade(SHIRT, 1.15) : SHIRT);
  // Head, looking at the deck
  px(g, sx - 7, sy - 4, colors.skin, 6, 6);
  px(g, sx - 7, sy - 4, colors.hair ?? '#3a2a1a', 6, 1);
  px(g, sx - 6, sy, EYE);
  if (shake > 0.6) px(g, sx - 9, sy - 2 + (Math.floor(t / 140) % 3), '#9ad0ff');
}

/** Ghost of the straight line, green while you hold it. */
function drawGuide(g, good) {
  const color = good ? 'rgba(109, 255, 138, 0.55)' : 'rgba(255, 107, 107, 0.45)';
  const hx = Math.round((SHOULDER[0] + FEET[0]) / 2) + 2;
  const hy = Math.round((SHOULDER[1] + FEET[1]) / 2);
  for (const dy of [-Math.round(GOOD_BAND * 9) - 3, Math.round(GOOD_BAND * 9) + 1]) px(g, hx - 6, hy + dy, color, 12, 1);
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @returns {Promise<{ gameSeconds: number, realSeconds: number, maxed: boolean }>}
 */
export function runPlank(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Plank',
      hint: 'Keep your hips between the marks: <strong>W</strong> hips up · <strong>S</strong> hips down. They sag more as you tire. Break form too long and you are done. Max 3:45.'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys([KEYS.up, KEYS.down]);
    const g = stage.ctx;
    const colors = recruitColors(character);
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
    const statT = (speedFor(character, ['endurance', 'strength']) - 0.7) / 0.6;
    const toughness = 1.15 - statT * 0.4;

    let t = 0;
    let held = 0;
    let h = 0;
    let v = 0;
    let breakMs = 0;
    let done = false;
    let shoutCd = 0;
    let shout = 0;
    const diSays = { text: '', color: EYE, ms: 0 };
    const say = (text, ms, color = ZERO_RED) => { Object.assign(diSays, { text, ms, color }); shout = 500; };
    const di = { x: 28, tx: 28, yell: false, mouth: 0, point: false };

    const onKey = (e) => {
      if (e.code !== KEYS.up && e.code !== KEYS.down) return;
      e.preventDefault();
      if (e.repeat || done) return;
      const fatigue = Math.min(1, held / PLANK_MAX_S);
      const nudge = NUDGE * (1 - fatigue * 0.35);
      v += e.code === KEYS.up ? nudge : -nudge;
    };
    window.addEventListener('keydown', onKey);

    function finish(maxed) {
      done = true;
      const real = held * PLANK_SCALE;
      if (maxed) { say('TIME! RECOVER!', 2000, EYE); flashResult(ui, 'hit', 'MAXED: 3:45'); }
      else { say('KNEES DOWN. DONE.', 2000); flashResult(ui, 'miss', `FORM BREAK AT ${formatClock(real)}`); }
      status.innerHTML = `Plank: ${formatClock(real)}`;
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        resolve({ gameSeconds: held, realSeconds: real, maxed });
      }, 1600);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        const sec = dt / 1000;
        diSays.ms -= dt;
        shout = Math.max(0, shout - dt);
        if (!done) {
          held += sec;
          const fatigue = Math.min(1, held / PLANK_MAX_S);
          const late = fatigue * fatigue;
          const drift = (0.3 + fatigue * 0.6 + late * 1.2) * toughness;
          v += ((Math.random() - 0.5) * 6 - (0.35 + fatigue * 0.6 + late * 1.2)) * drift * sec;
          if (fatigue > 0.6 && Math.random() < sec * (fatigue - 0.5) * 1.6) v += (Math.random() < 0.7 ? -1 : 1) * 0.5 * toughness;
          v *= Math.exp(-1.6 * sec);
          h = Math.max(-1.2, Math.min(1.2, h + v * sec));
          shoutCd -= dt;
          if (Math.abs(h) > GOOD_BAND && shoutCd <= 0) {
            shoutCd = SHOUT_COOLDOWN_MS;
            say(h < 0 ? 'HIPS UP!' : 'BUTT DOWN!', 900);
          }
          status.innerHTML = `${formatClock(held * PLANK_SCALE)}<span class="mg-step-hint">${Math.abs(h) <= GOOD_BAND ? 'Straight line. Hold it.' : h < 0 ? 'Sagging: W' : 'Piking: S'}</span>`;
          if (ui.progress) ui.progress.textContent = 'Max 3:45';
          setMeter(ui, 1 - fatigue);
          if (Math.abs(h) > BREAK_BAND) {
            breakMs += dt;
            if (breakMs >= BREAK_MS) finish(false);
          } else breakMs = Math.max(0, breakMs - dt * 2);
          if (!done && held >= PLANK_MAX_S) finish(true);
        }

        di.yell = shout > 0;
        di.mouth = shout > 0 ? 2 : 0;
        di.point = shout > 0;
        drawField(g);
        drawDrillInstructor(g, camo, t, di);
        drawGuide(g, Math.abs(h) <= GOOD_BAND);
        const fatigue = Math.min(1, held / PLANK_MAX_S);
        drawPlank(g, colors, h, fatigue > 0.5 ? (fatigue - 0.5) * 2 : 0, t);
        if (diSays.ms > 0) {
          const w = textWidth(diSays.text) + 5;
          drawBubble(g, diSays.text, { x: Math.max(1, Math.min(W - w - 1, di.x - 6)), y: 10, tailX: di.x + 2, color: diSays.color });
        }
      }
    });
  });
}

/**
 * High Obstacle Course (Confidence Course): two tall obstacles.
 *  Stairway to Heaven: a log ladder ~30 ft high, rungs farther apart as you go. You hang and sway; the
 *  next hand's key box (J left, L right) turns green when the sway brings that hand to the rung. Wrong
 *  hand or bad timing = slip a rung (height lost). A grip bar drains while you hang (strength slows it).
 *  At the top, I swings you over; K climbs down a rung at a time.
 *  Slide for Life: hand over hand along a rope over the pool, alternating J/L. The box turns green when
 *  you are steady enough for the next hand; pressing before green (rushing) or the same hand twice adds
 *  sway. Full sway = into the water.
 * Score = stairway slips + slide crossed + time against par.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, clamp, lerp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyJ', 'KeyL', 'KeyI', 'KeyK'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const LOG = '#7a5030';
const LOG_LIGHT = '#9a6a40';

/** Rung heights in world px above the ground; the climber starts hanging from rung 0 */
const RUNGS = [12, 26, 41, 57, 74, 92];
const TOP = RUNGS.length - 1;
const FT_PER_PX = 0.33;
const LADDER_L = 50;
const LADDER_R = 110;
const MID = 80;
const SWAY_PX = 7;
const SWAY_MS = 1500;
const PULL_MS = 320;
const SLIP_MS = 450;
const DOWN_MS = 220;
const PRACTICE_RUNGS = 2;
const MAX_SLIPS = 8;

const ROPE_STEPS = 18;
const STEADY_MS = 300;
const PAR_MS = 24000;

const SKY_TOP = [120, 170, 215];
const SKY_BOT = [200, 215, 225];

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runHighObstacle(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'High Obstacle Course',
      hint: '<strong>J</strong> left hand · <strong>L</strong> right hand · press when the box turns <strong>green</strong> · <strong>I</strong> over the top · <strong>K</strong> climb down'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const strT = clamp((speedFor(character, ['strength']) - 0.7) / 0.6, 0, 1);
    const reachTh = 0.45 - 0.2 * dexT;
    const gripMs = 9000 + 8000 * strT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let time = 0;
    let scene = 'stairs';
    let S = null;
    let R = null;
    const result = { slips: 0, lostPx: 0, slideFell: false, slideP: 0, washedOut: false };
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newStairs(goal) {
      return { rung: 0, stage: 0, mode: 'hang', modeT: 0, grip: 1, goal, anim: 0, from: 0, phase0: t };
    }
    function newSlide() {
      return { step: 0, nextHand: 'KeyJ', sinceLast: STEADY_MS, sway: 0, mode: 'hang', modeT: 0 };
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
      showBrief('Confidence Course: Stairway to Heaven', [
        'A log ladder about 30 feet high. The rungs get farther apart as you go up.',
        'You hang from a rung and <strong>sway</strong>. A key box shows the next hand: <strong>J</strong> (left) or <strong>L</strong> (right). It turns <strong>green</strong> when your swing brings that hand to the next rung. Press it then.',
        'Wrong hand or pressing early and you <strong>slip down a rung</strong>. The grip bar drains while you hang: keep moving.',
        'Practice: the first two rungs.'
      ], () => {
        phase = 'practice';
        scene = 'stairs';
        S = newStairs(PRACTICE_RUNGS);
        speak('UP THE LADDER!', 1200);
      });
    }

    function briefRun() {
      showBrief('Confidence Course: for the record', [
        'Stairway to Heaven to the top (<strong>J</strong>/<strong>L</strong> on green), <strong>I</strong> to swing over the top log, <strong>K</strong> to climb down. Then the Slide for Life over the pool.',
        `Par is ${PAR_MS / 1000} seconds for both. Slips cost height and points; ${MAX_SLIPS} slips and the D.I. orders you off the ladder.`
      ], () => {
        phase = 'run';
        scene = 'stairs';
        time = 0;
        S = newStairs(TOP);
        speak('UP THE LADDER!', 1200);
      });
    }

    function briefSlide() {
      showBrief('Slide for Life', [
        'A rope over the pool. Go hand over hand: <strong>J</strong>, <strong>L</strong>, <strong>J</strong>, <strong>L</strong>...',
        'The box turns <strong>green</strong> when you are steady enough for the next hand. Rushing (pressing before green) or the same hand twice makes you <strong>sway</strong>. Full sway bar and you drop into the water.',
        'Steady wins. Time is still running for the record.'
      ], () => {
        phase = 'run';
        scene = 'slide';
        R = newSlide();
        speak('HAND OVER HAND!', 1200);
      });
    }

    // ------------------------------------------------------------------ stairway

    const swayS = () => Math.sin(((t - S.phase0) / SWAY_MS) * Math.PI * 2);
    const nextHand = () => (S.stage === 0 ? 'KeyJ' : 'KeyL');
    const handGreen = () => S.mode === 'hang' && (nextHand() === 'KeyJ' ? swayS() < -reachTh : swayS() > reachTh);

    function setStairMode(mode) {
      S.mode = mode;
      S.modeT = 0;
    }

    function slip(text) {
      if (phase === 'run') {
        result.slips++;
        if (S.rung > 0) result.lostPx += RUNGS[S.rung] - RUNGS[S.rung - 1];
      }
      S.from = S.rung;
      S.rung = Math.max(0, S.rung - 1);
      S.stage = 0;
      if (phase === 'run' && result.slips >= MAX_SLIPS) {
        setStairMode('washout');
        result.washedOut = true;
        speak('GET OFF MY LADDER! MOVE ON!', 1800, RED);
        flashResult(ui, 'miss', 'TOO MANY SLIPS');
        return;
      }
      setStairMode('slip');
      speak(S.from > 0 ? 'SLIPPED! YOU LOST A RUNG!' : 'SLIPPED! HANG ON!', 1200, RED);
      flashResult(ui, 'miss', text);
    }

    function stairPress(code) {
      if (S.mode === 'top') {
        if (code === 'KeyI') {
          setStairMode('over');
          speak('OVER THE TOP!', 900);
        }
        return;
      }
      if (S.mode === 'down') {
        if (code === 'KeyK') {
          S.from = S.rung;
          setStairMode('drop');
        }
        return;
      }
      if (S.mode !== 'hang' || (code !== 'KeyJ' && code !== 'KeyL')) return;
      if (code !== nextHand()) return slip(`WRONG HAND: ${nextHand() === 'KeyJ' ? 'J (LEFT)' : 'L (RIGHT)'}`);
      if (!handGreen()) return slip('REACHED TOO EARLY: WAIT FOR GREEN');
      if (S.stage === 0) {
        S.stage = 1;
        flashResult(ui, 'hit', 'LEFT HAND UP');
      } else {
        S.from = S.rung;
        setStairMode('pull');
        S.grip = Math.min(1, S.grip + 0.12);
      }
    }

    function updateStairs(dt) {
      S.modeT += dt;
      if (S.mode === 'hang') {
        S.grip -= dt / gripMs;
        if (S.grip <= 0) {
          S.grip = 0.5;
          slip('GRIP GAVE OUT');
        }
      } else if (S.mode === 'pull' && S.modeT >= PULL_MS) {
        S.rung++;
        S.stage = 0;
        if (S.rung >= S.goal) {
          if (phase === 'practice') {
            setStairMode('done');
            speak('GOOD. NOW FOR THE RECORD.', 1500);
            briefRun();
            return;
          }
          setStairMode('top');
          speak('SWING OVER! I!', 1200);
        } else setStairMode('hang');
      } else if (S.mode === 'washout' && S.modeT >= 1400) {
        setStairMode('done');
        briefSlide();
      } else if (S.mode === 'slip' && S.modeT >= SLIP_MS) {
        setStairMode('hang');
      } else if (S.mode === 'over' && S.modeT >= 700) {
        setStairMode('down');
        speak('CLIMB DOWN! K!', 1000);
      } else if (S.mode === 'drop' && S.modeT >= DOWN_MS) {
        S.rung--;
        if (S.rung <= 0) {
          setStairMode('done');
          flashResult(ui, 'hit', 'STAIRWAY DONE');
          briefSlide();
        } else setStairMode('down');
      }
    }

    // ------------------------------------------------------------------ slide

    const ropeY = x => lerp(16, 30, x / W);
    const slideX = () => lerp(14, 146, R.step / ROPE_STEPS);
    const slideGreen = () => R.mode === 'hang' && R.sinceLast >= STEADY_MS;

    function slidePress(code) {
      if (R.mode !== 'hang' || (code !== 'KeyJ' && code !== 'KeyL')) return;
      if (code !== R.nextHand) {
        R.sway += 0.18;
        flashResult(ui, 'miss', `SAME HAND TWICE: ${R.nextHand === 'KeyJ' ? 'J' : 'L'} NEXT`);
        return;
      }
      if (R.sinceLast < STEADY_MS) {
        R.sway += 0.24;
        flashResult(ui, 'miss', 'TOO FAST: SWAYING');
      } else R.sway = Math.max(0, R.sway - 0.06);
      R.sinceLast = 0;
      R.step++;
      R.nextHand = R.nextHand === 'KeyJ' ? 'KeyL' : 'KeyJ';
      if (R.step >= ROPE_STEPS) {
        R.mode = 'across';
        R.modeT = 0;
        result.slideP = 1;
        speak('ACROSS! OUTSTANDING!', 1400);
        flashResult(ui, 'hit', 'ACROSS');
      }
    }

    function updateSlide(dt) {
      R.modeT += dt;
      R.sinceLast += dt;
      if (R.mode === 'hang') {
        R.sway = Math.max(0, R.sway - dt / 9000);
        if (R.sway >= 1) {
          R.mode = 'fall';
          R.modeT = 0;
          result.slideFell = true;
          result.slideP = R.step / ROPE_STEPS;
          speak('MAN IN THE WATER!', 1600, RED);
          flashResult(ui, 'miss', 'INTO THE POOL');
        }
      } else if ((R.mode === 'across' && R.modeT >= 900) || (R.mode === 'fall' && R.modeT >= 1600)) {
        R.mode = 'end';
        finish();
      }
    }

    // ------------------------------------------------------------------ render

    function sky() {
      for (let y = 0; y < H; y++) {
        const k = y / H;
        const c = SKY_TOP.map((v, i) => Math.round(lerp(v, SKY_BOT[i], k)));
        px(g, 0, y, `rgb(${c[0]}, ${c[1]}, ${c[2]})`, W, 1);
      }
    }

    function climberWorldY() {
      if (!S) return RUNGS[0];
      const r = RUNGS[S.rung];
      if (S.mode === 'pull') return lerp(r, RUNGS[S.rung + 1], clamp(S.modeT / PULL_MS, 0, 1));
      if (S.mode === 'slip') return lerp(RUNGS[S.from], r, clamp(S.modeT / SLIP_MS, 0, 1));
      if (S.mode === 'drop') return lerp(r, RUNGS[S.rung - 1], clamp(S.modeT / DOWN_MS, 0, 1));
      return r;
    }

    function renderStairs() {
      sky();
      const cy = climberWorldY();
      const camY = clamp(cy - 40, 0, RUNGS[TOP] + 12 - 70);
      const sy = wy => Math.round(74 - (wy - camY));
      // Far tree line and ground
      for (let x = 0; x < W; x++) {
        const h = 10 + Math.round(4 * Math.sin(x * 0.09) + 2 * Math.sin(x * 0.23));
        px(g, x, sy(h), '#5a7040', 1, h);
      }
      px(g, 0, sy(0), '#7a8a4a', W, 8);
      px(g, 0, sy(0) + 2, '#8a7050', W, 8);
      // Posts and rungs
      px(g, LADDER_L - 4, sy(RUNGS[TOP] + 8), LOG, 4, RUNGS[TOP] + 8);
      px(g, LADDER_R, sy(RUNGS[TOP] + 8), LOG, 4, RUNGS[TOP] + 8);
      for (const h of RUNGS) {
        px(g, LADDER_L - 4, sy(h), LOG, LADDER_R - LADDER_L + 8, 3);
        px(g, LADDER_L - 4, sy(h), LOG_LIGHT, LADDER_R - LADDER_L + 8, 1);
      }
      // Height marks on the left post
      for (let ft = 10; ft <= 30; ft += 10) {
        const y = sy(ft / FT_PER_PX);
        px(g, 2, y, '#f0f0f0', 6, 1);
        drawPixelText(g, String(ft), 10, y - 2, '#f0f0f0');
      }

      const onTop = S && ['top', 'over', 'down', 'drop', 'done'].includes(S.mode) && phase === 'run';
      if (onTop) {
        drawSitter(sy);
      } else {
        const sway = S && S.mode === 'hang' ? swayS() * SWAY_PX : 0;
        const handY = sy(cy) + 1;
        const leftY = S && S.stage === 1 ? sy(RUNGS[S.rung + 1]) + 1 : handY;
        drawHanger(MID + sway, handY, leftY);
      }

      if (S && S.mode === 'hang') {
        const left = nextHand() === 'KeyJ';
        const green = handGreen();
        drawKeyBox(g, left ? 24 : 136, 22, left ? 'J' : 'L', green ? 'NOW!' : left ? 'LEFT' : 'RIGHT', green ? GO : ACCENT);
      } else if (S && S.mode === 'top') {
        drawKeyBox(g, 136, 22, 'I', 'OVER', GO);
      } else if (S && S.mode === 'down') {
        drawKeyBox(g, 136, 22, 'K', 'DOWN', GO);
      }
    }

    /** Climber seen from behind, hanging by the hands; sway moves the body under the hands */
    function drawHanger(cx, handY, leftY) {
      const camo = '#5f7a34';
      const dark = '#3d4f22';
      const lx = MID - 6;
      const rx = MID + 6;
      const by = handY + 4;
      const bx = Math.round(cx);
      drawLine(g, bx - 3, by + 4, lx, leftY, camo, 2);
      drawLine(g, bx + 3, by + 4, rx, handY, camo, 2);
      px(g, lx - 1, leftY - 1, me.skin, 3, 2);
      px(g, rx - 1, handY - 1, me.skin, 3, 2);
      px(g, bx - 2, by, '#4d5a28', 5, 3);
      px(g, bx - 1, by + 3, me.skin, 3, 1);
      px(g, bx - 3, by + 4, camo, 7, 8);
      px(g, bx - 3, by + 12, dark, 3, 6);
      px(g, bx + 1, by + 12, dark, 3, 6);
      px(g, bx - 3, by + 18, EYE, 3, 1);
      px(g, bx + 1, by + 18, EYE, 3, 1);
    }

    /** Over the top log and climbing down the far side (seen from behind, on the rung) */
    function drawSitter(sy) {
      const cy = climberWorldY();
      const top = S.mode === 'over' ? lerp(RUNGS[TOP], RUNGS[TOP] + 6, Math.sin(Math.PI * clamp(S.modeT / 700, 0, 1))) : cy;
      const y = sy(top) - 12;
      px(g, MID - 2, y, '#4d5a28', 5, 3);
      px(g, MID - 1, y + 3, me.skin, 3, 1);
      px(g, MID - 3, y + 4, '#5f7a34', 7, 8);
      px(g, MID - 6, y + 4, me.skin, 3, 2);
      px(g, MID + 4, y + 4, me.skin, 3, 2);
      px(g, MID - 3, y + 12, '#3d4f22', 3, 4);
      px(g, MID + 1, y + 12, '#3d4f22', 3, 4);
    }

    function renderSlide() {
      sky();
      // Pool
      px(g, 0, 60, '#d8d0b8', W, 2);
      for (let y = 62; y < H; y++) px(g, 0, y, y % 4 === 0 ? '#5aa8d8' : '#3a88c0', W, 1);
      for (let x = (Math.floor(t / 90) % 12); x < W; x += 12) px(g, x, 64 + (x % 3), '#9ad0f0', 4, 1);
      // Tower and far post
      px(g, 0, 14, LOG, 10, 46);
      px(g, 0, 14, LOG_LIGHT, 10, 2);
      px(g, 150, 26, LOG, 10, 34);
      // Rope
      for (let x = 8; x < 152; x++) px(g, x, Math.round(ropeY(x)), '#c8b080');

      if (R.mode === 'fall' || (R.mode === 'end' && result.slideFell)) {
        const k = clamp(R.modeT / 500, 0, 1);
        const x = slideX();
        const y = lerp(ropeY(x) + 4, 62, k * k);
        if (k < 1) drawRopeBody(x, y, 0);
        else {
          px(g, x - 6, 60, '#e8f4ff', 12, 2);
          px(g, x - 3, 57, '#e8f4ff', 2, 3);
          px(g, x + 2, 56, '#e8f4ff', 2, 4);
          px(g, x - 1, 62, '#4d5a28', 4, 2);
        }
      } else {
        const swing = R.sway * 6 * Math.sin(t / 260) + 1.5 * Math.sin(t / 700);
        drawRopeBody(slideX(), ropeY(slideX()), swing);
        if (R.mode === 'hang') {
          const green = slideGreen();
          const left = R.nextHand === 'KeyJ';
          drawKeyBox(g, clamp(slideX(), 20, W - 20), 45, left ? 'J' : 'L', green ? 'NOW!' : 'STEADY', green ? GO : '#c8c8b0');
        }
      }
      // Sway bar
      px(g, 4, 4, EYE, 40, 5);
      px(g, 5, 5, R.sway > 0.7 ? RED : R.sway > 0.4 ? ACCENT : GO, Math.round(38 * clamp(R.sway, 0, 1)), 3);
      drawPixelText(g, 'SWAY', 47, 4, EYE);
    }

    /** Side view: hands on the rope at (x, y), body swinging below by `swing` px */
    function drawRopeBody(x, y, swing) {
      const camo = '#5f7a34';
      const hx = Math.round(x);
      const hy = Math.round(y);
      const bx = Math.round(x + swing);
      px(g, hx - 3, hy, me.skin, 2, 2);
      px(g, hx + 2, hy, me.skin, 2, 2);
      drawLine(g, hx - 2, hy + 1, bx, hy + 6, camo, 2);
      drawLine(g, hx + 3, hy + 1, bx, hy + 6, camo, 2);
      px(g, bx - 2, hy + 3, '#4d5a28', 5, 2);
      px(g, bx - 1, hy + 5, me.skin, 3, 2);
      drawLine(g, bx, hy + 7, Math.round(bx + swing * 0.4), hy + 14, camo, 3);
      drawLine(g, Math.round(bx + swing * 0.4), hy + 14, Math.round(bx + swing * 0.8) + 2, hy + 20, '#3d4f22', 2);
    }

    function render() {
      if (scene === 'slide' && R) renderSlide();
      else renderStairs();
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: clamp(MID - w / 2, 1, W - w - 1), y: scene === 'slide' ? 10 : 2, tailX: MID, color: say.color });
      }
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (scene === 'slide') {
        if (R.mode !== 'hang') return R.mode === 'across' ? 'Across!' : 'Into the water...';
        return `Next hand: <strong>${R.nextHand === 'KeyJ' ? 'J' : 'L'}</strong>. Press when the box turns <strong>green</strong>. Rushing builds sway.`;
      }
      if (!S) return '';
      if (S.mode === 'top') return 'At the top: press <strong>I</strong> to swing over the top log.';
      if (S.mode === 'down' || S.mode === 'drop' || S.mode === 'over') return 'Climb down: <strong>K</strong> for each rung.';
      if (S.mode === 'slip') return 'Slipped. Hang on...';
      const k = nextHand() === 'KeyJ' ? '<strong>J</strong> (left hand)' : '<strong>L</strong> (right hand)';
      return `Next: ${k}. Wait for your swing to bring it to the rung, then press on <strong>green</strong>.`;
    }

    function updateHud() {
      if (done || phase === 'brief') return;
      setStatus(`${phase === 'practice' ? 'Practice' : scene === 'slide' ? 'Slide for Life' : 'Stairway to Heaven'}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        if (phase === 'practice') ui.progress.textContent = 'Instruction period · not scored';
        else if (scene === 'slide') ui.progress.textContent = `${(time / 1000).toFixed(1)} s / par ${PAR_MS / 1000} s · rope ${Math.round(100 * R.step / ROPE_STEPS)}%`;
        else ui.progress.textContent = `${(time / 1000).toFixed(1)} s / par ${PAR_MS / 1000} s · height ${Math.round(climberWorldY() * FT_PER_PX)} ft · slips ${result.slips}`;
      }
      if (scene === 'slide' && R) setMeter(ui, 1 - clamp(R.sway, 0, 1));
      else if (S) setMeter(ui, S.grip);
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'practice' && phase !== 'run') return;
      if (phase === 'run') time += dt;
      if (scene === 'slide') updateSlide(dt);
      else updateStairs(dt);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if (phase !== 'practice' && phase !== 'run') return;
      if (scene === 'slide') slidePress(e.code);
      else stairPress(e.code);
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
      const stairScore = result.washedOut ? 0 : Math.max(0, 1 - 0.15 * result.slips);
      const slideScore = result.slideFell ? 0.3 * result.slideP : 1;
      const timeScore = clamp(1 - Math.max(0, time - PAR_MS) / (PAR_MS * 0.6) * 0.7, 0.3, 1);
      const score = 0.45 * stairScore + 0.35 * slideScore + 0.2 * timeScore;
      const lostFt = Math.round(result.lostPx * FT_PER_PX);
      setStatus(`Course complete · ${(time / 1000).toFixed(1)} s (par ${PAR_MS / 1000}) · ${result.slips} slips (${lostFt} ft lost) · Slide for Life: ${result.slideFell ? 'fell in' : 'across'}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['strength', 'dexterity'], {
          ms: Math.round(time), slips: result.slips, lostFt, slideFell: result.slideFell, score
        }));
      }, 1800);
    }
  });
}

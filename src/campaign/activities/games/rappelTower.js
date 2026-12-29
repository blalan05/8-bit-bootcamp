/**
 * Rappelling: side view of the rappel tower. Call "ON RAPPEL" (Space), go over the edge into the L-shape,
 * then each bounce: Space kick out from the wall (feet set = green), K release the brake hand while you
 * swing out (slide down the rope; earlier = bigger drop), K brake (hand to the small of the back) before
 * your feet come back to the wall. Hit the wall still sliding = keep scraping down, faster, until you brake
 * (K) or the belay man stops you; the ground first = hard landing.
 * Brake before the ground, then Space "OFF RAPPEL". Practice on a 15 ft wall, then the 47 ft tower.
 * Score = control (soft landings, no belay stops, no fumbles) + time against par.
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
const KEYS = ['Space', 'KeyK'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const WOOD = '#8a6038';
const WOOD_DARK = '#6a4428';
const ROPE = '#e0d0a0';

const FT_PX = 2;
const WALL_X = 40;
const GROUND_Y = 74;
const SET_MS = 320;
const SWING_MS = 900;
const SWING_PX = 10;
const RELEASE_END = 0.5;
const SLIDE = 0.03;
const BELAY_MS = 900;
const SCRAPE_MS = 800;
const SCRAPE_ACCEL = 0.00005;
const LOCK_MS = 400;
const OVER_MS = 700;
const CALL_MS = 900;
const PRACTICE_FT = 15;
const TOWER_FT = 47;
const PAR_MS = 13000;

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runRappelTower(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Rappelling',
      hint: '<strong>Space</strong> kick out · <strong>K</strong> release the brake hand, then <strong>K</strong> brake before your feet hit the wall · press on <strong>green</strong>'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const brakeK = 0.2 + 0.1 * dexT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let R = null;
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newRun(ft) {
      const top = ft * FT_PX;
      return {
        top, h: top, mode: 'top', modeT: 0, lockMs: 0, sliding: false, braked: true,
        time: 0, bounces: 0, soft: 0, slams: 0, belays: 0, wasted: 0, fumbles: 0, hard: false
      };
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
      showBrief('Rappelling: brake hand', [
        'Your <strong>brake hand</strong> controls the rope. Behind your back = braked, you hang still. Out to the side = the rope slides and you drop.',
        'At the top press <strong>Space</strong> to call "ON RAPPEL!" Then each bounce: <strong>Space</strong> kick out from the wall, <strong>K</strong> release the brake as you swing out, <strong>K</strong> brake again before your feet come back to the wall. Each box turns <strong>green</strong> when it is time.',
        'Forget to brake and you <strong>keep going down</strong>, scraping down the wall faster and faster. Slap <strong>K</strong> to brake, or the belay man has to stop you; if the ground comes first, it is a hard landing. At the bottom, <strong>Space</strong> to call "OFF RAPPEL!"',
        `Practice: the ${PRACTICE_FT} ft wall.`
      ], () => {
        phase = 'practice';
        R = newRun(PRACTICE_FT);
        speak('HOOK UP! CALL IT!', 1200);
      });
    }

    function briefRun() {
      showBrief('Rappel tower: for the record', [
        `The ${TOWER_FT} ft tower. Release earlier for a bigger drop (fewer bounces, faster), but you must still brake before the wall. Brake before the ground too.`,
        `Par is ${PAR_MS / 1000} seconds. Most of your score is control: soft landings, no belay stops, proper calls.`
      ], () => {
        phase = 'run';
        R = newRun(TOWER_FT);
        speak('HOOK UP! CALL IT!', 1200);
      });
    }

    // ------------------------------------------------------------------ rules

    const swingK = () => clamp(R.modeT / SWING_MS, 0, 1);
    const out = () => (R.mode === 'swing' ? Math.sin(Math.PI * swingK()) * SWING_PX : 0);
    const releaseGreen = () => R.mode === 'swing' && R.braked && swingK() < RELEASE_END && R.lockMs <= 0;
    const brakeGreen = () => R.mode === 'swing' && R.sliding && swingK() >= 1 - brakeK;
    const kickGreen = () => R.mode === 'set' && R.modeT >= SET_MS && R.lockMs <= 0;

    function setMode(mode) {
      R.mode = mode;
      R.modeT = 0;
    }

    function fumble(text) {
      if (phase === 'run') R.fumbles++;
      R.lockMs = LOCK_MS;
      flashResult(ui, 'miss', text);
    }

    function press(code) {
      if (R.mode === 'top') {
        if (code === 'Space') {
          setMode('call');
          speak('ON RAPPEL!', CALL_MS);
        }
        return;
      }
      if (R.mode === 'bottom') {
        if (code === 'Space') {
          setMode('off');
          speak('OFF RAPPEL!', 1200);
          flashResult(ui, 'hit', 'OFF RAPPEL');
        }
        return;
      }
      if (R.mode === 'set') {
        if (code !== 'Space') return;
        if (!kickGreen()) return fumble('FEET NOT SET: WAIT FOR GREEN');
        setMode('swing');
        return;
      }
      if (R.mode === 'scrape') {
        if (code !== 'KeyK') return;
        R.sliding = false;
        R.braked = true;
        flashResult(ui, 'hit', 'BRAKED LATE');
        afterStop();
        return;
      }
      if (R.mode !== 'swing' || code !== 'KeyK') return;
      if (R.braked) {
        if (!releaseGreen()) return;
        R.braked = false;
        R.sliding = true;
        return;
      }
      R.sliding = false;
      R.braked = true;
      flashResult(ui, 'hit', brakeGreen() ? 'BRAKED' : 'BRAKED EARLY');
    }

    function land() {
      R.bounces++;
      if (R.sliding) {
        if (phase === 'run') R.slams++;
        setMode('scrape');
        speak('BRAKE! BRAKE!', 1000, RED);
        flashResult(ui, 'miss', 'HIT THE WALL SLIDING');
        return;
      }
      if (!R.dropped) {
        if (phase === 'run') R.wasted++;
        flashResult(ui, 'miss', 'NO DROP: RELEASE AS YOU SWING OUT');
      } else if (phase === 'run') R.soft++;
      R.dropped = false;
      if (R.h <= 4 * FT_PX) {
        setMode('walk');
        return;
      }
      setMode('set');
    }

    function afterStop() {
      R.dropped = false;
      if (R.h <= 4 * FT_PX) setMode('walk');
      else setMode('set');
    }

    function hardLanding() {
      R.h = 0;
      R.hard = true;
      R.sliding = false;
      setMode('bottom');
      speak('HARD LANDING! CORPSMAN UP!', 1600, RED);
      flashResult(ui, 'miss', 'HARD LANDING');
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (!R || (phase !== 'practice' && phase !== 'run')) return;
      if (R.mode !== 'done') R.time += dt;
      R.modeT += dt;
      R.lockMs -= dt;
      if (R.mode === 'call' && R.modeT >= CALL_MS) {
        setMode('belayCall');
        speak('ON BELAY!', CALL_MS);
      } else if (R.mode === 'belayCall' && R.modeT >= CALL_MS) {
        setMode('over');
      } else if (R.mode === 'over' && R.modeT >= OVER_MS) {
        R.h = R.top - 2;
        setMode('set');
        speak('KICK OUT!', 900);
      } else if (R.mode === 'swing') {
        if (R.sliding) {
          R.h -= SLIDE * dt;
          R.dropped = true;
          if (R.h < 6 * FT_PX && !R.warned) {
            R.warned = true;
            speak('GROUND! BRAKE!', 900, RED);
          }
          if (R.h <= 0) return hardLanding();
        }
        if (R.modeT >= SWING_MS) land();
      } else if (R.mode === 'scrape') {
        // Out of control down the wall, speeding up, until you brake or the belay man stops you
        R.h -= (SLIDE + SCRAPE_ACCEL * Math.min(R.modeT, 700)) * dt;
        if (R.h <= 0) return hardLanding();
        if (R.modeT >= SCRAPE_MS) {
          R.sliding = false;
          R.braked = true;
          if (phase === 'run') R.belays++;
          setMode('belay');
          speak('BELAY! BELAY!', 1300, RED);
          flashResult(ui, 'miss', 'BELAY MAN STOPPED YOU');
        }
      } else if (R.mode === 'belay' && R.modeT >= BELAY_MS) {
        afterStop();
      } else if (R.mode === 'walk') {
        R.h = Math.max(0, R.h - 0.02 * dt);
        if (R.h <= 0) {
          setMode('bottom');
          speak('ON THE DECK! CALL IT!', 1200);
        }
      } else if (R.mode === 'off' && R.modeT >= 1200) {
        setMode('done');
        if (phase === 'practice') {
          speak('GOOD. NOW THE BIG TOWER.', 1500);
          briefRun();
        } else finish();
      }
    }

    // ------------------------------------------------------------------ render

    function render() {
      for (let y = 0; y < H; y++) {
        const k = y / H;
        px(g, 0, y, `rgb(${Math.round(lerp(120, 200, k))}, ${Math.round(lerp(170, 215, k))}, ${Math.round(lerp(215, 225, k))})`, W, 1);
      }
      if (!R) return;
      const camY = clamp(R.h - 30, 0, Math.max(0, R.top + 14 - 70));
      const sy = h => Math.round(GROUND_Y - (h - camY));
      // Trees and ground
      for (let x = 0; x < W; x++) {
        const th = 10 + Math.round(4 * Math.sin(x * 0.09) + 2 * Math.sin(x * 0.23));
        px(g, x, sy(th), '#5a7040', 1, th);
      }
      px(g, 0, sy(0), '#8a7050', W, 20);
      px(g, 0, sy(0), '#a08860', W, 1);
      // Tower
      const topY = sy(R.top);
      px(g, 4, topY - 4, WOOD_DARK, 3, sy(0) - topY + 4);
      px(g, 24, topY - 4, WOOD_DARK, 3, sy(0) - topY + 4);
      for (let h = 0; h < R.top; h += 12) drawLine(g, 6, sy(h), 25, sy(h + 12), WOOD_DARK, 1);
      px(g, WALL_X - 6, topY, WOOD, 6, sy(0) - topY);
      for (let y = topY; y < sy(0); y += 4) px(g, WALL_X - 6, y, WOOD_DARK, 6, 1);
      px(g, 2, topY - 2, WOOD, WALL_X, 3);
      px(g, 2, topY - 10, WOOD_DARK, 2, 8);
      px(g, 2, topY - 10, WOOD_DARK, 20, 1);
      // Height marks
      for (let ft = 10; ft < R.top / FT_PX; ft += 10) {
        const y = sy(ft * FT_PX);
        px(g, WALL_X, y, '#f0f0f0', 3, 1);
        drawPixelText(g, String(ft), WALL_X + 4, y - 2, '#f0f0f0');
      }

      // Rope: anchor at the top edge, through the recruit, down to the belay man
      const anchor = [WALL_X - 2, topY - 1];
      const belayer = [WALL_X + 32, sy(0)];
      const pose = recruitPose(sy, topY);
      drawLine(g, anchor[0], anchor[1], pose.hip[0], pose.hip[1], ROPE, 1);
      drawLine(g, pose.brake[0], pose.brake[1], belayer[0] - 2, belayer[1] - 10, ROPE, 1);
      drawRecruit(pose);
      drawBelayer(belayer, R.mode === 'belay');

      // Key boxes
      const bx = 128;
      if (R.mode === 'top') drawKeyBox(g, bx, 18, 'SPACE', 'CALL IT', GO);
      else if (R.mode === 'bottom') drawKeyBox(g, bx, 18, 'SPACE', 'OFF RAPPEL', GO);
      else if (R.mode === 'set') {
        const green = kickGreen();
        drawKeyBox(g, bx, 18, 'SPACE', green ? 'KICK!' : 'SET FEET', R.lockMs > 0 ? '#ff7a7a' : green ? GO : ACCENT);
      } else if (R.mode === 'swing') {
        if (R.braked && swingK() < RELEASE_END) drawKeyBox(g, bx, 18, 'K', 'RELEASE', GO);
        else if (R.sliding) drawKeyBox(g, bx, 18, 'K', brakeGreen() ? 'BRAKE!' : 'BRAKE', brakeGreen() ? GO : ACCENT);
      } else if (R.mode === 'scrape') {
        drawKeyBox(g, bx, 18, 'K', 'BRAKE!', Math.floor(t / 120) % 2 ? RED : GO);
        const fx = WALL_X + 1;
        const fy = sy(R.h);
        for (let i = 0; i < 4; i++) px(g, fx + (i % 2) * 2, fy - 4 - i * 3 - Math.floor(t / 40) % 3, '#c8a878', 1, 1);
      }
      // Drop gauge while sliding
      if (R.sliding && R.mode === 'swing') {
        px(g, bx - 15, 36, EYE, 30, 3);
        px(g, bx - 14, 37, swingK() >= 1 - brakeK ? GO : ACCENT, Math.round(28 * swingK()), 1);
        px(g, bx - 14 + Math.round(28 * (1 - brakeK)), 35, EYE, 1, 5);
      }

      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        const ax = R.mode === 'belayCall' || R.mode === 'belay' ? belayer[0] : pose.hip[0];
        drawBubble(g, say.text, { x: clamp(ax - w / 2, 1, W - w - 1), y: 2, tailX: ax, color: say.color });
      }
    }

    /** Feet, hip, shoulder, head and brake-hand points on screen */
    function recruitPose(sy, topY) {
      if (R.mode === 'top' || R.mode === 'call' || R.mode === 'belayCall') {
        const fy = topY - 3;
        return { stand: true, feet: [WALL_X - 4, fy], hip: [WALL_X - 4, fy - 6], shoulder: [WALL_X - 5, fy - 12], brake: [WALL_X - 2, fy - 5] };
      }
      if (R.mode === 'over') {
        const k = clamp(R.modeT / OVER_MS, 0, 1);
        const fy = topY - 3 + k * 4;
        return { feet: [WALL_X - 2 + k * 2, fy], hip: [lerp(WALL_X - 4, WALL_X + 8, k), lerp(fy - 6, fy - 2, k)], shoulder: [lerp(WALL_X - 5, WALL_X + 11, k), lerp(fy - 12, fy - 10, k)], brake: [WALL_X + 10, fy] };
      }
      if (R.h <= 0 || R.mode === 'bottom' || R.mode === 'off' || R.mode === 'done') {
        const fy = sy(0) - 1;
        return { stand: true, feet: [WALL_X + 6, fy], hip: [WALL_X + 7, fy - 6], shoulder: [WALL_X + 8, fy - 12], brake: [WALL_X + 10, fy - 5] };
      }
      const fx = WALL_X + out();
      const fy = sy(R.h);
      const hip = [fx + 9, fy - 2];
      const shoulder = [hip[0] + 3, hip[1] - 8];
      const brake = R.braked && R.mode !== 'belay' ? [hip[0] + 2, hip[1] + 1] : [hip[0] + 6, hip[1] + 4];
      return { feet: [fx, fy], hip, shoulder, brake };
    }

    function drawRecruit(p) {
      const camo = '#5f7a34';
      const dark = '#3d4f22';
      const [fx, fy] = p.feet.map(Math.round);
      const [hx, hy] = p.hip.map(Math.round);
      const [sx, sy2] = p.shoulder.map(Math.round);
      drawLine(g, fx, fy, hx, hy, dark, 2);
      px(g, fx - 1, fy - 2, '#3a2a1a', 2, 4);
      drawLine(g, hx, hy, sx, sy2, camo, 3);
      px(g, sx - 2, sy2 - 5, me.skin, 4, 4);
      px(g, sx - 3, sy2 - 6, '#4d5a28', 6, 2);
      // Guide hand up the rope, brake hand at the back or out to the side
      drawLine(g, sx, sy2 + 1, sx - 3, sy2 - 3, camo, 1);
      px(g, sx - 4, sy2 - 4, '#2a2a2a', 2, 2);
      const [bx, by] = p.brake.map(Math.round);
      drawLine(g, sx, sy2 + 2, bx, by, camo, 1);
      px(g, bx - 1, by - 1, '#2a2a2a', 2, 2);
      px(g, hx - 1, hy - 1, '#c0c0c8', 2, 2);
    }

    function drawBelayer([x, y], hauling) {
      const lean = hauling ? 2 : 0;
      drawLine(g, x, y - 6, x - 1, y - 1, '#3d4f22', 2);
      drawLine(g, x, y - 6, x + 1, y - 1, '#3d4f22', 2);
      px(g, x - 2 + lean, y - 12, '#556b2f', 4, 7);
      px(g, x - 1 + lean, y - 15, '#a07050', 3, 3);
      px(g, x - 2 + lean, y - 16, '#4d5a28', 5, 2);
      px(g, x - 3 + lean, y - 10, '#2a2a2a', 2, 2);
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (!R) return '';
      switch (R.mode) {
        case 'top': return 'Hooked up at the top. Press <strong>Space</strong> to call "ON RAPPEL!"';
        case 'call': case 'belayCall': return 'Wait for the belay man...';
        case 'over': return 'Back over the edge into the L-shape: legs straight, feet on the wall.';
        case 'set': return 'Feet on the wall, braked. <strong>Space</strong> to kick out when the box turns <strong>green</strong>.';
        case 'swing':
          if (R.braked && swingK() < RELEASE_END) return 'Swinging out: <strong>K</strong> to release the brake hand and drop. Earlier = bigger drop.';
          if (R.sliding && R.h < 10 * FT_PX) return 'Sliding close to the ground: <strong>K</strong> brake now!';
          if (R.sliding) return 'Sliding! <strong>K</strong> to brake before your feet hit the wall (bar turns <strong>green</strong> = brake now).';
          return 'Braked. Feet back to the wall...';
        case 'scrape': return 'Out of control down the wall! <strong>K</strong> BRAKE NOW!';
        case 'belay': return 'The belay man pulled the rope tight and stopped you. Safety violation.';
        case 'walk': return 'Walking down the last few feet...';
        case 'bottom': return 'On the deck. Press <strong>Space</strong> to call "OFF RAPPEL!"';
        default: return '';
      }
    }

    function updateHud() {
      if (done || phase === 'brief' || !R) return;
      setStatus(`${phase === 'practice' ? 'Practice wall' : 'Rappel tower'}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${(R.time / 1000).toFixed(1)} s / par ${PAR_MS / 1000} s · height ${Math.round(R.h / FT_PX)} ft · bounces ${R.bounces}`;
      }
      setMeter(ui, R.top ? R.h / R.top : 0);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if ((phase === 'practice' || phase === 'run') && R) press(e.code);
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
      const control = clamp(1 - 0.2 * R.slams - 0.25 * R.belays - 0.5 * (R.hard ? 1 : 0) - 0.08 * R.fumbles - 0.05 * R.wasted, 0, 1);
      const timeScore = clamp(1 - Math.max(0, R.time - PAR_MS) / (PAR_MS * 0.6) * 0.7, 0.3, 1);
      const score = 0.75 * control + 0.25 * timeScore;
      setStatus(`Rappel complete · ${(R.time / 1000).toFixed(1)} s (par ${PAR_MS / 1000}) · ${R.bounces} bounces · ${R.soft} soft · ${R.slams} lost control · ${R.belays} belay stops${R.hard ? ' · hard landing' : ''}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity'], {
          ms: Math.round(R.time), bounces: R.bounces, soft: R.soft, slams: R.slams, belays: R.belays, hard: R.hard, fumbles: R.fumbles, score
        }));
      }, 1800);
    }
  });
}

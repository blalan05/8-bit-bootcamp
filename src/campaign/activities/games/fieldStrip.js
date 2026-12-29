/**
 * Weapons Maintenance: field strip an M16A4 on the armory mat. The rifle lies in profile on a green mat; A / D
 * move the highlight between parts and pins (or click one), Space works it. Every part is always selectable, so
 * knowing the next one is the test. Wrong part = D.I. correction + time penalty; touching the takedown pin before
 * the weapon is cleared = safety violation (restart clearing). Removed parts are laid out on the mat left to right.
 * Practice: clear the weapon. Record: clear, strip, reassemble in reverse, functions check.
 * Score = accuracy (no wrong parts, no safety violations) + time against par.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp } from '../lib/pixelArt.js';
import { drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage, canvasPoint } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['KeyA', 'KeyD', 'Space'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const MAT = '#3d6b45';
const MAT_LINE = '#356040';
const METAL = '#2a2a2e';
const STEEL = '#55555c';
const PIN = '#a8a8b0';
const STOCK = '#26262c';
const GRIP = '#34343c';
const HANDGUARD = '#2e2e34';
const MAG = '#3c3c44';
const MAG_DARK = '#30303a';

const ACT_MS = 550;
const WRONG_MS = 3000;
const VIOLATION_MS = 10000;
const PAR_MS = 60000;

const LABELS = {
  selector: 'SELECTOR', magazine: 'MAGAZINE', charging: 'CHARGING HANDLE', boltCatch: 'BOLT CATCH',
  chamber: 'CHAMBER', rearPin: 'REAR TAKEDOWN PIN', frontPin: 'FRONT PIVOT PIN', upper: 'UPPER RECEIVER',
  bcg: 'BOLT CARRIER', buffer: 'BUFFER AND SPRING', trigger: 'TRIGGER', fpPin: 'RETAINING PIN',
  firingPin: 'FIRING PIN', camPin: 'CAM PIN', bolt: 'BOLT'
};
const TAKEDOWN = ['rearPin', 'frontPin', 'upper', 'bcg', 'buffer'];

const CLEAR = [
  { id: 'selector', goal: 'Put the weapon on <strong>SAFE</strong>.', wrong: 'FIRST THING: MAKE IT SAFE!', fx: s => { s.safe = true; } },
  { id: 'magazine', goal: 'Remove the source of ammunition.', wrong: 'WHERE DO THE ROUNDS COME FROM, RECRUIT?', fx: s => { s.mag = false; } },
  { id: 'charging', goal: 'Pull the charging handle and lock the bolt to the rear.', wrong: 'OPEN THAT ACTION! LOCK IT TO THE REAR!', fx: s => { s.boltBack = true; } },
  { id: 'chamber', goal: 'Inspect: make sure there is no round in the weapon.', wrong: 'LOOK INSIDE IT, RECRUIT! IS IT EMPTY?', done: 'CHAMBER CLEAR.', fx: s => { s.inspected = true; } },
  { id: 'boltCatch', goal: 'Release the bolt and let it go forward.', wrong: 'RIDE THAT BOLT HOME, RECRUIT!', done: 'WEAPON IS CLEAR.', fx: s => { s.boltBack = false; } }
];
const STRIP = [
  { id: 'rearPin', goal: 'Start separating the receivers.', wrong: 'IT COMES APART AT THE REAR, RECRUIT!', fx: s => { s.pinOut = true; } },
  { id: 'upper', goal: 'Pivot the receivers apart.', wrong: 'OPEN IT UP!', fx: s => { s.open = true; } },
  { id: 'bcg', goal: 'Remove what rides inside the upper receiver.', wrong: 'WHAT RIDES IN THE UPPER? IT COMES OUT FIRST!', fx: s => { s.bcg = 'mat'; } },
  { id: 'charging', goal: 'Remove the part that pulls the carrier back.', wrong: 'NOW THE HANDLE THAT WORKS IT!', fx: s => { s.ch = 'mat'; } },
  { id: 'buffer', goal: 'Remove the parts from the lower receiver and stock.', wrong: 'THE STOCK HAS PARTS IN IT TOO!', fx: s => { s.buffer = 'mat'; } },
  { id: 'fpPin', goal: 'Disassemble the bolt carrier: start with what holds it together.', wrong: 'THE LITTLE PIN HOLDS EVERYTHING! START THERE!', fx: s => { s.fpPin = 'mat'; } },
  { id: 'firingPin', goal: 'Remove what that pin was holding in.', wrong: 'WHAT DID THAT PIN HOLD IN?', fx: s => { s.firingPin = 'mat'; } },
  { id: 'camPin', goal: 'Free the bolt.', wrong: 'THE BOLT IS STILL PINNED, RECRUIT!', fx: s => { s.camPin = 'mat'; } },
  { id: 'bolt', goal: 'Remove the bolt from the carrier.', wrong: 'NOW THE BOLT!', done: 'FIELD STRIPPED.', fx: s => { s.bolt = 'bcg-out'; } }
];
const REVERSE = 'REVERSE ORDER! LAST OUT, FIRST IN!';
const REASSEMBLE = [
  { id: 'bolt', goal: 'Reassemble in reverse order: last part out goes in first.', wrong: REVERSE, fx: s => { s.bolt = 'bcg'; } },
  { id: 'camPin', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.camPin = 'bcg'; } },
  { id: 'firingPin', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.firingPin = 'bcg'; } },
  { id: 'fpPin', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.fpPin = 'bcg'; } },
  { id: 'buffer', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.buffer = 'rifle'; } },
  { id: 'charging', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.ch = 'rifle'; } },
  { id: 'bcg', goal: 'Next part back in.', wrong: REVERSE, fx: s => { s.bcg = 'rifle'; } },
  { id: 'upper', goal: 'Close the receivers.', wrong: REVERSE, fx: s => { s.open = false; } },
  { id: 'rearPin', goal: 'Lock the receivers together.', wrong: REVERSE, done: 'REASSEMBLED. FUNCTIONS CHECK.', fx: s => { s.pinOut = false; } }
];
const CHECK = [
  { id: 'trigger', goal: 'Functions check: on SAFE, squeeze the trigger. The hammer must not fall.', wrong: 'ON SAFE, SQUEEZE THE TRIGGER!', done: 'HAMMER HELD. GOOD.', fx: () => {} },
  { id: 'selector', goal: 'Selector to <strong>SEMI</strong>.', wrong: 'SELECTOR TO SEMI!', fx: s => { s.safe = false; } },
  { id: 'trigger', goal: 'Squeeze the trigger: the hammer must fall.', wrong: 'SQUEEZE IT!', done: 'CLICK. WEAPON IS SERVICEABLE.', fx: s => { s.clicked = true; } }
];
const PRACTICE_STEPS = CLEAR.map(s => ({ ...s, section: 'Clear the weapon' }));
const RECORD_STEPS = [
  ...CLEAR.map(s => ({ ...s, section: 'Clear the weapon' })),
  ...STRIP.map(s => ({ ...s, section: 'Field strip' })),
  ...REASSEMBLE.map(s => ({ ...s, section: 'Reassemble' })),
  ...CHECK.map(s => ({ ...s, section: 'Functions check' }))
];
const CLEAR_COUNT = CLEAR.length;

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runFieldStrip(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Field Strip',
      hint: '<strong>A</strong> / <strong>D</strong> select a part (or click it) · <strong>Space</strong> work it · the right part, in the right order'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const actMs = ACT_MS * (1 - 0.4 * dexT);
    const hintAfter = intT >= 0.5 ? 1 : 2;

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let R = null;
    let sel = 'selector';
    const say = { text: '', ms: 0, bad: false };
    const speak = (text, ms, bad = false) => Object.assign(say, { text, ms, bad });

    function freshRifle() {
      return {
        safe: false, mag: true, boltBack: false, inspected: false, pinOut: false, open: false,
        bcg: 'rifle', ch: 'rifle', buffer: 'rifle', fpPin: 'bcg', firingPin: 'bcg', camPin: 'bcg', bolt: 'bcg', clicked: false
      };
    }

    function newRun(steps) {
      return { steps, idx: 0, rifle: freshRifle(), time: 0, penalty: 0, errors: 0, violations: 0, stepWrong: 0, act: null, over: false };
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
      showBrief('Weapons Maintenance: clear the weapon', [
        'Your M16A4 is on the mat. <strong>A</strong> / <strong>D</strong> move the yellow highlight from part to part (or click a part), <strong>Space</strong> works the highlighted part.',
        'Every part can be picked at any time; knowing which one comes next is the test. The status line tells you <strong>what</strong> to do, not which part. A wrong part = the D.I. corrects you and it costs time.',
        'Before anything comes apart, the weapon must be <strong>cleared</strong>. Practice: clear it.'
      ], () => {
        phase = 'practice';
        R = newRun(PRACTICE_STEPS);
        sel = 'selector';
        speak('CLEAR THAT WEAPON, RECRUIT!', 1600);
      });
    }

    function briefRun() {
      showBrief('Weapons Maintenance: for the record', [
        'Clear the weapon, <strong>field strip</strong> it, <strong>reassemble</strong> it in reverse order, then do a <strong>functions check</strong>.',
        'Touching a takedown pin or pulling parts before the weapon is cleared is a <strong>safety violation</strong>: big penalty, and you clear it again from the start.',
        `Par is ${PAR_MS / 1000} seconds, penalties included. Most of your score is accuracy.`
      ], () => {
        phase = 'run';
        R = newRun(RECORD_STEPS);
        sel = 'selector';
        speak('CLEAR, STRIP, REASSEMBLE. BEGIN!', 1600);
      });
    }

    // ------------------------------------------------------------------ parts on screen

    /** Clickable parts in the current state: id -> rect */
    function hotspots() {
      const s = R.rifle;
      const u = s.open ? -4 : 0;
      const list = [
        { id: 'trigger', x: 87, y: 25, w: 3, h: 3 },
        { id: 'selector', x: 92, y: 20, w: 5, h: 4 },
        { id: 'boltCatch', x: 84, y: 20, w: 4, h: 5 },
        { id: 'frontPin', x: 71, y: 20, w: 4, h: 4 },
        { id: 'rearPin', x: 96, y: 20, w: s.pinOut ? 7 : 4, h: 4 },
        { id: 'chamber', x: 79, y: 14 + u, w: 11, h: 5 },
        { id: 'upper', x: 73, y: 6 + u, w: 22, h: 7 },
        s.mag ? { id: 'magazine', x: 71, y: 26, w: 15, h: 21 } : { id: 'magazine', x: 3, y: 53, w: 14, h: 21 },
        s.ch === 'rifle' ? { id: 'charging', x: 96, y: 11 + u, w: 6, h: 4 } : { id: 'charging', x: 17, y: 54, w: 17, h: 8 },
        s.buffer === 'rifle' ? { id: 'buffer', x: 104, y: 15, w: 18, h: 7 } : { id: 'buffer', x: 114, y: 54, w: 40, h: 12 }
      ];
      if (s.bcg === 'rifle') list.push({ id: 'bcg', x: 88, y: 15 + u, w: 7, h: 4 });
      else {
        list.push({ id: 'bcg', x: 44, y: 55, w: 14, h: 9 });
        list.push(s.bolt === 'bcg' ? { id: 'bolt', x: 35, y: 57, w: 8, h: 7 } : { id: 'bolt', x: 99, y: 56, w: 11, h: 8 });
        list.push(s.camPin === 'bcg' ? { id: 'camPin', x: 41, y: 55, w: 4, h: 4 } : { id: 'camPin', x: 91, y: 56, w: 6, h: 7 });
        list.push(s.fpPin === 'bcg' ? { id: 'fpPin', x: 58, y: 56, w: 3, h: 7 } : { id: 'fpPin', x: 68, y: 55, w: 5, h: 9 });
        list.push(s.firingPin === 'bcg' ? { id: 'firingPin', x: 61, y: 58, w: 6, h: 5 } : { id: 'firingPin', x: 73, y: 62, w: 16, h: 5 });
      }
      return list.sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2));
    }

    function moveSel(dir) {
      const list = hotspots();
      let i = list.findIndex(h => h.id === sel);
      if (i < 0) i = 0;
      sel = list[(i + dir + list.length) % list.length].id;
    }

    // ------------------------------------------------------------------ rules

    const step = () => R.steps[R.idx];

    function act(id) {
      if (!R || R.over || R.act) return;
      const st = step();
      if (!st) return;
      if (id === st.id) {
        R.act = { id, ms: 0 };
        return;
      }
      if (R.idx < CLEAR_COUNT && TAKEDOWN.includes(id)) {
        if (phase === 'run') {
          R.violations++;
          R.penalty += VIOLATION_MS;
        }
        R.idx = 0;
        R.stepWrong = 0;
        R.rifle = freshRifle();
        sel = 'selector';
        speak('SAFETY VIOLATION! YOU NEVER CLEARED THAT WEAPON! START OVER!', 2600, true);
        flashResult(ui, 'miss', phase === 'run' ? `SAFETY VIOLATION +${VIOLATION_MS / 1000} S` : 'SAFETY VIOLATION');
        return;
      }
      R.stepWrong++;
      if (phase === 'run') {
        R.errors++;
        R.penalty += WRONG_MS;
      }
      const hint = R.stepWrong >= hintAfter ? ` THE ${LABELS[st.id]}, RECRUIT!` : '';
      speak(`${st.wrong}${hint}`, 2200, true);
      flashResult(ui, 'miss', phase === 'run' ? `WRONG PART +${WRONG_MS / 1000} S` : 'WRONG PART');
    }

    function completeStep() {
      const st = step();
      st.fx(R.rifle);
      R.act = null;
      R.stepWrong = 0;
      R.idx++;
      if (st.done) speak(st.done, 1400);
      flashResult(ui, 'hit', LABELS[st.id]);
      if (R.idx >= R.steps.length) {
        R.over = true;
        R.endMs = 1600;
      }
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (!R || (phase !== 'practice' && phase !== 'run')) return;
      if (R.over) {
        R.endMs -= dt;
        if (R.endMs <= 0 && !R.ended) {
          R.ended = true;
          if (phase === 'practice') {
            speak('GOOD. NOW THE WHOLE THING.', 1500);
            briefRun();
          } else finish();
        }
        return;
      }
      R.time += dt;
      if (R.act) {
        R.act.ms += dt;
        if (R.act.ms >= actMs) completeStep();
      }
    }

    // ------------------------------------------------------------------ render

    function render() {
      px(g, 0, 0, MAT, W, H);
      for (let x = 0; x < W; x += 10) px(g, x, 0, MAT_LINE, 1, H);
      for (let y = 0; y < H; y += 10) px(g, 0, y, MAT_LINE, W, 1);
      px(g, 0, 50, '#2f5536', W, 1);
      if (!R) return;
      drawRifle(R.rifle);
      drawMat(R.rifle);

      // Highlight and label
      const list = hotspots();
      const h = list.find(x => x.id === sel) ?? list[0];
      const st = step();
      const hintOn = st && R.stepWrong >= hintAfter && !R.act;
      if (hintOn) {
        const c = list.find(x => x.id === st.id);
        if (c) outline(c, GO);
      }
      if (R.act) {
        const c = list.find(x => x.id === R.act.id);
        if (c) {
          outline(c, GO);
          px(g, c.x, c.y + c.h + 1, EYE, c.w, 2);
          px(g, c.x, c.y + c.h + 1, GO, Math.round(c.w * clamp(R.act.ms / actMs, 0, 1)), 2);
        }
      } else if (h && !R.over) outline(h, Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0');
      if (h && !R.over) {
        const label = LABELS[h.id];
        const lw = textWidth(label) + 4;
        px(g, W - lw - 1, 70, EYE, lw, 9);
        drawPixelText(g, label, W - lw + 1, 72, ACCENT);
      }
      drawKeyBox(g, 127, 32, 'A D', 'PICK', ACCENT);
      drawKeyBox(g, 147, 32, 'SPACE', 'WORK', R.act ? '#8a8a9a' : GO);
    }

    function outline(r, color) {
      px(g, r.x - 1, r.y - 1, color, r.w + 2, 1);
      px(g, r.x - 1, r.y + r.h, color, r.w + 2, 1);
      px(g, r.x - 1, r.y - 1, color, 1, r.h + 2);
      px(g, r.x + r.w, r.y - 1, color, 1, r.h + 2);
    }

    /** 30-round magazine: straight at the well, curving gently forward toward the floorplate */
    function drawMagazine(x, y) {
      const len = 17;
      let off = 0;
      for (let r = 0; r < len; r++) {
        off = Math.round(Math.pow(r / len, 1.5) * 4);
        px(g, x - off, y + r, MAG, 9, 1);
        px(g, x - off + 8, y + r, MAG_DARK, 1, 1);
      }
      px(g, x - off - 1, y + len, '#2a2a30', 11, 2);
    }

    /**
     * A2 pistol grip: a solid block raked back one pixel every two rows, a web blending into the receiver
     * at the top, one finger swell on the front strap, flat bottom.
     */
    const GRIP_LEN = 15;
    const GRIP_W = 8;
    function drawGrip(x0, y0) {
      for (let r = 0; r < GRIP_LEN; r++) {
        const k = Math.floor(r / 2);
        let front = x0 + k;
        let w = GRIP_W;
        if (r < 2) w += 2 - r;
        if (r === 6 || r === 7) { front -= 1; w += 1; }
        px(g, front, y0 + r, GRIP, w, 1);
        px(g, front + 1, y0 + r, '#3e3e48', 1, 1);
      }
      const k = Math.floor(GRIP_LEN / 2);
      px(g, x0 + k, y0 + GRIP_LEN, '#1c1c22', GRIP_W, 1);
    }

    /** M16A4 in profile, muzzle left; proportions taken from a reference photo */
    function drawRifle(s) {
      const u = s.open ? -4 : 0;
      // A2 fixed stock: comb in line with the top of the receiver, bottom sloping down to the butt plate
      for (let x = 100; x < 141; x++) {
        const k = (x - 100) / 41;
        const bottom = Math.round(23 + k * 7);
        px(g, x, 14, STOCK, 1, bottom - 14);
      }
      px(g, 100, 14, '#34343a', 41, 1);
      px(g, 120, 17, '#1c1c20', 8, 1);
      px(g, 141, 13, '#18181c', 3, 18);
      px(g, 132, 26, STEEL, 2, 2);
      if (s.buffer !== 'rifle') px(g, 100, 16, '#08080a', 5, 3);
      // Lower receiver, magazine well, magazine
      px(g, 71, 20, METAL, 29, 5);
      px(g, 73, 25, METAL, 12, 2);
      if (s.mag) drawMagazine(76, 27);
      // Trigger guard and trigger, pistol grip right behind the guard
      px(g, 85, 28, METAL, 8, 1);
      px(g, 85, 25, METAL, 1, 3);
      px(g, 88, 25, s.clicked ? GO : '#6a6a70', 1, 2);
      px(g, 89, 27, s.clicked ? GO : '#6a6a70', 1, 1);
      drawGrip(93, 25);
      // Controls and pins
      px(g, 93, 21, s.safe ? '#f0f0f0' : RED, 3, 2);
      px(g, 85, 21, STEEL, 2, 3);
      px(g, 72, 21, PIN, 2, 2);
      px(g, 97, 21, PIN, s.pinOut ? 5 : 2, 2);

      // Upper receiver group (raised when pivoted open)
      // A2 flash hider and barrel
      px(g, 3, 17 + u, METAL, 6, 4);
      px(g, 4, 17 + u, '#18181c', 1, 2);
      px(g, 6, 17 + u, '#18181c', 1, 2);
      px(g, 9, 18 + u, METAL, 17, 2);
      // Front sight base directly in front of the handguard; post tip level with the rear sight; bayonet lug
      px(g, 25, 16 + u, METAL, 6, 6);
      px(g, 26, 13 + u, METAL, 4, 3);
      px(g, 27, 11 + u, METAL, 2, 2);
      px(g, 26, 9 + u, METAL, 1, 2);
      px(g, 29, 9 + u, METAL, 1, 2);
      px(g, 27, 8 + u, '#18181c', 2, 3);
      px(g, 25, 22 + u, METAL, 4, 2);
      // A2 handguard: round, ribbed, front cap and delta ring
      px(g, 31, 15 + u, METAL, 2, 7);
      px(g, 33, 15 + u, HANDGUARD, 35, 7);
      px(g, 33, 15 + u, '#24242a', 35, 1);
      px(g, 33, 21 + u, '#24242a', 35, 1);
      for (let x = 35; x < 67; x += 3) px(g, x, 17 + u, '#1e1e22', 1, 3);
      px(g, 68, 14 + u, METAL, 3, 9);
      // Upper with carry handle and rear sight, ejection port, forward assist, charging handle
      px(g, 71, 14 + u, METAL, 28, 6);
      px(g, 71, 13 + u, '#34343a', 27, 1);
      px(g, 73, 9 + u, '#34343a', 21, 1);
      px(g, 74, 10 + u, '#34343a', 2, 3);
      px(g, 91, 10 + u, '#34343a', 2, 3);
      px(g, 89, 7 + u, '#34343a', 5, 2);
      px(g, 91, 7 + u, '#18181c', 1, 1);
      const portOpen = s.boltBack || s.bcg !== 'rifle';
      px(g, 80, 15 + u, portOpen ? '#08080a' : '#3a3a40', 9, 3);
      if (s.boltBack && s.bcg === 'rifle') px(g, 88, 15 + u, '#8a8a92', 1, 3);
      px(g, 93, 15 + u, '#3a3a40', 3, 3);
      if (s.ch === 'rifle') px(g, 96, 12 + u, STEEL, 5, 2);
      if (s.bcg === 'rifle' && s.open) px(g, 95, 18 + u, '#4a4a50', 4, 2);
      if (s.open) px(g, 71, 16, '#18181c', 2, 4);
    }

    function drawMat(s) {
      if (!s.mag) drawMagazine(10, 54);
      if (s.ch !== 'rifle') {
        px(g, 18, 57, STEEL, 14, 2);
        px(g, 30, 55, STEEL, 3, 6);
      }
      if (s.bcg !== 'rifle') {
        px(g, 42, 58, '#4a4a50', 20, 5);
        px(g, 46, 56, '#4a4a50', 6, 2);
        if (s.bolt === 'bcg') px(g, 36, 59, '#6a6a70', 6, 3);
        else {
          px(g, 100, 58, '#6a6a70', 9, 4);
          px(g, 99, 59, '#8a8a92', 1, 2);
        }
        if (s.camPin === 'bcg') px(g, 42, 56, PIN, 2, 2);
        else px(g, 92, 58, PIN, 3, 3);
        if (s.fpPin === 'bcg') px(g, 59, 57, PIN, 1, 5);
        else px(g, 70, 56, PIN, 1, 6);
        if (s.firingPin === 'bcg') px(g, 62, 60, PIN, 4, 1);
        else {
          px(g, 74, 64, PIN, 14, 1);
          px(g, 84, 63, PIN, 2, 3);
        }
      }
      if (s.buffer !== 'rifle') {
        px(g, 115, 56, '#5a5a60', 10, 4);
        for (let x = 116; x < 152; x += 2) px(g, x, 61, PIN, 1, 4);
        px(g, 116, 63, PIN, 36, 1);
      }
    }

    // ------------------------------------------------------------------ loop

    function updateHud() {
      if (done || phase === 'brief' || !R) return;
      const st = step();
      const words = say.ms > 0 && say.text
        ? `<br><span style="color:${say.bad ? '#ff7a7a' : '#ffd94a'}">D.I.: ${say.text}</span>` : '';
      const head = st ? `${st.section} · step ${R.idx + 1} of ${R.steps.length}` : 'Done';
      const goal = st ? st.goal : 'Complete.';
      setStatus(`${head}<span class="mg-step-hint">${goal}${words}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${((R.time + R.penalty) / 1000).toFixed(1)} s / par ${PAR_MS / 1000} s · ${R.errors} wrong · ${R.violations} safety violations`;
      }
      setMeter(ui, R.idx / R.steps.length);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if ((phase !== 'practice' && phase !== 'run') || !R || R.over || R.act) return;
      if (e.code === 'KeyA') moveSel(-1);
      else if (e.code === 'KeyD') moveSel(1);
      else if (e.code === 'Space') act(sel);
    };
    const onClick = (e) => {
      if ((phase !== 'practice' && phase !== 'run') || !R || R.over || R.act || done) return;
      const p = canvasPoint(stage.canvas, e);
      const hits = hotspots().filter(h => p.x >= h.x - 1 && p.x <= h.x + h.w + 1 && p.y >= h.y - 1 && p.y <= h.y + h.h + 1);
      if (!hits.length) return;
      hits.sort((a, b) => a.w * a.h - b.w * b.h);
      sel = hits[0].id;
      act(sel);
    };
    window.addEventListener('keydown', onDown);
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
      const total = R.time + R.penalty;
      const accuracy = clamp(1 - 0.06 * R.errors - 0.3 * R.violations, 0, 1);
      const timeScore = clamp(1 - Math.max(0, total - PAR_MS) / (PAR_MS * 0.6) * 0.7, 0.3, 1);
      const score = 0.7 * accuracy + 0.3 * timeScore;
      setStatus(`Field strip complete · ${(total / 1000).toFixed(1)} s (par ${PAR_MS / 1000}) · ${R.errors} wrong parts · ${R.violations} safety violations`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        stage.canvas.removeEventListener('click', onClick);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence', 'dexterity'], {
          ms: Math.round(total), errors: R.errors, violations: R.violations, score,
          correct: RECORD_STEPS.length, total: RECORD_STEPS.length
        }));
      }, 1800);
    }
  });
}

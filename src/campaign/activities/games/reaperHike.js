/**
 * The Reaper. The last hill of the Crucible, side view at dawn. Three pitches and two shelves. Hold W to climb;
 * let go on a pitch and you slide back a step. S braces on a shelf, the only place stamina comes back. Stamina
 * starts already spent. On the last pitch Okafor stalls: get close and hold I to haul him (leadership makes the
 * haul cheaper and his hold longer). Walk past him and he slides to the bottom and waits. Hold S to walk
 * back down and haul him. Hit zero stamina
 * and he can drag you to the crest only if you hauled him first. Both of you up top, and the series drill
 * instructor puts the Eagle, Globe, and Anchor in your hand.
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
const KEYS = ['KeyW', 'KeyS', 'KeyI', 'Space'];
const EYE = '#14141f';
const TXT = '#2a1810';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const GOLD = '#e8c040';
const CAMO = '#4e5840';
const CAMO_D = '#3a4030';
const PACK = '#5a6040';
const PACK_D = '#3e442c';
const HELM = '#3e4634';
const BOOT = '#2a2420';
const RIFLE = '#1a1614';
const DIRT = '#b08458';
const DIRT_D = '#8a623c';
const DIRT_F = '#c49a68';

const BASE = 30;
const MPX = 3.4;
const PSX = 26;
const ELEV_PX = 1.45;
const STAM_START = 76;
const STAM_CAP = 84;
const BRACE_RATE = 8;
const STEP = 2.2;
const SLIDE_V = 3;
const DESCEND_V = 2.3;
const LEAD = 4.2;
const SEE_STALL = 9;
const HAUL_MS = 1600;
const HAUL_BEHIND = 2.4;
const PASS_GAP = 1.5;
const BUDDY_SLIDE_V = 3.6;

const RUN = [
  { kind: 'pitch', from: 0, to: 18, grade: 0.65 },
  { kind: 'shelf', from: 18, to: 26, grade: 0 },
  { kind: 'pitch', from: 26, to: 44, grade: 0.85 },
  { kind: 'shelf', from: 44, to: 52, grade: 0 },
  { kind: 'pitch', from: 52, to: 72, grade: 1.05, stall: 61 },
  { kind: 'crest', from: 72, to: 84, grade: 0 }
];
const PRACTICE = [
  { kind: 'pitch', from: 0, to: 12, grade: 0.8 },
  { kind: 'shelf', from: 12, to: 20, grade: 0 },
  { kind: 'pitch', from: 20, to: 34, grade: 1, stall: 26 },
  { kind: 'crest', from: 34, to: 44, grade: 0 }
];

const segAt = (course, d) => course.find(seg => d >= seg.from && d < seg.to) || course[course.length - 1];
const gradeAt = (course, d) => segAt(course, d).grade || 0;
const crestOf = course => course.find(seg => seg.kind === 'crest');
const stallOf = course => course.find(seg => seg.stall != null);

function elev(course, d) {
  let h = 0;
  for (const seg of course) {
    if (d <= seg.from) break;
    h += (Math.min(d, seg.to) - seg.from) * (seg.grade || 0);
  }
  return h;
}

function climbV(grade) {
  if (grade < 0.15) return 2.05;
  return Math.max(1.02, 1.95 - grade * 0.8);
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runReaperHike(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'The Reaper',
      hint: '<strong>W</strong> climb · <strong>S</strong> brace on the flat, or walk back down · <strong>I</strong> haul the man who stalls'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = avgStatT(character, ['endurance']);
    const ldrT = avgStatT(character, ['leadership']);
    const drainMul = 1.28 - 0.45 * endT;
    const haulCost = 24 - 12 * ldrT;
    const windowMs = 6500 + 5000 * ldrT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let R = null;
    const held = { KeyW: false, KeyS: false, KeyI: false };
    const say = { text: '', ms: 0, color: EYE, who: 'you' };
    const speak = (text, ms, color = EYE, who = 'you') => Object.assign(say, { text, ms, color, who });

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
      'This is the last hill. You start it already spent: the stamina bar is not full, and it will not fill.',
      '<strong>Hold W</strong> to climb. The steeper the pitch, the slower you go and the faster stamina drains. Let go on a pitch and you <strong>slide back a step</strong>.',
      '<strong>Hold S</strong> on a flat shelf to brace. Stamina comes back only there. <strong>Hold S</strong> on the steep to walk back down.',
      'On the last pitch <strong>Okafor stalls</strong>. Close up and <strong>hold I</strong> to haul him. It costs stamina. Leadership makes the haul cheaper and gives you longer before he loses his grip.',
      'Walk past him and he slides to the bottom of that pitch and waits. <strong>Hold S</strong> to go back down and haul him. If your stamina hits zero, he can drag you the rest of the way <strong>only if you hauled him</strong>.',
      'Both of you on the crest, and the series drill instructor has the Eagle, Globe, and Anchor.'
    ];

    function briefPractice() {
      showBrief('The Reaper: walk-through', [
        ...RULES,
        'One pitch, one shelf, one stall. Nothing counts. Brace on the shelf, then haul Okafor.'
      ], () => start(true));
    }

    function briefRun() {
      showBrief('The Reaper', [
        'Three pitches. Two shelves. Okafor stalls on the last face.',
        ...RULES
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      const course = isPractice ? PRACTICE : RUN;
      R = {
        course,
        d: 0,
        stam: isPractice ? 88 : STAM_START,
        sliding: 0,
        slideArmed: false,
        bracing: false,
        climbing: false,
        descending: false,
        hauling: false,
        haulMs: 0,
        helped: false,
        rescued: false,
        lost: false,
        down: false,
        stallTold: false,
        braceTold: false,
        steepTold: false,
        stepTold: false,
        ceremonyMs: 0,
        buddy: { d: 4, state: 'climb', left: 0 },
        rios: { d: 7 },
        kim: { d: 0 },
        over: false,
        afterMs: 0
      };
      setStatus('...');
      replyRow.innerHTML = '';
      speak(isPractice ? 'UP THE HILL.' : 'LAST HILL. MOVE.', 1600, EYE, 'rios');
    }

    const crest = () => crestOf(R.course);
    const stallSeg = () => stallOf(R.course);
    const flat = d => segAt(R.course, d).kind !== 'pitch';

    function drainRate(grade) {
      if (grade < 0.15) return 0.35 * drainMul;
      return (0.65 + grade * 1.2) * drainMul;
    }

    const recoverable = () => ['stall', 'slide', 'bottom'].includes(R.buddy.state);

    function inHaulRange() {
      const b = R.buddy;
      if (!recoverable()) return false;
      return Math.abs(R.d - b.d) <= HAUL_BEHIND && R.d <= b.d + 0.8;
    }

    // ------------------------------------------------------------------ the squad

    function updateSquad(dt) {
      const s = dt / 1000;
      const b = R.buddy;
      const stall = stallSeg();
      const top = crest().from;

      if (b.state === 'climb') {
        const cap = Math.min(stall.stall, R.d + LEAD);
        if (b.d < cap) b.d = Math.min(cap, b.d + climbV(gradeAt(R.course, b.d)) * s);
        if (b.d >= stall.stall - 0.08 && R.d > stall.stall - SEE_STALL) {
          b.state = 'stall';
          b.d = stall.stall;
          b.left = practice ? 14000 : windowMs;
          if (!R.stallTold) {
            R.stallTold = true;
            speak('OKAFOR IS DOWN!', 1800, RED, 'buddy');
          }
        }
      } else if (b.state === 'stall') {
        if (!(inHaulRange() && held.KeyI)) b.left -= dt;
        if (R.d > b.d + PASS_GAP) b.state = 'slide';
        else if (b.left <= 0) b.state = 'slide';
      } else if (b.state === 'slide') {
        b.d = Math.max(stall.from, b.d - BUDDY_SLIDE_V * s);
        if (b.d <= stall.from + 0.08) {
          b.d = stall.from;
          b.state = 'bottom';
          speak('HE IS AT THE BOTTOM. GO BACK DOWN.', 2000, RED, 'buddy');
        }
      } else if (b.state === 'ok') {
        const target = Math.min(top + 1.5, R.d + 1.7);
        if (b.d < target) b.d = Math.min(target, b.d + climbV(gradeAt(R.course, b.d)) * s);
      }

      const rTop = top + 2;
      if (R.rios.d < rTop) R.rios.d = Math.min(rTop, R.rios.d + climbV(gradeAt(R.course, R.rios.d)) * 1.06 * s);
      const kimTarget = Math.max(0, R.d - 3.5);
      const kimV = climbV(gradeAt(R.course, R.kim.d)) * 1.25;
      R.kim.d += clamp(kimTarget - R.kim.d, -kimV * s, kimV * s);
    }

    // ------------------------------------------------------------------ you

    function updateMe(dt) {
      const s = dt / 1000;
      const grade = gradeAt(R.course, R.d);
      const onFlat = flat(R.d);
      const below = recoverable() && R.buddy.d < R.d - 0.2;
      R.climbing = false;
      R.bracing = false;
      R.hauling = false;
      R.descending = false;

      if (inHaulRange() && held.KeyI && !R.helped) {
        R.hauling = true;
        R.sliding = 0;
        R.slideArmed = false;
        R.haulMs += dt;
        R.stam -= haulCost * dt / HAUL_MS;
        if (R.haulMs >= HAUL_MS) {
          R.helped = true;
          R.buddy.state = 'ok';
          R.haulMs = 0;
          speak('I GOT YOU. MOVE.', 1400, EYE, 'you');
        }
      } else {
        R.haulMs = Math.max(0, R.haulMs - dt);
        const descend = held.KeyS && (below || (!held.KeyW && !onFlat));
        if (descend && R.d > 0) {
          R.sliding = 0;
          R.slideArmed = false;
          R.descending = true;
          const stopAt = recoverable() && R.buddy.d <= R.d ? R.buddy.d + 0.15 : 0;
          R.d = Math.max(stopAt, R.d - DESCEND_V * s);
          R.stam -= 0.25 * drainMul * s;
        } else if (held.KeyW) {
          R.sliding = 0;
          R.slideArmed = true;
          R.climbing = true;
          R.d += climbV(grade) * s;
          R.stam -= drainRate(grade) * s;
        } else if (held.KeyS && onFlat) {
          R.sliding = 0;
          R.bracing = true;
          R.stam = Math.min(practice ? 96 : STAM_CAP, R.stam + BRACE_RATE * s);
          if (practice && !R.braceTold) {
            R.braceTold = true;
            speak('GOOD. BREATHE.', 1200, EYE, 'you');
          }
        } else if (!onFlat && (R.sliding > 0 || R.slideArmed)) {
          if (R.sliding <= 0 && R.slideArmed) {
            R.sliding = STEP;
            R.slideArmed = false;
            if (practice && !R.stepTold) {
              R.stepTold = true;
              speak('LOST A STEP.', 1200, RED, 'you');
            }
          }
          if (R.sliding > 0) {
            const seg = segAt(R.course, R.d);
            const step = Math.min(R.sliding, SLIDE_V * s, R.d - seg.from);
            R.d -= Math.max(0, step);
            R.sliding -= SLIDE_V * s;
            if (R.sliding < 0) R.sliding = 0;
          }
        }
      }

      if (R.stam <= 0) {
        R.stam = 0;
        if (R.hauling) {
          R.helped = true;
          R.buddy.state = 'ok';
        }
        goDown();
      }
    }

    function goDown() {
      if (R.down || R.over) return;
      R.down = true;
      R.climbing = false;
      held.KeyW = false;
      if (R.helped && !R.lost) {
        R.rescued = true;
        R.buddy.state = 'ok';
        speak('HOLD ON. I GOT YOU.', 1800, EYE, 'buddy');
        return;
      }
      if (practice) {
        R.down = false;
        R.stam = 50;
        R.sliding = 0;
        speak('THAT IS A DROP. ON YOUR FEET.', 1800, RED, 'rios');
        return;
      }
      end('down');
    }

    function updateRescue(dt) {
      const s = dt / 1000;
      const top = crest().from;
      R.d = Math.min(top, R.d + 1.35 * s);
      R.buddy.d = Math.min(top + 1.2, Math.max(R.buddy.d, R.d + 0.8));
      if (R.d >= top) beginCeremony();
    }

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (!R || R.over) {
        if (R?.over && practice && R.afterMs > 0) {
          R.afterMs -= dt;
          if (R.afterMs <= 0) briefRun();
        }
        return;
      }
      if (phase === 'ceremony') {
        R.ceremonyMs += dt;
        if (R.ceremonyMs >= 4600) finish('crest');
        return;
      }
      if (phase !== 'play') return;
      if (R.rescued) {
        updateRescue(dt);
        updateSquad(dt);
        return;
      }
      updateMe(dt);
      if (R.over || R.rescued) return;
      updateSquad(dt);
      if (R.d < crest().from - 3) R.crestNag = false;
      if (R.d >= crest().from) {
        if (!R.helped) {
          R.d = crest().from - 0.05;
          if (!R.crestNag) {
            R.crestNag = true;
            speak('NOT WITHOUT OKAFOR. GO BACK DOWN.', 1800, RED, 'rios');
          }
        } else beginCeremony();
      }
    }

    function beginCeremony() {
      if (phase === 'ceremony' || R.over) return;
      if (practice) {
        end('crest');
        return;
      }
      phase = 'ceremony';
      R.d = crest().from + 1.5;
      R.kim.d = R.d - 4;
      R.rios.d = R.d + 3.2;
      R.ceremonyMs = 0;
      if (R.helped) {
        R.buddy.state = 'ok';
        R.buddy.d = R.d + 6.4;
        speak('WELL DONE, MARINE.', 3200, EYE, 'di');
      } else {
        R.buddy.d = stallSeg().from;
        speak('WHERE IS OKAFOR?', 3200, RED, 'di');
      }
    }

    function whoD(who) {
      if (who === 'buddy') return R.buddy.d;
      if (who === 'rios') return R.rios.d;
      if (who === 'di') return crest().from + 5;
      return R.d;
    }

    /** [key code or '', hint html] */
    function advice() {
      if (phase === 'ceremony') {
        return ['', R.helped ? 'The series drill instructor has the Eagle, Globe, and Anchor.' : 'You came up without Okafor.'];
      }
      if (R.rescued) return ['', 'Your stamina is gone. Okafor is hauling you the rest of the way.'];
      if (R.hauling) return ['KeyI', 'Hauling. <strong>Keep holding I.</strong>'];
      if (!R.helped && inHaulRange()) return ['KeyI', 'You are on him. <strong>Hold I</strong> to haul him up.'];
      const below = recoverable() && R.buddy.d < R.d - 0.2;
      if (below) {
        return inHaulRange()
          ? ['KeyI', 'You reached him. <strong>Hold I</strong> to haul him up.']
          : ['KeyS', 'He is below you. <strong>Hold S</strong> to walk back down, then haul him.'];
      }
      if (R.buddy.state === 'stall') {
        return inHaulRange()
          ? ['KeyI', 'Okafor is down. <strong>Hold I</strong> to haul him up.']
          : ['KeyW', 'Okafor is stalled ahead. <strong>Hold W</strong> and close up. Do not pass him.'];
      }
      if (R.descending) return ['KeyS', 'Walking back down. Let go of S to stop.'];
      if (R.bracing) return ['KeyS', 'Bracing. Stamina comes back on the flat. Climb when you have enough.'];
      const onFlat = flat(R.d);
      if (onFlat && !R.climbing) return ['KeyS', 'Shelf. <strong>Hold S</strong> to brace. This is the only place stamina comes back.'];
      if (R.sliding > 0) return ['KeyW', 'You slid a step. <strong>Hold W</strong> and climb, or <strong>hold S</strong> to keep going down.'];
      return ['KeyW', '<strong>Hold W</strong> to climb. Let go on the steep and you lose a step. <strong>S</strong> walks you back down.'];
    }

    // ------------------------------------------------------------------ drawing (world at 2x)

    const toSx = m => PSX + (m - R.d) * MPX;
    const gy = m => Math.round(BASE - (elev(R.course, m) - elev(R.course, R.d)) * ELEV_PX);

    function drawWorld() {
      px(g, 0, 0, '#f0b088', WW, 40);
      px(g, 0, 0, '#e09070', WW, 14);
      px(g, 0, 22, '#f6c4a0', WW, 10);
      px(g, 6, 16, '#ffe6b0', 7, 7);
      px(g, 7, 15, '#fff0c8', 5, 9);
      px(g, 8, 17, '#fff8e0', 3, 5);
      for (let x = 0; x < WW; x++) {
        const m = R.d + (x - PSX) / MPX;
        const y = gy(m);
        const shelf = flat(m);
        px(g, x, Math.max(0, y), shelf ? DIRT_F : DIRT, 1, 40 - Math.max(0, y));
        if (y < 39) px(g, x, y, shelf ? '#d8b080' : DIRT_D, 1, 1);
        const n = ((Math.floor(m * 2) * 7919) % 17 + 17) % 17;
        if (n === 3 && y < 38) px(g, x, y + 2, '#7a5a40', 1, 1);
        if (n === 8 && y > 4 && y < 36) px(g, x, y - 2, '#6a4038', 2, 2);
      }
      const c0 = Math.round(toSx(crest().from));
      if (c0 < WW + 4 && c0 > -4) {
        px(g, c0, gy(crest().from) - 8, '#d8d0c0', 1, 8);
        px(g, c0 + 1, gy(crest().from) - 8, '#c04030', 3, 2);
      }
    }

    function drawRecruit(m, opts = {}) {
      const x = Math.round(toSx(m));
      if (x < -12 || x > WW + 12) return;
      const y = gy(m);
      const skin = opts.skin ?? '#b07850';
      const gde = gradeAt(R.course, m);
      const lean = opts.upright || opts.hands || opts.down ? 0 : Math.round(Math.min(2, gde * 2.2));
      const walking = opts.walking && !opts.hands && !opts.down;
      const f = walking ? Math.floor((t + (opts.phase ?? 0)) / 200) % 2 : 0;
      if (opts.down) {
        px(g, x - 5, y - 3, CAMO, 9, 3);
        px(g, x - 6, y - 5, PACK, 3, 4);
        px(g, x + 3, y - 4, skin, 2, 2);
        px(g, x + 2, y - 5, HELM, 4, 1);
        return;
      }
      if (opts.hands) {
        px(g, x - 6, y - 3, CAMO, 9, 2);
        px(g, x - 7, y - 5, CAMO_D, 2, 3);
        px(g, x + 2, y - 5, CAMO_D, 2, 3);
        px(g, x + 3, y - 6, skin, 2, 2);
        px(g, x + 2, y - 7, HELM, 4, 1);
        px(g, x - 3, y - 6, PACK, 3, 4);
        px(g, x + 1, y - 4, RIFLE, 1, 3);
        px(g, x - 8, y - 6, skin, 1, 1);
        return;
      }
      px(g, x - 2 + f + lean, y - 1, BOOT, 2, 1);
      px(g, x + 1 - f + lean, y - 1, BOOT, 2, 1);
      px(g, x - 1 + f, y - 5, CAMO_D, 1, 4);
      px(g, x + 1 - f, y - 5, CAMO_D, 1, 4);
      px(g, x - 2 + lean, y - 9, CAMO, 4, 4);
      px(g, x - 5 + lean, y - 10 + lean, PACK, 3, 6);
      px(g, x - 5 + lean, y - 11 + lean, PACK_D, 3, 1);
      px(g, x + lean, y - 11, skin, 2, 2);
      px(g, x - 1 + lean, y - 12, HELM, 4, 1);
      px(g, x + 2 + lean, y - 8, RIFLE, 1, 4);
      if (opts.brace) px(g, x + 2, y - 5, skin, 1, 2);
      if (opts.mark) {
        px(g, x - 1 + lean, y - 15, ACCENT, 3, 1);
        px(g, x + lean, y - 14, ACCENT, 1, 1);
      }
    }

    function drawDI(m) {
      const x = Math.round(toSx(m));
      if (x < -10 || x > WW + 8) return;
      const y = gy(m);
      px(g, x - 2, y - 1, BOOT, 2, 1);
      px(g, x + 1, y - 1, BOOT, 2, 1);
      px(g, x - 1, y - 5, CAMO_D, 1, 4);
      px(g, x + 1, y - 5, CAMO_D, 1, 4);
      px(g, x - 2, y - 9, CAMO, 4, 4);
      px(g, x - 1, y - 11, '#a06a48', 2, 2);
      px(g, x - 3, y - 12, '#6a4a28', 6, 1);
      px(g, x - 1, y - 14, '#7a5a32', 2, 2);
    }

    function drawEGA(x, y) {
      px(g, x + 1, y, GOLD, 7, 1);
      px(g, x, y + 1, GOLD, 2, 1);
      px(g, x + 7, y + 1, GOLD, 2, 1);
      px(g, x + 2, y + 2, GOLD, 5, 4);
      px(g, x + 3, y + 3, '#a06020', 3, 2);
      px(g, x + 4, y + 1, GOLD, 1, 8);
      px(g, x + 2, y + 8, GOLD, 2, 1);
      px(g, x + 5, y + 8, GOLD, 2, 1);
    }

    function drawSquad() {
      const hands = R.buddy.state === 'stall' || R.buddy.state === 'slide' || R.buddy.state === 'bottom';
      drawRecruit(R.rios.d, { phase: 20, skin: '#9a6a48', walking: !R.rescued && R.rios.d < crest().from + 1.5, upright: phase === 'ceremony' });
      drawRecruit(R.buddy.d, {
        phase: 80,
        skin: '#6a4a30',
        walking: R.buddy.state === 'climb' || R.buddy.state === 'ok',
        hands: hands && phase !== 'ceremony',
        upright: phase === 'ceremony'
      });
      drawRecruit(R.d, {
        skin: me.skin,
        walking: R.climbing || R.descending,
        down: R.down || R.rescued,
        brace: R.bracing,
        upright: phase === 'ceremony',
        mark: true,
        phase: 0
      });
      if (R.hauling) {
        const x = Math.round(toSx(R.d));
        const y = gy(R.d);
        px(g, x + 2, y - 8, me.skin, 6, 1);
        px(g, x, y - 16, EYE, 16, 3);
        px(g, x + 1, y - 15, ACCENT, Math.round(14 * clamp(R.haulMs / HAUL_MS, 0, 1)), 1);
      }
      drawRecruit(R.kim.d, { phase: 140, skin: '#d0a070', walking: R.climbing && !R.rescued, upright: phase === 'ceremony' });
      if (phase === 'ceremony' || toSx(crest().from + 5) < WW + 6) drawDI(crest().from + 5);
    }

    function drawHud() {
      const top = crest().from;
      const peak = Math.max(1, elev(R.course, top));
      px(g, 2, 2, EYE, 62, 14);
      for (let i = 0; i < 58; i++) {
        const m = (i / 58) * top;
        const hh = Math.round(elev(R.course, m) / peak * 10);
        px(g, 4 + i, 14 - hh, '#e0b080', 1, hh + 1);
      }
      px(g, 4 + Math.round(clamp(R.d / top, 0, 1) * 57), 3, '#20402a', 1, 12);
      drawPixelText(g, 'STAM', 68, 2, TXT);
      px(g, 90, 2, EYE, 66, 5);
      px(g, 91, 3, '#3a3028', 64, 3);
      const k = clamp(R.stam / 100, 0, 1);
      px(g, 91, 3, R.stam < 25 ? RED : R.stam < 45 ? ACCENT : GO, Math.round(64 * k), 3);
      if (R.buddy.state === 'stall' && phase !== 'ceremony') {
        drawPixelText(g, 'GRIP', 68, 9, TXT);
        px(g, 90, 9, EYE, 66, 5);
        const left = clamp(R.buddy.left / (practice ? 14000 : windowMs), 0, 1);
        px(g, 91, 10, left < 0.35 ? RED : ACCENT, Math.round(64 * left), 3);
      }
      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      const boxes = [
        ['W', 'CLIMB', R.climbing ? GO : key === 'KeyW' ? blink : GREY],
        ['S', R.descending ? 'DOWN' : 'BRACE', R.bracing || R.descending ? GO : key === 'KeyS' ? blink : GREY],
        ['I', 'HAUL', R.hauling ? ACCENT : R.helped ? GO : key === 'KeyI' ? blink : GREY]
      ];
      let x = 24;
      for (const [kk, verb, fill] of boxes) {
        const w = Math.max(textWidth(kk), textWidth(verb)) + 8;
        drawKeyBox(g, x + w / 2, 64, kk, verb, fill);
        x += w + 6;
      }
    }

    function render() {
      if (phase === 'brief' || !R) {
        px(g, 0, 0, '#e8b090', W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      drawWorld();
      drawSquad();
      g.restore();
      if (phase === 'ceremony' && R.helped) {
        const k = clamp((R.ceremonyMs - 700) / 1400, 0, 1);
        const x0 = toSx(crest().from + 5) * 2 + 6;
        const x1 = toSx(R.d) * 2 + 8;
        const y = gy(R.d) * 2 - 28;
        g.save();
        g.translate(Math.round(x0 + (x1 - x0) * k), Math.round(y));
        g.scale(2, 2);
        drawEGA(0, 0);
        g.restore();
      }
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const sx = toSx(whoD(say.who)) * 2;
        const bx = clamp(sx - bw / 2, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 20, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(sx, bx + 2, bx + bw - 3) });
      }
      drawHud();
    }

    function updateHud() {
      if (done || phase === 'brief' || !R) return;
      const head = practice ? 'Walk-through: the Reaper' : phase === 'ceremony' ? 'The crest' : 'The Reaper';
      setStatus(`${head}<span class="mg-step-hint">${advice()[1]}</span>`);
      if (ui.progress) {
        const pct = Math.round(clamp(R.d / crest().from, 0, 1) * 100);
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : `${pct} percent of the hill · stamina ${Math.round(R.stam)}`;
      }
      setMeter(ui, clamp(R.stam / 100, 0, 1));
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (e.repeat || phase === 'ceremony' || !R || R.over || R.rescued) return;
      if (e.code in held) held[e.code] = true;
    };
    const onUp = (e) => {
      if (e.code in held) held[e.code] = false;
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
      if (R.over) return;
      R.over = true;
      held.KeyW = false;
      held.KeyS = false;
      held.KeyI = false;
      if (practice) {
        speak('GOOD. NOW THE HILL.', 1600, EYE, 'rios');
        R.afterMs = 1800;
        return;
      }
      finish(reason);
    }

    function finish(reason) {
      if (done) return;
      done = true;
      const together = reason === 'crest' && R.helped;
      const stamK = clamp(R.stam / STAM_START, 0, 1);
      const score = !together
        ? (reason === 'crest' ? 0.35 : clamp(0.12 + 0.18 * R.d / crest().from, 0, 0.32))
        : R.rescued ? 0.6 : clamp(0.78 + 0.22 * stamK, 0, 1);
      const why = together
        ? (R.rescued ? 'Okafor hauled you the rest of the way' : 'You and Okafor made the crest')
        : reason === 'crest' ? 'You left Okafor on the hill' : 'Your stamina hit zero';
      setStatus(`${together ? 'Up the Reaper' : `<span style="color:#ff6b6b">FAILED: ${why}</span>`}`
        + `<span class="mg-step-hint">${why} · stamina ${Math.round(R.stam)} · ${R.helped ? 'hauled Okafor' : 'did not haul'}${R.rescued ? ' · rescued' : ''}</span>`);
      if (ui.progress) ui.progress.textContent = together ? 'COMPLETE' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'leadership'], {
          passed: together,
          reason,
          score,
          stamina: Math.round(R.stam),
          helped: R.helped,
          rescued: R.rescued,
          lost: R.lost
        }));
      }, 2600);
    }
  });
}

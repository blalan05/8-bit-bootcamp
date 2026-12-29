/**
 * Full gear hike. A platoon column in height order on a hilly trail. The front keeps a steady pace and every man
 * reacts a beat late, so the column yo-yos worse toward the back. Hold your interval to the recruit ahead (hold W to
 * speed up, let go to slow down), drink from your canteen (Q), and use the halts to refill (Q), fix a hot spot before it
 * becomes a blister (F) and get off your feet (R). When the recruit ahead starts falling back, take his rifle (I)
 * or he falls out to the safety vehicle. Run out of stamina and you fall out yourself: that is a failure.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';
import { heightToScale, genderHeightModifier, DEFAULT_HEIGHT, DEFAULT_GENDER } from '../../../character/appearance.js';

const W = 160;
const H = 80;
const WW = 80;
const MPX = 4;
const PSX = 22;
const BASE_Y = 30;
const KEYS = ['KeyW', 'KeyQ', 'KeyF', 'KeyR', 'KeyI', 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const CAMO = '#5a6040';
const CAMO_D = '#454a32';
const PACK = '#6a6a48';
const PACK_D = '#4a4a34';
const HELMET = '#4a5036';
const BOOT = '#2a2a22';
const RIFLE = '#1a1a1a';

const SPACING = 3;
const BAND = [2, 4];
const LATE_GAP = 5.2;
const HEELS_GAP = 1.6;
const NAG_MS = 5000;
const DROP_GAP = 15;
const COL_SPEED = 1.6;
const COLUMN_N = 12;
const REACT_MS = 500;
const FOLLOW_K = 0.6;
const FOLLOW_TAU = 0.5;
const ACC = 1.0;
const DEC = 1.6;
const RUN_LEGS = 3;
const LEG_M = 80;
const PRACTICE_LEG_M = 45;
const HALT_MS = 8000;
const SIPS = 3;
const SIP_WATER = 25;
const DRINK_MS = 1000;
const REFILL_MS = 2000;
const FEET_MS = 3000;
const TASK_MS = { refill: REFILL_MS, feet: FEET_MS };
const ORDER_MS = 3000;
const CARRY_MS = 15000;
const BUDDY_LAG_RATE = 0.45;
const BUDDY_DROP = 6;
// After a buddy falls out the gap jumps 9 m or more, often on the climb while the column is already descending.
// While closing up, holding W gains at least this much on the man ahead and keeps the grace alive.
const CATCHUP_GAIN = 1.2;
const CATCHUP_MAX_MS = 30000;
const CATCHUP_HOLD_MS = 2000;
const STAM_BASE = 0.24;
const STAM_RUN = 0.8;
const STAM_EASE_RECOVER = 0.3;
const WATER_DRAIN = 1.5;
const DRY = 30;
const HILL_AT = LEG_M + 50;
const LEGS = [
  { name: 'rolling trail', start: 'COLUMN, FORWARD, MARCH!', stumble: [6000, 9000], orders: 1, heat: 1 },
  { name: 'the big hill', start: 'SADDLE UP! HILL AHEAD!', stumble: [5000, 8000], orders: 1, heat: 1.2 },
  { name: 'last mile in the heat', start: 'SADDLE UP! LAST MILE! DRINK WATER!', stumble: [3000, 5000], orders: 2, heat: 1.8 }
];

const elev = d => 5 * Math.sin(d / 14) + 3 * Math.sin(d / 6.5 + 1) + 13 * Math.exp(-(((d - HILL_AT) / 17) ** 2));
const grade = d => clamp((elev(d + 0.5) - elev(d - 0.5)) / 0.8, -1, 1);
const rand = (a, b) => a + Math.random() * (b - a);

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runHumpPrep(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Full Gear Hike',
      hint: 'hold <strong>W</strong> to speed up, let go to slow · <strong>Q</strong> drink · <strong>I</strong> take his rifle · halts: <strong>Q</strong> refill · <strong>F</strong> feet · <strong>R</strong> rest'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = clamp((speedFor(character, ['endurance']) - 0.7) / 0.6, 0, 1);
    const ldrT = clamp((speedFor(character, ['leadership']) - 0.7) / 0.6, 0, 1);
    const drainMul = 1 - 0.3 * endT;
    const carryMul = 1.4 - 0.2 * ldrT;
    const me = recruitColors(character);
    const look = character.appearance ?? {};
    const stature = heightToScale(look.height ?? DEFAULT_HEIGHT) * genderHeightModifier(look.gender ?? DEFAULT_GENDER);
    const tallT = clamp((stature - 0.85 * 0.98) / (1.15 * 1.02 - 0.85 * 0.98), 0, 1);
    const SLOT = 1 + Math.round((1 - tallT) * (COLUMN_N - 2));
    const strideMul = 1 + 0.3 * (1 - tallT);
    const placeTxt = SLOT <= 3 ? 'near the front' : SLOT >= COLUMN_N - 4 ? 'near the back' : 'in the middle';

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let K = null;
    const held = { KeyW: false };
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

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
      `The platoon hikes in height order, tallest in front. You are <strong>number ${SLOT + 1} of ${COLUMN_N}</strong>, ${placeTxt}.`,
      '<strong>Interval</strong>: keep the GAP to the man ahead in the green band. <strong>Hold W</strong> to step out faster, let go to slow down and stop. Fast walking costs stamina, more uphill and more on short legs.',
      'The column <strong>yo-yos</strong>: the front keeps a steady pace, but every man reacts a beat late. One man slows, the next slows more, and by the back of the column it is stop, then run to catch up. The further back you are, the worse it gets. Too far back is "CLOSE IT UP!", on his heels is a mistake too, and losing the column puts you on the safety vehicle.',
      '<strong>Q</strong>: drink from your canteen (3 sips, only refilled at a halt). When the D.I. orders <strong>"DRINK WATER!"</strong> you have 3 seconds to press Q. Dry canteens cannot obey. Under 30 water, every step costs more.',
      '<strong>Halts</strong> are 8 seconds and you do one job at a time: <strong>Q</strong> refill at the water bull (2 s, standing), <strong>F</strong> socks and moleskin on a hot spot (3 s, sitting), <strong>R</strong> sit and rest. Stamina only comes back properly sitting down.'
    ];

    function briefPractice() {
      showBrief('Full gear hike: one practice leg', [
        ...RULES,
        'Practice: one short leg and one halt. You cannot fall out.'
      ], () => startHike(true));
    }

    function briefRun() {
      showBrief('Full gear hike: three legs', [
        ...RULES,
        'Leg 1 rolling trail, leg 2 <strong>the big hill</strong>, leg 3 <strong>the last mile in the heat</strong>: water goes fast and the column accordions more.',
        '<strong>Buddy</strong>: when the recruit ahead starts falling back (red <strong>!</strong>), close on him and press <strong>I</strong> to carry his rifle. Leave him and he falls out to the safety vehicle.',
        'Stamina at zero and <strong>you</strong> fall out: <strong>failure</strong>.'
      ], () => startHike(false));
    }

    function startHike(isPractice) {
      practice = isPractice;
      phase = 'play';
      K = {
        legs: isPractice ? 1 : RUN_LEGS,
        legM: isPractice ? PRACTICE_LEG_M : LEG_M,
        leg: 0,
        c: 0,
        p: -SPACING,
        stam: 100,
        water: 100,
        sips: SIPS,
        drinkMs: 0,
        task: null,
        queue: [],
        feetFixed: false,
        v: 0,
        col: Array.from({ length: SLOT }, (_, i) => ({ x: (SLOT - 1 - i) * SPACING, v: 0, hist: [], slowMs: 0 })),
        tail: { x: -2 * SPACING, v: 0, hist: [] },
        meHist: [],
        simT: 0,
        stumbleMs: 0,
        orders: [],
        orderMs: 0,
        mode: 'march',
        haltMs: 0,
        sitting: false,
        hotspot: false,
        hotspotAt: isPractice ? 12 : rand(20, 55),
        hotspotLeg: 0,
        blister: false,
        refilled: false,
        buddy: null,
        dropped: [],
        late: false,
        heels: false,
        mistakes: 0,
        lost: 0,
        saved: 0,
        carryMs: 0,
        graceMs: 0,
        catchUpMs: 0,
        over: false,
        afterMs: 0,
        moving: false,
        fell: false
      };
      startLeg();
      speak(isPractice ? 'STEP OFF. KEEP YOUR INTERVAL.' : LEGS[0].start, 1800);
    }

    const legInfo = () => LEGS[Math.min(K.leg, LEGS.length - 1)];

    function startLeg() {
      K.mode = 'march';
      K.legStart = K.c;
      let buddyAt = Infinity;
      if (practice || K.col.length < 2) buddyAt = Infinity;
      else if (K.leg === 1) buddyAt = HILL_AT - rand(22, 30);
      else if (K.leg === 2) buddyAt = K.c + rand(15, 40);
      K.buddy = { lag: 0, startAt: buddyAt, state: 'fine', gone: false };
      if (K.catchUpMs > 0) K.catchUpMs = CATCHUP_MAX_MS; // halted before closing up
      K.graceMs = K.catchUpMs > 0 ? 4000 : 1500;
      K.stumbleMs = rand(...legInfo().stumble) * (practice ? 0.6 : 1);
      const n = practice ? 1 : legInfo().orders;
      K.orders = Array.from({ length: n }, (_, i) => (K.legM / (n + 1)) * (i + 1) + rand(-8, 8)).sort((a, b) => a - b);
      K.orderMs = 0;
    }

    const legPos = () => K.c - K.legStart;
    const aheadPos = () => (K.buddy.gone ? K.c : K.c - K.buddy.lag);
    const paceAt = m => {
      const gr = grade(m);
      return COL_SPEED * (1 - 0.3 * Math.max(0, gr) + 0.1 * Math.max(0, -gr));
    };
    const aheadV = () => K.col[K.col.length - 1].v;
    const gap = () => aheadPos() - K.p;
    const struggling = () => K.buddy.state === 'lagging';

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'play' || !K) return;
      if (K.over) {
        if (K.afterMs > 0) {
          K.afterMs -= dt;
          if (K.afterMs <= 0) briefRun();
        }
        return;
      }
      const s = dt / 1000;
      K.drinkMs = Math.max(0, K.drinkMs - dt);
      if (K.mode === 'halt') updateHalt(dt, s);
      else updateMarch(dt, s);
    }

    const remember = (hist, x, v) => {
      hist.push({ t: K.simT, x, v });
      while (hist.length > 1 && hist[1].t <= K.simT - REACT_MS) hist.shift();
    };

    /** Each man reacts a beat late to the man ahead, so a small check at the front grows toward the back. */
    function follow(r, ahead, i, s) {
      const vBase = paceAt(r.x);
      const me = r.hist[0] ?? r;
      const want = clamp(ahead.v + FOLLOW_K * (ahead.x - me.x - SPACING), 0, vBase * (1.5 - 0.35 * i / (COLUMN_N - 1)));
      const slow = r.slowMs > 0 ? 0.75 : 1;
      r.v += (want * slow - r.v) * Math.min(1, s / FOLLOW_TAU);
    }

    function updateColumn(dt, s) {
      K.simT += dt;
      const col = K.col;
      for (const r of col) remember(r.hist, r.x, r.v);
      remember(K.meHist, K.p, K.v);
      remember(K.tail.hist, K.tail.x, K.tail.v);
      K.stumbleMs -= dt;
      if (K.stumbleMs <= 0) {
        K.stumbleMs = rand(...legInfo().stumble);
        if (col.length > 1) col[1 + Math.floor(Math.random() * (col.length - 1))].slowMs = rand(900, 1500);
      }
      for (let i = 0; i < col.length; i++) {
        const r = col[i];
        if (r.slowMs > 0) r.slowMs -= dt;
        if (i === 0) r.v += (paceAt(r.x) - r.v) * Math.min(1, s / FOLLOW_TAU);
        else follow(r, col[i - 1].hist[0], i, s);
      }
      follow(K.tail, K.meHist[0], SLOT + 1, s);
      for (const r of col) r.x += r.v * s;
      K.tail.x = Math.min(K.tail.x + K.tail.v * s, K.p - 0.8);
      K.c = col[col.length - 1].x;
    }

    /** What the man ahead is doing, relative to a normal pace */
    function aheadTrend() {
      if (struggling()) return null;
      const v = aheadV();
      const base = paceAt(K.c);
      if (v < base * 0.6) return 'slow';
      if (v > base * 1.2) return 'fast';
      return null;
    }

    function updateOrders(dt) {
      if (K.orderMs > 0) {
        K.orderMs -= dt;
        if (K.orderMs <= 0) {
          K.mistakes++;
          speak(K.sips > 0 ? 'I SAID DRINK WATER, RECRUIT!' : 'DRY CANTEENS? YOU DID NOT PLAN!', 1800, RED);
        }
      } else if (K.orders.length && legPos() >= K.orders[0]) {
        K.orders.shift();
        K.orderMs = ORDER_MS;
        speak('CANTEENS! DRINK WATER!', 1800);
      }
    }

    function updateMarch(dt, s) {
      updateColumn(dt, s);
      updateOrders(dt);
      const heat = practice ? 1 : legInfo().heat;
      const gr = grade(K.p);
      const vBase = paceAt(K.p);
      const drinking = K.drinkMs > 0;
      const pushing = held.KeyW && !drinking;
      let vTop = vBase * (1.7 - 0.3 * (1 - tallT)) * (0.8 + 0.2 * K.stam / 100) - (K.stam < 15 ? 0.3 : 0);
      const catchingUp = K.catchUpMs > 0;
      if (catchingUp) vTop = Math.max(vTop, Math.max(aheadV(), vBase) + CATCHUP_GAIN);
      K.v = pushing ? Math.min(Math.max(vTop, K.v - DEC * s), K.v + ACC * s) : Math.max(0, K.v - DEC * s);
      K.p += K.v * s;
      K.moving = K.v > 0.2;

      // Stamina and water
      const up = Math.max(0, gr);
      const effort = Math.max(0, Math.min(K.v - vBase * 0.9, catchingUp ? vBase * 0.3 : Infinity));
      let drain = STAM_BASE + STAM_RUN * effort * strideMul * (1 + up);
      drain *= 1 + 0.8 * up;
      if (K.water < DRY) drain *= 1.6;
      if (K.blister) drain *= 1.6;
      if (K.carryMs > 0) { drain *= carryMul; K.carryMs -= dt; }
      drain *= drainMul;
      if (K.v < vBase * 0.7 && gr <= 0.2) drain -= STAM_EASE_RECOVER;
      K.stam = clamp(K.stam - drain * s, practice ? 20 : 0, 100);
      K.water = Math.max(0, K.water - WATER_DRAIN * heat * (1 + 0.4 * up) * s);

      // Hot spot and blister
      if (!K.hotspot && !K.blister && legPos() >= K.hotspotAt && K.hotspotLeg === K.leg) {
        K.hotspot = true;
        K.hotspotSince = K.leg;
        speak('HOT SPOT ON YOUR HEEL. FIX IT AT THE HALT.', 2400, RED);
      }
      if (K.hotspot && K.leg > K.hotspotSince && legPos() >= 25) {
        K.hotspot = false;
        K.blister = true;
        speak('THAT HOT SPOT IS A BLISTER NOW.', 2000, RED);
      }

      updateBuddy(dt, s);

      // Interval
      K.graceMs -= dt;
      const gp = gap();
      if (K.catchUpMs > 0) {
        K.catchUpMs -= dt;
        if (held.KeyW) K.graceMs = Math.max(K.graceMs, CATCHUP_HOLD_MS);
        if (gp <= LATE_GAP || K.graceMs <= 0) K.catchUpMs = 0;
      }
      if (K.graceMs <= 0) {
        K.nagMs = (K.nagMs ?? 0) - dt;
        if ((!K.late || K.nagMs <= 0) && gp > LATE_GAP) {
          K.late = true;
          K.nagMs = NAG_MS;
          K.mistakes++;
          speak('CLOSE IT UP, RECRUIT!', 1500, RED);
        } else if (K.late && gp < BAND[1]) K.late = false;
        if (!struggling()) {
          if ((!K.heels || K.nagMs <= 0) && gp < HEELS_GAP) {
            K.heels = true;
            K.nagMs = NAG_MS;
            K.mistakes++;
            speak('OFF HIS HEELS!', 1300, RED);
          } else if (K.heels && gp > BAND[0]) K.heels = false;
        }
      }
      if (gp < 0.6) {
        K.p = aheadPos() - 0.6;
        K.v = Math.min(K.v, aheadV());
      }

      if (K.stam <= 0 || (!practice && gp > DROP_GAP && K.graceMs <= 0)) {
        K.fell = true;
        speak(K.stam <= 0 ? 'FALL OUT! SAFETY VEHICLE!' : 'YOU LOST THE COLUMN! SAFETY VEHICLE!', 2400, RED);
        finish();
        return;
      }
      if (legPos() >= K.legM) endLeg();
    }

    function updateBuddy(dt, s) {
      const b = K.buddy;
      if (b.gone) return;
      if (b.state === 'fine' && K.c >= b.startAt) {
        b.state = 'lagging';
        speak('HE IS FALLING BACK. HELP HIM OUT.', 2000);
      }
      if (b.state === 'lagging') {
        b.lag += BUDDY_LAG_RATE * s;
        if (b.lag >= BUDDY_DROP) {
          b.gone = true;
          b.state = 'out';
          K.lost++;
          K.dropped.push(K.c - b.lag);
          K.col.pop();
          K.c = K.col[K.col.length - 1].x;
          K.graceMs = 4000;
          K.catchUpMs = CATCHUP_MAX_MS;
          speak('FALL OUT! SAFETY VEHICLE! CLOSE IT UP!', 2200, RED);
        }
      } else if (b.state === 'helped') {
        b.lag = Math.max(0, b.lag - 0.5 * s);
        if (b.lag <= 0 && K.carryMs <= 0) b.state = 'done';
      }
    }

    function endLeg() {
      K.leg++;
      if (!practice && K.leg >= K.legs) {
        speak('COLUMN, HALT. THAT IS THE HIKE.', 2200);
        finish();
        return;
      }
      K.mode = 'halt';
      K.haltMs = HALT_MS;
      K.refilled = false;
      K.feetFixed = false;
      K.task = null;
      K.queue = [];
      K.orderMs = 0;
      K.sitting = false;
      K.moving = false;
      const n = K.col.length;
      K.col.forEach((r, i) => { r.x = K.c + (n - 1 - i) * SPACING; r.v = 0; r.hist = []; r.slowMs = 0; });
      K.p = Math.min(K.p, aheadPos() - BAND[0]);
      K.v = 0;
      K.meHist = [];
      K.tail = { x: K.p - SPACING, v: 0, hist: [] };
      K.hotspotLeg = K.leg;
      K.hotspotAt = rand(15, 50);
      if (K.leg >= 2) K.hotspotAt = Infinity;
      speak('COLUMN, HALT! WATER AND FEET!', 1800);
    }

    function updateHalt(dt, s) {
      K.moving = false;
      K.haltMs -= dt;
      if (K.task) {
        K.task.ms -= dt;
        if (K.task.ms <= 0) finishTask();
      }
      K.stam = Math.min(100, K.stam + (seated() && !K.task ? 4 : 0.8) * s);
      if (K.haltMs <= 0) {
        const cut = [K.task, ...K.queue].filter(Boolean).map(j => j.kind);
        if (cut.includes('refill')) speak('SADDLE UP! CANTEENS NOT FILLED!', 1800, RED);
        else if (cut.includes('feet')) speak('SADDLE UP! NO TIME FOR YOUR FEET!', 1800, RED);
        K.task = null;
        K.queue = [];
        K.sitting = false;
        if (cut.length && !practice) {
          startLeg();
          return;
        }
        if (practice) {
          speak('GOOD. NOW FOR REAL.', 2000);
          K.over = true;
          K.afterMs = 2200;
          return;
        }
        startLeg();
        speak(legInfo().start, 1800);
      }
    }

    const seated = () => K.mode === 'halt' && (K.task?.kind === 'feet' || (K.sitting && K.task?.kind !== 'refill'));
    const hasTask = kind => K.task?.kind === kind || K.queue.some(j => j.kind === kind);

    function queueTask(kind) {
      if (hasTask(kind)) return;
      const job = { kind, ms: TASK_MS[kind] };
      if (K.task) K.queue.push(job);
      else K.task = job;
    }

    function finishTask() {
      const { kind } = K.task;
      K.task = K.queue.shift() ?? null;
      if (kind === 'refill') {
        K.water = 100;
        K.sips = SIPS;
        K.refilled = true;
        speak('CANTEENS TOPPED OFF.', 1200);
      } else {
        K.hotspot = false;
        K.feetFixed = true;
        speak('SOCKS CHANGED. MOLESKIN ON.', 1400);
      }
    }

    // ------------------------------------------------------------------ actions

    function act(code) {
      if (K.mode === 'halt') {
        if (code === 'KeyQ') {
          if (K.refilled) { speak('CANTEENS ARE FULL.', 1000); return; }
          queueTask('refill');
        } else if (code === 'KeyF') {
          if (!K.hotspot) { speak(K.blister ? 'TOO LATE FOR THAT HEEL.' : 'FEET ARE GOOD.', 1200); return; }
          queueTask('feet');
        } else if (code === 'KeyR') {
          K.sitting = !K.sitting;
        }
        return;
      }
      if (code === 'KeyQ') {
        if (K.sips <= 0) { speak('CANTEENS DRY. WAIT FOR THE HALT.', 1400, RED); return; }
        K.sips--;
        K.water = Math.min(100, K.water + SIP_WATER);
        K.drinkMs = DRINK_MS;
        if (K.orderMs > 0) { K.orderMs = 0; speak('GOOD. KEEP DRINKING.', 1000); }
      } else if (code === 'KeyI') {
        if (!struggling()) return;
        if (gap() > 3.5) { speak('GET UP ON HIM FIRST!', 1200, RED); return; }
        K.buddy.state = 'helped';
        K.carryMs = CARRY_MS;
        K.saved++;
        speak('GIVE ME YOUR RIFLE. KEEP MOVING.', 1800);
      } else if (code === 'KeyF' || code === 'KeyR') {
        speak('NOT ON THE MOVE. AT THE HALT.', 1200);
      }
    }

    /** [key, verb, hint html] for the thing to do now */
    function advice() {
      if (K.mode === 'halt') {
        const doing = !K.task ? '' : K.task.kind === 'refill' ? ' <em>Refilling at the water bull...</em>' : ' <em>Socks off, moleskin on...</em>';
        if (!K.refilled && !hasTask('refill')) return ['Q', 'REFILL', `Halt. <strong>Q</strong>: refill your canteens (2 s).${doing}`];
        if (K.hotspot && !hasTask('feet')) return ['F', 'FEET', `Hot spot. <strong>F</strong>: socks and moleskin (3 s) before it turns into a blister.${doing}`];
        if (!K.sitting) return ['R', 'REST', `<strong>R</strong>: sit down. Stamina only comes back sitting.${doing}`];
        return [null, null, `Resting until "saddle up".${doing}`];
      }
      if (K.orderMs > 0 && K.sips > 0) return ['Q', 'DRINK', '"DRINK WATER!" <strong>Q</strong> now.'];
      if (struggling()) {
        return gap() > 3.5
          ? ['W', 'HOLD', 'He is falling back. <strong>Hold W</strong> to close on him, then <strong>I</strong>.']
          : ['I', 'HELP', '<strong>I</strong>: take his rifle so he can keep up.'];
      }
      if (K.water < DRY + 10 && K.sips > 0 && K.drinkMs <= 0) return ['Q', 'DRINK', 'Water is low. <strong>Q</strong>: drink.'];
      const gp = gap();
      const trend = aheadTrend();
      if (gp > BAND[1]) return ['W', 'HOLD', 'You are falling back. <strong>Hold W</strong> and step out to close the gap.'];
      if (gp < BAND[0]) return ['W', 'LET GO', 'Too close. <strong>Let go of W</strong> to slow down.'];
      if (trend === 'slow') return ['W', 'LET GO', 'He is slowing. <strong>Let go of W</strong> before you run up his back.'];
      if (trend === 'fast') return ['W', 'HOLD', 'He is speeding up. <strong>Hold W</strong> to stay with him.'];
      return ['W', 'HOLD', 'In the green. Match his pace: <strong>hold W</strong> to speed up, let go to slow down.'];
    }

    // ------------------------------------------------------------------ drawing (world at 2x)

    const toSx = m => PSX + (m - K.p) * MPX;
    const groundY = m => Math.round(BASE_Y - elev(m) + Math.max(0, elev(K.p) - 6));

    function drawWorld() {
      px(g, 0, 0, '#9cc0d8', WW, 40);
      px(g, 0, 0, '#88b0cc', WW, 8);
      px(g, 46, 3, '#fff0b0', 5, 5);
      px(g, 47, 2, '#fff0b0', 3, 7);
      // Distant ridges
      for (let x = 0; x < WW; x++) {
        const d = (x + K.p * 0.5) / 7;
        const h = Math.round(14 + 3 * Math.sin(d) + 2 * Math.sin(d * 2.3 + 1));
        px(g, x, h, '#7a9070', 1, 40 - h);
      }
      for (let x = 0; x < WW; x++) {
        const d = (x + K.p * 1.2) / 5;
        const h = Math.round(20 + 2 * Math.sin(d * 1.3) + 1.5 * Math.sin(d * 0.7 + 2));
        px(g, x, h, '#5e7a50', 1, 40 - h);
      }
      // Trail profile
      for (let x = 0; x < WW; x++) {
        const m = K.p + (x - PSX) / MPX;
        const gy = groundY(m);
        px(g, x, gy, '#b09a70', 1, 1);
        px(g, x, gy + 1, '#8a7650', 1, 40 - gy - 1);
        const r = ((Math.floor(m * 3) * 7919) % 11 + 11) % 11;
        if (r === 2) px(g, x, gy + 3, '#7a6844', 1, 1);
        if (r === 5) px(g, x, gy - 1, '#6a8a4a', 1, 1);
      }
      // Mile markers every 20 m
      for (let m = Math.ceil((K.p - 10) / 20) * 20; m < K.p + 25; m += 20) {
        const sx = Math.round(toSx(m));
        const gy = groundY(m);
        px(g, sx, gy - 5, '#e8e0c8', 1, 5);
        px(g, sx, gy - 5, '#c04030', 2, 1);
      }
    }

    function drawRecruit(m, opts = {}) {
      const x = Math.round(toSx(m));
      if (x < -8 || x > WW + 8) return;
      const gy = groundY(m);
      const walking = opts.walking ?? K.moving;
      const f = walking ? Math.floor((t + (opts.phase ?? 0)) / 220) % 2 : 0;
      const bend = opts.bend ? 1 : 0;
      const skin = opts.skin ?? '#b07850';
      if (opts.sitting) {
        px(g, x - 2, gy - 2, CAMO, 5, 2);
        px(g, x + 2, gy - 1, BOOT, 2, 1);
        px(g, x - 2, gy - 6, CAMO, 3, 4);
        px(g, x - 5, gy - 6, PACK, 3, 6);
        px(g, x - 1, gy - 8, skin, 2, 2);
        px(g, x - 2, gy - 9, HELMET, 4, 1);
        return;
      }
      px(g, x - 2 + f, gy - 1, BOOT, 2, 1);
      px(g, x + 1 - f, gy - 1, BOOT, 2, 1);
      px(g, x - 1 + f, gy - 5, CAMO_D, 1, 4);
      px(g, x + 1 - f, gy - 5, CAMO_D, 1, 4);
      px(g, x - 2 + bend, gy - 9, CAMO, 4, 4);
      px(g, x - 5 + bend, gy - 11 + bend, PACK, 3, 7);
      px(g, x - 5 + bend, gy - 12 + bend, PACK_D, 3, 1);
      px(g, x - 2 + bend, gy - 8, PACK_D, 1, 3);
      px(g, x + bend * 2, gy - 11 + bend, skin, 2, 2);
      px(g, x - 1 + bend * 2, gy - 12 + bend, HELMET, 4, 1);
      px(g, x + 2 + bend, gy - 9, RIFLE, 1, 4);
      if (opts.second) px(g, x + 3 + bend, gy - 10, RIFLE, 1, 5);
      if (opts.sweat && Math.floor(t / 300) % 2) px(g, x + 3 + bend * 2, gy - 10, '#d0f0ff', 1, 1);
    }

    function drawDI(m) {
      const x = Math.round(toSx(m));
      const gy = groundY(m) + 3;
      const f = K.moving ? Math.floor(t / 200) % 2 : 0;
      px(g, x - 2 + f, gy - 1, BOOT, 2, 1);
      px(g, x + 1 - f, gy - 1, BOOT, 2, 1);
      px(g, x - 1, gy - 5, CAMO_D, 1, 4);
      px(g, x + 1, gy - 5, CAMO_D, 1, 4);
      px(g, x - 2, gy - 9, CAMO, 4, 4);
      px(g, x - 3, gy - 8, CAMO, 1, 3);
      px(g, x - 1, gy - 11, '#a06a48', 2, 2);
      px(g, x - 3, gy - 12, '#7a5a30', 6, 1);
      px(g, x - 1, gy - 14, '#8a6a3a', 2, 2);
    }

    function drawColumn() {
      const b = K.buddy;
      // Dropped recruits sit by the trail as the column passes
      for (const m of K.dropped) drawRecruit(m, { sitting: true });
      // Recruits ahead (the buddy first)
      const halted = K.mode === 'halt';
      const n = K.col.length;
      for (let i = 0; i < n - 1; i++) {
        const r = K.col[i];
        drawRecruit(r.x, { phase: i * 90, sitting: halted, walking: r.v > 0.2 });
      }
      const ahead = K.col[n - 1];
      drawRecruit(aheadPos(), {
        phase: 40,
        sitting: halted,
        walking: ahead.v > 0.2,
        bend: !b.gone && struggling(),
        sweat: !b.gone && (struggling() || b.state === 'helped')
      });
      // Recruit behind you
      drawRecruit(K.tail.x, { phase: 150, sitting: halted, walking: K.tail.v > 0.2 });
      // You
      drawRecruit(K.p, {
        skin: me.skin,
        sitting: seated(),
        second: K.carryMs > 0,
        sweat: K.stam < 35,
        bend: K.stam < 20
      });
      {
        const x = Math.round(toSx(K.p));
        const gy = groundY(K.p) + (seated() ? 3 : 0);
        px(g, x - 1, gy - 16, ACCENT, 3, 1);
        px(g, x, gy - 15, ACCENT, 1, 1);
      }
      if (K.drinkMs > 0 || K.task?.kind === 'refill') {
        const x = Math.round(toSx(K.p));
        const gy = groundY(K.p);
        px(g, x + 2, gy - 11, '#3a4a2a', 2, 3);
      }
      drawDI(K.p + 1.5);
    }

    function drawHud() {
      drawPixelText(g, 'STAMINA', 2, 2, EYE);
      px(g, 34, 2, EYE, 32, 5);
      px(g, 35, 3, K.stam < 25 ? RED : K.stam < 50 ? ACCENT : GO, Math.round(30 * K.stam / 100), 3);
      drawPixelText(g, 'WATER', 2, 9, EYE);
      px(g, 34, 9, EYE, 32, 5);
      px(g, 35, 10, K.water < DRY ? RED : '#5ab0ff', Math.round(30 * K.water / 100), 3);
      for (let i = 0; i < SIPS; i++) px(g, 68 + i * 4, 10, i < K.sips ? '#5ab0ff' : '#3a3a4a', 3, 3);
      if (K.hotspot || K.blister) drawPixelText(g, K.blister ? 'BLISTER' : 'HOT SPOT', 2, 16, RED);
      const legTxt = practice ? 'PRACTICE' : `LEG ${Math.min(K.leg + 1, K.legs)} OF ${K.legs}`;
      drawPixelText(g, legTxt, W - textWidth(legTxt) - 2, 2, EYE);
      if (K.mode === 'halt') {
        const ht = `HALT ${Math.ceil(K.haltMs / 1000)}`;
        drawPixelText(g, ht, W - textWidth(ht) - 2, 9, EYE);
      } else {
        const dt = `${Math.floor(clamp(legPos(), 0, K.legM))} OF ${K.legM} M`;
        drawPixelText(g, dt, W - textWidth(dt) - 2, 9, EYE);
      }      // Gap meter
      if (K.mode === 'march') {
        const gp = gap();
        const bx = 2;
        const by = 72;
        const scale = 60 / 8;
        drawPixelText(g, 'GAP', bx, by - 7, EYE);
        px(g, bx, by, EYE, 62, 5);
        px(g, bx + 1, by + 1, '#5a3a3a', 60, 3);
        px(g, bx + 1 + Math.round(BAND[0] * scale), by + 1, '#3a8a4a', Math.round((BAND[1] - BAND[0]) * scale), 3);
        const mx = bx + 1 + Math.round(clamp(gp, 0, 8) * scale);
        px(g, mx - 1, by - 2, '#ffffff', 2, 9);
        const trend = aheadTrend();
        if (trend) {
          const st = trend === 'fast' ? 'SPEEDING UP' : 'SLOWING';
          drawPixelText(g, st, bx + 16, by - 7, Math.floor(t / 250) % 2 ? RED : EYE);
        }
      }
      const [key, verb] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      if (K.mode === 'halt') {
        const jobFill = (kind, doneFlag, want) => doneFlag ? GO : hasTask(kind) ? ACCENT : want ? (key === (kind === 'refill' ? 'Q' : 'F') ? blink : ACCENT) : GREY;
        drawKeyBox(g, 92, 64, 'Q', 'REFILL', jobFill('refill', K.refilled, true));
        drawKeyBox(g, 118, 64, 'F', 'FEET', jobFill('feet', K.feetFixed, K.hotspot));
        if (K.task) {
          const cx = K.task.kind === 'refill' ? 92 : 118;
          px(g, cx - 12, 57, EYE, 24, 4);
          px(g, cx - 11, 58, GO, Math.round(22 * (1 - K.task.ms / TASK_MS[K.task.kind])), 2);
        }
        drawKeyBox(g, 142, 64, 'R', 'REST', K.sitting ? GO : key === 'R' ? blink : GREY);
      } else {
        const pushing = held.KeyW;
        const wVerb = key === 'W' ? verb : 'HOLD';
        const wFill = wVerb === 'LET GO' ? (pushing ? RED : GO) : pushing ? GO : key === 'W' ? blink : GREY;
        drawKeyBox(g, 92, 64, 'W', wVerb, wFill);
        drawKeyBox(g, 118, 64, 'Q', `DRINK ${K.sips}`, K.drinkMs > 0 ? GO : key === 'Q' ? blink : GREY);
        drawKeyBox(g, 144, 64, 'I', 'HELP', key === 'I' ? blink : struggling() ? ACCENT : GREY);
      }
    }

    function render() {
      if (phase === 'brief' || !K) {
        px(g, 0, 0, '#9cc0d8', W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      drawWorld();
      drawColumn();
      g.restore();
      if (struggling() && Math.floor(t / 300) % 2) {
        const bx = Math.round(toSx(aheadPos()) * 2) - 3;
        const by = groundY(aheadPos()) * 2 - 38;
        px(g, bx, by, '#ffffff', 7, 9);
        px(g, bx + 1, by + 1, '#e02020', 5, 7);
        drawPixelText(g, '!', bx + 2, by + 2, '#ffffff');
      }
      drawHud();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const tail = Math.round(toSx(K.p + 1.5) * 2);
        const bx = clamp(tail - 8, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 20, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(tail, bx + 2, bx + bw - 3) });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || phase !== 'play' || !K) return;
      const where = ` · you are ${SLOT + 1} of ${COLUMN_N} in the column`;
      const head = (practice ? 'Practice leg' : K.mode === 'halt' ? `Halt after leg ${K.leg}` : `Leg ${K.leg + 1} of ${K.legs}: ${legInfo().name}`) + where;
      setStatus(`${head}<span class="mg-step-hint">${advice()[2]}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · you cannot fall out'
          : `${K.mistakes} mistake${K.mistakes === 1 ? '' : 's'} · ${K.lost} fell out`;
      }
      setMeter(ui, K.stam / 100);
    }

    // ------------------------------------------------------------------ input

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (phase !== 'play' || !K || K.over || e.repeat) return;
      if (e.code === 'KeyW') held.KeyW = true;
      else if (e.code !== 'Space') act(e.code);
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
        if (!done) update(dt);
        updateHud();
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      K.over = true;
      held.KeyW = false;
      const passed = !K.fell;
      const score = passed
        ? clamp(1 - 0.06 * K.mistakes - 0.15 * K.lost - (K.blister ? 0.15 : 0) + (K.stam >= 30 ? 0 : -0.1), 0.5, 1)
        : 0.2;
      setStatus(`${passed ? 'Hike complete' : '<span style="color:#ff6b6b">FAILED: you fell out of the hike</span>'}`
        + `<span class="mg-step-hint">${K.mistakes} interval mistake${K.mistakes === 1 ? '' : 's'} · helped ${K.saved} · ${K.lost} fell out · finished with ${Math.round(K.stam)} stamina${K.blister ? ' · blister' : ''}</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'leadership'], { passed, mistakes: K.mistakes, helped: K.saved, lost: K.lost, blister: K.blister, score }));
      }, 2600);
    }
  });
}

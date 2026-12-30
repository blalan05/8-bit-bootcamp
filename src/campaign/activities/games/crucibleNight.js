/**
 * Crucible night movement. A squad file on the Crucible Trail by moonlight, side view. You are fifth of eight; all
 * you can see of the man ahead is the glow tape on the back of his helmet (inset, his back as you see it). Hold W
 * to walk: more than 6.5 m back and you hurry (kit rattles), more than 10 m and you break contact (the file walks
 * on a few seconds, then halts and waits for you to relink), on his heels and you walk into him. Hand-and-arm
 * signals come down the file and must be copied and passed back in time (I freeze, K take a knee, J danger area, L move out); some arm movements are not signals. A missed stop signal
 * means the man behind walks into you; a missed MOVE OUT leaves the rear behind. Danger area: one man at a time
 * across the road, never stopping on it. FREEZE is a short alert halt: stay standing, and moving is loud.
 * TAKE A KNEE is the long security halt: the file gets down, and this is where your eyes close (slower with
 * endurance). Tap Space or nod off; nodding off on the move is a stumble. Noise at 100 is an ambush; three
 * breaks or five nods fail too.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const WW = 80;
const G = 30;
const MPX = 4;
const PSX = 24;
const KEYS = ['KeyW', 'KeyI', 'KeyK', 'KeyJ', 'KeyL', 'Space'];
const EYE = '#14141f';
const TXT = '#e8e8f0';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const BODY = '#2c3826';
const EDGE = '#5a6a4c';
const PACK = '#222b1c';
const HELM = '#34402c';
const ARM = '#6a7a5c';
const FIST = '#9aa88a';
const RIFLE = '#0c0c0c';
const GLOW = '#8dffb0';
// The player's recruit is drawn brighter so his stride reads against the night
const SQUAD_PAL = { body: BODY, edge: EDGE, pack: PACK, helm: HELM, near: '#4a5a40', far: '#2a3426', boot: '#6a6a58' };
const ME_PAL = { body: '#4e6a3e', edge: '#94b078', pack: '#5e563c', helm: '#688650', near: '#a4b682', far: '#5e6e4e', boot: '#cfc4a0' };
const STRIDE = 1.6; // metres per full walk cycle

const N_MEN = 8;
const YOU = 4;
const SPACING = 4;
const FILE_V = 1.25;
const WALK_V = 1.8;
const HURRY_V = 2.6;
const CROSS_V = 3;
const FOLLOW_VMAX = 2.2;
const BUMP_GAP = 1.2;
const HEELS_CLEAR = 2;
const HURRY_GAP = 6.5;
const BREAK_GAP = 10;
const REJOIN_GAP = 5;
const LOST_MS = 3000; // how long the file walks on before it notices and halts
const RELINK_MSG_MS = 2500;
const BAND = [2.5, 6];
const GAP_SCALE = 12;
const VIS_NEAR = 5;
const VIS_FAR = 8;
const ROAD_W = 4;
const ROAD_VIS = 2;
const BREAK_LIMIT = 3;
const NOD_LIMIT = 5;

const NOISE_DECAY = 7;
const NOISE_BUMP = 20;
const NOISE_HEELS = 9;
const NOISE_HURRY = 14;
const NOISE_NOD = 12;
const HEELS_REBUMP_MS = 2500;
const NOISE_FIDGET = 10;
const NOISE_FREEZE = 32;
const NOISE_STUMBLE = 25;
const NOISE_ROAD = 22;
const NOISE_WRONG = 8;
const NOISE_EARLY = 15;
const NOISE_REAR = 8;

const DROWSY_WALK = 3;
const DROWSY_FREEZE = 0.6;
const DROWSY_KNEE = 9;
const DROWSY_HALT = 4;
const LID_AT = 55;
const SHAKE = 30;
const SLEEP_MS = 1600;
const SLEEP_GROW_MS = 600;
const SLEEP_MAX_MS = 5000;
const FALSE_STOP_MS = 1500;
const STUMBLE_MS = 1000;
const REAR_STUCK_MS = 2500;
const DECOY_MS = 1800;

const FREEZE_HOLD = [3000, 5000];
const KNEE_HOLD = [6000, 9000];
const WALK_GAP = [6000, 9000];

const KEY_SIG = { KeyI: 'freeze', KeyK: 'knee', KeyJ: 'danger', KeyL: 'move' };
const SIG_KEY = { freeze: 'I', knee: 'K', danger: 'J', move: 'L' };
const SIG_NAME = { freeze: 'FREEZE', knee: 'TAKE A KNEE', danger: 'DANGER AREA', move: 'MOVE OUT' };
const SIG_WHY = {
  freeze: 'He heard something. Stay standing.',
  knee: 'Security halt. Get down. This one lasts.',
  danger: 'A road ahead.',
  move: 'The halt is over.'
};
const SIG_LABEL = {
  freeze: 'FIST UP: FREEZE, I',
  knee: 'PALM DOWN: KNEE, K',
  danger: 'THROAT: DANGER, J',
  move: 'ARM FORWARD: MOVE, L',
  decoy: 'SLING: NOT A SIGNAL'
};

const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = (arr) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

function practiceEvents() {
  return [
    { kind: 'freeze', hold: 4000 },
    { kind: 'decoy' },
    { kind: 'knee', hold: 7000, drowsy: true },
    { kind: 'danger' },
    { kind: 'end' }
  ];
}

function runEvents() {
  const mixed = shuffle([
    { kind: 'freeze', hold: rand(...FREEZE_HOLD) },
    { kind: 'knee', hold: rand(...KNEE_HOLD) },
    { kind: 'decoy' },
    { kind: 'freeze', hold: rand(...FREEZE_HOLD) },
    { kind: 'knee', hold: rand(...KNEE_HOLD) },
    { kind: 'decoy' }
  ]);
  mixed.splice(3, 0, { kind: 'danger' });
  return [...mixed, { kind: 'end' }];
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runCrucibleNight(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Crucible: Night Movement',
      hint: '<strong>W</strong> walk · pass signals <strong>I</strong> freeze · <strong>K</strong> knee · <strong>J</strong> danger · <strong>L</strong> move out · <strong>Space</strong> stay awake'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = avgStatT(character, ['endurance']);
    const intT = avgStatT(character, ['intelligence']);
    const drowsyMul = 1.25 - 0.5 * endT;
    const sigWin = 1700 + 900 * intT;

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let S = null;
    const held = { KeyW: false };
    const say = { text: '', ms: 0, color: EYE, who: YOU };
    const speak = (text, ms, color = EYE, who = YOU) => Object.assign(say, { text, ms, color, who });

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
      '<strong>Hold W</strong> to walk. Keep the man ahead in the green band on the GAP gauge. All you can see of him is the <strong>glow tape</strong> on the back of his helmet (top right). Fall back and you hurry and your kit rattles; lose him and you <strong>break contact</strong>. The file walks on a few seconds, then halts and waits for you to <strong>relink</strong>. On his heels and you walk into him.',
      'Signals come down the file. <strong>Copy each one and pass it back</strong>. Miss one and the man behind walks into you or gets left behind. Not every arm movement is a signal.',
      '<strong>FREEZE</strong> (fist raised, <strong>I</strong>): he heard something. Stay on your feet and do not move a muscle. It only lasts a few seconds, you stay sharp, and stepping is loud.',
      '<strong>TAKE A KNEE</strong> (palm down, <strong>K</strong>): a long security halt. The whole file gets down. This is the one where your eyes close, so <strong>tap Space</strong> and wait for MOVE OUT.',
      '<strong>DANGER AREA</strong> (hand across the throat, <strong>J</strong>): a road, crossed one man at a time. Close up to the edge with W, wait for his MOVE OUT from the far side, then <strong>hold W</strong> and cross in one go. Never stop on the road. <strong>MOVE OUT</strong> (arm swung forward, <strong>L</strong>) starts you walking again.',
      'Day two, almost no sleep. Your eyes close on the long halts. Nod off while you are walking and you stumble.',
      'Bumps, rattles, stumbles and fidgets fill the NOISE gauge. At 100 the OPFOR hears you: <strong>ambush</strong>.'
    ];

    function briefPractice() {
      showBrief('Crucible night movement: walk-through', [
        ...RULES,
        'Walk-through: each signal once, labelled, then a road crossing. Nothing counts.'
      ], () => start(true));
    }

    function briefRun() {
      showBrief('Crucible night movement', [
        'About a mile and a half to the next event, no labels this time.',
        ...RULES,
        `Breaking contact <strong>${BREAK_LIMIT} times</strong>, nodding off <strong>${NOD_LIMIT} times</strong> or an ambush <strong>fails</strong> the event.`
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      const events = isPractice ? practiceEvents() : runEvents();
      S = {
        men: Array.from({ length: N_MEN }, (_, i) => ({ x: (YOU - i) * SPACING, v: 0, kneel: false, arm: null })),
        mode: 'walk',
        holdMs: 0,
        lostMs: 0,
        relinkMs: 0,
        holdKind: null,
        events,
        eventCount: events.length - 1,
        eventsDone: 0,
        nextMs: isPractice ? 4000 : 5000,
        sig: null,
        my: 'walk',
        moving: false,
        heels: false,
        heelsMs: 0,
        nods: 0,
        bumpCd: 0,
        earlyCd: 0,
        frozeMoved: false,
        sleepMs: 0,
        sleepStumble: false,
        stumbleMs: 0,
        shakeMs: 0,
        D: isPractice ? 10 : 20,
        noise: 0,
        noisePeak: 0,
        loudWarned: false,
        rear: { blind: false, stuckMs: 0, hurry: false },
        cross: null,
        road: null,
        roadStopped: false,
        total: 0,
        correct: 0,
        wrong: 0,
        missed: 0,
        breaks: 0,
        bumps: 0,
        stumbles: 0,
        crossFaults: 0,
        walkMs: 0,
        bandMs: 0,
        over: false,
        afterMs: 0
      };
      speak(isPractice ? 'STAY ON HIS GLOW TAPE.' : 'MOVING OUT. NOT A SOUND.', 1800, EYE, YOU - 1);
    }

    const me = () => S.men[YOU];
    const ahead = () => S.men[YOU - 1];
    const gap = () => ahead().x - me().x;
    const asleep = () => S.sleepMs > 0;
    const broken = () => S.mode === 'lost' || S.mode === 'wait';
    const halted = () => ['freeze', 'knee', 'edge', 'crossed'].includes(S.my) || S.mode === 'hold';

    function visibility() {
      const bonus = S.cross ? ROAD_VIS : 0;
      return clamp((VIS_FAR + bonus - gap()) / (VIS_FAR - VIS_NEAR), 0, 1);
    }

    function addNoise(n) {
      S.noise += n;
      if (practice && S.noise >= 95) {
        S.noise = 95;
        if (!S.loudWarned) {
          S.loudWarned = true;
          speak('TOO LOUD! THAT IS AN AMBUSH.', 2000, RED, YOU - 1);
        }
      }
      S.noisePeak = Math.max(S.noisePeak, S.noise);
      if (!practice && S.noise >= 100) end('ambush');
    }

    // ------------------------------------------------------------------ signals

    function giveSignal(kind, next = 'walk') {
      if (S.sig) expireSignal();
      S.sig = { kind, next, ms: 0, win: kind === 'decoy' ? DECOY_MS : sigWin, passed: false };
      if (kind !== 'decoy') S.total++;
    }

    function expireSignal() {
      const sig = S.sig;
      S.sig = null;
      if (!sig || sig.passed || sig.kind === 'decoy') return;
      S.missed++;
      if (sig.kind === 'move') {
        S.rear.stuckMs = REAR_STUCK_MS;
        if (['freeze', 'knee', 'edge', 'crossed'].includes(S.my)) S.my = sig.next;
        speak(practice ? 'YOU NEVER PASSED IT. THE REAR IS STILL SITTING.' : 'PSST... ARE WE MOVING?', 1800, RED, YOU + 1);
      } else {
        S.rear.blind = true;
        if (practice) speak(`MISSED IT: ${SIG_NAME[sig.kind]}. THE MAN BEHIND YOU NEVER SAW IT.`, 2200, RED, YOU + 1);
      }
    }

    function passKey(code) {
      const kind = KEY_SIG[code];
      const sig = S.sig;
      if (sig && !sig.passed && sig.kind === kind) {
        sig.passed = true;
        S.correct++;
        me().arm = { kind, ms: 0 };
        S.men[YOU + 1].arm = { kind, ms: -400 };
        if (kind === 'freeze') S.my = 'freeze';
        else if (kind === 'knee') S.my = 'knee';
        else if (kind === 'danger') S.my = 'edge';
        else S.my = sig.next;
        return;
      }
      if (sig?.passed && sig.kind === kind) return;
      S.wrong++;
      me().arm = { kind, ms: 0 };
      addNoise(NOISE_WRONG);
      if (kind !== 'move') S.rear.stuckMs = Math.max(S.rear.stuckMs, FALSE_STOP_MS);
      const msg = sig?.kind === 'decoy' ? 'HE WAS FIXING HIS SLING.' : sig ? 'WRONG SIGNAL!' : 'NOBODY GAVE A SIGNAL.';
      speak(msg, 1600, RED, YOU + 1);
    }

    // ------------------------------------------------------------------ file ahead

    function nextEvent() {
      const ev = S.events.shift();
      if (!ev) return;
      if (ev.kind === 'end') { end('done'); return; }
      S.eventsDone++;
      if (ev.kind === 'decoy') {
        giveSignal('decoy');
        S.nextMs = walkGap();
      } else if (ev.kind === 'danger') {
        giveSignal('danger');
        const r0 = S.men[0].x + 1;
        S.mode = 'cross';
        S.cross = { r0, r1: r0 + ROAD_W, turn: 0, pauseMs: 0, signaled: false };
        S.road = { r0, r1: r0 + ROAD_W };
      } else {
        giveSignal(ev.kind);
        S.mode = 'hold';
        S.holdKind = ev.kind;
        S.holdMs = ev.hold;
        if (ev.drowsy) S.D = Math.max(S.D, 75);
      }
    }

    const walkGap = () => (practice ? rand(4000, 5000) : rand(...WALK_GAP));

    function farTarget(order) {
      const c = S.cross;
      return c.r1 + 1.5 + (c.turn - order) * 3;
    }

    function nearTarget(order) {
      const c = S.cross;
      return c.r0 - 1 - (order - c.turn - 1) * 2.5;
    }

    function relink() {
      S.mode = 'walk';
      S.relinkMs = RELINK_MSG_MS;
      S.nextMs = Math.max(S.nextMs, 3500);
      speak('GOT YOU. MOVING OUT.', 1800, EYE, YOU - 1);
    }

    function updateFile(dt) {
      const s = dt / 1000;
      if (S.relinkMs > 0) S.relinkMs -= dt;
      if (S.mode === 'walk') {
        S.nextMs -= dt;
        // No new signal while he is out of sight: you either close up or break contact
        if (S.nextMs <= 0 && gap() < VIS_FAR) nextEvent();
      } else if (S.mode === 'hold') {
        S.holdMs -= dt;
        if (S.holdMs <= 0) {
          giveSignal('move', 'walk');
          S.mode = 'walk';
          S.holdKind = null;
          S.nextMs = walkGap();
        }
      } else if (broken()) {
        if (gap() < REJOIN_GAP) relink();
        else if (S.mode === 'lost') {
          S.lostMs -= dt;
          if (S.lostMs <= 0) {
            S.mode = 'wait';
            speak('HALT! WAIT FOR THE REAR.', 2200, EYE, YOU - 1);
          }
        }
      } else if (S.mode === 'cross') {
        updateCrossing(dt);
      }
      if (S.over) return;

      for (let i = 0; i < YOU; i++) {
        const m = S.men[i];
        let v;
        if (S.mode === 'hold' || S.mode === 'wait') v = 0;
        else if (S.mode === 'cross') {
          const c = S.cross;
          if (i < c.turn || (i === c.turn && c.pauseMs <= 0)) v = clamp((farTarget(i) - m.x) * 1.5, 0, CROSS_V);
          else if (i > c.turn) v = clamp((nearTarget(i) - m.x) * 0.9, 0, FOLLOW_VMAX);
          else v = 0;
          if (i > 0) v = Math.min(v, Math.max(0, (S.men[i - 1].x - 1.5 - m.x) / s));
          m.v = v;
        } else if (i === 0) v = FILE_V * (1 + 0.3 * Math.sin(t / 2600) + 0.12 * Math.sin(t / 870));
        else v = clamp((S.men[i - 1].x - SPACING - m.x) * 0.9, 0, FOLLOW_VMAX);
        if (S.mode === 'walk' || S.mode === 'lost') m.v += (v - m.v) * Math.min(1, dt / 350);
        else m.v = v;
        m.x += m.v * s;
        m.kneel = (S.mode === 'hold' && S.holdKind === 'knee') || S.mode === 'wait' || (S.mode === 'cross' && m.v < 0.1);
      }
    }

    function updateCrossing(dt) {
      const c = S.cross;
      if (c.pauseMs > 0) {
        c.pauseMs -= dt;
        return;
      }
      if (c.turn >= N_MEN) {
        giveSignal('move', 'walk');
        S.mode = 'walk';
        S.cross = null;
        S.nextMs = walkGap();
        return;
      }
      if (c.turn === YOU) {
        if (!c.signaled) {
          c.signaled = true;
          giveSignal('move', 'crossing');
        }
        if (me().x >= c.r1 + 0.5) {
          S.my = 'crossed';
          // Crossed before passing MOVE OUT: a late pass or expiry must not undo this
          if (S.sig?.kind === 'move') S.sig.next = 'crossed';
          advanceTurn();
        }
        return;
      }
      if (S.men[c.turn].x >= c.r1 + 0.5) advanceTurn();
    }

    function advanceTurn() {
      S.cross.turn++;
      S.cross.pauseMs = 700;
    }

    // ------------------------------------------------------------------ the rear

    function updateRear(dt) {
      const s = dt / 1000;
      const R = S.rear;
      for (let i = YOU + 1; i < N_MEN; i++) {
        const m = S.men[i];
        const lead = S.men[i - 1];
        let v;
        if (i === YOU + 1 && R.blind) {
          v = FILE_V;
          if (lead.x - (m.x + v * s) < BUMP_GAP) {
            m.x = lead.x - BUMP_GAP;
            R.blind = false;
            S.bumps++;
            addNoise(NOISE_BUMP);
            speak('OOF!', 1000, RED, YOU + 1);
            v = 0;
          }
        } else if (i === YOU + 1 && R.stuckMs > 0) {
          R.stuckMs -= dt;
          v = 0;
          if (R.stuckMs <= 0) R.hurry = true;
        } else if (S.cross && i > S.cross.turn) {
          v = clamp((nearTarget(i) - m.x) * 0.9, 0, FOLLOW_VMAX);
        } else if (S.cross && (i < S.cross.turn || (i === S.cross.turn && S.cross.pauseMs <= 0))) {
          v = clamp((farTarget(i) - m.x) * 1.5, 0, CROSS_V);
        } else if (S.cross) {
          v = 0;
        } else {
          const vmax = i === YOU + 1 && R.hurry ? 3 : FOLLOW_VMAX;
          v = clamp((lead.x - SPACING - m.x) * 0.9, 0, vmax);
        }
        if (!(i === YOU + 1 && R.blind)) v = Math.min(v, Math.max(0, (lead.x - 1.5 - m.x) / s));
        m.v = v;
        m.x += v * s;
        m.kneel = !R.blind && v < 0.1 && (halted() || !!S.cross);
      }
      if (R.hurry) {
        const rg = me().x - S.men[YOU + 1].x;
        if (rg > SPACING + 1.5) addNoise(NOISE_REAR * s);
        else R.hurry = false;
      }
    }

    // ------------------------------------------------------------------ you

    function updateMe(dt) {
      const s = dt / 1000;
      const m = me();
      const a = ahead();
      S.moving = false;
      S.bumpCd -= dt;
      S.earlyCd -= dt;
      if (S.shakeMs > 0) S.shakeMs -= dt;

      const drain = S.my === 'knee' ? DROWSY_KNEE : S.my === 'freeze' ? DROWSY_FREEZE : halted() ? DROWSY_HALT : DROWSY_WALK;
      S.D += drain * drowsyMul * s;
      if (S.sleepMs > 0) {
        S.sleepMs -= dt;
        if (S.sleepMs <= 0 && S.sleepStumble) {
          S.sleepStumble = false;
          S.stumbleMs = STUMBLE_MS;
          S.stumbles++;
          addNoise(NOISE_STUMBLE);
          speak('STUMBLED!', 1200, RED, YOU);
        }
        return;
      }
      if (S.D >= 100) {
        S.sleepMs = Math.min(SLEEP_MAX_MS, SLEEP_MS + SLEEP_GROW_MS * S.nods);
        S.sleepStumble = held.KeyW && !['freeze', 'knee', 'edge'].includes(S.my);
        S.nods++;
        S.D = 50;
        if (!practice && S.nods >= NOD_LIMIT) {
          end('asleep');
          return;
        }
        if (!S.sleepStumble) {
          addNoise(NOISE_NOD);
          speak('CLUNK. HELMET ON RIFLE.', 1400, RED, YOU + 1);
        }
        return;
      }
      if (S.stumbleMs > 0) {
        S.stumbleMs -= dt;
        return;
      }

      const c = S.cross;
      if (c && S.my === 'crossed') {
        // Close up on your own so the men behind have room to clear the road
        const step = Math.min(farTarget(YOU) - m.x, a.x - BUMP_GAP - m.x, WALK_V * s);
        if (step > 0) {
          m.x += step;
          S.moving = true;
        }
        return;
      }
      const onRoad = c && m.x >= c.r0 && m.x <= c.r1;
      if (!held.KeyW) {
        S.frozeMoved = false;
        if (onRoad && (S.my === 'crossing' || S.my === 'walk')) {
          addNoise(NOISE_ROAD * s);
          if (!S.roadStopped) {
            S.roadStopped = true;
            S.crossFaults++;
            speak('DO NOT STOP ON THE ROAD!', 1400, RED, YOU - 1);
          }
        }
        return;
      }
      S.roadStopped = false;
      if (S.my === 'freeze') {
        if (!S.frozeMoved) {
          S.frozeMoved = true;
          addNoise(NOISE_FREEZE);
          speak('YOU MOVED!', 1200, RED, YOU - 1);
        }
        addNoise(NOISE_FIDGET * s);
        return;
      }
      if (S.my === 'knee') {
        addNoise(NOISE_FIDGET * 0.5 * s);
        return;
      }
      let speed = WALK_V;
      let hurrying = false;
      if (onRoad) speed = CROSS_V;
      else if (gap() > HURRY_GAP && !c) {
        speed = HURRY_V;
        hurrying = true;
      }
      let next = m.x + speed * s;
      if (c && S.my === 'edge') next = Math.min(next, Math.max(m.x, Math.min(nearTarget(YOU), c.r0 - 1)));
      if (c && S.my === 'walk' && c.turn < YOU && next > c.r0 - 0.3) {
        next = c.r0 - 0.3;
        if (S.earlyCd <= 0) {
          S.earlyCd = 1500;
          S.crossFaults++;
          addNoise(NOISE_EARLY);
          speak('WAIT YOUR TURN!', 1400, RED, YOU - 1);
        }
      }
      const cap = a.x - BUMP_GAP;
      if (next > cap) {
        next = Math.max(m.x, cap);
        S.heelsMs += dt;
        if ((!S.heels && S.bumpCd <= 0) || S.heelsMs >= HEELS_REBUMP_MS) {
          S.heels = true;
          S.heelsMs = 0;
          S.bumpCd = 1200;
          S.bumps++;
          addNoise(NOISE_BUMP);
          speak('WATCH IT!', 1000, RED, YOU - 1);
        } else addNoise(NOISE_HEELS * s);
      }
      if (gap() > HEELS_CLEAR) {
        S.heels = false;
        S.heelsMs = 0;
      }
      // The extra ground lost while the file walks on costs no extra noise
      if (hurrying && gap() <= BREAK_GAP) addNoise(NOISE_HURRY * s);
      if (next - m.x > 0.1 * s) S.moving = true;
      m.x = next;
    }

    function shakeOff() {
      if (asleep() || S.D <= 25) return;
      S.D = Math.max(0, S.D - SHAKE);
      S.shakeMs = 220;
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (phase !== 'play' || !S) return;
      if (S.over) {
        if (practice && S.afterMs > 0) {
          S.afterMs -= dt;
          if (S.afterMs <= 0) briefRun();
        }
        return;
      }
      if (S.sig) {
        S.sig.ms += dt;
        if (S.sig.ms >= S.sig.win) expireSignal();
      }
      for (const m of S.men) if (m.arm) {
        m.arm.ms += dt;
        if (m.arm.ms > 900) m.arm = null;
      }
      updateFile(dt);
      if (S.over) return;
      updateMe(dt);
      updateRear(dt);
      S.noise = Math.max(0, S.noise - NOISE_DECAY * dt / 1000);

      if (S.mode === 'walk' && !S.cross) {
        S.walkMs += dt;
        const gp = gap();
        if (gp >= BAND[0] && gp <= BAND[1]) S.bandMs += dt;
        if (gp > BREAK_GAP) {
          S.mode = 'lost';
          S.lostMs = LOST_MS;
          S.relinkMs = 0;
          if (practice) {
            speak('LOST HIM! WHERE DID HE GO?', 1800, RED, YOU);
          } else {
            S.breaks++;
            speak(S.breaks >= BREAK_LIMIT ? 'LOST CONTACT AGAIN!' : 'LOST CONTACT!', 1600, RED, YOU);
            if (S.breaks >= BREAK_LIMIT) end('contact');
          }
        }
      }
    }

    /** [highlighted key code or '', html hint] */
    function advice() {
      if (asleep()) return ['', 'You nodded off...'];
      if (S.stumbleMs > 0) return ['', 'You stumbled. Get your feet back under you.'];
      if (S.D >= LID_AT) return ['Space', 'Your eyes are closing. <strong>Tap Space</strong> to shake it off.'];
      const sig = S.sig;
      if (sig && !sig.passed && visibility() > 0) {
        if (sig.kind === 'decoy') {
          return ['', practice ? 'He is only fixing his sling. That is <strong>not a signal</strong>: pass nothing.' : 'He is moving his arm. Is that a signal?'];
        }
        return practice
          ? [`Key${SIG_KEY[sig.kind]}`, `${SIG_WHY[sig.kind]} <strong>${SIG_KEY[sig.kind]}</strong> passes it back.`]
          : ['', 'Signal! Copy it and pass it back.'];
      }
      if (S.my === 'freeze') return ['', 'Frozen. He heard something: stay on your feet and <strong>do not move</strong> until MOVE OUT.'];
      if (S.my === 'knee') return ['', 'You are down. This halt lasts, so <strong>tap Space</strong> when your eyes close and wait for MOVE OUT.'];
      const c = S.cross;
      if (c && S.my === 'edge') return ['KeyW', 'Danger area. Close up to the edge (W) as the men ahead cross, then wait for his MOVE OUT.'];
      if (c && S.my === 'crossing') return ['KeyW', 'Your turn: <strong>hold W</strong> and cross in one go. Do not stop on the road.'];
      if (c && S.my === 'crossed') return ['', 'Across. You move up behind him to make room for the rear, then take a knee. Wait for MOVE OUT.'];
      if (c) return ['', 'Danger area ahead. Wait your turn to cross.'];
      if (S.mode === 'lost') return ['KeyW', 'You lost him and the file is still walking. <strong>Hold W</strong> and keep after them.'];
      if (S.mode === 'wait') return ['KeyW', 'The file has halted and is <strong>waiting for you</strong>. <strong>Hold W</strong> to relink.'];
      const gp = gap();
      if (S.relinkMs > 0 && gp >= HEELS_CLEAR) return ['KeyW', 'Relinked! The file is moving again. <strong>Hold W</strong> and keep up.'];
      if (gp >= VIS_FAR) return ['KeyW', 'You cannot see him. <strong>Hold W</strong> and close up before you break contact.'];
      if (gp > HURRY_GAP) return ['KeyW', S.moving ? 'Falling behind! You are hurrying and your kit rattles.' : 'Falling behind! <strong>Hold W</strong> to catch up.'];
      if (gp < HEELS_CLEAR) return ['', 'On his heels. <strong>Ease off W.</strong>'];
      return ['KeyW', '<strong>Hold W</strong> to keep your interval in the green band. Watch his glow tape.'];
    }

    // ------------------------------------------------------------------ drawing (world at 2x)

    // Camera snapped to whole world pixels so scenery scrolls together
    const toSx = m => PSX + Math.round(m * MPX) - Math.round(me().x * MPX);
    const hash = n => (((n * 7919 + 104729) % 97) + 97) % 97;
    const strideFrame = i => ((Math.floor((S.men[i].x / STRIDE) * 4) + i) % 4 + 4) % 4;

    function drawProp(m, sx) {
      if (S.road && m > S.road.r0 - 1.5 && m < S.road.r1 + 1.5) return;
      const r = hash(m);
      if (m % 9 === 0) {
        // Trail marker post
        px(g, sx, G - 7, '#6a5c48', 1, 7);
        px(g, sx, G - 7, '#b0a888', 1, 1);
      } else if (r < 22) {
        px(g, sx - 2, G - 2, '#2e4636', 5, 2);
        px(g, sx - 1, G - 3, '#3c5a44', 3, 1);
        px(g, sx - 1, G - 3, '#5a7a60', 1, 1);
      } else if (r < 40) {
        px(g, sx - 1, G - 2, '#5c6070', 3, 2);
        px(g, sx, G - 2, '#8a90a0', 1, 1);
      } else if (r < 62) {
        px(g, sx, G - 2, '#4a6448', 1, 2);
        px(g, sx + 2, G - 1, '#4a6448', 1, 1);
        px(g, sx + 1, G - 3, '#3c5a44', 1, 3);
      }
    }

    function drawWorld() {
      const cam = me().x;
      px(g, 0, 0, '#0e1426', WW, G);
      for (let i = 0; i < 26; i++) {
        const sx = ((i * 37 - cam * 0.4) % 96 + 96) % 96 - 8;
        const sy = 1 + ((i * 13) % 12);
        px(g, sx, sy, (i % 3) ? '#5a6488' : '#a8b0d0', 1, 1);
      }
      px(g, 61, 3, '#d8d8c8', 3, 1);
      px(g, 60, 4, '#d8d8c8', 5, 3);
      px(g, 61, 7, '#d8d8c8', 3, 1);
      px(g, 62, 5, '#b8b8a8', 1, 1);
      for (let x = 0; x < WW; x++) {
        const d = (x + cam * 1.2) / 6;
        const h = Math.round(16 + 2 * Math.sin(d) + 1.5 * Math.sin(d * 2.1 + 1));
        px(g, x, h, '#1c283c', 1, G - h);
        px(g, x, h, '#2c3a54', 1, 1);
      }
      for (let i = 0; i < 28; i++) {
        const tx = Math.round(((i * 11 - cam * 2.6) % 308 + 308) % 308 - 10);
        if (tx > WW) continue;
        const th = 4 + ((i * 7) % 5);
        px(g, tx, G - 3 - th, '#0c1220', 5, th + 3);
        px(g, tx + 1, G - 5 - th, '#0c1220', 3, 2);
        px(g, tx + 2, G - 6 - th, '#0c1220', 1, 1);
        px(g, tx + 4, G - 3 - th, '#34445e', 1, th);
        px(g, tx + 3, G - 5 - th, '#34445e', 1, 2);
      }
      px(g, 0, G, '#2a2a22', WW, 40 - G);
      px(g, 0, G, '#4a4836', WW, 1);
      px(g, 0, G + 1, '#34322a', WW, 1);
      for (let m = Math.floor(cam - 8); m < cam + 16; m++) {
        const sx = toSx(m);
        const r = hash(m + 31);
        // Only the top two rows of ground show above the key boxes
        px(g, sx + (r % 2), G, r % 3 ? '#7a7458' : '#2a2a22', 2, 1);
        px(g, sx + 2 - (r % 2), G + 1, '#5e5a44', 1 + (r % 2), 1);
        drawProp(m, sx);
      }
      if (S.road) {
        const s0 = Math.round(toSx(S.road.r0));
        const s1 = Math.round(toSx(S.road.r1));
        if (s1 > 0 && s0 < WW) {
          px(g, s0, G, '#9a9a90', s1 - s0, 1);
          px(g, s0, G + 1, '#6e6e66', s1 - s0, 4);
          for (let x = s0 + 2; x < s1 - 1; x += 4) px(g, x, G + 3, '#c8c0a0', 2, 1);
          px(g, s0 - 1, G - 1, '#5a5a48', 1, 3);
          px(g, s1, G - 1, '#5a5a48', 1, 3);
        }
      }
    }

    function drawArm(x, gy, kind, ms) {
      if (ms < 0) return;
      const up = Math.floor(ms / 220) % 2;
      if (kind === 'freeze') {
        px(g, x + 1, gy - 15, ARM, 1, 4);
        px(g, x + 1, gy - 16, FIST, 1, 1);
      } else if (kind === 'knee') {
        px(g, x + 2, gy - 10, ARM, 3, 1);
        px(g, x + 5, gy - 10 + up, FIST, 1, 1);
      } else if (kind === 'danger') {
        px(g, x - 1 + up, gy - 10, ARM, 3, 1);
      } else if (kind === 'move') {
        if (up) px(g, x + 2, gy - 13, ARM, 2, 1);
        else px(g, x + 1, gy - 15, ARM, 1, 4);
      } else {
        px(g, x + 1, gy - 10 + up, ARM, 1, 2);
      }
    }

    /** One leg from the hip down to a foot `reach` px ahead of the hip, lifted `lift` px. */
    function drawLeg(x, hip, gy, reach, lift, color, boot) {
      const len = gy - lift - hip;
      for (let k = 0; k < len - 1; k++) {
        const off = Math.round((reach * (k + 1)) / (len - 1));
        px(g, x + off, hip + k, color, 1, 1);
      }
      px(g, x + reach, gy - lift - 1, boot, 2, 1);
    }

    function drawMan(i) {
      const m = S.men[i];
      const x = toSx(m.x);
      if (x < -8 || x > WW + 8) return;
      const gy = G;
      const isMe = i === YOU;
      const P = isMe ? ME_PAL : SQUAD_PAL;
      const walking = isMe ? S.moving : m.v > 0.15;
      const f = strideFrame(i);
      const kneel = isMe ? !S.moving && ['knee', 'edge', 'crossed'].includes(S.my) : m.kneel;
      const tape = i === YOU - 1 ? GLOW : '#3a6a48';
      if (isMe && S.stumbleMs > 0) {
        px(g, x - 5, gy - 3, P.body, 8, 3);
        px(g, x - 6, gy - 4, P.pack, 3, 2);
        px(g, x + 3, gy - 2, P.helm, 2, 2);
        return;
      }
      if (kneel) {
        px(g, x - 2, gy - 2, P.body, 4, 2);
        px(g, x + 1, gy - 1, P.body, 2, 1);
        px(g, x - 2, gy - 7, P.body, 4, 5);
        px(g, x + 1, gy - 7, P.edge, 1, 4);
        px(g, x - 5, gy - 8, P.pack, 3, 6);
        px(g, x - 1, gy - 9, P.body, 2, 2);
        px(g, x - 2, gy - 10, P.helm, 4, 1);
        px(g, x - 2, gy - 10, tape, 1, 1);
        px(g, x + 2, gy - 7, RIFLE, 1, 5);
        if (m.arm) drawArm(x, gy + 3, m.arm.kind, m.arm.ms);
        if (i === YOU - 1 && S.sig) drawArm(x, gy + 3, S.sig.kind, S.sig.ms);
        return;
      }
      // Frames 0 and 2 are full strides, 1 and 3 are passing poses with the body raised
      const bob = walking && f % 2 ? -1 : 0;
      const by = gy + bob;
      const hip = by - 5;
      if (!walking) {
        drawLeg(x - 1, hip, gy, 0, 0, P.far, P.boot);
        drawLeg(x + 1, hip, gy, 0, 0, P.near, P.boot);
      } else if (f === 0) {
        drawLeg(x - 1, hip, gy, -2, 0, P.far, P.boot);
        drawLeg(x, hip, gy, 3, 0, P.near, P.boot);
      } else if (f === 1) {
        drawLeg(x, hip, gy, 1, 1, P.far, P.boot);
        drawLeg(x, hip, gy, -1, 0, P.near, P.boot);
      } else if (f === 2) {
        drawLeg(x, hip, gy, 3, 0, P.far, P.boot);
        drawLeg(x - 1, hip, gy, -2, 0, P.near, P.boot);
      } else {
        drawLeg(x, hip, gy, -1, 0, P.far, P.boot);
        drawLeg(x, hip, gy, 1, 1, P.near, P.boot);
      }
      if (isMe && walking && f % 2 === 0) {
        px(g, x - 6, gy - 1, '#8a8468', 1, 1);
        px(g, x - 8, gy - 2, '#5e5a44', 1, 1);
      }
      px(g, x - 2, by - 9, P.body, 4, 4);
      px(g, x + 1, by - 9, P.edge, 1, 4);
      px(g, x - 5, by - 11, P.pack, 3, 7);
      px(g, x, by - 11, P.body, 2, 2);
      px(g, x - 1, by - 12, P.helm, 4, 1);
      px(g, x - 1, by - 12, tape, 1, 1);
      px(g, x + 2, by - 9, RIFLE, 1, 4);
      if (m.arm) drawArm(x, by, m.arm.kind, m.arm.ms);
      if (i === YOU - 1 && S.sig) drawArm(x, by, S.sig.kind, S.sig.ms);
    }

    function drawFile() {
      for (let i = N_MEN - 1; i >= 0; i--) if (i !== YOU) drawMan(i);
    }

    function drawMe() {
      drawMan(YOU);
      const x = toSx(me().x);
      const bob = S.moving && strideFrame(YOU) % 2 ? -1 : 0;
      const top = ['knee', 'edge', 'crossed'].includes(S.my) && !S.moving ? G - 13 : G - 15 + bob;
      px(g, x - 1, top, ACCENT, 3, 1);
      px(g, x, top + 1, ACCENT, 1, 1);
    }

    function drawNight() {
      g.fillStyle = 'rgba(2, 4, 14, 0.35)';
      g.fillRect(0, 0, WW, 40);
    }

    // ------------------------------------------------------------------ inset: his back as you see it (1x)

    const IX = 112;
    const IY = 2;
    const IW = 46;
    const IH = 32;

    function insetText(text, y, color) {
      drawPixelText(g, text, IX + Math.round((IW - textWidth(text)) / 2), IY + y, color);
    }

    /** Trail specks that rush toward you while you walk. */
    function drawInsetTrail() {
      for (let i = 0; i < 6; i++) {
        const p = (((me().x / 3 + i / 6) % 1) + 1) % 1;
        const side = i % 2 ? 1 : -1;
        const x = IX + IW / 2 + side * (8 + p * 13);
        const y = IY + 16 + p * 13;
        px(g, x, y, p > 0.5 ? '#6a6650' : '#44423a', p > 0.6 ? 2 : 1, 1);
      }
    }

    function drawLostInset() {
      const waiting = S.mode === 'wait';
      const gp = gap();
      if (waiting) {
        insetText('FILE IS', 4, ACCENT);
        insetText('WAITING', 11, ACCENT);
      } else {
        insetText('LOST HIM', 4, RED);
        insetText(S.mode === 'lost' ? 'KEEP GOING' : 'CLOSE UP', 11, GREY);
      }
      insetText(`${Math.round(gp)}M AHEAD`, 18, TXT);
      // You (yellow) closing on him (green)
      const x0 = IX + 5;
      const span = IW - 14;
      px(g, x0, IY + 27, '#2a2a3a', span + 3, 1);
      px(g, x0 + span, IY + 26, GLOW, 3, 3);
      const k = clamp((gp - REJOIN_GAP) / 12, 0, 1);
      px(g, x0 + span - 4 - Math.round(k * (span - 4)), IY + 26, ACCENT, 3, 3);
    }

    function drawInset() {
      px(g, IX, IY, EYE, IW, IH);
      px(g, IX + 1, IY + 1, '#05070e', IW - 2, IH - 2);
      if (asleep()) return;
      const vis = visibility();
      if (vis <= 0) {
        drawLostInset();
        return;
      }
      drawInsetTrail();
      const a = ahead();
      const kneel = a.kneel;
      const bob = a.v > 0.15 && !kneel ? Math.floor(t / 260) % 2 : 0;
      const f = strideFrame(YOU);
      const sway = S.moving ? [1, 0, -1, 0][f] : 0;
      const ox = IX + 2 + sway;
      const oy = IY + 1 + (kneel ? 4 : 0) + bob + (S.moving && f % 2 === 0 ? 1 : 0);
      const q = (ux, uy, w, h, c) => px(g, ox + ux * 3, oy + uy * 3, c, w * 3, h * 3);
      g.save();
      g.beginPath();
      g.rect(IX + 1, IY + 1, IW - 2, IH - 2);
      g.clip();
      g.globalAlpha = 0.25 + 0.75 * vis;
      q(5, 2, 4, 2, HELM);
      q(4, 3, 6, 1, HELM);
      q(6, 4, 2, 1, '#2a2420');
      q(3, 5, 8, 5, BODY);
      q(4, 6, 6, 3, PACK);
      q(4, 5, 6, 1, '#2c3424');
      q(2, 5, 1, 4, BODY);
      const sig = S.sig;
      const up = Math.floor(t / 250) % 2;
      if (!sig) q(11, 5, 1, 4, BODY);
      else if (sig.kind === 'freeze') {
        q(11, 5, 2, 1, ARM);
        q(12, 1, 1, 4, ARM);
        q(12, 0, 1, 1, FIST);
      } else if (sig.kind === 'knee') {
        q(11, 5, 2, 1, ARM);
        q(13, 5 + up, 1, 1, FIST);
      } else if (sig.kind === 'danger') {
        q(11, 4, 1, 2, ARM);
        q(6 + up, 4, 5 - up, 1, ARM);
        q(5 + up, 4, 1, 1, FIST);
      } else if (sig.kind === 'move') {
        if (Math.floor(t / 320) % 2) {
          q(11, 1, 1, 4, ARM);
          q(11, 0, 1, 1, FIST);
        } else {
          q(11, 3, 1, 2, ARM);
          q(12, 2, 1, 1, FIST);
          px(g, ox + 33, oy + 2, ARM, 1, 3);
        }
      } else {
        q(10, 5 + up, 1, 2, ARM);
        q(11, 5, 1, 1, ARM);
      }
      g.globalAlpha = vis;
      q(5, 2, 1, 1, GLOW);
      q(8, 2, 1, 1, GLOW);
      g.restore();
      if (practice && sig && sig.ms < sig.win) {
        const label = SIG_LABEL[sig.kind];
        drawPixelText(g, label, W - textWidth(label) - 2, IY + IH + 2, sig.kind === 'decoy' ? GREY : ACCENT);
      }
    }

    // ------------------------------------------------------------------ HUD (1x)

    function gauge(label, y, k, color, band) {
      drawPixelText(g, label, 2, y, TXT);
      px(g, 24, y, EYE, 42, 5);
      px(g, 25, y + 1, '#2a2a3a', 40, 3);
      if (band) px(g, 25 + Math.round(band[0] * 40), y + 1, '#2e5a3a', Math.round((band[1] - band[0]) * 40), 3);
      if (color) px(g, 25, y + 1, color, Math.round(clamp(k, 0, 1) * 40), 3);
    }

    function drawHud() {
      const gp = gap();
      gauge('GAP', 2, 0, null, [BAND[0] / GAP_SCALE, BAND[1] / GAP_SCALE]);
      const mk = 25 + Math.round(clamp(gp / GAP_SCALE, 0, 1) * 38);
      px(g, mk, 1, gp > HURRY_GAP ? RED : gp < HEELS_CLEAR ? ACCENT : GO, 2, 7);
      gauge('NOISE', 9, S.noise / 100, S.noise > 70 ? RED : S.noise > 40 ? ACCENT : GREY);
      gauge('AWAKE', 16, 1 - S.D / 100, S.D >= LID_AT ? RED : S.D > 40 ? ACCENT : GO);
      if (!practice) {
        drawPixelText(g, `LOST ${S.breaks} OF ${BREAK_LIMIT}`, 70, 2, S.breaks ? RED : TXT);
        drawPixelText(g, `NODS ${S.nods} OF ${NOD_LIMIT}`, 70, 9, S.nods ? RED : TXT);
      }
      if (S.moving) {
        const hurry = gap() > HURRY_GAP && !S.cross;
        drawPixelText(g, hurry ? 'HURRY' : 'MOVING', 70, 16, hurry ? ACCENT : GO);
        const lit = strideFrame(YOU) % 2;
        for (let c = 0; c < 2; c++) {
          const cx = 100 + c * 5;
          const col = c === lit ? GO : '#2e5a3a';
          px(g, cx, 16, col, 1, 1);
          px(g, cx + 1, 17, col, 1, 1);
          px(g, cx + 2, 18, col, 1, 1);
          px(g, cx + 1, 19, col, 1, 1);
          px(g, cx, 20, col, 1, 1);
        }
      } else {
        drawPixelText(g, 'STOPPED', 70, 16, GREY);
      }

      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      const frozen = S.my === 'freeze' || S.my === 'knee';
      const sigFill = (code) => {
        const arm = me().arm;
        if (arm && arm.kind === KEY_SIG[code] && arm.ms < 500) {
          return S.sig?.passed && S.sig.kind === arm.kind ? GO : RED;
        }
        return key === code ? blink : GREY;
      };
      const boxes = [
        ['W', frozen ? 'STILL' : 'WALK', frozen ? (held.KeyW ? RED : GO) : S.moving ? GO : key === 'KeyW' ? blink : GREY],
        ['I', 'FREEZE', sigFill('KeyI')],
        ['K', 'KNEE', sigFill('KeyK')],
        ['J', 'DANGER', sigFill('KeyJ')],
        ['L', 'MOVE', sigFill('KeyL')],
        ['SPC', 'WAKE', S.shakeMs > 0 ? GO : key === 'Space' ? blink : GREY]
      ];
      const widths = boxes.map(([k, verb]) => Math.max(textWidth(k), textWidth(verb)) + 6);
      const spare = W - widths.reduce((a, b) => a + b, 0);
      const pad = Math.max(1, Math.floor(spare / (boxes.length + 1)));
      let x = Math.max(0, Math.floor((spare - pad * (boxes.length - 1)) / 2));
      boxes.forEach(([k, verb, fill], i) => {
        drawKeyBox(g, x + widths[i] / 2, 64, k, verb, fill);
        x += widths[i] + pad;
      });
    }

    function drawLids() {
      const lid = asleep() ? 1 : clamp((S.D - LID_AT) / (100 - LID_AT), 0, 1);
      if (lid <= 0) return;
      const h = Math.round(lid * 31);
      px(g, 0, 0, '#000000', W, h);
      px(g, 0, 62 - h, '#000000', W, h);
      if (asleep()) {
        g.fillStyle = '#000000';
        g.fillRect(0, 0, W, 62);
        drawPixelText(g, 'Z Z Z', 70, 28, '#3a3a5a');
      }
    }

    function render() {
      if (phase === 'brief' || !S) {
        px(g, 0, 0, '#0a0e1c', W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      drawWorld();
      drawFile();
      drawNight();
      drawMe();
      g.restore();
      if (broken() && visibility() > 0) {
        const label = S.mode === 'wait' ? 'WAITING FOR YOU' : 'CLOSE UP';
        const lx = clamp(toSx(ahead().x) * 2 - textWidth(label) / 2, 2, W - textWidth(label) - 2);
        drawPixelText(g, label, lx, 36, ACCENT);
      }
      if (practice && S.road) {
        const sx = Math.round(toSx((S.road.r0 + S.road.r1) / 2) * 2 - textWidth('ROAD') / 2);
        if (sx > -20 && sx < W) drawPixelText(g, 'ROAD', sx, 52, TXT);
      }
      if (S.mode === 'hold' && S.holdKind && (practice || (S.sig && S.sig.ms < 1600))) {
        const label = S.holdKind === 'freeze' ? 'FREEZE: DO NOT MOVE' : 'KNEE: STAY AWAKE';
        drawPixelText(g, label, Math.round((W - textWidth(label)) / 2), 46, S.holdKind === 'freeze' ? ACCENT : GLOW);
      }
      drawInset();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const sx = toSx(S.men[say.who].x) * 2;
        const bx = clamp(sx - bw / 2, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 22, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(sx, bx + 2, bx + bw - 3) });
      }
      drawLids();
      drawHud();
    }

    // ------------------------------------------------------------------ DOM HUD

    function updateHud() {
      if (done || phase !== 'play' || !S) return;
      const head = practice ? 'Walk-through: night movement' : 'Crucible night movement';
      setStatus(`${head}<span class="mg-step-hint">${advice()[1]}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : `Signals passed ${S.correct} of ${S.total} · contact lost ${S.breaks} of ${BREAK_LIMIT}`;
      }
      setMeter(ui, clamp(S.eventsDone / S.eventCount, 0, 1));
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
      if (phase !== 'play' || !S || S.over || e.repeat) return;
      if (e.code === 'KeyW') held.KeyW = true;
      else if (e.code === 'Space') shakeOff();
      else if (!asleep()) passKey(e.code);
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

    function end(reason) {
      if (S.over) return;
      S.over = true;
      S.moving = false;
      for (const m of S.men) m.v = 0;
      held.KeyW = false;
      if (practice) {
        speak('GOOD. NOW FOR REAL.', 1600, EYE, YOU - 1);
        S.afterMs = 1800;
        return;
      }
      finish(reason);
    }

    function finish(reason) {
      if (done) return;
      done = true;
      const passed = reason === 'done';
      const contact = clamp((S.walkMs ? S.bandMs / S.walkMs : 1) - 0.15 * S.breaks, 0, 1);
      const signals = S.total ? clamp((S.correct - S.wrong) / S.total, 0, 1) : 1;
      const danger = clamp(1 - 0.35 * S.crossFaults, 0, 1);
      const quiet = clamp(1 - Math.max(0, S.noisePeak - 20) / 80, 0, 1);
      const awake = clamp(1 - 0.2 * S.nods, 0, 1);
      const total = 0.25 * contact + 0.35 * signals + 0.1 * danger + 0.15 * quiet + 0.15 * awake;
      const score = passed ? clamp(total, 0, 1) : reason === 'ambush' ? 0.2 : 0.25;
      const why = {
        ambush: 'Too much noise: the OPFOR ambushed the squad',
        contact: `Broke contact ${BREAK_LIMIT} times`,
        asleep: `Nodded off ${NOD_LIMIT} times: asleep on the movement`
      }[reason];
      if (reason === 'ambush') speak('CONTACT! AMBUSH!', 2400, RED, YOU - 1);
      else if (reason === 'contact') speak('YOU LOST HALF THE SQUAD.', 2400, RED, YOU);
      else if (reason === 'asleep') speak('WAKE UP, RECRUIT!', 2400, RED, YOU + 1);
      else speak('HALT. WE ARE HERE.', 2400, EYE, YOU - 1);
      setStatus(`${passed ? 'Night movement complete' : `<span style="color:#ff6b6b">FAILED: ${why}</span>`}`
        + `<span class="mg-step-hint">Signals ${S.correct} of ${S.total} (wrong ${S.wrong}) · interval kept ${Math.round(contact * 100)}% · contact lost ${S.breaks} · bumps ${S.bumps} · nodded off ${S.nods} · stumbles ${S.stumbles} · road faults ${S.crossFaults} · noise peak ${Math.round(S.noisePeak)}</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'COMPLETE' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'intelligence'], {
          passed, reason, score, contact, signals, danger, quiet, awake,
          correct: S.correct, total: S.total, wrong: S.wrong, breaks: S.breaks,
          bumps: S.bumps, nods: S.nods, stumbles: S.stumbles, crossFaults: S.crossFaults, noisePeak: S.noisePeak
        }));
      }, 2600);
    }
  });
}

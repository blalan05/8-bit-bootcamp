/**
 * Dressing Drill: the D.I. calls each uniform item in dressing order and counts down to ZERO.
 * Find it on the blanket, drag it onto the right spot on the recruit, then work it on: pull
 * each sock up, haul the trousers up, thread the belt loops and buckle, button the blouse,
 * lace each boot, square the cover. Finish early and he rattles off the rest of the count;
 * touch anything after you are done or after ZERO and you moved. EARS! / EYEBALLS! get
 * "OPEN, SIR!" / "CLICK!".
 * He is never satisfied with the first run: UNDRESS! (tap yourself to strip on his count,
 * gear lands back on the blanket in new spots) and do it again, faster. A clean second run
 * ends it; otherwise a third and final run.
 * The recruit is drawn at 1x into a buffer and scaled 2x so the drop zones are big enough to hit.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, windowMsFor, speedFor } from '../lib/minigameKit.js';
import { createBuffer, spriteFromRows, drawOutline, px, recruitColors, shade } from '../lib/pixelArt.js';
import { DI_CALLOUTS, countText, countWord, drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage, canvasPoint, GEAR_PAL, GEAR_SPRITES } from './processingStations.js';
import { buildSquadBay, drawDrillInstructor, headShape, CAMO, CAMO_TILE } from '../scenes/receivingScenes.js';

const ACCENT = '#ffd94a';
const MISS = '#ff6b6b';
const GOOD = '#6dff8a';
const EYE = '#14141f';
const ZERO_RED = '#c82020';
const BOOT = '#a8865a';
const BOOT_SOLE = '#7a603e';
const LACE = '#e8d8a8';
const SOCK = '#4a4a3a';
const BELT = '#8a7a50';
const SKIVVY = '#6a7040';
const SHORTS = '#3e4a2a';

const STANDBY_MS = 650;
const RESULT_HOLD_MS = 1100;
/** Once the item is handled the D.I. rattles off the rest of the count this much faster. */
const RUSH_SPEED = 4;
const FREEZE_MS = 850;
const COUNT_SHOUT_MS = 260;
const CALLOUT_RESULT_MS = 900;
const VERDICT_LINE_MS = 1100;
const PENALTY = 0.5;
const HIT_PAD = 3;
const STEP_PAD = 3;
const MAX_RUNS = 3;
/** Each run his count is this much shorter. */
const RUN_FACTOR = [1, 0.85, 0.7];
/** Seconds on the count for each article on the first run (before the dexterity multiplier). */
const COUNTS = { socks: 6, trousers: 5, belt: 6, blouse: 6, boots: 7, cover: 4 };
const UNDRESS_COUNT = 5;

/** Recruit buffer (1x) and where it lands on the stage at 2x. */
const RB = { w: 24, h: 36 };
const R_SCALE = 2;
const R_X = 106;
const R_Y = 6;
const R_CX = 12;
const R_FY = 35;
const R_TOP = R_FY - 23;
const PULL_START = 0.15;
const PULL_DONE = 0.85;

/** Drop zones in recruit-buffer pixels: [x, y, w, h]. */
const ZONES = {
  head: [7, 0, 10, 11],
  torso: [4, 12, 16, 10],
  waist: [6, 21, 12, 4],
  legs: [7, 23, 10, 8],
  feet: [5, 29, 14, 7]
};
const BODY = [3, 0, 18, 36];

const DRESS_ORDER = [
  { id: 'socks', call: 'SOCKS!', zone: 'feet', how: 'pull each sock up' },
  { id: 'trousers', call: 'TROUSERS!', zone: 'legs', how: 'drag them up to your waist' },
  { id: 'belt', call: 'BELT!', zone: 'waist', how: 'thread both loops, then buckle' },
  { id: 'blouse', call: 'BLOUSE!', zone: 'torso', how: 'button it, top to bottom' },
  { id: 'boots', call: 'BOOTS!', zone: 'feet', how: 'lace them, left and right' },
  { id: 'cover', call: 'COVER!', zone: 'head', how: 'square it away' }
];
const DECOYS = ['towel', 'showerShoes', 'shorts'];

/** Work to do once an article is on, as tap points in recruit pixels (trousers are a drag). */
const STEPS = {
  socks: [{ x: 9.5, y: 31 }, { x: 13.5, y: 31 }],
  trousers: [{ pull: true }],
  belt: [{ x: 8, y: 23 }, { x: 15, y: 23 }, { x: 11.5, y: 23 }],
  blouse: [{ x: 11.5, y: 15 }, { x: 11.5, y: 18 }, { x: 11.5, y: 21 }],
  boots: [{ x: 8, y: 33 }, { x: 15, y: 33 }, { x: 8, y: 31 }, { x: 15, y: 31 }],
  cover: [{ x: 11.5, y: 3 }]
};

const DRESS_PAL = {
  ...GEAR_PAL,
  a: BOOT, A: BOOT_SOLE, z: BELT, y: '#c8c8c8', v: SOCK, V: '#33332a'
};

const DRESS_SPRITES = {
  blouse: [
    'cCcnc..cCcnc', 'cccCcnncCccn', 'nCcccCcccnCc', 'cc.cnCccC.cc',
    'cn.cccnCc.Cc', '...cCccnc...', '...ccnCcc...', '...NNNNNN...'
  ],
  trousers: [
    'NNNNNNNNN', 'cCcnccCnc', 'cncCcnccC', 'Ccnc.cCcn', 'ccC...nCc',
    'cnc...cCc', 'Ccn...ccn', 'cCc...nCc', 'ccn...cCc', 'NNN...NNN'
  ],
  boots: ['.aa....aa...', '.aa....aa...', '.aa....aa...', '.aaa...aaa..', '.aaaa..aaaa.', '.AAAA..AAAA.'],
  belt: ['zzzzzzyyyzzzzz', 'zzzzzzy.yzzzzz', 'zzzzzzyyyzzzzz'],
  socks: ['vv...vv..', 'vv...vv..', 'vv...vv..', 'vvv..vvv.', 'vvvv.vvvv', 'VVVV.VVVV'],
  cover: GEAR_SPRITES.cover,
  towel: ['wwwwwwwwww', 'wwwwwwwwww', 'mmmmmmmmmm', 'wwwwwwwwww', 'wwwwwwwwwU', 'UUUUUUUUUU'],
  showerShoes: ['.kkk...kkk.', 'kbkbk.kbkbk', 'kkkkk.kkkkk', 'kkkkk.kkkkk', '.kkk...kkk.'],
  shorts: GEAR_SPRITES.shorts
};

/** Item slots on the blanket (centers). Rows are 11px apart so the two tallest sprites never overlap. */
const SLOTS = [[50, 51], [71, 51], [92, 51], [49, 62], [71, 62], [92, 62], [50, 73], [71, 73], [92, 73]];
const DI_X = 18;
const DI_LIFT = 14;

const shuffle = list => [...list].sort(() => Math.random() - 0.5);

function drawBlanket(g) {
  px(g, 38, 44, '#8a8e96', 66, 36);
  px(g, 38, 44, '#e8e8e0', 66, 2);
  px(g, 38, 46, '#a0a4ac', 66, 1);
  px(g, 38, 44, '#5a5e66', 1, 36);
  px(g, 103, 44, '#5a5e66', 1, 36);
}

const trousersTop = pull => Math.round(R_FY - 2 - 10 * pull);

/** Recruit at 1x: skivvies plus whatever has been put on, as far as it has been worked on. */
function drawRecruit(b, camo, rc, worn, t, fx) {
  const cx = R_CX;
  const fy = R_FY;
  const top = R_TOP;
  b.clearRect(0, 0, RB.w, RB.h);

  // Legs and feet (bare unless covered)
  px(b, cx - 4, fy - 12, rc.skin, 4, 10);
  px(b, cx, fy - 12, rc.skin, 4, 10);
  px(b, cx - 1, fy - 12, rc.skinShade, 1, 10);
  px(b, cx - 6, fy - 2, rc.skin, 5, 2);
  px(b, cx + 1, fy - 2, rc.skin, 5, 2);

  const socks = worn.socks;
  if (socks.on) {
    px(b, cx - 6, fy - 2, SOCK, 5, 2);
    px(b, cx + 1, fy - 2, SOCK, 5, 2);
    if (socks.step >= 1) px(b, cx - 4, fy - 5, SOCK, 4, 3);
    else px(b, cx - 4, fy - 3, shade(SOCK, 0.8), 4, 1);
    if (socks.step >= 2) px(b, cx, fy - 5, SOCK, 4, 3);
    else px(b, cx, fy - 3, shade(SOCK, 0.8), 4, 1);
  }
  px(b, cx - 5, fy - 12, SHORTS, 10, 4);

  const trousers = worn.trousers;
  if (trousers.on) {
    const ty = trousersTop(trousers.pull);
    b.fillStyle = camo;
    b.fillRect(cx - 4, ty, 4, fy - 2 - ty);
    b.fillRect(cx, ty, 4, fy - 2 - ty);
    if (trousers.pull >= 1) b.fillRect(cx - 5, fy - 12, 10, 3);
    else px(b, cx - 5, ty, shade('#3d4f22', 0.8), 10, 1);
    px(b, cx, Math.max(ty, fy - 9), 'rgba(0, 0, 0, 0.25)', 1, fy - 2 - Math.max(ty, fy - 9));
  }

  const boots = worn.boots;
  if (boots.on) {
    for (const [side, bx] of [[0, cx - 6], [1, cx + 1]]) {
      px(b, bx, fy - 4, BOOT, 5, 4);
      px(b, bx, fy - 1, BOOT_SOLE, 5, 1);
      const low = boots.step > side;
      const high = boots.step > side + 2;
      if (low) px(b, bx + 1, fy - 2, LACE, 3, 1);
      if (high) px(b, bx + 1, fy - 4, LACE, 3, 1);
      if (!high) px(b, side ? bx + 5 : bx - 1, fy - 3, LACE, 1, 3);
    }
  }

  // Torso: skivvy shirt with short sleeves, or the blouse (open down the front until buttoned)
  const blouse = worn.blouse;
  if (blouse.on) {
    b.fillStyle = camo;
    b.fillRect(cx - 5, top, 10, 11);
    b.fillRect(cx - 7, top + 1, 2, 9);
    b.fillRect(cx + 5, top + 1, 2, 9);
    px(b, cx + 4, top, 'rgba(0, 0, 0, 0.25)', 1, 11);
    px(b, cx - 1, top, rc.skin, 2, 2);
    px(b, cx - 2, top, '#2a2f1c', 1, 2);
    px(b, cx + 1, top, '#2a2f1c', 1, 2);
    const closedTo = top + [2, 4, 7, 11][blouse.step];
    if (closedTo < top + 11) px(b, cx - 1, closedTo, SKIVVY, 2, top + 11 - closedTo);
    for (let i = 0; i < blouse.step; i++) px(b, cx, top + 3 + i * 3, '#2a2f1c');
  } else {
    px(b, cx - 5, top, SKIVVY, 10, 11);
    px(b, cx + 4, top, shade(SKIVVY, 0.75), 1, 11);
    px(b, cx - 7, top + 1, SKIVVY, 2, 3);
    px(b, cx + 5, top + 1, SKIVVY, 2, 3);
    px(b, cx - 7, top + 4, rc.skin, 2, 6);
    px(b, cx + 5, top + 4, rc.skin, 2, 6);
    px(b, cx - 1, top, rc.skinShade, 2, 1);
  }
  px(b, cx - 7, top + 10, rc.skinShade, 2, 2);
  px(b, cx + 5, top + 10, rc.skinShade, 2, 2);

  const belt = worn.belt;
  if (belt.on) {
    if (belt.step >= 1) px(b, cx - 5, fy - 12, BELT, 5, 1);
    if (belt.step >= 2) px(b, cx, fy - 12, BELT, 5, 1);
    if (belt.step >= 3) px(b, cx - 1, fy - 12, '#c8c8c8', 2, 1);
    if (belt.step < 2) px(b, cx + 5, fy - 12, BELT, 1, 5);
  }

  // Head
  const jitter = fx.flinch > 0 ? (Math.floor(t / 40) % 2 ? 1 : -1) : 0;
  const hx = cx - 4 + jitter;
  const hy = top - 10;
  px(b, cx - 1, top - 1, rc.skinShade, 2, 1);
  headShape(b, hx, hy, 8, 9, rc.skin);
  px(b, hx + 7, hy + 2, rc.skinShade, 1, 6);
  px(b, hx - 1, hy + 4, rc.skin, 1, 2);
  px(b, hx + 8, hy + 4, rc.skinShade, 1, 2);
  px(b, hx + 1, hy, shade(rc.skin, 0.8), 6, 1);
  px(b, hx, hy + 1, shade(rc.skin, 0.88), 8, 1);
  const look = fx.look > 0 ? -1 : 0;
  px(b, hx + 2 + look, hy + 4, EYE);
  px(b, hx + 5 + look, hy + 4, EYE);
  if (fx.sound > 0) {
    px(b, hx + 2, hy + 6, '#3a1018', 4, 2);
    px(b, hx + 2, hy + 6, '#f0f0f0', 4, 1);
  } else if (fx.flinch > 0) px(b, hx + 3, hy + 6, '#3a1018', 2, 2);
  else px(b, hx + 3, hy + 6, rc.skinShade, 2, 1);
  const cover = worn.cover;
  if (cover.on) {
    b.fillStyle = camo;
    if (cover.step >= 1) {
      b.fillRect(hx, hy - 1, 8, 3);
      px(b, hx + 1, hy - 2, '#3d4f22', 6, 1);
      px(b, hx - 1, hy + 2, '#2a2f1c', 10, 1);
    } else {
      // Crooked, pushed back on the head
      b.fillRect(hx + 2, hy - 2, 8, 3);
      px(b, hx + 3, hy - 3, '#3d4f22', 6, 1);
      px(b, hx + 2, hy + 1, '#2a2f1c', 5, 1);
      px(b, hx + 7, hy, '#2a2f1c', 4, 1);
    }
  }
}

function freshWorn() {
  return Object.fromEntries(DRESS_ORDER.map(d => [d.id, { on: false, step: 0, pull: PULL_START }]));
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export async function runDressDrill(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Dressing Drill',
      hint: 'Drag each called item onto the right spot, then work it on (tap the marks, drag trousers up) before ZERO — then FREEZE. UNDRESS: tap yourself. Answer EARS! and EYEBALLS!'
    });
    const { stage, status } = mountStage(ui);
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');
    const g = stage.ctx;
    g.imageSmoothingEnabled = false;
    const bay = buildSquadBay();
    const camoTile = spriteFromRows(CAMO_TILE, CAMO);
    const sprites = Object.fromEntries(Object.entries(DRESS_SPRITES).map(([k, rows]) => [k, spriteFromRows(rows, DRESS_PAL)]));
    const scratch = createBuffer(16, 16);
    const recruitBuf = createBuffer(RB.w, RB.h);
    const recruitCamo = recruitBuf.ctx.createPattern(camoTile, 'repeat');
    const diBuf = createBuffer(44, 80);
    const diCamo = diBuf.ctx.createPattern(camoTile, 'repeat');
    const colors = recruitColors(character);
    const rc = { skin: colors.skin, skinShade: colors.skinShade };
    const dexFactor = 1.1 - (speedFor(character, ['dexterity']) - 1) * 0.5;
    const calloutWindow = windowMsFor(character, ['leadership'], 1500, 2200);
    const calloutKinds = shuffle(DI_CALLOUTS);

    const items = [...DRESS_ORDER.map(d => d.id), ...DECOYS].map(id => ({
      id, sp: sprites[id], x: 0, y: 0, homeX: 0, homeY: 0, gone: false, flash: 0, flashColor: null
    }));
    function placeItem(it, [sx, sy]) {
      it.homeX = Math.round(sx - it.sp.width / 2 + (Math.random() - 0.5) * 3);
      it.homeY = Math.round(sy - it.sp.height / 2);
      it.x = it.homeX;
      it.y = it.homeY;
    }
    shuffle(SLOTS).forEach((slot, i) => placeItem(items[i], slot));

    let worn = freshWorn();
    const fx = { flinch: 0, snap: 0, sound: 0, look: 0 };
    const di = { x: 20, tx: 20, yell: false, mouth: 0, point: false };
    /** Speech bubbles: { text, color, ms } — ms <= 0 hides. */
    const diSays = { text: '', color: EYE, ms: 0 };
    const recruitSays = { text: '', color: EYE, ms: 0 };
    const score = { hits: 0, items: 0, calloutHits: 0, callouts: 0, strips: 0, undresses: 0, faults: 0 };
    let run = 0;
    let runClean = true;
    let calloutAt = -1;
    let itemIdx = 0;
    let phase = 'standby';
    let phaseT = 0;
    let windowMs = 0;
    let speed = 1;
    let done = false;
    let faulted = false;
    let movedThisCount = false;
    let lastCount = -1;
    let shout = 0;
    let callout = null;
    let verdict = [];
    let t = 0;
    let hover = null;
    let drag = null;
    let pulling = false;

    const current = () => DRESS_ORDER[itemIdx];
    const toRecruit = p => ({ x: (p.x - R_X) / R_SCALE, y: (p.y - R_Y) / R_SCALE });
    const inRect = (p, [x, y, w, h], pad = 0) => p.x >= x - pad && p.x <= x + w + pad && p.y >= y - pad && p.y <= y + h + pad;
    /**
     * Topmost visible pixel wins; otherwise the nearest item whose box holds the pointer, and only
     * then the nearest within HIT_PAD. Ties go to the item drawn on top.
     */
    function itemAt(p) {
      let best;
      let bestRank = Infinity;
      let bestDist = Infinity;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const { width: w, height: h } = it.sp;
        if (it.gone || !inRect(p, [it.x, it.y, w, h], HIT_PAD)) continue;
        const lx = p.x - it.x;
        const ly = p.y - it.y;
        const inside = lx >= 0 && lx < w && ly >= 0 && ly < h;
        if (inside && DRESS_PAL[DRESS_SPRITES[it.id][Math.floor(ly)][Math.floor(lx)]]) return it;
        const rank = inside ? 0 : 1;
        const dist = Math.hypot(lx - w / 2, ly - h / 2);
        if (rank < bestRank || (rank === bestRank && dist < bestDist)) {
          best = it;
          bestRank = rank;
          bestDist = dist;
        }
      }
      return best;
    }
    const zoneOf = id => DRESS_ORDER.find(d => d.id === id)?.zone ?? null;
    const itemFor = id => items.find(i => i.id === id);
    const isDone = id => worn[id].on && worn[id].step >= STEPS[id].length;
    const counting = () => phase === 'live' || phase === 'undress';

    function say(who, text, ms, color = EYE) {
      Object.assign(who, { text, ms, color });
    }

    function bellow(ms) {
      shout = ms;
    }

    function returnHome(it) {
      it.x = it.homeX;
      it.y = it.homeY;
    }

    function fault(text, line) {
      score.faults++;
      runClean = false;
      faulted = true;
      fx.flinch = 500;
      bellow(600);
      if (line) say(diSays, line, 800, ZERO_RED);
      flashResult(ui, 'miss', text);
    }

    /** Article fully on before ZERO: he runs out the count. */
    function completeItem() {
      done = true;
      speed = RUSH_SPEED;
      fx.snap = 400;
      if (!faulted) score.hits++;
      flashResult(ui, faulted ? 'wait' : 'hit', faulted ? 'ON. SLOPPY.' : 'SQUARED AWAY');
    }

    function workStep() {
      const st = worn[current().id];
      st.step++;
      fx.snap = 150;
      if (isDone(current().id)) completeItem();
    }

    function moved() {
      if (movedThisCount) return;
      movedThisCount = true;
      score.faults++;
      runClean = false;
      fx.flinch = 500;
      bellow(700);
      say(diSays, 'FREEZE!', 900, ZERO_RED);
      flashResult(ui, 'miss', 'YOU MOVED!');
    }

    function strip() {
      const id = [...DRESS_ORDER].reverse().find(d => worn[d.id].on)?.id;
      if (!id) return;
      worn[id] = { on: false, step: 0, pull: PULL_START };
      const it = itemFor(id);
      it.gone = false;
      returnHome(it);
      it.flash = 250;
      it.flashColor = '#f8f8f8';
      fx.snap = 150;
      if (!DRESS_ORDER.some(d => worn[d.id].on)) {
        done = true;
        speed = RUSH_SPEED;
        score.strips++;
        flashResult(ui, 'hit', 'STRIPPED');
      }
    }

    function showReplies() {
      const replies = shuffle(DI_CALLOUTS);
      replyRow.innerHTML = replies.map(c =>
        `<button type="button" class="btn btn-secondary mg-reply" data-reply="${c.id}">${c.reply}</button>`
      ).join('');
    }

    function answerCallout(id) {
      if (phase !== 'callout') return;
      replyRow.innerHTML = '';
      phase = 'calloutResult';
      phaseT = 0;
      if (id === callout.id) {
        score.calloutHits++;
        say(recruitSays, callout.reply, CALLOUT_RESULT_MS);
        fx.sound = 600;
        if (callout.id === 'eyeballs') fx.look = 2200;
        flashResult(ui, 'hit', callout.reply);
      } else {
        fx.flinch = 500;
        bellow(700);
        say(diSays, id ? 'SAY IT RIGHT!' : callout.call, CALLOUT_RESULT_MS, ZERO_RED);
        flashResult(ui, 'miss', id ? 'WRONG REPLY' : 'TOO SLOW');
      }
    }

    replyRow.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-reply]');
      if (btn) answerCallout(btn.dataset.reply);
    });

    function onDown(e) {
      e.preventDefault();
      const p = canvasPoint(stage.canvas, e);
      const local = toRecruit(p);
      if (phase === 'freeze' || phase === 'undressFreeze' || (counting() && done)) { moved(); return; }
      if (phase === 'undress') {
        if (inRect(local, BODY)) strip();
        return;
      }
      if (phase !== 'live') {
        if (itemAt(p)) flashResult(ui, 'wait');
        return;
      }
      const want = current();
      const st = worn[want.id];
      if (st.on) {
        const step = STEPS[want.id][st.step];
        if (step.pull) {
          if (local.x >= 5 && local.x <= 19 && local.y >= trousersTop(st.pull) - 4 && local.y <= R_FY + 1) {
            pulling = true;
            stage.canvas.setPointerCapture?.(e.pointerId);
          }
        } else if (Math.abs(local.x - step.x) <= STEP_PAD && Math.abs(local.y - step.y) <= STEP_PAD) {
          workStep();
        }
        return;
      }
      const item = itemAt(p);
      if (!item) return;
      stage.canvas.setPointerCapture?.(e.pointerId);
      drag = { item, dx: p.x - item.x, dy: p.y - item.y, p };
    }

    function onMove(e) {
      const p = canvasPoint(stage.canvas, e);
      if (pulling) {
        const st = worn.trousers;
        const local = toRecruit(p);
        st.pull = Math.max(st.pull, Math.min(1, (R_FY - 2 - local.y) / 10));
        if (st.pull >= 1) { pulling = false; workStep(); }
        return;
      }
      if (drag) {
        drag.p = p;
        drag.item.x = Math.round(p.x - drag.dx);
        drag.item.y = Math.round(p.y - drag.dy);
        stage.canvas.style.cursor = 'grabbing';
        return;
      }
      hover = itemAt(p) ?? null;
      stage.canvas.style.cursor = hover && phase === 'live' && !done && !worn[current().id].on ? 'grab' : 'default';
    }

    function onUp(e) {
      if (pulling) {
        pulling = false;
        const st = worn.trousers;
        if (phase === 'live' && !done && st.pull >= PULL_DONE) {
          st.pull = 1;
          workStep();
        }
        return;
      }
      if (!drag) return;
      const p = canvasPoint(stage.canvas, e);
      const { item } = drag;
      drag = null;
      stage.canvas.style.cursor = 'default';
      const local = toRecruit(p);
      if (phase !== 'live' || done || !inRect(local, BODY)) { returnHome(item); return; }
      const want = current();
      if (item.id !== want.id || !inRect(local, ZONES[want.zone], 1)) {
        item.flash = 500;
        item.flashColor = MISS;
        returnHome(item);
        fault(item.id !== want.id ? 'WRONG ITEM' : 'WRONG SPOT', item.id !== want.id ? 'WRONG!' : 'WHERE?!');
        return;
      }
      worn[want.id].on = true;
      item.gone = true;
      item.flash = 300;
      item.flashColor = GOOD;
      fx.snap = 200;
    }

    stage.canvas.addEventListener('pointerdown', onDown);
    stage.canvas.addEventListener('pointermove', onMove);
    stage.canvas.addEventListener('pointerup', onUp);
    stage.canvas.addEventListener('pointercancel', onUp);

    function drawDI() {
      const b = diBuf.ctx;
      b.clearRect(0, 0, 44, 80);
      drawDrillInstructor(b, diCamo, t, di);
      g.drawImage(diBuf.canvas, DI_X - 20, -DI_LIFT);
    }

    function drawBubbles() {
      if (diSays.ms > 0) drawBubble(g, diSays.text, { x: DI_X + 4, y: 1, tailX: DI_X + 4, color: diSays.color });
      if (recruitSays.ms > 0) {
        const w = textWidth(recruitSays.text) + 5;
        drawBubble(g, recruitSays.text, { x: R_X + 14 - w, y: 4, tailX: R_X + 12, color: recruitSays.color });
      }
    }

    function drawZoneHint() {
      if (!drag || phase !== 'live') return;
      const zone = zoneOf(drag.item.id);
      if (!zone) return;
      const local = toRecruit(drag.p);
      if (!inRect(local, ZONES[zone], 1)) return;
      const [x, y, w, h] = ZONES[zone];
      g.strokeStyle = Math.floor(t / 150) % 2 ? '#f8f8f8' : ACCENT;
      g.lineWidth = 1;
      g.strokeRect(R_X + x * R_SCALE + 0.5, R_Y + y * R_SCALE + 0.5, w * R_SCALE - 1, h * R_SCALE - 1);
    }

    /** Blinking mark on the next thing to tap (or an arrow to haul the trousers up). */
    function drawStepMark() {
      if (phase !== 'live' || done) return;
      const want = current();
      const st = worn[want.id];
      if (!st.on) return;
      const step = STEPS[want.id][st.step];
      const color = Math.floor(t / 180) % 2 ? '#f8f8f8' : ACCENT;
      if (step.pull) {
        const ax = R_X + R_CX * R_SCALE;
        const ay = R_Y + trousersTop(st.pull) * R_SCALE - 3;
        const bob = Math.floor(t / 180) % 2;
        px(g, ax - 1, ay - 6 - bob, color, 2, 6);
        px(g, ax - 3, ay - 4 - bob, color, 6, 1);
        px(g, ax - 2, ay - 5 - bob, color, 4, 1);
        return;
      }
      const sx = Math.round(R_X + (step.x + 0.5) * R_SCALE);
      const sy = Math.round(R_Y + (step.y + 0.5) * R_SCALE);
      px(g, sx - 3, sy - 3, color, 7, 1);
      px(g, sx - 3, sy + 3, color, 7, 1);
      px(g, sx - 3, sy - 2, color, 1, 5);
      px(g, sx + 3, sy - 2, color, 1, 5);
    }

    function render() {
      g.drawImage(bay, 0, 0);
      drawDI();
      drawBlanket(g);

      px(g, R_X + 6, R_Y + RB.h * R_SCALE - 2, 'rgba(0, 0, 0, 0.35)', 36, 3);
      drawRecruit(recruitBuf.ctx, recruitCamo, rc, worn, t, fx);
      g.drawImage(recruitBuf.canvas, R_X, R_Y, RB.w * R_SCALE, RB.h * R_SCALE);
      if (fx.snap > 0) {
        for (const [dx, dy] of [[-4, 30], [-6, 42], [52, 30], [54, 42]]) px(g, R_X + dx, R_Y + dy, ACCENT, 3, 1);
      }
      drawZoneHint();
      drawStepMark();

      for (const it of items) {
        if (it === drag?.item) continue;
        if (it.gone && it.flash <= 0) continue;
        if (it.flash > 0) drawOutline(g, it.sp, it.x, it.y, it.flashColor, scratch);
        else if (it === hover && phase === 'live' && !done) drawOutline(g, it.sp, it.x, it.y, '#f8f8f8', scratch);
        px(g, it.x + 1, it.y + it.sp.height, 'rgba(0, 0, 0, 0.25)', it.sp.width, 1);
        if (!it.gone) g.drawImage(it.sp, it.x, it.y);
      }
      if (drag) {
        px(g, drag.item.x + 2, drag.item.y + drag.item.sp.height + 2, 'rgba(0, 0, 0, 0.3)', drag.item.sp.width, 2);
        drawOutline(g, drag.item.sp, drag.item.x, drag.item.y, ACCENT, scratch);
        g.drawImage(drag.item.sp, drag.item.x, drag.item.y);
      }
      drawBubbles();
    }

    let lastStatus = '';
    function setStatus(html, cls) {
      const key = `${cls}|${html}`;
      if (key === lastStatus) return;
      lastStatus = key;
      status.innerHTML = html;
      status.className = `mg-prompt ${cls}`;
    }

    const hintSpan = text => `<span class="mg-step-hint">${text}</span>`;

    function updateStatus() {
      if (phase === 'done') return;
      const count = countWord(Math.max(0, lastCount));
      if (phase === 'callout' || phase === 'calloutResult') {
        setStatus(callout.call, 'mg-exec-word mg-exec-word--live');
      } else if (phase === 'standby') {
        setStatus('STAND BY...', 'mg-prep-word');
      } else if (phase === 'live') {
        const want = current();
        const how = worn[want.id].on && !done ? want.how : 'find it, drag it on';
        setStatus(`${want.call} ${count}${done ? '' : hintSpan(how)}`, 'mg-exec-word mg-exec-word--live');
      } else if (phase === 'undress') {
        setStatus(`UNDRESS! ${count}${done ? '' : hintSpan('tap yourself to strip')}`, 'mg-exec-word mg-exec-word--live');
      } else if (phase === 'freeze') {
        setStatus('ZERO! FREEZE!', 'mg-exec-word mg-exec-word--zero');
      } else if (phase === 'verdict') {
        setStatus(`"${verdict[0] ?? ''}"`, 'mg-exec-word mg-exec-word--zero');
      }
      const step = phase === 'undress' || phase === 'undressFreeze' ? 'Undress' : `${Math.min(itemIdx + 1, DRESS_ORDER.length)} / ${DRESS_ORDER.length}`;
      if (ui.progress) ui.progress.textContent = `Run ${run + 1} · ${step}`;
      setMeter(ui, counting() ? Math.max(0, 1 - phaseT / windowMs) : 0);
    }

    function beginRun() {
      worn = freshWorn();
      runClean = true;
      itemIdx = 0;
      calloutAt = Math.floor(Math.random() * DRESS_ORDER.length);
      beginItem();
    }

    function beginItem() {
      phaseT = 0;
      done = false;
      faulted = false;
      movedThisCount = false;
      lastCount = -1;
      callout = itemIdx === calloutAt ? calloutKinds[run % calloutKinds.length] : null;
      if (callout) {
        score.callouts++;
        phase = 'callout';
        say(diSays, callout.call, calloutWindow, EYE);
        bellow(500);
        showReplies();
      } else {
        phase = 'standby';
      }
    }

    function startCount(seconds) {
      phaseT = 0;
      speed = 1;
      done = false;
      movedThisCount = false;
      lastCount = -1;
      windowMs = Math.max(2, seconds) * 1000;
      di.point = true;
    }

    function goLive() {
      phase = 'live';
      score.items++;
      startCount(Math.round(COUNTS[current().id] * RUN_FACTOR[run] * dexFactor));
    }

    function beginUndress() {
      phase = 'undress';
      score.undresses++;
      const slots = shuffle(SLOTS);
      items.forEach((it, i) => {
        placeItem(it, slots[i]);
        if (!it.gone) { it.flash = 250; it.flashColor = '#f8f8f8'; }
      });
      startCount(UNDRESS_COUNT);
      say(diSays, 'UNDRESS!', 800, ZERO_RED);
      bellow(600);
    }

    function hitZero() {
      if (!done) {
        if (phase === 'undress') {
          while (DRESS_ORDER.some(d => worn[d.id].on)) strip();
          score.strips--;
        } else {
          const id = current().id;
          worn[id] = { on: true, step: STEPS[id].length, pull: 1 };
          itemFor(id).gone = true;
          drag = null;
          pulling = false;
          for (const it of items) if (!it.gone) returnHome(it);
        }
        runClean = false;
        score.faults++;
        fx.flinch = 500;
        flashResult(ui, 'miss', 'TOO SLOW');
      }
      phase = phase === 'undress' ? 'undressFreeze' : 'freeze';
      phaseT = 0;
      lastCount = 0;
      say(diSays, countText(0), 600, ZERO_RED);
      bellow(500);
      if (!fx.flinch) fx.snap = 400;
    }

    function beginVerdict() {
      phase = 'verdict';
      phaseT = 0;
      if (run === 0) verdict = [runClean ? 'NOT BAD...' : 'PATHETIC!', 'TOO SLOW! UNDRESS!'];
      else if (runClean) verdict = ['ADEQUATE.'];
      else if (run < MAX_RUNS - 1) verdict = ['WRONG!', 'AGAIN! UNDRESS!'];
      else verdict = ['OUT OF TIME.', 'GET ON LINE!'];
      say(diSays, verdict[0], VERDICT_LINE_MS, ZERO_RED);
      bellow(600);
    }

    function afterVerdict() {
      const again = run < MAX_RUNS - 1 && (run === 0 || !runClean);
      if (again) beginUndress();
      else finish();
    }

    function finish() {
      phase = 'done';
      const total = score.items + score.callouts + score.undresses;
      const points = Math.max(0, score.hits + score.calloutHits + score.strips - score.faults * PENALTY);
      setStatus(runClean ? 'DRESSED AND FROZEN AT ZERO' : `${score.hits} / ${score.items} on time over ${run + 1} runs`, 'mg-prep-word');
      setTimeout(() => {
        loop.stop();
        stage.canvas.removeEventListener('pointerdown', onDown);
        stage.canvas.removeEventListener('pointermove', onMove);
        stage.canvas.removeEventListener('pointerup', onUp);
        stage.canvas.removeEventListener('pointercancel', onUp);
        ui.dispose();
        resolve(buildActivityResult(total ? points / total : 0, ['dexterity', 'leadership'], {
          hits: score.hits, total: score.items, calloutHits: score.calloutHits, callouts: score.callouts,
          runs: run + 1, faults: score.faults
        }));
      }, RESULT_HOLD_MS);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        phaseT += counting() ? dt * speed : dt;
        for (const key of ['flinch', 'snap', 'sound', 'look']) fx[key] = Math.max(0, fx[key] - dt);
        diSays.ms -= dt;
        recruitSays.ms -= dt;
        shout = Math.max(0, shout - dt);
        for (const it of items) it.flash = Math.max(0, it.flash - dt);

        if (phase === 'callout' && phaseT >= calloutWindow) {
          answerCallout(null);
        } else if (phase === 'calloutResult' && phaseT >= CALLOUT_RESULT_MS) {
          phase = 'standby';
          phaseT = 0;
        } else if (phase === 'standby' && phaseT >= STANDBY_MS) {
          goLive();
        } else if (counting()) {
          const count = Math.max(0, Math.ceil((windowMs - phaseT) / 1000));
          if (count !== lastCount && count > 0) {
            lastCount = count;
            if (!(phase === 'undress' && phaseT < 700)) say(diSays, countText(count), 900, EYE);
            bellow(COUNT_SHOUT_MS);
          }
          if (phaseT > 700) di.point = false;
          if (phaseT >= windowMs) hitZero();
        } else if (phase === 'freeze' || phase === 'undressFreeze') {
          if (phaseT >= 500 && diSays.text !== 'FREEZE!') say(diSays, 'FREEZE!', FREEZE_MS - 500, ZERO_RED);
          if (phaseT >= FREEZE_MS) {
            if (phase === 'undressFreeze') {
              run++;
              beginRun();
            } else if (++itemIdx >= DRESS_ORDER.length) {
              beginVerdict();
            } else {
              beginItem();
            }
          }
        } else if (phase === 'verdict' && phaseT >= VERDICT_LINE_MS) {
          verdict.shift();
          if (verdict.length) {
            phaseT = 0;
            say(diSays, verdict[0], VERDICT_LINE_MS, ZERO_RED);
            bellow(600);
          } else {
            afterVerdict();
          }
        }

        di.yell = shout > 0;
        di.mouth = shout > 0 ? 2 : counting() ? 1 : 0;
        updateStatus();
        render();
      }
    });

    beginRun();
    updateStatus();
    render();
  });
}

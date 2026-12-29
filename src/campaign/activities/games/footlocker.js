/**
 * Footlocker Inspection: study the standard display card, then square away your own footlocker
 * before the D.I. works his way down the squad bay to your rack, then stand by while he inspects.
 *  A/D/W/S move between the tray slots (S from the bottom row reaches the padlock), or click.
 *  Hold Space to fix the item under the cursor (roll, fold, cap, shine, square up, lock).
 *  J picks an item up, J on another slot swaps the two (for items out of place).
 * Fixing something that was already right wastes time; moving an item out of its slot is a fault.
 * Intelligence sets how long you get with the card, leadership how long the D.I. takes to reach you.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage, canvasPoint } from './processingStations.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GOOD = '#6dff8a';

const WHITE = '#ecebe2';
const WSH = '#b4b2a6';
const GRN = '#556b2f';
const GRN2 = '#3d4f22';
const KHA = '#b8a070';
const KHA2 = '#8a7650';
const BRASS = '#ffd94a';
const DULL = '#7a6a3a';
const PAPER = '#f0ecd8';
const PAPER2 = '#a8a088';

const TRAY = { x: 3, y: 11, w: 98, h: 59 };
const SLOT_W = 24;
const SLOT_H = 29;
const slotRect = i => ({ x: TRAY.x + 1 + (i % 4) * SLOT_W, y: TRAY.y + 1 + Math.floor(i / 4) * SLOT_H, w: SLOT_W - 1, h: SLOT_H - 1 });
/** Cursor index of the padlock on the front of the locker */
const LOCK = 8;
const LOCK_POS = { x: 50, y: 73 };

/** Standard display: top tray, left to right, then the second row */
const LAYOUT = ['socks', 'skivvies', 'towel', 'razor', 'letters', 'photo', 'belt', 'hygiene'];
const ITEMS = {
  socks: { name: 'Socks', verb: 'roll them', fixMs: 900, reason: 'SOCKS NOT ROLLED!' },
  skivvies: { name: 'Skivvies', verb: 'fold them', fixMs: 900, reason: 'SKIVVIES WADDED UP!' },
  towel: { name: 'Towel', verb: 'fold it', fixMs: 900, reason: 'TOWEL NOT FOLDED!' },
  razor: { name: 'Razor', verb: 'cap it', fixMs: 400, reason: 'RAZOR UNCAPPED!' },
  letters: { name: 'Letters', verb: 'square them up', fixMs: 600, reason: 'MAIL ADRIFT!' },
  photo: { name: 'Photo', verb: 'straighten it', fixMs: 400, reason: null },
  belt: { name: 'Belt', verb: 'shine the buckle', fixMs: 1100, reason: 'BUCKLE TARNISHED!' },
  hygiene: { name: 'Hygiene kit', verb: 'cap the tube', fixMs: 400, reason: 'TOOTHPASTE UNCAPPED!' },
  padlock: { name: 'Padlock', verb: 'lock it', fixMs: 300, reason: 'LOCK OPEN!' }
};
const STATE_FAULTS = ['socks', 'skivvies', 'towel', 'razor', 'letters', 'belt', 'hygiene', 'padlock'];
const YELLS = ['GARBAGE!', 'WHAT IS THIS?', 'SLOPPY!', 'TIGHTEN IT UP!', 'DISGUSTING!', 'IS THAT ROLLED?', 'UNSAT!'];

/** Squad bay racks (the last one is yours) and the D.I.'s walk down the aisle */
const RACK_Y = [13, 26, 39, 52, 65];
const DI_X = 154;
const WALK_MS = 900;

const shuffle = a => [...a].sort(() => Math.random() - 0.5);

function drawItem(g, id, ok, cx, cy, t) {
  switch (id) {
    case 'socks': {
      const roll = (x, y) => {
        px(g, x, y, WHITE, 5, 4);
        px(g, x, y + 3, WSH, 5, 1);
        px(g, x + 1, y + 1, WSH, 3, 1);
      };
      if (ok) {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) roll(cx - 10 + i * 7, cy - 6 + j * 7);
      } else {
        roll(cx - 10, cy - 6);
        roll(cx + 5, cy + 2);
        px(g, cx - 3, cy - 8, WHITE, 3, 9);
        px(g, cx - 3, cy, WHITE, 7, 3);
        px(g, cx - 3, cy + 2, WSH, 7, 1);
        px(g, cx + 3, cy - 7, WHITE, 6, 3);
        px(g, cx + 6, cy - 5, WHITE, 3, 4);
        px(g, cx - 10, cy + 3, WHITE, 6, 3);
        px(g, cx - 10, cy + 5, WSH, 6, 1);
      }
      break;
    }
    case 'skivvies':
      if (ok) {
        px(g, cx - 7, cy - 6, WHITE, 14, 12);
        px(g, cx - 7, cy - 1, WSH, 14, 1);
        px(g, cx - 7, cy + 5, WSH, 14, 1);
        px(g, cx - 7, cy - 6, WSH, 1, 12);
      } else {
        px(g, cx - 6, cy - 6, WHITE, 9, 5);
        px(g, cx - 9, cy - 2, WHITE, 13, 5);
        px(g, cx - 3, cy + 2, WHITE, 10, 5);
        px(g, cx - 4, cy - 4, WSH, 3, 1);
        px(g, cx + 1, cy - 1, WSH, 4, 1);
        px(g, cx - 7, cy + 1, WSH, 2, 1);
        px(g, cx, cy + 5, WSH, 4, 1);
      }
      break;
    case 'towel':
      if (ok) {
        px(g, cx - 8, cy - 5, GRN, 16, 11);
        for (const y of [-2, 1, 4]) px(g, cx - 8, cy + y, GRN2, 16, 1);
      } else {
        px(g, cx - 7, cy - 7, GRN, 8, 6);
        px(g, cx - 10, cy - 2, GRN, 15, 6);
        px(g, cx - 2, cy + 2, GRN, 10, 5);
        px(g, cx - 5, cy - 5, GRN2, 3, 1);
        px(g, cx - 1, cy, GRN2, 5, 1);
        px(g, cx - 8, cy + 1, GRN2, 2, 1);
        px(g, cx + 2, cy + 5, GRN2, 4, 1);
      }
      break;
    case 'razor':
      px(g, cx - 1, cy - 2, '#3a5ab8', 2, 10);
      px(g, cx - 1, cy + 7, '#2a3a88', 2, 1);
      if (ok) {
        px(g, cx - 5, cy - 6, '#2a3a88', 10, 4);
        px(g, cx - 4, cy - 6, '#4a6ad8', 8, 1);
      } else {
        px(g, cx - 5, cy - 5, '#c8d0d8', 10, 3);
        px(g, cx - 5, cy - 5, '#8a929a', 10, 1);
        px(g, cx - 5 + Math.floor(t / 110) % 10, cy - 4, '#ffffff', 1, 1);
      }
      break;
    case 'letters':
      if (ok) {
        px(g, cx - 7, cy + 4, PAPER2, 14, 1);
        px(g, cx - 7, cy + 5, PAPER, 14, 1);
        px(g, cx - 7, cy + 6, PAPER2, 14, 1);
        px(g, cx - 7, cy - 5, PAPER, 14, 9);
        px(g, cx - 7, cy - 5, PAPER2, 14, 1);
        for (let k = 0; k < 4; k++) {
          px(g, cx - 6 + k, cy - 4 + k, PAPER2, 1, 1);
          px(g, cx + 5 - k, cy - 4 + k, PAPER2, 1, 1);
        }
      } else {
        for (const [x, y] of [[-11, -8], [-5, -3], [-1, 3]]) {
          px(g, cx + x, cy + y, PAPER, 11, 6);
          px(g, cx + x, cy + y, PAPER2, 11, 1);
          px(g, cx + x, cy + y + 5, PAPER2, 11, 1);
        }
      }
      break;
    case 'photo':
      px(g, cx - 6, cy - 6, WHITE, 12, 12);
      px(g, cx - 5, cy - 5, '#6ab0e0', 10, 5);
      px(g, cx - 5, cy, '#5a8a3a', 10, 5);
      px(g, cx - 1, cy - 3, '#e0b090', 2, 2);
      px(g, cx - 1, cy - 1, '#3a3a5a', 2, 3);
      break;
    case 'belt':
      px(g, cx - 8, cy - 5, KHA, 14, 11);
      px(g, cx - 6, cy - 3, KHA2, 10, 7);
      px(g, cx - 4, cy - 1, KHA, 6, 3);
      px(g, cx + 3, cy - 2, ok ? BRASS : DULL, 6, 5);
      px(g, cx + 5, cy - 1, KHA2, 2, 3);
      if (ok && Math.floor(t / 400) % 3 === 0) px(g, cx + 3, cy - 2, '#ffffff', 1, 1);
      break;
    case 'hygiene':
      px(g, cx - 9, cy - 6, WHITE, 11, 4);
      px(g, cx - 6, cy - 5, RED, 4, 2);
      if (ok) px(g, cx + 2, cy - 6, RED, 3, 4);
      else {
        px(g, cx + 2, cy - 5, WSH, 1, 2);
        px(g, cx + 3, cy - 5, '#ffffff', 2, 2);
        px(g, cx + 4, cy - 3, '#ffffff', 1, 1);
      }
      px(g, cx - 9, cy + 1, '#4a8ad8', 15, 2);
      px(g, cx + 3, cy, WHITE, 3, 1);
      px(g, cx - 8, cy + 5, '#7ac0e0', 9, 3);
      px(g, cx - 7, cy + 4, '#f0d8e8', 7, 2);
      break;
    case 'padlock': {
      const { x, y } = LOCK_POS;
      px(g, x - 3, y + 1, ok ? BRASS : '#c8a83a', 7, 5);
      px(g, x, y + 3, EYE, 1, 2);
      const metal = '#c8c8d0';
      if (ok) {
        px(g, x - 2, y - 2, metal, 1, 3);
        px(g, x + 2, y - 2, metal, 1, 3);
        px(g, x - 2, y - 3, metal, 5, 1);
      } else {
        px(g, x - 2, y - 5, metal, 1, 6);
        px(g, x + 2, y - 5, metal, 1, 2);
        px(g, x - 2, y - 6, metal, 5, 1);
      }
      break;
    }
    default:
      break;
  }
}

function drawRecruitTop(g, x, y) {
  px(g, x - 1, y, '#3a2a1a', 3, 3);
  px(g, x - 3, y + 3, GRN, 7, 3);
  px(g, x - 2, y + 4, GRN2, 2, 1);
}

function drawDiTop(g, x, y) {
  px(g, x - 4, y + 3, '#c8b890', 9, 3);
  px(g, x - 3, y - 3, '#8a6a3a', 7, 7);
  px(g, x - 4, y - 2, '#8a6a3a', 9, 5);
  px(g, x - 1, y - 1, '#6a4a22', 3, 3);
  px(g, x - 3, y - 3, '#6a4a22', 1, 1);
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runFootlockerInspection(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Footlocker Inspection',
      hint: '<strong>A</strong>/<strong>D</strong>/<strong>W</strong>/<strong>S</strong> or click: move · hold <strong>Space</strong>: fix (fold, roll, cap, shine, lock) · <strong>J</strong>: pick up / swap an item that is out of place'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const statT = keys => clamp((speedFor(character, keys) - 0.7) / 0.6, 0, 1);
    const studyMs = 6000 + 4000 * statT(['intelligence']);
    const walkMs = 22000 + 10000 * statT(['leadership']);
    const stopMs = (walkMs - WALK_MS * 5) / 4;

    const okState = Object.fromEntries(Object.keys(ITEMS).map(id => [id, true]));
    let slots = [...LAYOUT];
    let t = 0;
    let phase = 'brief';
    let done = false;
    let studyT = 0;
    let walkT = 0;
    let cursor = 0;
    let carry = null;
    let fixK = 0;
    const held = { Space: false };
    let wasted = 0;
    let initialBad = 0;
    let lastStop = -1;
    const yells = shuffle(YELLS);
    const insp = { k: -1, t: 0, results: [], verdictAt: 0 };
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    const misplaced = id => id !== 'padlock' && slots.indexOf(id) !== LAYOUT.indexOf(id);
    const itemOk = id => okState[id] && !misplaced(id);
    const badCount = () => Object.keys(ITEMS).filter(id => !itemOk(id)).length;
    const cursorItem = () => (cursor === LOCK ? 'padlock' : slots[cursor]);

    function showBrief() {
      setStatus(`Footlocker inspection<span class="mg-step-hint">${[
        'The D.I. holds up the standard display card: where every item goes and how it looks. Study it, then the card goes away.',
        'Then square away your own footlocker while the D.I. works down the squad bay to your rack. When he gets there, hands off: he inspects.',
        'Move with <strong>A</strong>/<strong>D</strong>/<strong>W</strong>/<strong>S</strong> (or click a slot; <strong>S</strong> from the bottom row is the padlock). Hold <strong>Space</strong> to fix the item under the cursor: roll, fold, cap, shine, lock.',
        'An item in the wrong slot: <strong>J</strong> to pick it up, move, <strong>J</strong> again to swap. Fixing what was already right wastes your time.',
        'Expect 4 or 5 discrepancies: three items out of shape and two items in each other\'s slots. Every one left when he inspects costs you. Leave none for honors, at most half to pass.'
      ].join('<br>')}</span>`);
      if (ui.progress) ui.progress.textContent = 'Instruction period';
      replyRow.innerHTML = '<button type="button" class="btn mg-reply">READY (Space)</button>';
      replyRow.querySelector('button').addEventListener('click', readyUp);
    }

    function readyUp() {
      if (phase !== 'brief') return;
      replyRow.innerHTML = '';
      phase = 'study';
      speak('THIS IS THE STANDARD. LEARN IT.', 2200);
    }

    function startFix() {
      for (const id of shuffle(STATE_FAULTS).slice(0, 3)) okState[id] = false;
      const [a, b] = shuffle([...LAYOUT.keys()]).slice(0, 2);
      [slots[a], slots[b]] = [slots[b], slots[a]];
      initialBad = badCount();
      phase = 'fix';
      cursor = 0;
      speak(`${initialBad} DISCREPANCIES. MOVE IT!`, 1600);
    }

    // --------------------------------------------------------------- D.I. walk

    /** D.I. y on his walk down the aisle, and which rack he is stopped at (-1 = walking) */
    function diPos(ms) {
      let rest = ms;
      let y = -6;
      for (let i = 0; i < 5; i++) {
        const target = RACK_Y[i] + 3;
        if (rest < WALK_MS) return { y: y + (target - y) * (rest / WALK_MS), stop: -1 };
        rest -= WALK_MS;
        y = target;
        if (i === 4) return { y, stop: 4 };
        if (rest < stopMs) return { y, stop: i };
        rest -= stopMs;
      }
      return { y, stop: 4 };
    }

    function moveCursor(code) {
      const old = cursor;
      if (cursor === LOCK) {
        if (code === 'KeyW') cursor = 5;
      } else {
        const col = cursor % 4;
        const row = Math.floor(cursor / 4);
        if (code === 'KeyA' && col > 0) cursor--;
        else if (code === 'KeyD' && col < 3) cursor++;
        else if (code === 'KeyW' && row > 0) cursor -= 4;
        else if (code === 'KeyS') cursor = row === 0 ? cursor + 4 : (carry === null ? LOCK : cursor);
      }
      if (cursor !== old) fixK = 0;
    }

    function pickOrSwap() {
      if (cursor === LOCK) {
        flashResult(ui, 'miss', 'THE LOCK STAYS ON THE HASP');
        return;
      }
      if (carry === null) {
        carry = cursor;
        return;
      }
      if (carry !== cursor) {
        [slots[carry], slots[cursor]] = [slots[cursor], slots[carry]];
        const nowRight = !misplaced(slots[cursor]);
        flashResult(ui, nowRight ? 'hit' : 'miss', nowRight ? 'IN ITS PLACE' : 'MOVED');
      }
      carry = null;
    }

    function updateFix(dt) {
      walkT += dt;
      const di = diPos(walkT);
      if (di.stop >= 0 && di.stop < 4 && di.stop !== lastStop) {
        lastStop = di.stop;
        speak(yells[di.stop % yells.length], 1600, RED);
      }
      setMeter(ui, 1 - walkT / walkMs);
      if (held.Space && carry === null) {
        const id = cursorItem();
        fixK += dt / ITEMS[id].fixMs;
        if (fixK >= 1) {
          fixK = 0;
          if (!okState[id]) {
            okState[id] = true;
            flashResult(ui, 'hit', 'SQUARED AWAY');
          } else {
            wasted++;
            flashResult(ui, 'miss', 'IT WAS ALREADY RIGHT');
          }
          held.Space = false;
        }
      } else fixK = 0;
      if (walkT >= walkMs) {
        phase = 'inspect';
        carry = null;
        fixK = 0;
        insp.k = -1;
        insp.t = 0;
        speak('HANDS OFF! STAND BY FOR INSPECTION!', 1600);
      }
    }

    // --------------------------------------------------------------- inspection

    const INSPECT_ORDER = [0, 1, 2, 3, 4, 5, 6, 7, LOCK];

    const finalScore = () => clamp(1 - insp.results.filter(r => r.problem).length / Math.max(1, initialBad), 0, 1);

    function problemAt(k) {
      const id = k === LOCK ? 'padlock' : slots[k];
      if (!okState[id]) return ITEMS[id].reason;
      if (misplaced(id)) return `${ITEMS[id].name.toUpperCase()} OUT OF PLACE!`;
      return null;
    }

    function updateInspect(dt) {
      insp.t -= dt;
      if (insp.t > 0) return;
      if (insp.verdictAt) {
        finish();
        return;
      }
      insp.k++;
      if (insp.k === 0) {
        insp.t = 1500;
        return;
      }
      const idx = insp.k - 1;
      if (idx >= INSPECT_ORDER.length) {
        const bad = insp.results.filter(r => r.problem).length;
        const score = finalScore();
        insp.verdictAt = t;
        insp.t = 2600;
        speak(bad === 0 ? 'CARRY ON, RECRUIT.'
          : score >= 0.5 ? `${bad} OF ${initialBad} LEFT. TIGHTEN UP.`
          : `${bad} OF ${initialBad} LEFT. UNSAT!`, 2600, score >= 0.5 ? EYE : RED);
        return;
      }
      const slot = INSPECT_ORDER[idx];
      const problem = problemAt(slot);
      insp.results.push({ slot, problem });
      if (problem) {
        speak(problem, 1300, RED);
        insp.t = 1300;
      } else insp.t = 420;
    }

    // ------------------------------------------------------------------ render

    function drawLocker(view) {
      px(g, 0, 0, '#1e2230', 104, H);
      px(g, 0, 0, '#3a2618', 104, 10);
      px(g, 0, 9, '#2a1a10', 104, 1);
      const label = view === 'card' ? 'STANDARD DISPLAY' : 'YOUR FOOTLOCKER';
      drawPixelText(g, label, 4, 2, view === 'card' ? ACCENT : '#c8b48a');
      px(g, 0, 10, '#4a3220', 104, 61);
      px(g, TRAY.x, TRAY.y, view === 'card' ? '#e8dcb8' : '#c8b48a', TRAY.w, TRAY.h);
      for (let c = 1; c < 4; c++) px(g, TRAY.x + c * SLOT_W, TRAY.y, '#8a6a40', 1, TRAY.h);
      px(g, TRAY.x, TRAY.y + SLOT_H, '#8a6a40', TRAY.w, 1);
      px(g, 0, 71, '#5a3c24', 104, 9);
      px(g, 0, 71, '#6a4a2c', 104, 1);
      px(g, LOCK_POS.x - 5, 72, '#8a8a90', 11, 8);
      px(g, LOCK_POS.x - 4, 73, '#6a6a70', 9, 6);

      const card = view === 'card';
      for (let i = 0; i < 8; i++) {
        const id = card ? LAYOUT[i] : slots[i];
        const r = slotRect(i);
        if (!card && carry === i) g.globalAlpha = 0.3;
        drawItem(g, id, card || okState[id], r.x + 12, r.y + 14, t);
        g.globalAlpha = 1;
      }
      drawItem(g, 'padlock', card || okState.padlock, 0, 0, t);
    }

    function drawCursor() {
      const blink = Math.floor(t / 300) % 2 === 0;
      if (cursor === LOCK) {
        const color = blink ? ACCENT : '#fff3b0';
        px(g, LOCK_POS.x - 7, 65, color, 15, 1);
        px(g, LOCK_POS.x - 7, 79, color, 15, 1);
        px(g, LOCK_POS.x - 7, 65, color, 1, 15);
        px(g, LOCK_POS.x + 7, 65, color, 1, 15);
      } else {
        const r = slotRect(cursor);
        const color = carry !== null ? '#7ad0ff' : blink ? ACCENT : '#fff3b0';
        px(g, r.x, r.y, color, r.w, 1);
        px(g, r.x, r.y + r.h - 1, color, r.w, 1);
        px(g, r.x, r.y, color, 1, r.h);
        px(g, r.x + r.w - 1, r.y, color, 1, r.h);
        if (carry !== null && carry !== cursor) {
          px(g, r.x + 6, r.y + 22, 'rgba(0, 0, 0, 0.35)', 12, 2);
          drawItem(g, slots[carry], okState[slots[carry]], r.x + 12, r.y + 10, t);
        }
      }
      if (fixK > 0) {
        const r = cursor === LOCK ? { x: LOCK_POS.x - 7, y: 62, w: 15 } : { ...slotRect(cursor), y: slotRect(cursor).y + slotRect(cursor).h - 4 };
        px(g, r.x + 2, r.y, '#2a2a3a', r.w - 4, 2);
        px(g, r.x + 2, r.y, GOOD, Math.round((r.w - 4) * fixK), 2);
      }
    }

    function drawInspectMarks() {
      for (const res of insp.results) {
        const box = res.slot === LOCK ? { x: LOCK_POS.x - 7, y: 65, w: 15, h: 15 } : slotRect(res.slot);
        if (res.problem) {
          for (let k = 0; k < 7; k++) {
            px(g, box.x + box.w - 9 + k, box.y + 2 + k, RED, 2, 1);
            px(g, box.x + box.w - 3 - k, box.y + 2 + k, RED, 2, 1);
          }
        } else {
          px(g, box.x + box.w - 8, box.y + 5, GOOD, 2, 2);
          px(g, box.x + box.w - 6, box.y + 6, GOOD, 2, 2);
          for (let k = 0; k < 4; k++) px(g, box.x + box.w - 4 + k, box.y + 5 - k, GOOD, 1, 2);
        }
      }
      const idx = insp.k - 1;
      if (idx >= 0 && idx < INSPECT_ORDER.length && !insp.verdictAt) {
        const slot = INSPECT_ORDER[idx];
        const box = slot === LOCK ? { x: LOCK_POS.x - 7, y: 65, w: 15, h: 15 } : slotRect(slot);
        px(g, box.x, box.y, ACCENT, box.w, 1);
        px(g, box.x, box.y + box.h - 1, ACCENT, box.w, 1);
        px(g, box.x, box.y, ACCENT, 1, box.h);
        px(g, box.x + box.w - 1, box.y, ACCENT, 1, box.h);
      }
    }

    function drawBay() {
      px(g, 104, 0, '#2a2e3a', 56, H);
      px(g, 104, 0, '#1a1d26', 1, H);
      px(g, 145, 0, '#323746', 15, H);
      const di = phase === 'fix' ? diPos(walkT) : phase === 'inspect' ? { y: RACK_Y[4] + 3, stop: 4 } : { y: 3, stop: -1 };
      RACK_Y.forEach((ry, i) => {
        const mine = i === 4;
        px(g, 106, ry, '#7a8090', 28, 9);
        px(g, 107, ry + 1, '#56604a', 26, 7);
        px(g, 107, ry + 2, WHITE, 4, 5);
        px(g, 135, ry + 1, '#6a4a2a', 7, 7);
        px(g, 135, ry + 1, '#8a6a40', 7, 1);
        if (mine) {
          drawPixelText(g, 'YOU', 114, ry + 2, ACCENT);
          px(g, 105, ry - 1, ACCENT, 38, 1);
          px(g, 105, ry + 9, ACCENT, 38, 1);
        } else drawRecruitTop(g, 145, ry + 1);
      });
      drawDiTop(g, DI_X, Math.round(di.y));
    }

    function render() {
      const view = phase === 'brief' || phase === 'study' ? 'card' : 'mine';
      drawLocker(view);
      drawBay();
      if (phase === 'study') {
        const k = 1 - studyT / studyMs;
        px(g, 60, 3, '#2a1a10', 40, 4);
        px(g, 60, 3, ACCENT, Math.round(40 * k), 4);
      } else if (phase === 'fix') drawCursor();
      else if (phase === 'inspect') drawInspectMarks();
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(1, W - w - 2), y: 1, tailX: DI_X, color: say.color });
      }
    }

    // ------------------------------------------------------------------ loop

    function updateHud() {
      if (done || phase === 'brief') return;
      if (phase === 'study') {
        setStatus('Study the standard display<span class="mg-step-hint">Where every item goes, and how it looks when it is squared away.</span>');
        if (ui.progress) ui.progress.textContent = `Card: ${Math.ceil((studyMs - studyT) / 1000)} s`;
        setMeter(ui, 1 - studyT / studyMs);
      } else if (phase === 'fix') {
        const id = cursorItem();
        const hint = carry !== null
          ? `Carrying the ${ITEMS[slots[carry]].name.toLowerCase()}: move to its slot and press <strong>J</strong> to swap.`
          : `${ITEMS[id].name}: hold <strong>Space</strong> to ${ITEMS[id].verb}${id === 'padlock' ? '' : ', <strong>J</strong> to pick it up'}.`;
        setStatus(`Square away your footlocker<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = `Squared away ${initialBad - Math.min(initialBad, badCount())} / ${initialBad} · the D.I. is coming`;
      } else if (phase === 'inspect') {
        const found = insp.results.filter(r => r.problem).length;
        setStatus(`Inspection<span class="mg-step-hint">Hands off. ${found} discrepanc${found === 1 ? 'y' : 'ies'} so far.</span>`);
        if (ui.progress) ui.progress.textContent = 'Stand by';
      }
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase === 'study') {
        studyT += dt;
        if (studyT >= studyMs) startFix();
      } else if (phase === 'fix') updateFix(dt);
      else if (phase === 'inspect') updateInspect(dt);
      updateHud();
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.code === 'Space' && !e.repeat) held.Space = true;
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
      } else if (phase === 'fix') {
        if (e.code === 'KeyJ') pickOrSwap();
        else if (e.code !== 'Space') moveCursor(e.code);
      }
    };
    const onUp = (e) => {
      if (e.code === 'Space') held.Space = false;
    };
    const onPointer = (e) => {
      if (phase !== 'fix') return;
      const p = canvasPoint(stage.canvas, e);
      let hit = -1;
      for (let i = 0; i < 8; i++) {
        const r = slotRect(i);
        if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) hit = i;
      }
      if (hit < 0 && Math.abs(p.x - LOCK_POS.x) <= 8 && p.y >= 64) hit = LOCK;
      if (hit >= 0 && hit !== cursor) {
        cursor = hit;
        fixK = 0;
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    stage.canvas.addEventListener('pointerdown', onPointer);

    showBrief();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const bad = insp.results.filter(r => r.problem).length;
      const score = finalScore();
      setStatus(`Inspection complete · ${bad} discrepanc${bad === 1 ? 'y' : 'ies'} left of ${initialBad} · ${wasted} wasted fixes`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership', 'intelligence'], { found: initialBad - bad, total: initialBad, left: bad, wasted, score }));
      }, 1200);
    }
  });
}

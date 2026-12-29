/**
 * Close Order Drill on the parade deck. The platoon steps to a 112-step cadence; the D.I.
 * gives a preparatory command, then the command of execution two steps later (column left on
 * the left foot, column right and to the rear on the right), and you execute on the next step.
 * Commands follow the drill rules: facing movements only at the halt and at attention;
 * column movements, to the rear and halt only on the march. Graded on timing: SHARP / GOOD /
 * EARLY / LATE; anticipating, the wrong movement or moving on your own are faults.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setProgress, setMeter, flashResult, createLoop, speedFor, keyButtonHtml } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { mountStage } from '../games/processingStations.js';
import {
  DECK_W, DECK_H, DECK_BOUNDS, DIRS,
  buildParadeDeck, drawRecruitTop, drawDITop, drawFootfall, drawDeckBubble
} from './drillCadenceScene.js';

const EYE = '#14141f';
const ZERO_RED = '#c82020';

/** 112 steps per minute. */
const BEAT_MS = 536;
const STEP_PX = 2;
const TOTAL_COMMANDS = 14;
const LATE_MS = 480;
const STRAY_PENALTY = 0.25;
const FORCE_ROOM_STEPS = 7;
const TURN_ROOM_STEPS = 6;
const MARCH_ROOM_STEPS = 14;
const FINISH_HOLD_MS = 1400;

const CMDS = {
  leftFace: { prep: 'LEFT', exec: 'FACE!', key: 'KeyA', halted: true, turn: -1 },
  rightFace: { prep: 'RIGHT', exec: 'FACE!', key: 'KeyD', halted: true, turn: 1 },
  aboutFace: { prep: 'ABOUT', exec: 'FACE!', key: 'KeyS', halted: true, turn: 2 },
  forwardMarch: { prep: 'FORWARD', exec: 'MARCH!', key: 'KeyW', halted: true, start: true },
  columnLeft: { prep: 'COLUMN LEFT', exec: 'MARCH!', key: 'KeyJ', column: -1, foot: 0 },
  columnRight: { prep: 'COLUMN RIGHT', exec: 'MARCH!', key: 'KeyL', column: 1, foot: 1 },
  toTheRear: { prep: 'TO THE REAR', exec: 'MARCH!', key: 'KeyI', turn: 2, foot: 1 },
  halt: { prep: 'PLATOON', exec: 'HALT!', key: 'KeyK', stop: true }
};
const HALT_KEYS = [
  ['KeyW', 'Forward March'], ['KeyA', 'Left Face'], ['KeyS', 'About Face'], ['KeyD', 'Right Face']
];
const MARCH_KEYS = [
  ['KeyI', 'To the Rear'], ['KeyJ', 'Column Left'], ['KeyK', 'Halt'], ['KeyL', 'Column Right']
];
const ALL_CODES = [...HALT_KEYS, ...MARCH_KEYS].map(([c]) => c);
const CMD_BY_KEY = Object.fromEntries(Object.values(CMDS).map(c => [c.key, c]));

/** 4 files x 5 ranks, built facing north (front rank first); you are second file, middle rank. */
const FILES = 4;
const RANKS = 5;
const PLAYER_INDEX = 2 * FILES + 1;

const rotCw = ([x, y]) => [-y, x];
const rotCcw = ([x, y]) => [y, -x];
const turnDir = (dir, q) => (dir + q + 4) % 4;
const rotateBy = (o, q) => {
  let r = o;
  for (let i = 0; i < ((q % 4) + 4) % 4; i++) r = rotCw(r);
  return r;
};

function weightedPick(options) {
  const total = options.reduce((s, o) => s + o.w, 0);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const o of options) {
    r -= o.w;
    if (r <= 0) return o.id;
  }
  return options[options.length - 1].id;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runDrillCadence(container, character, { practice = false } = {}) {
  return new Promise(resolve => {
    const total = practice ? Infinity : TOTAL_COMMANDS;
    const ui = mountGame(container, {
      title: 'Close Order Drill',
      hint: `Preparatory command: stand fast. Command of execution: execute on the <strong>next step</strong> (the ringed foot). Facing movements only at the halt; column, to the rear and halt only on the march.${practice ? ' Practice runs until you <strong>fall out</strong>.' : ''}`
    });
    const { stage, status } = mountStage(ui);
    const groupHtml = (id, title, keys) => `
      <div class="drill-group" data-group="${id}">
        <div class="drill-group-title">${title}</div>
        <div class="drill-group-keys">${keys.map(([code, role]) => keyButtonHtml(code, 'prep', role)).join('')}</div>
      </div>`;
    ui.main.insertAdjacentHTML('beforeend', `<div class="drill-pad">${groupHtml('halt', 'At the halt', HALT_KEYS)}${groupHtml('march', 'On the march', MARCH_KEYS)}</div>`);
    const pad = ui.main.querySelector('.drill-pad');
    let wantFinish = false;
    if (practice) {
      ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"><button type="button" class="btn btn-secondary practice-fallout">Fall out</button></div>');
      ui.main.querySelector('.practice-fallout').addEventListener('click', (e) => {
        wantFinish = true;
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'Falling out...';
      });
    }
    const keyEls = Object.fromEntries([...pad.querySelectorAll('[data-mg-key]')].map(b => [b.dataset.mgKey, b]));
    const undeclare = declarePadKeys(ALL_CODES);

    const g = stage.ctx;
    const deck = buildParadeDeck();
    const statT = (speedFor(character, ['dexterity', 'leadership']) - 0.7) / 0.6;
    const sharpMs = Math.round(100 + statT * 50);
    const goodMs = Math.round(sharpMs * 2.1);

    let dir = 1;
    let marching = false;
    const c = { x: 40, y: 46 };
    let offsets = [];
    for (let j = 0; j < RANKS; j++) {
      for (let i = 0; i < FILES; i++) offsets.push(rotCw([i * 5 - 8, j * 5 - 10]));
    }
    const diPos = { x: c.x, y: c.y + 16 };

    let t = 0;
    let beat = -1;
    let pending = null;
    let issued = 0;
    let lastEndBeat = 0;
    let marchedSince = 0;
    let marchGap = 4;
    let facedSinceHalt = 0;
    let lastCmd = null;
    let points = 0;
    let strays = 0;
    let turnAnim = null;
    let playerFx = null;
    let finishing = false;
    let finished = false;
    const diSays = { text: '', color: EYE, ms: 0 };
    const tally = { sharp: 0, good: 0, off: 0, faults: 0 };

    const say = (text, ms, color = EYE) => Object.assign(diSays, { text, ms, color });

    function roomFor(d, offs = offsets) {
      const [vx, vy] = DIRS[d];
      const { x0, x1, y0, y1 } = DECK_BOUNDS;
      let min = Infinity;
      for (const [ox, oy] of offs) {
        const x = c.x + ox;
        const y = c.y + oy;
        const dist = vx > 0 ? x1 - x : vx < 0 ? x - x0 : vy > 0 ? y1 - y : y - y0;
        min = Math.min(min, dist);
      }
      return Math.floor(min / STEP_PX);
    }

    const rotatedOffsets = q => offsets.map(o => rotateBy(o, q));

    function chooseHalted() {
      const lastOne = issued >= total - 1;
      const opts = ['leftFace', 'rightFace', 'aboutFace'].map(id => ({ id, w: id === lastCmd ? 0.6 : 2 }));
      if (!lastOne && roomFor(dir) >= MARCH_ROOM_STEPS) opts.push({ id: 'forwardMarch', w: facedSinceHalt >= 2 ? 8 : 3 });
      if (!lastOne && !opts.some(o => o.id === 'forwardMarch')) {
        // Face toward open deck so the next forward march has room
        const best = [-1, 1, 2].sort((a, b) => roomFor(turnDir(dir, b)) - roomFor(turnDir(dir, a)))[0];
        return { [-1]: 'leftFace', 1: 'rightFace', 2: 'aboutFace' }[best];
      }
      return weightedPick(opts);
    }

    function chooseMarching() {
      if (issued >= total - 1 || wantFinish) return 'halt';
      const opts = [];
      if (roomFor(turnDir(dir, -1), rotatedOffsets(-1)) >= TURN_ROOM_STEPS) opts.push({ id: 'columnLeft', w: 3 });
      if (roomFor(turnDir(dir, 1), rotatedOffsets(1)) >= TURN_ROOM_STEPS) opts.push({ id: 'columnRight', w: 3 });
      if (roomFor(turnDir(dir, 2), rotatedOffsets(2)) >= TURN_ROOM_STEPS) opts.push({ id: 'toTheRear', w: 2 });
      opts.push({ id: 'halt', w: 1 });
      opts.forEach(o => { if (o.id === lastCmd) o.w *= 0.3; });
      return weightedPick(opts);
    }

    function issue(b) {
      const id = marching ? chooseMarching() : chooseHalted();
      const cmd = CMDS[id];
      let prepBeat = b;
      if (cmd.foot !== undefined && (prepBeat + 2) % 2 !== cmd.foot) prepBeat++;
      pending = {
        id, cmd, prepBeat, execBeat: prepBeat + 2, targetBeat: prepBeat + 3,
        wasMarching: marching, resolved: false, oldDir: dir
      };
      issued++;
      lastCmd = id;
      showCount();
    }

    function showCount() {
      if (!practice) setProgress(ui, issued, TOTAL_COMMANDS);
      else if (ui.progress) ui.progress.textContent = `${issued} commands · ${tally.sharp} sharp · ${tally.faults} faults`;
    }

    function applyMovement(cmd) {
      if (cmd.turn !== undefined) {
        dir = turnDir(dir, cmd.turn);
        if (!cmd.halted) offsets = rotatedOffsets(cmd.turn);
        if (cmd.halted) facedSinceHalt++;
      }
      if (cmd.column !== undefined) {
        turnAnim = { from: offsets.map(o => [...o]), sign: cmd.column, oldDir: dir, t0: t, dur: BEAT_MS * 2 };
        offsets = rotatedOffsets(cmd.column);
        dir = turnDir(dir, cmd.column);
      }
      if (cmd.start) {
        marching = true;
        marchedSince = 0;
        marchGap = 3 + Math.floor(Math.random() * 4);
      }
      if (cmd.stop) {
        marching = false;
        facedSinceHalt = 0;
      }
    }

    function grade(kind, text, value, line) {
      if (!pending) return;
      pending.resolved = true;
      points += value;
      if (kind === 'sharp') tally.sharp++;
      else if (kind === 'good') tally.good++;
      else if (value > 0) tally.off++;
      else tally.faults++;
      if (practice) showCount();
      flashResult(ui, value >= 0.7 ? 'hit' : value > 0 ? 'wait' : 'miss', text);
      if (line) say(line, 900, ZERO_RED);
      if (playerFx?.lag) playerFx = { ...playerFx, until: t + 120 };
    }

    function flashKey(code, ok) {
      const el = keyEls[code];
      if (!el) return;
      el.className = `mg-key mg-key--${ok ? 'hit' : 'miss'}`;
      setTimeout(() => { el.className = 'mg-key mg-key--prep'; }, 320);
    }

    function press(code) {
      if (finished || !ALL_CODES.includes(code)) return;
      const p = pending;
      const execT = p ? p.execBeat * BEAT_MS : Infinity;
      if (!p || p.resolved || beat < p.prepBeat) {
        strays++;
        tally.faults++;
        flashKey(code, false);
        flashResult(ui, 'miss', 'AS YOU WERE!');
        say('AS YOU WERE!', 800, ZERO_RED);
        playerFx = { jitter: true, until: t + 400 };
        return;
      }
      if (t < execT) {
        flashKey(code, false);
        playerFx = { jitter: true, until: t + 400 };
        grade('fault', 'ANTICIPATED', 0, 'DO NOT ANTICIPATE!');
        return;
      }
      if (code !== p.cmd.key) {
        flashKey(code, false);
        const wrong = CMD_BY_KEY[code];
        const fakeDir = wrong?.turn !== undefined ? turnDir(p.oldDir, wrong.turn)
          : wrong?.column !== undefined ? turnDir(p.oldDir, wrong.column) : p.oldDir;
        playerFx = { dir: fakeDir, jitter: true, until: t + BEAT_MS * 1.5 };
        const mixedUp = (p.cmd.turn === -1 && wrong?.turn === 1) || (p.cmd.turn === 1 && wrong?.turn === -1)
          || (p.cmd.column && wrong?.column === -p.cmd.column);
        grade('fault', 'WRONG', 0, mixedUp ? 'YOUR OTHER LEFT!' : 'WRONG!');
        return;
      }
      flashKey(code, true);
      const diff = t - p.targetBeat * BEAT_MS;
      if (Math.abs(diff) <= sharpMs) grade('sharp', 'SHARP', 1);
      else if (Math.abs(diff) <= goodMs) grade('good', 'GOOD', 0.7);
      else grade('off', diff < 0 ? 'EARLY' : 'LATE', 0.4);
    }

    const onKey = (e) => {
      if (!ALL_CODES.includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) press(e.code);
    };
    window.addEventListener('keydown', onKey);
    pad.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mg-key]');
      if (!btn || e.detail === 0) return;
      btn.blur();
      press(btn.dataset.mgKey);
    });

    function onBeat(b) {
      if (marching) {
        const [vx, vy] = DIRS[dir];
        if (roomFor(dir) > 0) {
          c.x += vx * STEP_PX;
          c.y += vy * STEP_PX;
        }
        marchedSince++;
      }

      const p = pending;
      if (p) {
        if (b === p.prepBeat) say(p.cmd.prep, BEAT_MS * 2 - 60);
        if (b === p.execBeat) say(p.cmd.exec, BEAT_MS, EYE);
        if (b === p.targetBeat) {
          applyMovement(p.cmd);
          if (!p.resolved && (p.cmd.turn !== undefined || p.cmd.column !== undefined)) {
            playerFx = { dir: p.oldDir, lag: true, until: Infinity };
          }
        }
        if (b > p.targetBeat && p.resolved) {
          pending = null;
          lastEndBeat = b;
          marchedSince = 0;
          marchGap = 3 + Math.floor(Math.random() * 4);
        }
      }

      if (!pending && !finishing) {
        if ((issued >= total || wantFinish) && !marching) {
          finishing = true;
          say('PLATOON... STAND FAST.', 1200);
          setTimeout(finish, FINISH_HOLD_MS);
        } else if (!marching && b - lastEndBeat >= 2 && b >= 3) {
          issue(b);
        } else if (marching && (marchedSince >= marchGap || roomFor(dir) <= FORCE_ROOM_STEPS)) {
          issue(b);
        } else if (marching && b % 2 === 0 && diSays.ms <= 0) {
          say(b % 8 === 0 ? 'LEFT, RIGHT, LEFT' : 'LEFT', 320);
        }
      }
    }

    function updateStatus() {
      const p = pending;
      let html;
      let cls = 'mg-prep-word';
      if (finishing) html = 'Platoon, stand fast.';
      else if (p && beat >= p.execBeat && !p.resolved) {
        html = `${p.cmd.prep}, <span class="mg-exec-word mg-exec-word--live">${p.cmd.exec}</span>`;
        cls = 'mg-exec-word';
      } else if (p && beat >= p.prepBeat && beat < p.execBeat) html = `${p.cmd.prep}...`;
      else html = marching ? 'Marching... LEFT... LEFT...' : 'At attention.';
      const key = `${cls}|${html}`;
      if (status.dataset.key !== key) {
        status.dataset.key = key;
        status.innerHTML = html;
        status.className = `mg-prompt ${cls}`;
      }
      const haltState = pending && !pending.resolved && beat >= pending.prepBeat ? !pending.wasMarching : !marching;
      pad.querySelector('[data-group="halt"]').classList.toggle('drill-group--off', !haltState);
      pad.querySelector('[data-group="march"]').classList.toggle('drill-group--off', haltState);
      const windowOpen = p && !p.resolved && beat >= p.execBeat;
      setMeter(ui, windowOpen ? Math.max(0, 1 - (t - p.execBeat * BEAT_MS) / (BEAT_MS + LATE_MS)) : 0);
    }

    function render() {
      g.drawImage(deck, 0, 0);
      const frac = Math.max(0, Math.min(1, (t - beat * BEAT_MS) / BEAT_MS));
      const [vx, vy] = DIRS[dir];
      const moving = marching && roomFor(dir) > 0;
      const cx = c.x + (moving ? vx * STEP_PX * frac : 0);
      const cy = c.y + (moving ? vy * STEP_PX * frac : 0);
      const foot = ((beat % 2) + 2) % 2;

      let offs = offsets;
      let shownDir = dir;
      if (turnAnim) {
        const k = Math.min(1, (t - turnAnim.t0) / turnAnim.dur);
        const th = turnAnim.sign * (Math.PI / 2) * (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
        const cs = Math.cos(th);
        const sn = Math.sin(th);
        offs = turnAnim.from.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
        shownDir = k < 0.5 ? turnAnim.oldDir : dir;
        if (k >= 1) turnAnim = null;
      }

      // Drill instructor off the platoon's left flank
      const left = DIRS[turnDir(dir, -1)];
      const reach = Math.max(...offsets.map(([x, y]) => x * left[0] + y * left[1]));
      const tx = Math.max(4, Math.min(DECK_W - 4, cx + left[0] * (reach + 7)));
      const ty = Math.max(12, Math.min(DECK_H - 4, cy + left[1] * (reach + 7)));
      diPos.x += (tx - diPos.x) * 0.12;
      diPos.y += (ty - diPos.y) * 0.12;

      const order = offs.map((o, i) => ({ o, i })).sort((a, b) => a.o[1] - b.o[1]);
      for (const { o, i } of order) {
        const you = i === PLAYER_INDEX;
        const fxOn = you && playerFx && t < playerFx.until;
        drawRecruitTop(g, {
          x: cx + o[0],
          y: cy + o[1],
          dir: fxOn && playerFx.dir !== undefined ? playerFx.dir : shownDir,
          marching,
          foot: fxOn && playerFx.lag ? 1 - foot : foot,
          you,
          jitter: fxOn && playerFx.jitter ? (Math.floor(t / 60) % 2 ? 1 : -1) : 0
        }, t);
      }
      drawDITop(g, diPos.x, diPos.y, dir, marching, foot);

      const p = pending;
      const ring = p && !p.resolved && beat >= p.execBeat ? p.targetBeat % 2 : null;
      drawFootfall(g, foot, frac < 0.35, ring);
      if (diSays.ms > 0) drawDeckBubble(g, diSays.text, diPos.x, diPos.y - 14, diSays.color);
    }

    function finish() {
      if (finished) return;
      finished = true;
      const score = Math.max(0, (points - strays * STRAY_PENALTY) / Math.max(1, practice ? issued : TOTAL_COMMANDS));
      status.innerHTML = `${tally.sharp} sharp · ${tally.good} good · ${tally.off} off the step · ${tally.faults} faults${practice ? ` · ${issued} commands` : ''}`;
      status.className = 'mg-prompt mg-prep-word';
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onKey);
        undeclare();
        ui.dispose();
        if (practice) { resolve({ practice: true, score, issued, ...tally }); return; }
        resolve(buildActivityResult(score, ['leadership', 'dexterity'], {
          hits: tally.sharp + tally.good, total: TOTAL_COMMANDS, sharp: tally.sharp, faults: tally.faults
        }));
      }, practice ? 2600 : 1200);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        if (finished) return;
        t += Math.min(dt, 50);
        diSays.ms -= Math.min(dt, 50);
        const b = Math.floor(t / BEAT_MS);
        while (beat < b) {
          beat++;
          onBeat(beat);
        }
        const p = pending;
        if (p && !p.resolved && t > p.targetBeat * BEAT_MS + LATE_MS) {
          grade('fault', 'MISSED', 0, 'WAKE UP!');
          if (playerFx?.lag) playerFx = { ...playerFx, until: t + BEAT_MS };
        }
        updateStatus();
        render();
      }
    });

    showCount();
    render();
  });
}

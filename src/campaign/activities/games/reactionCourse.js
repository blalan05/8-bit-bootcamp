/**
 * Reaction Course: fire team leader plank puzzle, seen from above.
 * A red pit (off limits) with stumps. Planks only lie between two stumps exactly their length apart.
 * W/A/S/D walk along a plank; I/J/K/L pick up the plank on that side or lay the carried one that way
 * (dashed outlines turn green where it reaches a stump exactly); Space picks up / puts down the ammo
 * can (never with a plank in hand); Enter asks the squad for the next move (leadership: more asks
 * and more time). A plank laid short or long drops in the red: the D.I. hands it back for 8 seconds.
 * Practice (no can, untimed), then three timed problems. Score = solved + moves vs. minimum − mistakes.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, recruitColors, clamp, lerp } from '../lib/pixelArt.js';
import { drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';
import { DIRS, makeLevel, startState, stumpAhead, plankFrom, apply, solved, solve } from './reactionPuzzle.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'Enter', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyI', 'KeyJ', 'KeyK', 'KeyL'];
const WALK_KEYS = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right' };
const PLANK_KEYS = { KeyI: 'up', KeyJ: 'left', KeyK: 'down', KeyL: 'right' };
const KEY_OF_WALK = { up: 'W', left: 'A', down: 'S', right: 'D' };
const KEY_OF_PLANK = { up: 'I', left: 'J', down: 'K', right: 'L' };
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const PIT = '#8a2020';
const PIT_DOT = '#6a1414';
const SAND = '#c8b07a';
const GRASS = '#5f7a3a';
const STUMP = '#7a5030';
const STUMP_TOP = '#a8743e';
const PLANK = '#e0c080';
const PLANK_EDGE = '#9a7448';
const CAN = '#4d5a28';

const CELL = 14;
const TOP = 10;
const WALK_MS = 220;
const FALL_MS = 700;
const FALL_PENALTY = 8000;
const CROSS_STEP_MS = 200;

const PRACTICE = makeLevel('Practice', ['S.o.G'], [[[0, 0], [2, 0]]], false);
const PROBLEMS = [
  {
    level: makeLevel('Problem 1', ['S.o.o.G'], [[[0, 0], [2, 0]]]),
    limit: 60000,
    brief: 'One plank, three gaps, and the ammo can. You cannot carry both: move them across in turns.'
  },
  {
    level: makeLevel('Problem 2', ['........', 'S.o..o.G', '........', '........', '..o.....'],
      [[[0, 1], [2, 1]], [[2, 1], [2, 4]]]),
    limit: 90000,
    brief: 'Two planks of different lengths. Look at the gaps before you pick one up.'
  },
  {
    level: makeLevel('Problem 3', ['So..ooo.', '........', '....o.oG', '........', '....o.o.'],
      [[[0, 0], [1, 0]], [[1, 0], [4, 0]], [[6, 0], [6, 2]]]),
    limit: 120000,
    brief: 'Three planks and a turn. The short plank will have to do more than one job.'
  }
];
const WEIGHTS = [0.25, 0.35, 0.4];
const TEAM_COLORS = [['#c89068', '#3a2a1a'], ['#8a5a3a', '#14141f'], ['#e0b090', '#a07030']];

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runReactionCourse(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Reaction Course',
      hint: '<strong>W A S D</strong> walk a plank · <strong>I J K L</strong> pick up / lay a plank · <strong>Space</strong> ammo can · <strong>Enter</strong> ask the squad'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const leadT = clamp((speedFor(character, ['leadership']) - 0.7) / 0.6, 0, 1);
    const timeScale = 1 + 0.3 * leadT;
    const asksPer = leadT >= 0.5 ? 2 : 1;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let index = -1;
    /** Current problem */
    let P = null;
    const results = [];
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newProblem(level, limit) {
      const st = startState(level);
      const best = solve(level, st);
      return {
        level, st, limit, time: 0, moves: 0, mistakes: 0, asks: asksPer, asked: 0, hint: null,
        minMoves: best ? best.length : 0, facing: 'right', mode: 'play', modeT: 0,
        from: st.pos, fallDir: null, crossPath: null, trail: [st.pos]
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
      showBrief('Reaction Course: you lead the fire team', [
        'Get your team across the pit. The <strong>red is off limits</strong>: only stumps and planks hold you.',
        'A plank only fits between two stumps <strong>exactly its length apart</strong>.',
        '<strong>W A S D</strong> walk along a plank. <strong>I J K L</strong> pick up the plank on that side, or lay the plank you carry that way. While you carry one, dashed outlines show where it goes: <strong>green</strong> = it reaches.',
        'Practice: get to the far bank. No clock.'
      ], () => {
        phase = 'practice';
        P = newProblem(PRACTICE, 0);
        speak('GET ACROSS, LEADER!', 1400);
      });
    }

    function briefProblem() {
      const def = PROBLEMS[index];
      const limit = Math.round(def.limit * timeScale / 1000) * 1000;
      const lines = [`${def.brief} Time: <strong>${limit / 1000} s</strong>.`];
      if (index === 0) {
        lines.unshift(
          'Three problems for the record. Each one has an <strong>ammo can</strong> that must cross too: <strong>Space</strong> picks it up or puts it down. You can\'t carry the can and a plank at once.',
          `A plank laid short or long falls in the red: the D.I. hands it back and you lose <strong>8 seconds</strong>. <strong>Enter</strong> asks the squad for the next move (${asksPer} per problem). Fewer moves = higher score.`
        );
      }
      showBrief(`${def.level.name} of ${PROBLEMS.length}`, lines, () => {
        phase = 'run';
        P = newProblem(def.level, limit);
        speak('CLOCK IS RUNNING!', 1200);
      });
    }

    function nextProblem() {
      index++;
      if (index >= PROBLEMS.length) finish();
      else briefProblem();
    }

    // ------------------------------------------------------------------ actions

    function setMode(mode) {
      P.mode = mode;
      P.modeT = 0;
    }

    function act(action) {
      const before = P.st.pos;
      const r = apply(P.level, P.st, action);
      if (action.dir) P.facing = action.dir;
      if (r.fell) {
        P.mistakes++;
        if (phase === 'run') P.time += FALL_PENALTY;
        P.fallDir = action.dir;
        setMode('fall');
        speak(phase === 'run' ? 'IN THE RED! 8 SECONDS!' : 'IN THE RED! MEASURE IT!', 1400, RED);
        flashResult(ui, 'miss', r.msg);
        return;
      }
      if (!r.ok) {
        flashResult(ui, 'miss', r.msg);
        return;
      }
      P.st = r.state;
      P.moves++;
      P.hint = null;
      if (action.type === 'walk') {
        P.from = before;
        const seen = P.trail.indexOf(P.st.pos);
        if (seen >= 0) P.trail = P.trail.slice(0, seen + 1);
        else P.trail.push(P.st.pos);
        setMode('walk');
      }
      if (solved(P.level, P.st)) {
        P.crossPath = teamPath();
        if (action.type === 'walk') setMode('walkSolved');
        else startCross();
      }
    }

    function startCross() {
      setMode('cross');
      speak('TEAM, FOLLOW ME!', 1400);
      flashResult(ui, 'hit', phase === 'practice' ? 'ACROSS' : 'PROBLEM SOLVED');
    }

    function press(code) {
      if (P.mode !== 'play') return;
      if (WALK_KEYS[code]) {
        const dir = WALK_KEYS[code];
        if (plankFrom(P.level, P.st, dir) < 0) {
          P.facing = dir;
          flashResult(ui, 'miss', 'NO PLANK THAT WAY');
          return;
        }
        act({ type: 'walk', dir });
      } else if (PLANK_KEYS[code]) {
        act({ type: 'plank', dir: PLANK_KEYS[code] });
      } else if (code === 'Space') {
        act({ type: 'can' });
      } else if (code === 'Enter') {
        askSquad();
      }
    }

    function askSquad() {
      if (P.hint) return;
      if (P.asks <= 0) {
        flashResult(ui, 'miss', 'NO MORE ADVICE: YOUR CALL');
        return;
      }
      const path = solve(P.level, P.st);
      if (!path || !path.length) return;
      P.asks--;
      P.asked++;
      P.hint = path[0];
      const advice = `SQUAD: ${hintText(P.hint)}`;
      speak(textWidth(advice) <= W - 4 ? advice : hintText(P.hint), 2600);
    }

    function hintText(a) {
      if (a.type === 'can') return P.st.held === -1 ? 'PUT THE CAN DOWN' : 'GRAB THE CAN';
      if (a.type === 'walk') return `WALK ${a.dir.toUpperCase()}: ${KEY_OF_WALK[a.dir]}`;
      return P.st.held > 0 ? `LAY IT ${a.dir.toUpperCase()}: ${KEY_OF_PLANK[a.dir]}` : `TAKE ${a.dir.toUpperCase()} PLANK: ${KEY_OF_PLANK[a.dir]}`;
    }

    /** The squad follows the leader's route (loops trimmed) */
    function teamPath() {
      return P.trail;
    }

    function endProblem(solvedIt) {
      if (phase === 'practice') {
        speak('GOOD. NOW FOR THE RECORD.', 1500);
        nextProblem();
        return;
      }
      results.push({ solved: solvedIt, moves: P.moves, minMoves: P.minMoves, mistakes: P.mistakes, asked: P.asked, ms: Math.round(P.time) });
      nextProblem();
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (!P || (phase !== 'practice' && phase !== 'run')) return;
      P.modeT += dt;
      const live = P.mode === 'play' || P.mode === 'walk' || P.mode === 'fall';
      if (phase === 'run' && live) {
        P.time += dt;
        if (P.time >= P.limit) {
          P.time = P.limit;
          setMode('timeout');
          speak('TIME! THE PROBLEM IS OVER!', 1800, RED);
          flashResult(ui, 'miss', 'OUT OF TIME');
          return;
        }
      }
      if (P.mode === 'walk' && P.modeT >= WALK_MS) setMode('play');
      else if (P.mode === 'walkSolved' && P.modeT >= WALK_MS) startCross();
      else if (P.mode === 'fall' && P.modeT >= FALL_MS) setMode('play');
      else if (P.mode === 'cross' && P.modeT >= crossMs() + 600) {
        setMode('over');
        endProblem(true);
      } else if (P.mode === 'timeout' && P.modeT >= 1800) {
        setMode('over');
        endProblem(false);
      }
    }

    const crossMs = () => ((P.crossPath?.length ?? 2) + 1) * CROSS_STEP_MS + 2 * 450;

    // ------------------------------------------------------------------ render

    const origin = () => ({
      ox: Math.round((W - P.level.w * CELL) / 2),
      oy: TOP + Math.round((H - TOP - P.level.h * CELL) / 2)
    });
    const cxOf = (s, o) => o.ox + s.x * CELL + CELL / 2;
    const cyOf = (s, o) => o.oy + s.y * CELL + CELL / 2;

    function drawPlank(x0, y0, x1, y1, fill, edge) {
      if (y0 === y1) {
        const a = Math.min(x0, x1);
        px(g, a, y0 - 2, edge, Math.abs(x1 - x0) + 1, 4);
        px(g, a, y0 - 1, fill, Math.abs(x1 - x0) + 1, 2);
      } else {
        const a = Math.min(y0, y1);
        px(g, x0 - 2, a, edge, 4, Math.abs(y1 - y0) + 1);
        px(g, x0 - 1, a, fill, 2, Math.abs(y1 - y0) + 1);
      }
    }

    function drawGhost(x0, y0, x1, y1, color) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) {
        if ((k >> 1) % 2) continue;
        const x = Math.round(lerp(x0, x1, k / n));
        const y = Math.round(lerp(y0, y1, k / n));
        px(g, x - 1, y - 1, color, 2, 2);
      }
    }

    function drawStump(x, y, kind) {
      if (kind !== 'stump') {
        px(g, x - 5, y - 5, '#8a7048', 10, 10);
        px(g, x - 4, y - 4, kind === 'goal' ? '#d8c890' : SAND, 8, 8);
        return;
      }
      px(g, x - 3, y - 4, STUMP, 6, 8);
      px(g, x - 4, y - 3, STUMP, 8, 6);
      px(g, x - 2, y - 3, STUMP_TOP, 4, 5);
      px(g, x - 3, y - 2, STUMP_TOP, 6, 3);
    }

    function drawCan(x, y) {
      px(g, x - 2, y - 2, EYE, 5, 4);
      px(g, x - 2, y - 2, CAN, 4, 3);
      px(g, x - 1, y - 1, ACCENT, 2, 1);
    }

    /** Recruit from above: helmet, shoulders, face toward `dir` */
    function drawTopDown(x, y, skin, dir, helmet = '#4d5a28') {
      x = Math.round(x);
      y = Math.round(y);
      px(g, x - 3, y - 2, '#5f7a34', 7, 5);
      px(g, x - 2, y - 3, helmet, 5, 6);
      const [dx, dy] = DIRS[dir] ?? DIRS.right;
      px(g, x + dx * 3 - (dy ? 1 : 0), y + dy * 3 - (dx ? 1 : 0), skin, dy ? 3 : 1, dx ? 3 : 1);
    }

    function render() {
      px(g, 0, 0, GRASS, W, H);
      if (!P) {
        px(g, 30, TOP + 10, PIT, 100, 50);
        drawPixelText(g, 'REACTION COURSE', 80 - textWidth('REACTION COURSE') / 2, TOP + 30, '#f0e0c0');
        return;
      }
      const o = origin();
      const { level, st } = P;
      const stumps = level.stumps;
      const startS = stumps.find(s => s.kind === 'start');
      const goalS = stumps.find(s => s.kind === 'goal');
      const left = Math.round(cxOf(startS, o));
      const right = Math.round(cxOf(goalS, o));
      // Banks and pit
      px(g, 0, TOP, SAND, left, H - TOP);
      px(g, right, TOP, SAND, W - right, H - TOP);
      px(g, left, TOP, PIT, right - left, H - TOP);
      px(g, left, TOP, '#5a1010', 1, H - TOP);
      px(g, right - 1, TOP, '#5a1010', 1, H - TOP);
      for (let y = 0; y < level.h; y++) {
        for (let x = 1; x < level.w - 1; x++) px(g, o.ox + x * CELL + 6, o.oy + y * CELL + 6, PIT_DOT, 2, 2);
      }
      stumps.forEach(s => drawStump(Math.round(cxOf(s, o)), Math.round(cyOf(s, o)), s.kind));

      // Planks on the stumps
      for (const [a, b] of st.planks) {
        drawPlank(Math.round(cxOf(stumps[a], o)), Math.round(cyOf(stumps[a], o)),
          Math.round(cxOf(stumps[b], o)), Math.round(cyOf(stumps[b], o)), PLANK, PLANK_EDGE);
      }
      if (st.can >= 0) drawCan(Math.round(cxOf(stumps[st.can], o)) + (st.can === st.pos ? 4 : 0), Math.round(cyOf(stumps[st.can], o)) + (st.can === st.pos ? 4 : 0));

      const here = stumps[st.pos];
      const hx = cxOf(here, o);
      const hy = cyOf(here, o);
      const canAct = P.mode === 'play';

      // Placement outlines (carrying a plank) or pick-up keys (hands empty)
      if (canAct && st.held > 0) {
        for (const dir of Object.keys(DIRS)) {
          const [dx, dy] = DIRS[dir];
          const ex = hx + dx * st.held * CELL;
          const ey = hy + dy * st.held * CELL;
          if (ex < 0 || ex > W || ey < TOP || ey > H) continue;
          const ok = apply(level, st, { type: 'plank', dir }).ok;
          drawGhost(Math.round(hx), Math.round(hy), Math.round(ex), Math.round(ey), ok ? GO : '#ff8080');
          if (ok) drawKeyBox(g, clamp(Math.round((hx + ex) / 2), 8, W - 8), clamp(Math.round((hy + ey) / 2) - 4, TOP + 1, H - 10), KEY_OF_PLANK[dir], '', GO);
        }
      } else if (canAct && st.held === 0) {
        for (const dir of Object.keys(DIRS)) {
          const i = plankFrom(level, st, dir);
          if (i < 0) continue;
          const ahead = stumpAhead(level, st.pos, dir);
          const mx = (hx + cxOf(stumps[ahead.idx], o)) / 2;
          const my = (hy + cyOf(stumps[ahead.idx], o)) / 2;
          drawKeyBox(g, clamp(Math.round(mx), 8, W - 8), clamp(Math.round(my) - 4, TOP + 1, H - 10), KEY_OF_PLANK[dir], '', ACCENT);
        }
      }

      // Plank dropping into the red
      if (P.mode === 'fall' && P.fallDir) {
        const [dx, dy] = DIRS[P.fallDir];
        const k = clamp(P.modeT / FALL_MS, 0, 1);
        const len = st.held * CELL * (1 - 0.3 * k);
        const sx = hx + dx * 5;
        const sy = hy + dy * 5;
        if (k < 0.8) drawPlank(Math.round(sx), Math.round(sy), Math.round(sx + dx * len), Math.round(sy + dy * len), '#c09050', '#704a28');
      }

      // Squad: waiting on the start bank, then following the route
      drawTeam(o, startS, goalS);

      // Leader
      let lx = hx;
      let ly = hy;
      if (P.mode === 'walk' || P.mode === 'walkSolved') {
        const k = clamp(P.modeT / WALK_MS, 0, 1);
        lx = lerp(cxOf(stumps[P.from], o), hx, k);
        ly = lerp(cyOf(stumps[P.from], o), hy, k);
      }
      if (P.mode === 'cross' || P.mode === 'over') {
        lx = Math.min(W - 6, hx + 8);
      }
      drawTopDown(lx, ly, me.skin, P.facing);
      const mx = Math.round(lx);
      const my = Math.round(ly) - 7 - (Math.floor(t / 400) % 2);
      px(g, mx - 2, my, ACCENT, 5, 1);
      px(g, mx - 1, my + 1, ACCENT, 3, 1);
      px(g, mx, my + 2, ACCENT, 1, 1);
      if (st.held === -1) drawCan(Math.round(lx) + 3, Math.round(ly) - 4);
      else if (st.held > 0) {
        const [dx, dy] = DIRS[P.facing];
        const half = 4 + st.held;
        if (dx) px(g, Math.round(lx) - 1, Math.round(ly) - half, PLANK_EDGE, 2, half * 2);
        if (dy) px(g, Math.round(lx) - half, Math.round(ly) - 1, PLANK_EDGE, half * 2, 2);
      }

      // Can key prompt
      if (canAct && level.can && ((st.held === 0 && st.can === st.pos) || st.held === -1)) {
        drawKeyBox(g, clamp(Math.round(hx), 16, W - 16), clamp(Math.round(hy) + 6, TOP + 1, H - 10), 'SPACE', '', '#c8c8b0');
      }

      // Squad advice highlight
      if (P.hint && canAct) drawHint(o, hx, hy);

      drawTopBar();
    }

    function drawHint(o, hx, hy) {
      const a = P.hint;
      const on = Math.floor(t / 250) % 2 === 0;
      if (!on) return;
      const color = '#ffffff';
      if (a.type === 'can') {
        px(g, Math.round(hx) - 6, Math.round(hy) - 6, color, 12, 1);
        px(g, Math.round(hx) - 6, Math.round(hy) + 5, color, 12, 1);
        return;
      }
      const [dx, dy] = DIRS[a.dir];
      const dist = a.type === 'plank' && P.st.held > 0 ? P.st.held : stumpAhead(P.level, P.st.pos, a.dir)?.dist ?? 1;
      drawGhost(Math.round(hx + dx * 3), Math.round(hy + dy * 3), Math.round(hx + dx * dist * CELL), Math.round(hy + dy * dist * CELL), color);
    }

    function drawTeam(o, startS, goalS) {
      const sx = 6;
      const by = clamp(cyOf(startS, o) - 6, TOP + 4, H - 18);
      const path = P.crossPath;
      const crossing = (P.mode === 'cross' || P.mode === 'over') && path;
      for (let k = 0; k < 3; k++) {
        const [skin] = TEAM_COLORS[k];
        let x = sx + (k % 2) * 6;
        let y = by + k * 6;
        let dir = 'right';
        if (crossing) {
          const pts = [[x, y], ...path.map(i => [cxOf(P.level.stumps[i], o), cyOf(P.level.stumps[i], o)]),
            [Math.min(W - 6, cxOf(goalS, o) + 10 + (k % 2) * 6), cyOf(goalS, o) - 6 + k * 6]];
          const s = clamp((P.modeT - k * 450) / CROSS_STEP_MS, 0, pts.length - 1);
          const i = Math.min(pts.length - 2, Math.floor(s));
          const f = s - i;
          x = lerp(pts[i][0], pts[i + 1][0], f);
          y = lerp(pts[i][1], pts[i + 1][1], f);
          const ddx = pts[i + 1][0] - pts[i][0];
          const ddy = pts[i + 1][1] - pts[i][1];
          dir = Math.abs(ddx) >= Math.abs(ddy) ? (ddx >= 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up';
        }
        drawTopDown(x, y, skin, dir, '#56632e');
      }
    }

    /** Speech replaces the top bar so it never covers the board */
    function drawTopBar() {
      if (say.ms > 0 && say.text) {
        px(g, 0, 0, '#f0f0f0', W, TOP);
        px(g, 0, TOP - 1, EYE, W, 1);
        drawPixelText(g, say.text, Math.round(W / 2 - textWidth(say.text) / 2), 2, say.color);
        return;
      }
      px(g, 0, 0, '#1c1c24', W, TOP);
      const st = P.st;
      const hands = st.held === -1 ? 'AMMO CAN' : st.held > 0 ? `${st.held} PLANK` : 'EMPTY';
      drawPixelText(g, `HANDS: ${hands}`, 2, 2, st.held === 0 ? '#c8c8b0' : ACCENT);
      if (phase === 'run') {
        const left = Math.max(0, Math.ceil((P.limit - P.time) / 1000));
        const txt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        drawPixelText(g, txt, W - 2 - textWidth(txt), 2, left <= 10 ? RED : '#f0f0f0');
      } else {
        drawPixelText(g, 'NO CLOCK', W - 2 - textWidth('NO CLOCK'), 2, '#c8c8b0');
      }
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (!P) return '';
      if (P.mode === 'timeout') return 'Out of time.';
      if (P.mode === 'cross' || P.mode === 'over' || P.mode === 'walkSolved') return 'Across! The squad follows your route.';
      if (P.mode === 'fall') return 'Plank in the red. The D.I. hands it back...';
      const asks = P.level.can ? ` · <strong>Enter</strong> ask the squad (${P.asks} left)` : '';
      if (P.st.held > 0) {
        return `Carrying a ${P.st.held}-plank. Lay it with <strong>I J K L</strong> where the outline is <strong>green</strong> (it reaches a stump exactly). Red = it falls in the pit.${asks}`;
      }
      if (P.st.held === -1) {
        return `Carrying the can. <strong>W A S D</strong> walk along planks; <strong>Space</strong> puts it down. Hands are full: no planks while you hold it.${asks}`;
      }
      const can = P.level.can && P.st.can === P.st.pos ? ' · <strong>Space</strong> pick up the can' : '';
      return `<strong>W A S D</strong> walk along a plank · <strong>I J K L</strong> pick up the plank on that side (yellow keys)${can}${asks}`;
    }

    function updateHud() {
      if (done || phase === 'brief') return;
      const label = phase === 'practice' ? 'Practice' : `${P.level.name} of ${PROBLEMS.length}`;
      setStatus(`${label}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        if (phase === 'practice') ui.progress.textContent = 'Instruction period · not scored';
        else ui.progress.textContent = `Moves ${P.moves} · fewest possible ${P.minMoves} · planks in the red ${P.mistakes}`;
      }
      if (phase === 'run') setMeter(ui, 1 - clamp(P.time / P.limit, 0, 1));
      else setMeter(ui, 1);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if ((phase !== 'practice' && phase !== 'run') || !P) return;
      press(e.code);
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
      phase = 'done';
      const scores = results.map(r => {
        if (!r.solved) return 0;
        const eff = r.moves ? Math.min(1, r.minMoves / r.moves) : 1;
        return clamp(0.6 + 0.4 * eff - 0.08 * r.mistakes, 0.3, 1);
      });
      const score = scores.reduce((sum, s, i) => sum + s * WEIGHTS[i], 0);
      const solvedN = results.filter(r => r.solved).length;
      const moves = results.reduce((s, r) => s + r.moves, 0);
      const minMoves = results.reduce((s, r) => s + r.minMoves, 0);
      const mistakes = results.reduce((s, r) => s + r.mistakes, 0);
      setStatus(`Reaction Course complete · ${solvedN}/${PROBLEMS.length} problems solved · ${moves} moves (fewest ${minMoves}) · ${mistakes} planks in the red`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence', 'leadership'], {
          solved: solvedN, moves, minMoves, mistakes, problems: results, score
        }));
      }, 1800);
    }
  });
}

/**
 * Reaction Course puzzle rules and solver (no DOM).
 * A grid pit with stumps. Planks lie between two stumps in the same row or column exactly `len`
 * cells apart with no stump between them and without crossing another plank. The leader walks along
 * planks, carries one plank or the ammo can (not both), and must reach the goal with the can.
 */

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * @typedef {{ x: number, y: number, kind: 'start'|'goal'|'stump' }} Stump
 * @typedef {{ name: string, w: number, h: number, stumps: Stump[], planks: Array<{ a: number, b: number }>, can: boolean }} Level
 * @typedef {{ pos: number, planks: Array<[number, number]>, held: number, can: number }} State
 *   held: plank length in hand (0 = none, -1 = holding the can); can: stump index or -1 when held
 */

/** Parse rows: S start, G goal, o stump, . pit. Plank pairs reference stumps by "x,y". */
export function makeLevel(name, rows, plankPairs, can = true) {
  const stumps = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === 'S') stumps.push({ x, y, kind: 'start' });
      else if (ch === 'G') stumps.push({ x, y, kind: 'goal' });
      else if (ch === 'o') stumps.push({ x, y, kind: 'stump' });
    });
  });
  const at = (x, y) => stumps.findIndex(s => s.x === x && s.y === y);
  const planks = plankPairs.map(([[ax, ay], [bx, by]]) => ({ a: at(ax, ay), b: at(bx, by) }));
  return { name, w: rows[0].length, h: rows.length, stumps, planks, can };
}

export function startState(level) {
  const start = level.stumps.findIndex(s => s.kind === 'start');
  return {
    pos: start,
    planks: level.planks.map(p => norm(p.a, p.b)),
    held: 0,
    can: level.can ? start : -2
  };
}

const norm = (a, b) => (a < b ? [a, b] : [b, a]);
export const plankLen = (level, [a, b]) => {
  const s = level.stumps[a];
  const t = level.stumps[b];
  return Math.abs(s.x - t.x) + Math.abs(s.y - t.y);
};

/** First stump from `from` in direction d, and its distance */
export function stumpAhead(level, from, d) {
  const [dx, dy] = DIRS[d];
  const s = level.stumps[from];
  for (let k = 1; k < Math.max(level.w, level.h); k++) {
    const i = level.stumps.findIndex(q => q.x === s.x + dx * k && q.y === s.y + dy * k);
    if (i >= 0) return { idx: i, dist: k };
  }
  return null;
}

function crosses(level, [a, b], [c, d]) {
  const p = level.stumps[a]; const q = level.stumps[b];
  const r = level.stumps[c]; const s = level.stumps[d];
  const h1 = p.y === q.y; const h2 = r.y === s.y;
  if (h1 === h2) return false;
  const [hA, hB, vA, vB] = h1 ? [p, q, r, s] : [r, s, p, q];
  const x0 = Math.min(hA.x, hB.x); const x1 = Math.max(hA.x, hB.x);
  const y0 = Math.min(vA.y, vB.y); const y1 = Math.max(vA.y, vB.y);
  return vA.x > x0 && vA.x < x1 && hA.y > y0 && hA.y < y1;
}

/** Plank currently lying from `pos` in direction d, if any */
export function plankFrom(level, state, d) {
  const ahead = stumpAhead(level, state.pos, d);
  if (!ahead) return -1;
  const key = norm(state.pos, ahead.idx);
  return state.planks.findIndex(p => p[0] === key[0] && p[1] === key[1]);
}

/**
 * Apply an action. Returns { state, ok, msg, fell } without mutating the input.
 * Actions: { type: 'walk'|'plank', dir } | { type: 'can' }
 */
export function apply(level, state, action) {
  const s = { ...state, planks: state.planks.map(p => [...p]) };
  if (action.type === 'walk') {
    const i = plankFrom(level, s, action.dir);
    if (i < 0) return { state, ok: false, msg: 'NO PLANK THAT WAY' };
    const [a, b] = s.planks[i];
    s.pos = s.pos === a ? b : a;
    return { state: s, ok: true };
  }
  if (action.type === 'can') {
    if (s.can === -2) return { state, ok: false, msg: 'NO CAN ON THIS PROBLEM' };
    if (s.held === -1) {
      s.held = 0;
      s.can = s.pos;
      return { state: s, ok: true, msg: 'CAN DOWN' };
    }
    if (s.held > 0) return { state, ok: false, msg: 'HANDS FULL: PUT THE PLANK DOWN FIRST' };
    if (s.can !== s.pos) return { state, ok: false, msg: 'THE CAN IS NOT HERE' };
    s.held = -1;
    s.can = -1;
    return { state: s, ok: true, msg: 'CAN UP' };
  }
  // plank: pick up the plank in that direction, or lay the one in hand
  if (s.held === -1) return { state, ok: false, msg: 'HANDS FULL: PUT THE CAN DOWN FIRST' };
  if (s.held === 0) {
    const i = plankFrom(level, s, action.dir);
    if (i < 0) return { state, ok: false, msg: 'NO PLANK THAT WAY' };
    s.held = plankLen(level, s.planks[i]);
    s.planks.splice(i, 1);
    return { state: s, ok: true, msg: `PICKED UP THE ${s.held} PLANK` };
  }
  const ahead = stumpAhead(level, s.pos, action.dir);
  if (!ahead || ahead.dist !== s.held) {
    const why = !ahead ? 'NOTHING TO REACH' : ahead.dist > s.held ? 'TOO SHORT' : 'TOO LONG';
    return { state, ok: false, fell: true, msg: `PLANK IN THE PIT: ${why}` };
  }
  const key = norm(s.pos, ahead.idx);
  if (s.planks.some(p => p[0] === key[0] && p[1] === key[1])) return { state, ok: false, msg: 'A PLANK IS ALREADY THERE' };
  if (s.planks.some(p => crosses(level, key, p))) return { state, ok: false, msg: 'CROSSES ANOTHER PLANK' };
  s.planks.push(key);
  s.held = 0;
  return { state: s, ok: true, msg: 'PLANK DOWN' };
}

export function solved(level, state) {
  const goal = level.stumps[state.pos].kind === 'goal';
  if (!goal) return false;
  if (state.can === -2) return true;
  return state.held === -1 || level.stumps[state.can]?.kind === 'goal';
}

const keyOf = s => `${s.pos}|${s.held}|${s.can}|${s.planks.map(p => p.join('-')).sort().join(',')}`;

const ACTIONS = [
  ...Object.keys(DIRS).map(dir => ({ type: 'walk', dir })),
  ...Object.keys(DIRS).map(dir => ({ type: 'plank', dir })),
  { type: 'can' }
];

/** Breadth-first search: shortest action list from `state`, or null */
export function solve(level, state, limit = 200000) {
  const seen = new Set([keyOf(state)]);
  let frontier = [{ s: state, path: [] }];
  while (frontier.length && seen.size < limit) {
    const next = [];
    for (const { s, path } of frontier) {
      if (solved(level, s)) return path;
      for (const a of ACTIONS) {
        const r = apply(level, s, a);
        if (!r.ok) continue;
        const k = keyOf(r.state);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ s: r.state, path: [...path, a] });
      }
    }
    frontier = next;
  }
  return null;
}

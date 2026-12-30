/**
 * spriteShading - Bakes directional highlights and shadows into sprite pixels.
 *
 * One sun lights the whole map from the upper left of the screen. Billboards are
 * lit on their top and left edges; on the ground, shadows fall along SHADOW_DIR.
 * Light values are signed: positive brightens toward a warm tint, negative
 * darkens toward a cool tint. mapLighting.js mirrors shadePixel in GLSL.
 */

/** Ground direction (world x, z) that cast shadows travel: screen right and slightly down. */
const SHADOW_LEN = Math.hypot(1, -0.3);
export const SHADOW_DIR = { x: 1 / SHADOW_LEN, z: -0.3 / SHADOW_LEN };

const WARM = [255, 243, 210];
const COOL = [1.08, 1.0, 0.72];

function shadePixel(data, i, v) {
  if (v === 0) return;
  v = Math.max(-0.7, Math.min(0.8, v));
  for (let c = 0; c < 3; c++) {
    const base = data[i + c];
    data[i + c] = v > 0 ? base + (WARM[c] - base) * v : base * (1 + v * COOL[c]);
  }
}

function applyField(data, field) {
  for (let p = 0; p < field.length; p++) {
    if (data[p * 4 + 3] !== 0) shadePixel(data, p * 4, field[p]);
  }
}

function makeGrid(def) {
  const { width: w, height: h } = def;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '.' : def.pixels[y]?.[x] ?? '.');
  const wrap = (x, y) => def.pixels[(y + h) % h]?.[(x + w) % w] ?? '.';
  return { w, h, at, wrap };
}

/* ------------------------------------------------------------------ buildings */

/**
 * Structure hints per building, in 48x48 sprite pixels. Rects are [x0, y0, x1, y1] inclusive.
 * parts: [kind, ...rect] later entries win. eaves: rows where a roof overhangs the wall.
 * doors: recessed openings drawn in wall colors.
 */
const BUILDING_PROFILES = {
  'building/barracks': {
    parts: [['box', 2, 18, 45, 45], ['hip', 0, 0, 47, 17]],
    eaves: [[18, 2, 45]],
    doors: [[22, 32, 29, 45]]
  },
  'building/chow': {
    parts: [['box', 2, 12, 45, 45], ['hip', 0, 4, 47, 11]],
    eaves: [[12, 2, 45]],
    doors: [[16, 30, 31, 45]]
  },
  'building/chapel': {
    parts: [['box', 2, 20, 45, 45], ['slab', 0, 14, 47, 19], ['box', 16, 10, 31, 13], ['box', 18, 4, 29, 9]],
    eaves: [[20, 2, 45], [10, 18, 29]]
  },
  'building/office': {
    parts: [['box', 2, 10, 45, 45], ['slab', 0, 8, 47, 9]],
    eaves: [[10, 2, 45]],
    doors: [[20, 34, 27, 45]]
  },
  'building/bunker': {
    parts: [['box', 6, 24, 41, 29], ['dome', 6, 16, 41, 23], ['dome', 2, 30, 45, 45]],
    eaves: [[24, 8, 39]]
  },
  'building/cave': {
    parts: [['dome', 2, 6, 45, 45]],
    doors: [[14, 20, 33, 43]]
  },
  'building/citadel': {
    parts: [['box', 2, 20, 45, 45], ['box', 14, 14, 33, 23], ['hip', 8, 6, 39, 13]],
    eaves: [[14, 14, 33], [30, 2, 45]]
  },
  'building/fort': {
    parts: [['recess', 14, 18, 33, 45], ['box', 2, 10, 13, 45], ['box', 34, 10, 45, 45], ['slab', 26, 2, 33, 7]],
    eaves: [[16, 2, 13], [16, 34, 45], [24, 14, 33]]
  },
  'building/mosque': {
    parts: [['recess', 8, 26, 39, 45], ['dome', 12, 6, 35, 25], ['round', 2, 2, 5, 45], ['round', 42, 2, 45, 45]],
    eaves: [[18, 2, 5], [18, 42, 45], [30, 8, 39]]
  },
  'building/seawall': {
    parts: [['box', 2, 22, 45, 45], ['slab', 2, 16, 45, 21]],
    eaves: [[22, 2, 45]]
  },
  'building/tent': {
    parts: [['box', 2, 32, 45, 43], ['gable', 2, 8, 45, 31]],
    eaves: [[32, 2, 45]],
    doors: [[18, 32, 29, 43], [6, 34, 11, 37], [36, 34, 41, 37]]
  },
  'building/urban': {
    parts: [['box', 4, 14, 43, 43], ['slab', 2, 8, 45, 13]],
    eaves: [[14, 4, 43], [30, 4, 43]]
  }
};

const inRect = (r, x, y) => x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3];

function formLight(kind, x, y, [x0, y0, x1, y1], span) {
  const width = x1 - x0 + 1;
  const t = (x - x0 + 0.5) / width;
  const v = (y - y0 + 0.5) / (y1 - y0 + 1);
  const fromLeft = x - x0;
  const fromRight = x1 - x;

  switch (kind) {
    case 'hip': {
      // Side slopes widen toward the eave; the front slope sits between them.
      const inset = (y1 - y) * 0.55 + width * 0.2;
      if (fromLeft < inset) return 0.24;
      if (fromRight < inset) return -0.32;
      return v < 0.4 ? 0.1 : 0.03;
    }
    case 'gable':
      if (t < 0.5) return v < 0.45 ? 0.24 : 0.16;
      return v < 0.6 ? -0.16 : -0.26;
    case 'slab':
      if (fromRight < Math.max(3, width * 0.14)) return -0.2;
      return t < 0.5 ? 0.2 : 0.12;
    case 'dome': {
      const s = (x - span[0] + 0.5) / (span[1] - span[0] + 1);
      const k = s * 0.8 + v * 0.35;
      if (k < 0.3) return 0.3;
      if (k < 0.5) return 0.14;
      if (k < 0.68) return -0.04;
      if (k < 0.85) return -0.2;
      return -0.34;
    }
    case 'round':
      if (t < 0.3) return 0.3;
      if (t < 0.55) return 0.05;
      return -0.3;
    case 'recess': {
      // A wall set back between towers catches the left tower's shadow.
      const cast = Math.max(3, Math.round(width * 0.22));
      if (fromLeft < cast) return -0.3;
      if (fromRight < 2) return -0.2;
      return t < 0.6 ? -0.04 : -0.12;
    }
    default: {
      const side = Math.max(2, Math.round(width * 0.13));
      if (fromRight < side) return fromRight === 0 ? -0.38 : -0.28;
      if (fromLeft < 2) return 0.28;
      if (t < 0.35) return 0.1;
      if (t < 0.65) return 0.02;
      return -0.08;
    }
  }
}

/** Count of fill pixels between (x, y) and open air, looking through up to 2 outline pixels. */
function edgeDistance(grid, x, y, dx, dy, limit) {
  let fill = 0;
  let outline = 0;
  for (let i = 1; i <= limit + 4; i++) {
    const ch = grid.at(x + dx * i, y + dy * i);
    if (ch === '.') return fill;
    if (ch === 'o') {
      if (++outline > 4) return Infinity;
    } else {
      if (outline > 0 || ++fill > limit) return Infinity;
    }
  }
  return Infinity;
}

export function shadeBuilding(def, data) {
  const grid = makeGrid(def);
  const { w, h, at } = grid;
  const field = new Float32Array(w * h);
  const scale = w / 48;
  const sc = n => Math.round(n * scale);
  const scRect = r => [sc(r[0]), sc(r[1]), sc(r[2] + 1) - 1, sc(r[3] + 1) - 1];

  const profile = BUILDING_PROFILES[def.id] ?? {};
  const parts = (profile.parts ?? []).map(([kind, ...r]) => ({ kind, rect: scRect(r) }));
  const eaves = (profile.eaves ?? []).map(e => e.map(sc));
  const doors = (profile.doors ?? []).map(scRect);

  // Silhouette bounds
  let top = h, bottom = 0, left = w, right = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) === '.') continue;
    top = Math.min(top, y); bottom = Math.max(bottom, y);
    left = Math.min(left, x); right = Math.max(right, x);
  }
  const fallback = { kind: 'box', rect: [left, top, right, bottom] };
  const partAt = (x, y) => {
    for (let i = parts.length - 1; i >= 0; i--) if (inRect(parts[i].rect, x, y)) return parts[i];
    return fallback;
  };

  // Openings: explicit doors plus enclosed outline regions (windows, arches).
  const opening = new Uint8Array(w * h);
  const isOpen = (x, y) => x >= 0 && y >= 0 && x < w && y < h && opening[y * w + x] === 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = at(x, y);
    if (ch === '.') continue;
    if (doors.some(d => inRect(d, x, y))) { opening[y * w + x] = 1; continue; }
    if (ch !== 'o' && ch !== 'f') continue;
    // Interior only when fill exists on all four sides.
    const enclosed = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
      for (let i = 1; i < w; i++) {
        const c = at(x + dx * i, y + dy * i);
        if (c === '.') return false;
        if (c !== 'o' && c !== 'f') return true;
      }
      return false;
    });
    if (enclosed) opening[y * w + x] = 1;
  }
  // Arched doors run into the base outline; mark them when fill flanks both sides.
  for (let y = top; y <= bottom - 2; y++) for (let x = left; x <= right; x++) {
    if (at(x, y) !== 'o' || isOpen(x, y)) continue;
    const flank = dx => {
      for (let i = 1; i < 16; i++) {
        const c = at(x + dx * i, y);
        if (c === '.') return false;
        if (c !== 'o') return true;
      }
      return false;
    };
    if (flank(1) && flank(-1) && at(x, y - 1) === 'o') opening[y * w + x] = 1;
  }

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const ch = at(x, y);
      if (ch === '.') continue;
      const p = y * w + x;
      const part = partAt(x, y);
      const [x0, , x1] = part.rect;

      let span = [x0, x1];
      if (part.kind === 'dome') {
        let a = x0, b = x1;
        while (a < x && (at(a, y) === '.' || at(a, y) === 'o')) a++;
        while (b > x && (at(b, y) === '.' || at(b, y) === 'o')) b--;
        span = [a, b];
      }
      let v = formLight(part.kind, x, y, part.rect, span);

      if (isOpen(x, y)) {
        const nearTop = !isOpen(x, y - 1) || !isOpen(x, y - 2);
        const nearLeft = !isOpen(x - 1, y) || !isOpen(x - 2, y);
        if (ch === 'f') {
          v = at(x, y - 1) === 'o' ? -0.3 : (x + y) % 7 < 2 ? 0.4 : 0.05;
        } else if (ch === 'o') {
          // Lit inner jamb on the side facing the sun.
          const jamb = !isOpen(x + 1, y) && isOpen(x - 2, y) && isOpen(x - 3, y) && isOpen(x, y - 3);
          v = jamb ? 0.16 : nearTop ? -0.4 : 0;
        } else {
          v = nearTop || nearLeft ? -0.42 : -0.16;
        }
        field[p] = v;
        continue;
      }
      if (ch === 'o') continue;

      // Rim light along the silhouette.
      const dTop = edgeDistance(grid, x, y, 0, -1, 1);
      const dLeft = edgeDistance(grid, x, y, -1, 0, 1);
      const dRight = edgeDistance(grid, x, y, 1, 0, 1);
      const rimBase = v < -0.1 ? v + 0.15 : Math.max(v, 0);
      if (dTop === 0 || dLeft === 0) v = rimBase + 0.26;
      else if (dTop === 1 || dLeft === 1) v = rimBase + 0.1;
      if (dRight <= 1 && dTop !== 0) v = Math.min(v, 0) - (dRight === 0 ? 0.3 : 0.18);

      // Shadow cast by an overhang.
      for (const [ey, ex0, ex1] of eaves) {
        if (x < ex0 || x > ex1) continue;
        const d = y - ey;
        if (d >= 0 && d < 2) v = Math.min(v, 0) - 0.3;
        else if (d === 2) v = Math.min(v, 0) - 0.15;
      }

      // Sills and jambs around openings.
      if (isOpen(x, y - 1)) v = Math.max(v, 0) + 0.3;
      else if (isOpen(x, y - 2)) v = Math.min(v, 0) - 0.18;
      else if (isOpen(x - 1, y)) v += 0.16;
      else if (isOpen(x + 1, y)) v -= 0.1;

      // Contact darkening where the wall meets the ground.
      const fromBase = bottom - y;
      if (fromBase < 4) v = Math.min(v, 0) - 0.2;
      else if (fromBase < 6) v -= 0.1;

      field[p] = v;
    }
  }
  applyField(data, field);
}

/* -------------------------------------------------------------------- recruit */

export function shadeCharacter(def, data) {
  const grid = makeGrid(def);
  const { w, h, at } = grid;
  const field = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (at(x, y) === '.' || at(x, y) === 'o') { x++; continue; }
      let end = x;
      while (end + 1 < w && at(end + 1, y) !== '.' && at(end + 1, y) !== 'o') end++;
      const len = end - x + 1;
      for (let i = x; i <= end; i++) {
        const t = (i - x + 0.5) / len;
        let v = t < 0.18 ? 0.22 : t < 0.6 ? 0.04 : t < 0.82 ? -0.14 : -0.28;
        if (edgeDistance(grid, i, y, 0, -1, 1) <= 1) v += 0.15;
        field[y * w + i] = v;
      }
      x = end + 1;
    }
  }
  applyField(data, field);
}

/* --------------------------------------------------------------------- ground */

const WATER = 'pP';

export function shadeGround(def, data) {
  const grid = makeGrid(def);
  const { w, h, wrap } = grid;
  const field = new Float32Array(w * h);
  const lum = new Float32Array(w * h);
  let cutout = false;
  let cx = 0, cy = 0, count = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    lum[y * w + x] = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
    if (wrap(x, y) === '.') cutout = true;
    else { cx += x; cy += y; count++; }
  }
  const L = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
  const isWater = (x, y) => WATER.includes(wrap(x, y));

  if (cutout) {
    // Free-standing shapes (mounds, markers, decks) are lit as solid volumes.
    cx /= count; cy /= count;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = wrap(x, y);
      if (ch === '.' || ch === 'o') continue;
      const k = ((x - cx) * SHADOW_DIR.x + (y - cy) * SHADOW_DIR.z) / (w / 2);
      let v = k < -0.4 ? 0.28 : k < -0.05 ? 0.12 : k < 0.3 ? -0.06 : k < 0.55 ? -0.22 : -0.34;
      if (edgeDistance(grid, x, y, -1, 0, 1) <= 1) v = 0.36;
      else if (edgeDistance(grid, x, y, 1, 0, 1) <= 1) v = -0.4;
      field[y * w + x] = v;
    }
    applyField(data, field);
    return;
  }

  const paved = def.id === 'ground/road' || def.id === 'activity/helipad';
  const strength = paved ? 0.5 : 1;
  const flat = def.category === 'ground' ? 'oy' : 'oyw'; // painted markings have no relief
  const solid = (x, y) => !flat.includes(wrap(x, y));

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = wrap(x, y);
    let v = 0;
    if (WATER.includes(ch)) {
      // Banks shade the near water; the far bank catches light.
      if (def.id !== 'activity/pool') {
        if (!isWater(x - 1, y) || !isWater(x - 2, y) || !isWater(x - 3, y)) v = -0.35;
        else if (!isWater(x + 1, y) || !isWater(x + 2, y)) v = 0.3;
        else if ((x * 7 + y * 13) % 29 === 0) v = 0.45;
      } else if (ch === 'p' && (Math.floor(x / 3) * 5 + y * 11) % 23 === 0) {
        v = 0.35;
      }
    } else if (solid(x, y)) {
      // Brighter specks read as bumps: lit on the sun side, shadowed behind.
      const here = L(x, y);
      const before = L(x - 1, y);
      const before2 = L(x - 2, y);
      const after = L(x + 1, y);
      if (!solid(x - 1, y) || !solid(x + 1, y)) v = 0;
      else if (isWater(x - 1, y) || isWater(x - 2, y)) v = 0.25;
      else if (isWater(x + 1, y) || isWater(x + 2, y)) v = -0.25;
      else if (before - here > 0.04) v = -0.2;
      else if (before2 - here > 0.04 && solid(x - 2, y)) v = -0.1;
      else if (here - before > 0.04) v = 0.16;
      else if (here - after > 0.04) v = -0.06;
      v *= strength;
    }
    field[y * w + x] = v;
  }
  applyField(data, field);
}

/** True when a sprite has see-through pixels (free-standing markers). */
export function hasCutout(def) {
  return def.pixels.some(row => row.includes('.'));
}

/** Empty rows under a sprite's lowest opaque pixel. */
export function getFootGap(def) {
  for (let y = def.height - 1; y >= 0; y--) {
    if (/[^.]/.test(def.pixels[y] ?? '')) return def.height - 1 - y;
  }
  return 0;
}

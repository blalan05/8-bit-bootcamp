/**
 * mapLighting - Bakes one light map for the whole ground surface: gentle terrain
 * relief, beveled edges around roads and patches, and shadows cast by buildings.
 * Ground materials sample it by world position, so shadows cross tile borders
 * and never double up.
 */

import * as THREE from 'three';
import { SHADOW_DIR, getFootGap, hasCutout } from '../art/spriteShading.js';

/** Light map texels per world unit */
const RES = 12;
const SHADOW = -0.36;
const CONTACT = -0.48;
/** Ground distance a shadow travels per unit of height */
const SHADOW_LENGTH = 0.75;
/** Screen-right and toward-camera directions on the ground */
const RIGHT = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
const BACK = { x: -Math.SQRT1_2, z: -Math.SQRT1_2 };

const SHADE_GLSL = /* glsl */`
vec3 shadeGround(vec3 c, float v) {
  v = clamp(v, -0.7, 0.8);
  if (v > 0.0) return mix(c, vec3(1.0, 0.953, 0.824), v);
  return c * (1.0 + v * vec3(1.08, 1.0, 0.72));
}`;

function makeLightTexture(data, w, h) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

const neutral = makeLightTexture(new Uint8Array([128]), 1, 1);
const uniforms = {
  uGroundLight: { value: neutral },
  uGroundSize: { value: new THREE.Vector2(1, 1) }
};

/** Make an unlit ground material respond to the baked light map. */
export function applyGroundLighting(material) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGroundPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGroundPos = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vGroundPos;
uniform sampler2D uGroundLight;
uniform vec2 uGroundSize;
${SHADE_GLSL}`)
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
float groundLight = (texture2D(uGroundLight, vGroundPos / uGroundSize).r * 255.0 - 128.0) / 127.0;
gl_FragColor.rgb = shadeGround(gl_FragColor.rgb, groundLight);`);
  };
  material.customProgramCacheKey = () => 'ground-lighting';
  return material;
}

/* ------------------------------------------------------------------ surfaces */

/** lift > 0 raised, < 0 sunken. relief scales the terrain undulation. */
const SURFACES = {
  'ground/road': { lift: -0.8, relief: 0 },
  'activity/pool': { lift: -1.3, relief: 0 },
  'ground/ice': { lift: -0.8, relief: 0.3 },
  'ground/mud': { lift: -0.7, relief: 0.8 },
  'activity/helipad': { lift: 1, relief: 0 },
  'activity/track': { lift: 0.8, relief: 0.3 },
  'activity/training': { lift: 0.8, relief: 0.6 },
  'ground/jungle': { lift: 1.2, relief: 1.2 },
  'ground/snow': { lift: 1.1, relief: 1.1 },
  'ground/sand': { lift: 1, relief: 1.1 }
};
const surfaceOf = id => SURFACES[id] ?? { lift: 0.9, relief: 0.8 };

function hashString(s) {
  let hsh = 2166136261;
  for (let i = 0; i < s.length; i++) hsh = Math.imul(hsh ^ s.charCodeAt(i), 16777619);
  return hsh >>> 0;
}

function makeNoise(seed) {
  const rand = (x, y) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = rand(xi, yi), b = rand(xi + 1, yi), c = rand(xi, yi + 1), d = rand(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, z) => noise(x / 7, z / 7) + noise(x / 2.6 + 31, z / 2.6 + 17) * 0.3;
}

/**
 * @param {import('./mapParser.js').ParsedMap} parsedMap
 * @param {{ groundId: string, describe: (obj: object) => object | null }} options
 *   describe returns { kind, spriteId, def, width, height } for a map object.
 */
export function buildGroundLighting(parsedMap, { groundId, describe }) {
  const sizeX = parsedMap.tilesX * parsedMap.tileSize;
  const sizeZ = parsedMap.tilesZ * parsedMap.tileSize;
  const W = Math.round(sizeX * RES), H = Math.round(sizeZ * RES);
  const light = new Float32Array(W * H);
  const relief = new Float32Array(W * H).fill(1);
  const shadow = new Float32Array(W * H);
  const inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
  const px = n => Math.round(n * RES);

  const items = Object.values(parsedMap.tiles).flat()
    .map(obj => ({ obj, d: describe(obj) }))
    .filter(it => it.d);
  const roadCells = new Set(items.filter(it => it.d.kind === 'road')
    .map(it => `${Math.floor(it.obj.x / parsedMap.tileSize)},${Math.floor(it.obj.z / parsedMap.tileSize)}`));

  // Cutout markers sit on bare ground, so they get no square bevel.
  const flats = items.filter(it => (it.d.kind === 'road' || it.d.kind === 'activity')
    && it.d.spriteId !== groundId && !hasCutout(it.d.def));
  flats.sort((a, b) => (a.d.kind === 'road' ? 0 : 1) - (b.d.kind === 'road' ? 0 : 1));

  for (const { obj, d } of flats) {
    const { lift, relief: r } = surfaceOf(d.spriteId);
    const x0 = px(obj.x - d.width / 2), x1 = px(obj.x + d.width / 2);
    const z0 = px(obj.z - d.width / 2), z1 = px(obj.z + d.width / 2);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
      if (!inside(i, j)) continue;
      relief[j * W + i] = r;
      light[j * W + i] = 0;
    }

    // Each edge: outward normal and how strongly it faces away from the sun.
    const cx = Math.floor(obj.x / parsedMap.tileSize), cz = Math.floor(obj.z / parsedMap.tileSize);
    const edges = [[-1, 0, -1], [1, 0, 1], [0, 1, -0.6], [0, -1, 0.6]];
    for (const [nx, nz, facing] of edges) {
      if (d.kind === 'road' && roadCells.has(`${cx + nx},${cz + nz}`)) continue;
      const len = nx ? z1 - z0 : x1 - x0;
      const mag = Math.abs(lift) * Math.abs(facing);
      const gain = Math.min(1.1, mag + 0.3);
      const reach = Math.max(2, Math.round(5 * mag));
      // k < 0 lies inside the patch, k >= 0 outside it.
      const band = (from, to, v) => {
        for (let k = from; k < to; k++) for (let s = 0; s < len; s++) {
          const i = nx > 0 ? x1 + k : nx < 0 ? x0 - 1 - k : x0 + s;
          const j = nz > 0 ? z1 + k : nz < 0 ? z0 - 1 - k : z0 + s;
          if (!inside(i, j)) continue;
          const p = j * W + i;
          if (Math.abs(v * gain) > Math.abs(light[p])) light[p] = v * gain;
        }
      };
      const sunSide = facing < 0;
      if (lift > 0 && sunSide) {
        band(-2, 0, 0.26);
        band(-3, -2, 0.1);
      } else if (lift > 0) {
        band(-2, 0, -0.2);
        band(0, reach, -0.32);
        band(reach, reach + 1, -0.14);
      } else if (sunSide) {
        band(0, 2, 0.18);
        band(-reach, 0, -0.34);
        band(-reach - 1, -reach, -0.15);
      } else {
        band(-2, 0, 0.24);
        band(0, 2, -0.12);
      }
    }
  }

  // Terrain undulation, sampled coarsely and quantized into pixel-art steps.
  const height = makeNoise(hashString(parsedMap.name));
  const step = 2;
  for (let j = 0; j < H; j += step) for (let i = 0; i < W; i += step) {
    const x = i / RES, z = j / RES;
    const e = 0.8;
    const slope = height(x + SHADOW_DIR.x * e, z + SHADOW_DIR.z * e) - height(x - SHADOW_DIR.x * e, z - SHADOW_DIR.z * e);
    const q = Math.max(-2, Math.min(2, Math.round(slope * 9)));
    const v = q > 0 ? q * 0.045 : q * 0.06;
    for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
      if (!inside(i + a, j + b)) continue;
      const p = (j + b) * W + i + a;
      light[p] += v * relief[p];
    }
  }

  const stamp = (x, z, v) => {
    const i = Math.floor(x * RES), j = Math.floor(z * RES);
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      if (inside(i + a, j + b)) shadow[(j + b) * W + i + a] = Math.min(shadow[(j + b) * W + i + a], v);
    }
  };

  for (const { obj, d } of items) {
    if (d.kind !== 'building') continue;
    const { def, width, height: bh } = d;
    const base = def.height - getFootGap(def);
    const depth = width * 0.25;
    let minU = Infinity, maxU = -Infinity;
    for (let y = 0; y < base; y++) {
      const up = ((base - y - 0.5) / def.height) * bh * SHADOW_LENGTH;
      const row = def.pixels[y] ?? '';
      for (let x = 0; x < def.width; x++) {
        if ((row[x] ?? '.') === '.') continue;
        const u = ((x + 0.5) / def.width - 0.5) * width;
        if (base - y < 6) { minU = Math.min(minU, u); maxU = Math.max(maxU, u); }
        const gx = obj.x + RIGHT.x * u + SHADOW_DIR.x * up;
        const gz = obj.z + RIGHT.z * u + SHADOW_DIR.z * up;
        for (let t = 0; t <= depth; t += 0.12) stamp(gx + BACK.x * t, gz + BACK.z * t, SHADOW);
      }
    }
    // Contact shadow hugging the footprint.
    for (let u = minU - 0.1; u <= maxU + 0.25; u += 0.06) {
      for (let t = -0.2; t <= 0.5; t += 0.06) {
        stamp(obj.x + RIGHT.x * u + BACK.x * t, obj.z + RIGHT.z * u + BACK.z * t, CONTACT);
      }
    }
  }

  const bytes = new Uint8Array(W * H);
  for (let p = 0; p < bytes.length; p++) {
    const v = shadow[p] < 0 ? shadow[p] + Math.min(0, light[p]) * 0.4 : light[p];
    bytes[p] = Math.round(128 + Math.max(-1, Math.min(1, v)) * 127);
  }

  clearGroundLighting();
  uniforms.uGroundLight.value = makeLightTexture(bytes, W, H);
  uniforms.uGroundSize.value.set(sizeX, sizeZ);
}

export function clearGroundLighting() {
  if (uniforms.uGroundLight.value !== neutral) uniforms.uGroundLight.value.dispose();
  uniforms.uGroundLight.value = neutral;
}

/* -------------------------------------------------------------- blob shadows */

let blobGeometry = null;
let blobMaterial = null;

/** Small ground shadow for moving things. Geometry and material are shared. */
export function createBlobShadow(radius = 0.5) {
  if (!blobGeometry) {
    const n = 16;
    const data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1);
      const v = r < 0.6 ? CONTACT : r < 1 ? SHADOW : 0;
      const i = (y * n + x) * 4;
      data[i] = 255 * (1 + v * 1.08);
      data[i + 1] = 255 * (1 + v);
      data[i + 2] = 255 * (1 + v * 0.72);
      data[i + 3] = 255;
    }
    const map = new THREE.DataTexture(data, n, n);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.needsUpdate = true;
    blobMaterial = new THREE.ShaderMaterial({
      uniforms: { map: { value: map } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = texture2D(map, vUv); }',
      blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.SrcColorFactor,
      transparent: true,
      depthWrite: false
    });
    blobGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  }
  const mesh = new THREE.Mesh(blobGeometry, blobMaterial);
  mesh.scale.set(radius * 1.3, 1, radius);
  mesh.rotation.y = -Math.atan2(SHADOW_DIR.z, SHADOW_DIR.x);
  mesh.position.set(SHADOW_DIR.x * radius * 0.6, 0.04, SHADOW_DIR.z * radius * 0.6);
  mesh.raycast = () => {};
  return mesh;
}

/* ----------------------------------------------------------------- map skirt */

const SKIRT_DEPTH = 1.6;
let skirtTextures = null;

function makeSkirtTexture(shade) {
  const w = 64, h = 20;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const lip = 3 + ((x * 7 >> 1) % 5 === 0 ? 2 : (x >> 2) % 3 === 0 ? 1 : 0);
    const speck = ((x >> 1) * 31 + (y >> 1) * 17 + ((x >> 1) * (y >> 1)) % 7) % 11 === 0;
    let c;
    if (y === 0) c = [147, 169, 93];
    else if (y < lip) c = [95, 117, 57];
    else if (y < lip + 2) c = [74, 58, 38];
    else if (y < 12 + ((x >> 3) % 2)) c = speck ? [109, 86, 55] : [138, 111, 71];
    else c = speck ? [88, 88, 88] : [109, 86, 55];
    const v = shade - (y / h) * 0.15;
    const i = (y * w + x) * 4;
    img.data[i] = c[0] * (1 + v * 1.08);
    img.data[i + 1] = c[1] * (1 + v);
    img.data[i + 2] = c[2] * (1 + v * 0.72);
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Earth sides under the two camera-facing map edges, giving the board thickness. */
export function createMapSkirt(parsedMap) {
  const sizeX = parsedMap.tilesX * parsedMap.tileSize;
  const sizeZ = parsedMap.tilesZ * parsedMap.tileSize;
  skirtTextures ??= [makeSkirtTexture(-0.05), makeSkirtTexture(-0.35)];
  const group = new THREE.Group();
  const face = (length, tex) => {
    const geo = new THREE.PlaneGeometry(length, SKIRT_DEPTH);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * length / 5);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };
  face(sizeX, skirtTextures[0]).position.set(sizeX / 2, -SKIRT_DEPTH / 2, sizeZ);
  const east = face(sizeZ, skirtTextures[1]);
  east.rotation.y = Math.PI / 2;
  east.position.set(sizeX, -SKIRT_DEPTH / 2, sizeZ / 2);
  return group;
}

export function disposeMapSkirt(group) {
  group.traverse(child => {
    child.geometry?.dispose();
    child.material?.dispose();
  });
}

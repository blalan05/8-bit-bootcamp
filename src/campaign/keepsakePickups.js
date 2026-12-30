/**
 * World pickups for keepsakes: pixel sprites on the map, walk-over collect, toast.
 */

import * as THREE from 'three';
import { findLocation } from './campaignData.js';
import { getOpenFinds, grantKeepsake, getKeepsake, keepsakeBlurb, hasKeepsake, describeKeepsakeEffects } from './keepsakes.js';
import { ensureCampaign } from './campaignState.js';

const PICKUP_RADIUS = 3;
const BOB_HEIGHT = 0.18;

const PALETTES = {
  iceSkates: { o: '#1a2430', b: '#d8e8f4', s: '#8aa0b4', k: '#c03030' },
  kbar: { o: '#2a2418', b: '#8a9098', s: '#c4a060', k: '#4a3020' },
  m249: { o: '#1a1a14', b: '#4a4a38', s: '#6a6a50', k: '#2a2a20' },
  m240: { o: '#1a1a14', b: '#3a3a2c', s: '#5a5a44', k: '#2a2a20' },
  m60: { o: '#1a1a14', b: '#4a4030', s: '#6a5a40', k: '#2a2a20' },
  p38: { o: '#2a2a28', b: '#b0b4b8', s: '#d8dce0', k: '#6a6e72' },
  cheesePacket: { o: '#4a3010', b: '#e0b040', s: '#f0d070', k: '#c04020' },
  peanutButter: { o: '#3a2410', b: '#c4843a', s: '#e0b060', k: '#8a5020' },
  samuraiSword: { o: '#1a1410', b: '#c8ccd0', s: '#8a2020', k: '#d4b060' },
  yellowFootprints: { o: '#3a3010', b: '#e0c040', s: '#f0e080', k: '#8a7020' },
  tootsieRoll: { o: '#2a1810', b: '#6a3a20', s: '#c8a070', k: '#f0e8d0' },
  woobie: { o: '#1a2818', b: '#4a6a3a', s: '#6a8a50', k: '#2a3a20' },
  warDogTag: { o: '#2a2a28', b: '#a0a4a8', s: '#d0d4d8', k: '#6a5030' },
  ega: { o: '#3a2a10', b: '#d4b040', s: '#f0d878', k: '#8a2020' },
  devilDog: { o: '#2a2018', b: '#d8d0c0', s: '#8a2020', k: '#3a3028' },
  campaignCover: { o: '#2a2418', b: '#8a7a48', s: '#c4b070', k: '#4a3a20' },
  derneCoin: { o: '#3a2a10', b: '#c4a040', s: '#e0c868', k: '#8a6820' },
  moh: { o: '#1a2a3a', b: '#8cc8f0', s: '#e8f4fc', k: '#c4a040' }
};

const PIXELS = {
  iceSkates: [
    '................',
    '................',
    '....oooo........',
    '...obbbbo.......',
    '...obkkbo.......',
    '...obbbbo.......',
    '....oooo.oooo...',
    '........obbbbo..',
    '........obkkbo..',
    '........obbbbo..',
    '....ssss.oooo...',
    '...s....s.......',
    '...ssssss.......',
    '................',
    '................',
    '................'
  ],
  kbar: [
    '................',
    '..........oo....',
    '.........obbo...',
    '........obbo....',
    '.......obbo.....',
    '......obbo......',
    '.....obbo.......',
    '....osso........',
    '...okkko........',
    '...okkko........',
    '...okkko........',
    '....ooo.........',
    '................',
    '................',
    '................',
    '................'
  ],
  p38: [
    '................',
    '................',
    '.....oooooo.....',
    '....obbbbbbo....',
    '....ob....bo....',
    '....ob.ss.bo....',
    '....ob....bo....',
    '....obbbbbbo....',
    '.....oooooo.....',
    '.......kk.......',
    '.......kk.......',
    '................',
    '................',
    '................',
    '................',
    '................'
  ],
  cheesePacket: [
    '................',
    '...oooooooooo...',
    '..obbbbbbbbbbo..',
    '..obssssssssbo..',
    '..obskkkkkkssbo.',
    '..obssssssssbo..',
    '..obbbbbbbbbbo..',
    '..oooooooooooo..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ],
  peanutButter: [
    '................',
    '.....oooooo.....',
    '....osssssso....',
    '....obbbbbbo....',
    '....obkkkkbo....',
    '....obkkkkbo....',
    '....obbbbbbo....',
    '....obbbbbbo....',
    '.....oooooo.....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ],
  samuraiSword: [
    '................',
    '.............oo.',
    '............obbo',
    '...........obbo.',
    '..........obbo..',
    '.........obbo...',
    '........obbo....',
    '.......osso.....',
    '......okkko.....',
    '.....okkko......',
    '....okko........',
    '...ooo..........',
    '................',
    '................',
    '................',
    '................'
  ],
  defaultGun: [
    '................',
    '................',
    '..ooooooooooo...',
    '.obbbbbbbbbbbo..',
    '.obkkkkkkkkbbo..',
    '..oooo..obbbo...',
    '........obbo....',
    '........oooo....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ]
};

function pixelsFor(id) {
  if (PIXELS[id]) return PIXELS[id];
  if (id === 'm249' || id === 'm240' || id === 'm60') return PIXELS.defaultGun;
  return [
    '................',
    '................',
    '....oooooooo....',
    '...obbbbbbbbo...',
    '...obssssssbo...',
    '...obskkkksbo...',
    '...obssssssbo...',
    '...obbbbbbbbo...',
    '....oooooooo....',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................'
  ];
}

function createTexture(id) {
  const canvas = document.createElement('canvas');
  canvas.width = 18;
  canvas.height = 18;
  const ctx = canvas.getContext('2d');
  const palette = PALETTES[id] ?? (id.startsWith('moh_') ? PALETTES.moh : PALETTES.kbar);
  const rows = pixelsFor(id);
  const filled = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (palette[ch]) filled.push([x + 1, y + 1]);
    });
  });
  ctx.fillStyle = '#ffd94a';
  for (const [x, y] of filled) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    });
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function showToast(item, blurb) {
  let el = document.getElementById('keepsake-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'keepsake-toast';
    el.className = 'keepsake-toast';
    document.body.appendChild(el);
  }
  const effects = describeKeepsakeEffects(item);
  el.innerHTML = `<span class="keepsake-toast-kicker">Found</span><strong>${item.name}</strong><span>${blurb}</span>${effects ? `<span class="keepsake-toast-effects">${effects}</span>` : ''}`;
  el.classList.add('keepsake-toast--show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('keepsake-toast--show'), 3200);
}

export class KeepsakeSystem {
  /**
   * @param {object} options
   * @param {object} options.character
   * @param {import('../playerCharacter/player.js').Player} options.player
   * @param {THREE.Group} options.mapContainer
   * @param {object} options.parsedMap
   * @param {string} options.mapName
   * @param {() => boolean} options.getBusy
   * @param {(character: object) => void} options.onCharacterUpdate
   */
  constructor({ character, player, mapContainer, parsedMap, mapName, getBusy, onCharacterUpdate }) {
    this.character = ensureCampaign(character);
    this.player = player;
    this.mapContainer = mapContainer;
    this.parsedMap = parsedMap;
    this.mapName = mapName;
    this.getBusy = getBusy;
    this.onCharacterUpdate = onCharacterUpdate;
    this.pickups = [];
    this.pickupMeshes = [];
    this.textures = new Map();
    this.elapsed = 0;
    this.spawn();
  }

  updateCharacter(character) {
    const prev = Object.keys(this.character.campaign.keepsakes ?? {}).sort().join();
    this.character = ensureCampaign(character);
    const next = Object.keys(this.character.campaign.keepsakes ?? {}).sort().join();
    if (prev !== next) this.spawn();
  }

  setMap(parsedMap, mapName) {
    this.parsedMap = parsedMap;
    this.mapName = mapName;
    this.spawn();
  }

  textureFor(id) {
    if (!this.textures.has(id)) this.textures.set(id, createTexture(id));
    return this.textures.get(id);
  }

  spawn() {
    this.clear();
    if (!this.parsedMap) return;
    const width = this.parsedMap.width ?? 60;
    const height = this.parsedMap.height ?? 50;
    for (const find of getOpenFinds(this.character, this.mapName)) {
      const loc = findLocation(this.parsedMap, find.locationName);
      if (!loc) continue;
      const x = Math.max(2, Math.min(width - 2, loc.x + find.dx));
      const z = Math.max(2, Math.min(height - 2, loc.z + find.dz));
      this.pickups.push({ x, z, id: find.id, kind: 'keepsake' });
      const mat = new THREE.SpriteMaterial({ map: this.textureFor(find.id), transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(2.2, 2.2, 1);
      sprite.position.set(x, 1.6, z);
      this.mapContainer.add(sprite);
      this.pickupMeshes.push(sprite);
    }
  }

  clear() {
    for (const mesh of this.pickupMeshes) {
      this.mapContainer.remove(mesh);
      mesh.material?.dispose();
    }
    this.pickupMeshes = [];
    this.pickups = [];
  }

  checkPickup() {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];
      if (Math.hypot(px - pickup.x, pz - pickup.z) > PICKUP_RADIUS) continue;
      const item = getKeepsake(pickup.id);
      const updated = grantKeepsake(this.character, pickup.id, 'map', this.mapName);
      this.onCharacterUpdate(updated);
      if (!hasKeepsake(this.character, pickup.id)) this.updateCharacter(updated);
      if (item) showToast(item, keepsakeBlurb(updated, item));
      return;
    }
  }

  update(dt) {
    if (!this.player.inputEnabled || this.player.paused) return;
    if (this.getBusy?.()) return;
    if (document.querySelector('.menu-overlay')) return;
    this.elapsed += dt;
    this.pickupMeshes.forEach((mesh, i) => {
      mesh.position.y = 1.6 + Math.sin(this.elapsed * 3 + i) * BOB_HEIGHT;
    });
    this.checkPickup();
  }

  dispose() {
    this.clear();
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
    document.getElementById('keepsake-toast')?.remove();
  }
}

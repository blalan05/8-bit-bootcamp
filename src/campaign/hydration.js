import * as THREE from 'three';
import {
  ensureCampaign,
  isIronman,
  isSandbox,
  setHydration,
  applyHeatExhaustionPenalty,
  markBriefed
} from './campaignState.js';
import { getHydrationDrainMultiplier } from './metaProgress.js';
import { getAilmentDrainMultiplier } from './ailments.js';
import { getKeepsakeDrainMultiplier } from './keepsakes.js';
import { showHeatExhaustion, showSurvivalBriefing } from './scheduleUI.js';
import { getCampaignClimate } from '../campaigns/campaignRegistry.js';

const DRAIN_SECONDS = 240;
const PICKUP_RADIUS = 3;
const PICKUPS_PER_DAY = 3;
const REFILL_AMOUNT = 40;
const ENDURANCE_ACTIVITY_PENALTY = 15;
/** Longest frame counted for drain, so time spent in a background tab is ignored. */
const MAX_DRAIN_DT = 0.25;
/** Drain is committed (and saved) in steps of this many points. */
const DRAIN_STEP = 1;

/** USGI 1-quart canteen: OD green body, ridged screw cap, keeper strap, embossed lettering. */
const CANTEEN_PIXELS = [
  '......oooo......',
  '.....oCcCco.....',
  '.....oCcCco.....',
  '..sssoooooo.....',
  '.s..oHBBBBSo....',
  '.s.oHBBBBBBSo...',
  '..oHBBBBBBBBSo..',
  '..oHBeeeeeBBSo..',
  '..oHBBBBBBBBSo..',
  '..oHBeeeeBBBSo..',
  '..oHBBBBBBBBSo..',
  '..oHBBBBBBBBSo..',
  '..oHBBBBBBBSSo..',
  '..oBBBBBBBBSSo..',
  '...oSBBBBBSSo...',
  '....oooooooo....'
];
const CANTEEN_COLORS = {
  o: '#232a1a',
  C: '#3f4a30',
  c: '#6b7856',
  s: '#56633f',
  B: '#66734c',
  H: '#84926a',
  S: '#4a5536',
  e: '#76845a'
};

function createCanteenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  CANTEEN_PIXELS.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const color = CANTEEN_COLORS[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    });
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createFireTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4a3020';
  ctx.fillRect(2, 12, 12, 3);
  ctx.fillStyle = '#8b4513';
  ctx.fillRect(4, 10, 8, 2);
  ctx.fillStyle = '#d9a020';
  ctx.fillRect(5, 5, 6, 6);
  ctx.fillStyle = '#ff6b20';
  ctx.fillRect(6, 3, 4, 5);
  ctx.fillStyle = '#ffd94a';
  ctx.fillRect(7, 1, 2, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createPonchoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4a5a3a';
  ctx.fillRect(3, 4, 10, 10);
  ctx.fillStyle = '#5c6b4a';
  ctx.fillRect(4, 5, 8, 8);
  ctx.fillStyle = '#3d4a2e';
  ctx.fillRect(3, 4, 10, 2);
  ctx.fillStyle = '#6a7a58';
  ctx.fillRect(5, 7, 6, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createBottleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8ec8e8';
  ctx.fillRect(5, 3, 6, 11);
  ctx.fillStyle = '#b8e0f8';
  ctx.fillRect(6, 5, 4, 7);
  ctx.fillStyle = '#4a90c2';
  ctx.fillRect(5, 2, 6, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(7, 0, 2, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createWaterskinTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8a6f47';
  ctx.fillRect(4, 5, 8, 9);
  ctx.fillStyle = '#6d5637';
  ctx.fillRect(5, 6, 6, 7);
  ctx.fillStyle = '#a8874f';
  ctx.fillRect(6, 3, 4, 3);
  ctx.fillStyle = '#cfa96b';
  ctx.fillRect(7, 1, 2, 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

/**
 * Climate resource drain, map pickups, and exhaustion-casualty handling.
 */
export class HydrationSystem {
  /**
   * @param {object} options
   * @param {object} options.character
   * @param {import('../playerCharacter/player.js').Player} options.player
   * @param {THREE.Group} options.mapContainer
   * @param {{ width: number, height: number }} options.bounds
   * @param {(character: object) => void} options.onCharacterUpdate
   * @param {(reason: string) => Promise<boolean>} options.onRunFailure
   */
  constructor({ character, player, mapContainer, bounds, onCharacterUpdate, onRunFailure }) {
    this.character = ensureCampaign(character);
    this.player = player;
    this.mapContainer = mapContainer;
    this.bounds = bounds;
    this.onCharacterUpdate = onCharacterUpdate;
    this.onRunFailure = onRunFailure;

    this.pickups = [];
    this.pickupMeshes = [];
    this.exhaustionBusy = false;
    this.runFailureBusy = false;
    this.pendingDrain = 0;
    this._canteenTexture = createCanteenTexture();
    this._fireTexture = createFireTexture();
    this._ponchoTexture = createPonchoTexture();
    this._bottleTexture = createBottleTexture();
    this._waterskinTexture = createWaterskinTexture();

    this.spawnPickups();
  }

  get climate() {
    return getCampaignClimate(this.character);
  }

  updateCharacter(character) {
    this.character = ensureCampaign(character);
  }

  updateBounds(bounds) {
    this.bounds = bounds;
    this.spawnPickups();
  }

  get isActive() {
    return !isSandbox(this.character) && this.character.campaign?.phase !== 'graduated';
  }

  getPickupTexture() {
    const style = this.climate.pickupStyle;
    if (style === 'fire') return this._fireTexture;
    if (style === 'poncho') return this._ponchoTexture;
    if (style === 'bottle') return this._bottleTexture;
    if (style === 'waterskin') return this._waterskinTexture;
    return this._canteenTexture;
  }

  spawnPickups() {
    this.clearPickups();
    for (let i = 0; i < PICKUPS_PER_DAY; i++) {
      const x = 8 + Math.random() * (this.bounds.width - 16);
      const z = 8 + Math.random() * (this.bounds.height - 16);
      this.pickups.push({ x, z, id: `pickup-${Date.now()}-${i}` });

      const mat = new THREE.SpriteMaterial({ map: this.getPickupTexture(), transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(2, 2, 1);
      sprite.position.set(x, 1.5, z);
      this.mapContainer.add(sprite);
      this.pickupMeshes.push(sprite);
    }
  }

  clearPickups() {
    for (const mesh of this.pickupMeshes) {
      this.mapContainer.remove(mesh);
      mesh.material?.dispose();
    }
    this.pickupMeshes = [];
    this.pickups = [];
  }

  onNewDay() {
    if (!this.isActive) return;
    this.spawnPickups();
  }

  /** First patrol with this pickup type on this save: explain the meter and how to refill it. */
  async showBriefingIfNeeded() {
    if (!this.isActive) return;
    const key = `survival_${this.climate.pickupStyle}`;
    if (this.character.campaign.briefed?.[key]) return;

    await showSurvivalBriefing(this.character, {
      iconUrl: this.getPickupTexture().image.toDataURL(),
      refill: REFILL_AMOUNT,
      perDay: PICKUPS_PER_DAY,
      ironman: isIronman(this.character)
    });
    const updated = markBriefed(this.character, key);
    this.character = updated;
    this.onCharacterUpdate(updated);
  }

  /** Extra drain after endurance-tagged activities. Resolves once any exhaustion is handled. */
  async postActivityDrain(stats = []) {
    if (!this.isActive || !stats.includes('endurance')) return;
    const hydration = (this.character.campaign.hydration ?? 100) - ENDURANCE_ACTIVITY_PENALTY;
    await this.applyHydration(hydration);
  }

  applyHydration(value) {
    const prev = this.character.campaign.hydration ?? 100;
    const clamped = Math.max(0, value - this.pendingDrain);
    this.pendingDrain = 0;
    const updated = setHydration(this.character, clamped);
    this.character = updated;
    this.onCharacterUpdate(updated);
    if (clamped <= 0 && prev > 0) {
      return this.handleExhaustion();
    }
  }

  async handleExhaustion() {
    if (this.exhaustionBusy || this.runFailureBusy) return;

    if (isIronman(this.character)) {
      this.runFailureBusy = true;
      this.player.inputEnabled = false;
      await this.onRunFailure('heat');
      this.runFailureBusy = false;
      return;
    }

    this.exhaustionBusy = true;
    const wasEnabled = this.player.inputEnabled;
    this.player.inputEnabled = false;
    const penalized = applyHeatExhaustionPenalty(this.character);
    this.character = penalized;
    this.onCharacterUpdate(penalized);
    await showHeatExhaustion(this.character);
    this.player.inputEnabled = wasEnabled;
    this.exhaustionBusy = false;
  }

  checkPickup() {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const c = this.pickups[i];
      const dist = Math.hypot(px - c.x, pz - c.z);
      if (dist <= PICKUP_RADIUS) {
        const hydration = Math.min(100, (this.character.campaign.hydration ?? 0) - this.pendingDrain + REFILL_AMOUNT);
        this.pendingDrain = 0;
        this.applyHydration(hydration);
        this.pickups.splice(i, 1);
        const mesh = this.pickupMeshes.splice(i, 1)[0];
        if (mesh) {
          this.mapContainer.remove(mesh);
          mesh.material?.dispose();
        }
      }
    }
  }

  /**
   * @param {number} dt - seconds since last frame
   */
  update(dt) {
    if (!this.isActive) return;
    if (!this.player.inputEnabled || this.player.paused) return;
    if (this.exhaustionBusy || this.runFailureBusy) return;

    const drainPerSec = 100 / DRAIN_SECONDS;
    const multiplier = getHydrationDrainMultiplier() * getAilmentDrainMultiplier(this.character) * getKeepsakeDrainMultiplier(this.character);
    this.pendingDrain += drainPerSec * Math.min(Math.max(dt, 0), MAX_DRAIN_DT) * multiplier;
    const current = this.character.campaign.hydration ?? 100;
    if (current <= 0) this.pendingDrain = 0;
    else if ((this.pendingDrain >= DRAIN_STEP || this.pendingDrain >= current)) {
      this.applyHydration(current);
      if (this.exhaustionBusy || this.runFailureBusy || !this.player.inputEnabled) return;
    }

    this.checkPickup();
  }

  dispose() {
    this.clearPickups();
    this._canteenTexture?.dispose();
    this._fireTexture?.dispose();
    this._ponchoTexture?.dispose();
    this._bottleTexture?.dispose();
    this._waterskinTexture?.dispose();
  }
}

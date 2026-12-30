import { getCampaignWeeks, getCampaignForCharacter, getCampaignMapName, getCampaignMapNameForWeek } from '../campaigns/campaignRegistry.js';
import { prettyMapName } from '../ui/fieldMapView.js';
import { findLocation } from './campaignData.js';
import { getActivity } from './activityRegistry.js';
import { saveSlot } from '../character/saveSlots.js';
import { ensureCampaign } from './campaignState.js';
import { runActivity } from './runActivity.js';

export const PROXIMITY_THRESHOLD = 8;

/** Sandbox-only activities not on the campaign schedule. */
const SANDBOX_EXTRAS = [
  { locationName: 'Pull-up Bars', activityId: 'ist', title: 'Initial Strength Test' }
];

/**
 * Build location -> activities map from campaign schedule.
 * @param {object} character
 * @param {string} [mapName] - only include days played on this map
 */
export function buildLocationActivityMap(character, mapName) {
  const map = new Map();
  for (const week of getCampaignWeeks(character)) {
    if (mapName && getCampaignMapNameForWeek(character, week.id) !== mapName) continue;
    for (const day of week.days ?? []) {
      const loc = day.locationName;
      if (!map.has(loc)) map.set(loc, []);
      const list = map.get(loc);
      if (!list.some(e => e.activityId === day.activityId)) {
        list.push({ activityId: day.activityId, title: day.title });
      }
    }
  }
  for (const extra of SANDBOX_EXTRAS) {
    if (!map.has(extra.locationName)) map.set(extra.locationName, []);
    const list = map.get(extra.locationName);
    if (!list.some(e => e.activityId === extra.activityId)) {
      list.push({ activityId: extra.activityId, title: extra.title });
    }
  }
  return map;
}

/**
 * Free-roam sandbox: replay any activity at its map location.
 */
export class SandboxController {
  /**
   * @param {object} options
   */
  constructor({ character, slotIndex, player, parsedMap, recruitHUD, mapName, onMapChange }) {
    this.character = ensureCampaign(character);
    this.slotIndex = slotIndex ?? character.slotIndex ?? 0;
    this.player = player;
    this.parsedMap = parsedMap;
    this.recruitHUD = recruitHUD;
    this.mapName = mapName ?? getCampaignMapName(this.character);
    this.onMapChange = onMapChange ?? null;
    this.theaters = (getCampaignForCharacter(this.character).theaters ?? []).map(t => t.mapName);
    this.locationMap = buildLocationActivityMap(this.character, this.mapName);

    this.busy = false;
    this.nearbyLocation = null;
    this.nearbyActivities = [];

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'activity-prompt sandbox-prompt';
    this.promptEl.innerHTML = `
      <span class="activity-prompt-text" id="sandbox-prompt-text"></span>
      <div class="sandbox-activity-btns" id="sandbox-activity-btns"></div>
    `;
    this.promptEl.style.display = 'none';
    document.body.appendChild(this.promptEl);

    this.promptTextEl = this.promptEl.querySelector('#sandbox-prompt-text');
    this.activityBtnsEl = this.promptEl.querySelector('#sandbox-activity-btns');

    this.activityBtnsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-activity]');
      if (!btn || this.busy) return;
      this.triggerActivity(btn.dataset.activity, btn.dataset.title);
    });

    this.travelBtn = null;
    if (this.theaters.length > 1 && this.onMapChange) {
      this.travelBtn = document.createElement('button');
      this.travelBtn.type = 'button';
      this.travelBtn.className = 'btn btn-secondary sandbox-travel-btn';
      this.travelBtn.addEventListener('click', () => this.travel());
      document.body.appendChild(this.travelBtn);
      this.updateTravelBtn();
    }
  }

  nextTheater() {
    return this.theaters[(this.theaters.indexOf(this.mapName) + 1) % this.theaters.length];
  }

  updateTravelBtn() {
    if (this.travelBtn) this.travelBtn.textContent = `Travel to ${prettyMapName(this.nextTheater())}`;
  }

  /** Switch to the campaign's other theater so its activities can be reached. */
  async travel() {
    if (this.busy || this.player.paused || document.querySelector('.menu-overlay')) return;
    this.busy = true;
    this.player.inputEnabled = false;
    this.hidePrompt();
    const next = this.nextTheater();
    const parsedMap = await this.onMapChange(next);
    if (parsedMap) {
      this.parsedMap = parsedMap;
      this.mapName = next;
      this.locationMap = buildLocationActivityMap(this.character, next);
      this.updateCharacter({ ...this.character, campaign: { ...this.character.campaign, sandboxMap: next } });
      this.updateTravelBtn();
    }
    this.busy = false;
    this.player.inputEnabled = true;
  }

  updateCharacter(character) {
    this.character = ensureCampaign(character);
    this.player.character = this.character;
    this.player.updateAppearance();
    this.recruitHUD.update(this.character);
    this.keepsakeSystem?.updateCharacter(this.character);
    saveSlot(this.slotIndex, this.character);
  }

  async start() {
    // Sandbox has no scheduler — free roam immediately.
  }

  updateProximity() {
    if (this.travelBtn) this.travelBtn.hidden = this.busy;
    if (this.busy) {
      this.hidePrompt();
      return;
    }

    let closest = null;
    let closestDist = Infinity;

    for (const [locationName, activities] of this.locationMap) {
      const loc = findLocation(this.parsedMap, locationName);
      if (!loc) continue;
      const dist = Math.hypot(
        this.player.position.x - loc.x,
        this.player.position.z - loc.z
      );
      if (dist <= PROXIMITY_THRESHOLD && dist < closestDist) {
        closestDist = dist;
        closest = loc;
      }
    }

    if (closest) {
      // Locations that share a spot (Lecture Hall and Rifle Range) share one prompt.
      const names = [...this.locationMap.keys()].filter(name => {
        const loc = findLocation(this.parsedMap, name);
        return loc && loc.x === closest.x && loc.z === closest.z;
      });
      const label = names.join(' · ');
      if (label === this.nearbyLocation) return;
      const activities = [];
      for (const entry of names.flatMap(name => this.locationMap.get(name))) {
        if (!activities.some(a => a.activityId === entry.activityId)) activities.push(entry);
      }
      this.nearbyLocation = label;
      this.nearbyActivities = activities;
      this.showPrompt(label, activities);
    } else {
      this.hidePrompt();
    }
  }

  /** Only rebuilt when the location changes; replacing buttons mid-press would swallow the click. */
  showPrompt(locationName, activities) {
    this.promptTextEl.textContent = locationName;
    this.activityBtnsEl.innerHTML = activities.map(a => {
      const act = getActivity(a.activityId);
      const reskin = getCampaignForCharacter(this.character).activityCopy?.[a.activityId];
      const label = reskin?.title ?? act?.title ?? a.title;
      return `<button type="button" class="btn btn-primary activity-prompt-btn" data-activity="${a.activityId}" data-title="${a.title}">${label}</button>`;
    }).join('');

    this.promptEl.style.display = 'flex';
  }

  hidePrompt() {
    this.nearbyLocation = null;
    this.nearbyActivities = [];
    this.promptEl.style.display = 'none';
  }

  async triggerActivity(activityId, title) {
    if (this.busy) return;

    this.busy = true;
    this.player.inputEnabled = false;
    this.hidePrompt();

    const updated = await runActivity(this.character, activityId, {
      dayId: `sandbox_${activityId}`,
      title,
      stats: []
    });

    this.updateCharacter(updated);
    this.busy = false;
    this.player.inputEnabled = true;
  }

  dispose() {
    this.promptEl.remove();
    this.travelBtn?.remove();
  }
}

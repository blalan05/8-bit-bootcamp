import backgrounds from './backgrounds.json';
import hometowns from './hometowns.json';
import { STAT_KEYS, createBaseStats, applyBackgroundModifiers, getFinalStats } from './stats.js';
import { createDefaultAppearance, SCHEMA_VERSION } from './appearance.js';
import { createInitialCampaign } from '../campaign/campaignState.js';
import { applyPerksToCharacter } from '../campaign/metaProgress.js';

export function getBackgroundById(id) {
  return backgrounds.find(b => b.id === id) ?? backgrounds[0];
}

export function getAllBackgrounds() {
  return backgrounds;
}

export function getAllHometowns() {
  return hometowns;
}

/** Null for saves made before hometowns existed. */
export function getHometownById(id) {
  return hometowns.find(h => h.id === id) ?? null;
}

export function getCharacterHometown(character) {
  return getHometownById(character?.hometownId);
}

/** Background + hometown stat modifiers, summed per stat. */
export function getOriginModifiers(backgroundId, hometownId) {
  const bg = getBackgroundById(backgroundId).modifiers ?? {};
  const home = getHometownById(hometownId)?.modifiers ?? {};
  const total = {};
  for (const key of STAT_KEYS) total[key] = (bg[key] ?? 0) + (home[key] ?? 0);
  return total;
}

export function previewStatsForBackground(backgroundId, coreStats = null, hometownId = null) {
  return getFinalStats(coreStats ?? createBaseStats(), getOriginModifiers(backgroundId, hometownId));
}

/**
 * @param {string} name
 * @param {string} backgroundId
 * @param {object} appearance
 * @param {number} slotIndex
 * @param {object} [coreStats] - player-allocated stats before background modifiers
 * @param {{ mode?: string, difficulty?: string, perkStat?: string, hometownId?: string }} [options]
 */
export function createCharacter(name, backgroundId, appearance, slotIndex = 0, coreStats = null, options = {}) {
  const { mode = 'campaign', difficulty = 'story', perkStat = null, hometownId = null } = options;
  const background = getBackgroundById(backgroundId);
  const hometown = getHometownById(hometownId);
  const stats = applyBackgroundModifiers(coreStats ?? createBaseStats(), getOriginModifiers(background.id, hometown?.id));
  const defaults = createDefaultAppearance();

  const campaignOverrides = mode === 'sandbox'
    ? {}
    : { difficulty };

  let character = {
    schemaVersion: SCHEMA_VERSION,
    name: name.trim(),
    mode,
    backgroundId: background.id,
    hometownId: hometown?.id ?? null,
    stats,
    appearance: {
      height: appearance?.height ?? defaults.height,
      skinToneId: appearance?.skinToneId ?? defaults.skinToneId,
      hairColorId: appearance?.hairColorId ?? defaults.hairColorId,
      gender: appearance?.gender ?? defaults.gender,
      civilianOutfitId: appearance?.civilianOutfitId ?? background.defaultOutfitId ?? defaults.civilianOutfitId
    },
    bootDay: 0,
    campaign: createInitialCampaign(campaignOverrides),
    createdAt: new Date().toISOString(),
    slotIndex
  };

  if (mode !== 'sandbox') {
    character = applyPerksToCharacter(character, { perkStat });
  }

  return character;
}

export function createDraftCharacter(backgroundId, appearanceOverrides = {}, coreStats = null, hometownId = hometowns[0].id) {
  const background = getBackgroundById(backgroundId);
  const defaults = createDefaultAppearance();
  const baseCore = coreStats ?? createBaseStats();

  return {
    schemaVersion: SCHEMA_VERSION,
    name: '',
    backgroundId: background.id,
    hometownId,
    coreStats: { ...baseCore },
    stats: getFinalStats(baseCore, getOriginModifiers(background.id, hometownId)),
    appearance: {
      ...defaults,
      civilianOutfitId: background.defaultOutfitId ?? defaults.civilianOutfitId,
      ...appearanceOverrides
    },
    bootDay: 0,
    createdAt: null,
    slotIndex: null
  };
}

export function validateCharacterName(name) {
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Name must be at least 2 characters';
  if (trimmed.length > 24) return 'Name must be 24 characters or less';
  return null;
}

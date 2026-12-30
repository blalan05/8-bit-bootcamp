/**
 * Keepsakes: pocket items found on the map or earned by play.
 * Stored on the campaign save so each run keeps its own kit.
 */

import { formatStatLabel, clampStat, STAT_KEYS } from '../character/stats.js';
import { getCampaignForCharacter } from '../campaigns/campaignRegistry.js';
import { MOH_CAMPAIGNS } from '../campaigns/moh/mohCampaigns.js';
import { ensureCampaign, setHydration } from './campaignState.js';
import { withAilmentEffects } from './ailments.js';
import { getTileKeyAtPosition } from '../maps/mapParser.js';

/**
 * @typedef {object} KeepsakeEffects
 * @property {Record<string, number>} [stats]
 * @property {number} [walk] walk speed multiplier off special terrain
 * @property {number} [drain] climate resource drain multiplier
 * @property {number} [iceWalk] extra walk multiplier on frozen ground
 * @property {number} [skateCatch] added chance of getting caught skating
 * @property {number} [foodBonus] extra hydration when eating a ration
 */

/**
 * @typedef {object} KeepsakeDef
 * @property {string} id
 * @property {string} name
 * @property {string} blurb
 * @property {number} [food]
 * @property {KeepsakeEffects} effects
 */

/** @type {Record<string, KeepsakeDef>} */
export const KEEPSAKES = {
  iceSkates: {
    id: 'iceSkates',
    name: 'Ice Skates',
    blurb: 'A pair left on the ice. Skating Marines have their own gear, and on frozen ground they move faster.',
    effects: { iceWalk: 1.4, walk: 0.92, skateCatch: 0.15 }
  },
  kbar: {
    id: 'kbar',
    name: 'K-bar',
    blurb: 'The Marine fighting knife, issued from World War II on. Every Marine knows the weight of one on the belt.',
    effects: { stats: { strength: 1 }, walk: 0.96 }
  },
  m249: {
    id: 'm249',
    name: 'M249 SAW',
    blurb: 'The squad automatic weapon. In a modern fireteam this is the automatic rifleman\'s piece.',
    effects: { stats: { strength: 1 }, walk: 0.9 }
  },
  m240: {
    id: 'm240',
    name: 'M240',
    blurb: 'The medium machine gun. Heavy, loud, and the reason a position holds.',
    effects: { stats: { strength: 1, endurance: -1 }, walk: 0.86 }
  },
  m60: {
    id: 'm60',
    name: 'M60',
    blurb: 'The Pig. Vietnam\'s general-purpose machine gun, carried until the M240 took the job.',
    effects: { stats: { strength: 1 }, walk: 0.88 }
  },
  p38: {
    id: 'p38',
    name: 'P-38',
    blurb: 'The John Wayne. A folding can opener that lived on dog-tag chains and opened every C-ration in the Pacific and Korea.',
    effects: { stats: { intelligence: 1, dexterity: -1 }, foodBonus: 4 }
  },
  cheesePacket: {
    id: 'cheesePacket',
    name: 'Cheese Packet',
    blurb: 'Jalapeño if you are lucky. The one MRE item worth trading for.',
    food: 8,
    effects: { stats: { endurance: 1, dexterity: -1 } }
  },
  peanutButter: {
    id: 'peanutButter',
    name: 'Peanut Butter',
    blurb: 'MRE peanut butter. Eat it with the crackers, or straight from the packet.',
    food: 8,
    effects: { stats: { strength: 1, intelligence: -1 } }
  },
  samuraiSword: {
    id: 'samuraiSword',
    name: 'Captured Sword',
    blurb: 'A Japanese officer\'s sword, kept as a Pacific souvenir. Marines brought these home from Guadalcanal and Iwo Jima.',
    effects: { stats: { leadership: 1 }, walk: 0.94 }
  },
  yellowFootprints: {
    id: 'yellowFootprints',
    name: 'Yellow Footprints Rubbing',
    blurb: 'A pencil rubbing of the painted heels. Every recruit stands there before anyone teaches the position of attention.',
    effects: { stats: { intelligence: 1 }, walk: 0.97 }
  },
  tootsieRoll: {
    id: 'tootsieRoll',
    name: 'Tootsie Roll',
    blurb: 'At Chosin, a supply drop of mortar rounds came labeled Tootsie Rolls. The candy bars were real. Some Marines still keep one.',
    food: 4,
    effects: { stats: { leadership: 1, endurance: -1 } }
  },
  woobie: {
    id: 'woobie',
    name: 'Woobie',
    blurb: 'A poncho liner. Light, warm, and the one piece of gear Marines steal from each other.',
    effects: { drain: 0.82, walk: 0.94 }
  },
  warDogTag: {
    id: 'warDogTag',
    name: 'War Dog Tag',
    blurb: 'A handler\'s tag from a Marine war dog. On Guadalcanal the dogs found Japanese positions before the point man did.',
    effects: { stats: { intelligence: 1 }, drain: 1.12 }
  },
  ega: {
    id: 'ega',
    name: 'Eagle, Globe, and Anchor',
    blurb: 'The emblem. Recruits earn it at the end of the Crucible and wear it for the rest of their lives.',
    effects: { stats: { leadership: 1 }, walk: 0.97 }
  },
  devilDog: {
    id: 'devilDog',
    name: 'Devil Dog Clipping',
    blurb: 'A newspaper scrap from Belleau Wood. Legend says German troops called the Marines Teufel Hunden.',
    effects: { stats: { leadership: 1, endurance: -1 } }
  },
  campaignCover: {
    id: 'campaignCover',
    name: 'Campaign Cover',
    blurb: 'A faded campaign hat from the Banana Wars. Nicaragua Marines lived in the bush under one of these.',
    effects: { drain: 0.9, stats: { dexterity: -1 } }
  },
  derneCoin: {
    id: 'derneCoin',
    name: 'Derne Coin',
    blurb: 'A worn coin from the harbor at Derne, where the flag first flew over a captured Old World fortress.',
    effects: { stats: { leadership: 1, dexterity: -1 } }
  },
  // One keepsake per Medal of Honor expedition, defined in its data file.
  ...Object.fromEntries(MOH_CAMPAIGNS.map(({ keepsake: { id, name, blurb, effects } }) => [id, { id, name, blurb, effects }]))
};

/**
 * Map finds. `dx`/`dz` offset from the named location so the item sits off the activity prompt.
 * `campaignId` limits a find to one campaign on a shared map.
 * @type {{ id: string, mapName: string, locationName: string, dx: number, dz: number, campaignId?: string }[]}
 */
export const MAP_FINDS = [
  { id: 'cheesePacket', mapName: 'mcrdsd', locationName: 'Chow Hall', dx: 4, dz: 3 },
  { id: 'peanutButter', mapName: 'mcrdsd', locationName: 'MCX', dx: -4, dz: 3 },
  { id: 'yellowFootprints', mapName: 'mcrdsd', locationName: 'Receiving Barracks', dx: 4, dz: 3 },

  { id: 'p38', mapName: 'guadalcanal', locationName: 'Supply Dump', dx: 4, dz: 3 },
  { id: 'kbar', mapName: 'guadalcanal', locationName: 'Jungle Patrol', dx: -4, dz: 3 },
  { id: 'warDogTag', mapName: 'guadalcanal', locationName: 'Henderson Field', dx: 4, dz: -3 },
  { id: 'peanutButter', mapName: 'guadalcanal', locationName: 'Field Hospital', dx: 4, dz: 3 },

  { id: 'samuraiSword', mapName: 'iwojima', locationName: 'Cave Network', dx: 4, dz: 3 },
  { id: 'p38', mapName: 'iwojima', locationName: 'Supply Line', dx: -4, dz: 3 },

  { id: 'p38', mapName: 'inchon', locationName: 'Supply Dock', dx: 4, dz: 3 },
  { id: 'tootsieRoll', mapName: 'inchon', locationName: 'Supply Dock', dx: -4, dz: 3 },
  { id: 'peanutButter', mapName: 'inchon', locationName: 'Aid Station', dx: 4, dz: 3 },
  { id: 'kbar', mapName: 'inchon', locationName: 'Barricade Row', dx: -4, dz: 3 },

  { id: 'iceSkates', mapName: 'chosin', locationName: 'Frozen Reservoir', dx: 3, dz: 3 },

  { id: 'm60', mapName: 'khesanh', locationName: 'Ammo Dump', dx: 4, dz: 3 },
  { id: 'woobie', mapName: 'khesanh', locationName: 'Listening Post', dx: -4, dz: 3 },
  { id: 'peanutButter', mapName: 'khesanh', locationName: 'Combat Base', dx: 4, dz: 3 },
  { id: 'kbar', mapName: 'hue', locationName: 'Citadel Wall', dx: -4, dz: 3 },

  { id: 'm249', mapName: 'baghdad', locationName: 'Supply Point', dx: 4, dz: 3 },
  { id: 'cheesePacket', mapName: 'baghdad', locationName: 'Supply Point', dx: -4, dz: 3 },
  { id: 'peanutButter', mapName: 'baghdad', locationName: 'Aid Station', dx: 4, dz: 3 },
  { id: 'kbar', mapName: 'baghdad', locationName: 'Checkpoint', dx: 4, dz: 3 },
  { id: 'm240', mapName: 'fallujah', locationName: 'Industrial District', dx: 4, dz: 3 },

  { id: 'cheesePacket', mapName: 'mogadishu', locationName: 'Feeding Station', dx: 4, dz: 3 },
  { id: 'peanutButter', mapName: 'mogadishu', locationName: 'The Port', dx: -4, dz: 3 },
  { id: 'm249', mapName: 'mogadishu', locationName: 'Command Post', dx: 4, dz: 3 },
  { id: 'm240', mapName: 'mogadishu', locationName: 'Airfield Perimeter', dx: -4, dz: 3 },
  { id: 'kbar', mapName: 'mogadishu', locationName: 'The Market', dx: 4, dz: 3 },

  { id: 'derneCoin', mapName: 'desertmarch', locationName: 'The Wells', dx: 4, dz: 3 },
  { id: 'derneCoin', mapName: 'derne', locationName: 'Derne Harbor', dx: 4, dz: 3 },
  { id: 'devilDog', mapName: 'belleauwood', locationName: 'The Wood', dx: 4, dz: 3 },
  { id: 'campaignCover', mapName: 'nicaragua', locationName: 'Managua Barracks', dx: 4, dz: 3 },

  ...MOH_CAMPAIGNS.map(c => ({
    id: c.keepsake.id,
    mapName: c.mapName,
    campaignId: c.id,
    locationName: c.keepsake.locationName,
    dx: c.keepsake.dx ?? 4,
    dz: c.keepsake.dz ?? 3
  }))
];

export function getKeepsake(id) {
  return KEEPSAKES[id] ?? null;
}

export function hasKeepsake(character, id) {
  return !!character?.campaign?.keepsakes?.[id];
}

export function getFoundKeepsakes(character) {
  const found = character?.campaign?.keepsakes ?? {};
  return Object.keys(found)
    .map(id => {
      const def = KEEPSAKES[id];
      if (!def) return null;
      return {
        ...def,
        blurb: keepsakeBlurb(character, def),
        effectsText: describeKeepsakeEffects(def, { ongoing: true }),
        source: found[id]?.source ?? 'found',
        mapName: found[id]?.mapName ?? null
      };
    })
    .filter(Boolean);
}

/** Combined kit modifiers from every keepsake on this save. */
export function getKeepsakeEffects(character) {
  const stats = {};
  let walk = 1;
  let drain = 1;
  let iceWalk = 1;
  let skateCatch = 0;
  let foodBonus = 0;
  for (const id of Object.keys(character?.campaign?.keepsakes ?? {})) {
    const effects = KEEPSAKES[id]?.effects;
    if (!effects) continue;
    for (const [key, delta] of Object.entries(effects.stats ?? {})) {
      stats[key] = (stats[key] ?? 0) + delta;
    }
    if (effects.walk) walk *= effects.walk;
    if (effects.drain) drain *= effects.drain;
    if (effects.iceWalk) iceWalk *= effects.iceWalk;
    if (effects.skateCatch) skateCatch += effects.skateCatch;
    if (effects.foodBonus) foodBonus += effects.foodBonus;
  }
  return {
    stats,
    walk: Math.max(0.65, walk),
    drain,
    iceWalk,
    skateCatch,
    foodBonus
  };
}

/** Character copy with kit stat changes applied. Never save this. */
export function withKeepsakeEffects(character) {
  const effects = getKeepsakeEffects(character);
  if (!Object.keys(effects.stats).length) return character;
  const stats = { ...character.stats };
  for (const [key, delta] of Object.entries(effects.stats)) {
    stats[key] = clampStat((stats[key] ?? 10) + delta);
  }
  return { ...character, stats };
}

/** Ailment penalties, then kit tradeoffs, for activity runs and the HUD. */
export function withPlayEffects(character) {
  return withKeepsakeEffects(withAilmentEffects(character));
}

export function getKeepsakeDrainMultiplier(character) {
  return getKeepsakeEffects(character).drain;
}

export function getKeepsakeSkateCatchBonus(character) {
  return getKeepsakeEffects(character).skateCatch;
}

/** "STR +1 · Walk -4%" */
export function describeKeepsakeEffects(def, { ongoing = false } = {}) {
  const parts = [];
  if (def.food && !ongoing) parts.push(`+${def.food} hydration`);
  for (const key of STAT_KEYS) {
    const delta = def.effects?.stats?.[key];
    if (delta) parts.push(`${formatStatLabel(key)} ${delta > 0 ? '+' : ''}${delta}`);
  }
  if (def.effects?.iceWalk) parts.push(`Ice walk +${Math.round((def.effects.iceWalk - 1) * 100)}%`);
  if (def.effects?.walk && def.effects.walk !== 1) {
    const pct = Math.round((def.effects.walk - 1) * 100);
    parts.push(`Walk ${pct > 0 ? '+' : ''}${pct}%`);
  }
  if (def.effects?.drain && def.effects.drain !== 1) {
    parts.push(def.effects.drain < 1 ? 'Drains slower' : 'Drains faster');
  }
  if (def.effects?.skateCatch) parts.push('Skating is easier to spot');
  if (def.effects?.foodBonus) parts.push(`Rations +${def.effects.foodBonus} hydration`);
  return parts.join(' · ');
}

export function describeKitEffects(character) {
  return getFoundKeepsakes(character)
    .filter(item => item.effectsText)
    .map(item => `${item.name}: ${item.effectsText}`)
    .join(' · ');
}

export function keepsakeBlurb(character, item) {
  const campaignId = getCampaignForCharacter(character).id;
  if (item.id === 'peanutButter' && !['bootcamp', 'somalia', 'iraq'].includes(campaignId)) {
    return 'C-ration peanut butter. Open the can with a P-38.';
  }
  return item.blurb;
}

/**
 * @param {object} character
 * @param {string} id
 * @param {string} source
 * @param {string} [mapName]
 */
export function grantKeepsake(character, id, source, mapName = null) {
  const withCampaign = ensureCampaign(character);
  if (!KEEPSAKES[id] || withCampaign.campaign.keepsakes?.[id]) return withCampaign;
  let next = {
    ...withCampaign,
    campaign: {
      ...withCampaign.campaign,
      keepsakes: {
        ...withCampaign.campaign.keepsakes,
        [id]: { source, mapName, at: Date.now() }
      }
    }
  };
  const food = KEEPSAKES[id].food;
  if (food) {
    const bonus = getKeepsakeEffects(next).foodBonus;
    next = setHydration(next, Math.min(100, (next.campaign.hydration ?? 100) + food + bonus));
  }
  return next;
}

/** Finds still sitting on this map for this save. */
export function getOpenFinds(character, mapName) {
  const campaignId = getCampaignForCharacter(character).id;
  return MAP_FINDS.filter(find => find.mapName === mapName
    && (!find.campaignId || find.campaignId === campaignId)
    && !hasKeepsake(character, find.id));
}

/** Kit walk modifiers, including ice skates on frozen reservoir tiles. */
export function keepsakeWalkMultiplier(character, parsedMap, x, z) {
  const effects = getKeepsakeEffects(character);
  let multiplier = effects.walk;
  if (effects.iceWalk !== 1 && parsedMap) {
    const objects = parsedMap.tiles[getTileKeyAtPosition(parsedMap, x, z)] ?? [];
    const onIce = objects.some(obj => obj.spriteId === 'ground/ice' || obj.name === 'Frozen Reservoir');
    if (onIce) multiplier *= effects.iceWalk;
  }
  return multiplier;
}

/**
 * Keepsakes: pocket items found on the map or earned by play.
 * Stored on the campaign save so each run keeps its own kit.
 */

import { getCampaignForCharacter } from '../campaigns/campaignRegistry.js';
import { ensureCampaign, setHydration } from './campaignState.js';
import { getTileKeyAtPosition } from '../maps/mapParser.js';

/** @typedef {{ id: string, name: string, blurb: string, food?: number }} KeepsakeDef */

/** @type {Record<string, KeepsakeDef>} */
export const KEEPSAKES = {
  iceSkates: {
    id: 'iceSkates',
    name: 'Ice Skates',
    blurb: 'A pair left on the ice. Skating Marines have their own gear, and on frozen ground they move faster.'
  },
  kbar: {
    id: 'kbar',
    name: 'K-bar',
    blurb: 'The Marine fighting knife, issued from World War II on. Every Marine knows the weight of one on the belt.'
  },
  m249: {
    id: 'm249',
    name: 'M249 SAW',
    blurb: 'The squad automatic weapon. In a modern fireteam this is the automatic rifleman\'s piece.'
  },
  m240: {
    id: 'm240',
    name: 'M240',
    blurb: 'The medium machine gun. Heavy, loud, and the reason a position holds.'
  },
  m60: {
    id: 'm60',
    name: 'M60',
    blurb: 'The Pig. Vietnam\'s general-purpose machine gun, carried until the M240 took the job.'
  },
  p38: {
    id: 'p38',
    name: 'P-38',
    blurb: 'The John Wayne. A folding can opener that lived on dog-tag chains and opened every C-ration in the Pacific and Korea.'
  },
  cheesePacket: {
    id: 'cheesePacket',
    name: 'Cheese Packet',
    blurb: 'Jalapeño if you are lucky. The one MRE item worth trading for.',
    food: 8
  },
  peanutButter: {
    id: 'peanutButter',
    name: 'Peanut Butter',
    blurb: 'MRE peanut butter. Eat it with the crackers, or straight from the packet.',
    food: 8
  },
  samuraiSword: {
    id: 'samuraiSword',
    name: 'Captured Sword',
    blurb: 'A Japanese officer\'s sword, kept as a Pacific souvenir. Marines brought these home from Guadalcanal and Iwo Jima.'
  },
  yellowFootprints: {
    id: 'yellowFootprints',
    name: 'Yellow Footprints Rubbing',
    blurb: 'A pencil rubbing of the painted heels. Every recruit stands there before anyone teaches the position of attention.'
  },
  tootsieRoll: {
    id: 'tootsieRoll',
    name: 'Tootsie Roll',
    blurb: 'At Chosin, a supply drop of mortar rounds came labeled Tootsie Rolls. The candy bars were real. Some Marines still keep one.',
    food: 4
  },
  woobie: {
    id: 'woobie',
    name: 'Woobie',
    blurb: 'A poncho liner. Light, warm, and the one piece of gear Marines steal from each other.'
  },
  warDogTag: {
    id: 'warDogTag',
    name: 'War Dog Tag',
    blurb: 'A handler\'s tag from a Marine war dog. On Guadalcanal the dogs found Japanese positions before the point man did.'
  },
  ega: {
    id: 'ega',
    name: 'Eagle, Globe, and Anchor',
    blurb: 'The emblem. Recruits earn it at the end of the Crucible and wear it for the rest of their lives.'
  },
  devilDog: {
    id: 'devilDog',
    name: 'Devil Dog Clipping',
    blurb: 'A newspaper scrap from Belleau Wood. Legend says German troops called the Marines Teufel Hunden.'
  },
  campaignCover: {
    id: 'campaignCover',
    name: 'Campaign Cover',
    blurb: 'A faded campaign hat from the Banana Wars. Nicaragua Marines lived in the bush under one of these.'
  },
  derneCoin: {
    id: 'derneCoin',
    name: 'Derne Coin',
    blurb: 'A worn coin from the harbor at Derne, where the flag first flew over a captured Old World fortress.'
  }
};

/**
 * Map finds. `dx`/`dz` offset from the named location so the item sits off the activity prompt.
 * @type {{ id: string, mapName: string, locationName: string, dx: number, dz: number }[]}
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
  { id: 'campaignCover', mapName: 'nicaragua', locationName: 'Managua Barracks', dx: 4, dz: 3 }
];

const ICE_WALK = 1.4;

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
      return { ...def, blurb: keepsakeBlurb(character, def), source: found[id]?.source ?? 'found', mapName: found[id]?.mapName ?? null };
    })
    .filter(Boolean);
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
    next = setHydration(next, Math.min(100, (next.campaign.hydration ?? 100) + food));
  }
  return next;
}

/** Finds still sitting on this map for this save. */
export function getOpenFinds(character, mapName) {
  return MAP_FINDS.filter(find => find.mapName === mapName && !hasKeepsake(character, find.id));
}

/** Ice skates speed the walk on frozen reservoir tiles. */
export function keepsakeWalkMultiplier(character, parsedMap, x, z) {
  if (!hasKeepsake(character, 'iceSkates') || !parsedMap) return 1;
  const objects = parsedMap.tiles[getTileKeyAtPosition(parsedMap, x, z)] ?? [];
  const onIce = objects.some(obj => obj.spriteId === 'ground/ice' || obj.name === 'Frozen Reservoir');
  return onIce ? ICE_WALK : 1;
}

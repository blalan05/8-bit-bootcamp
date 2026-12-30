/**
 * Oregon Trail-style sick call. Each morning a recruit or Marine may come down with something:
 * pink eye, the flu, a sprained ankle. Ailments sap stats for a few days. Sick call shortens them
 * at a small readiness cost; sucking it up is free but some ailments can turn serious. A very
 * small daily chance of a run-ending case (medical drop / medevac) is always present.
 */
import { formatStatLabel, clampStat, STAT_KEYS } from '../character/stats.js';
import { ensureCampaign, getDayId, isSandbox, isGraduated, isIronman, adjustReadiness } from './campaignState.js';
import { getCampaignForCharacter, isFieldCampaign } from '../campaigns/campaignRegistry.js';
import { statT } from './activities/lib/minigameKit.js';
import { escapeHtml } from '../ui/html.js';

/** Daily chance a healthy character catches something, before the endurance modifier. */
const CATCH_CHANCE = 0.1;
/**
 * Daily chance of a run-ending case out of nowhere at average stats (~0.6% over a 42-day boot
 * camp). Scaled by `hardinessMultiplier`: about 1% for the frailest recruit, 0.25% for the hardiest.
 */
const SEVERE_CHANCE = 0.00015;
/** Daily chance an untreated ailment with `escalatesTo` turns serious, also scaled by hardiness. */
const ESCALATE_CHANCE = 0.004;
const SICK_CALL_READINESS = -2;
const MEDICAL_HOLD_READINESS = -10;

/** `?sick=always` / `?sick=severe` in dev, for testing. */
const SICK_DEBUG = import.meta.env?.DEV ? new URLSearchParams(window.location.search).get('sick') : null;

const FIELD = ['tripoli', 'belleau', 'nicaragua', 'wwii', 'korea', 'vietnam', 'somalia', 'iraq',
  'mackie', 'quick', 'daly', 'cukela', 'basilone', 'lucas', 'lopez', 'howard', 'dunham', 'meyer'];
const ALL = ['bootcamp', ...FIELD];
const MALARIAL = ['wwii', 'vietnam', 'nicaragua', 'somalia', 'quick', 'basilone', 'howard'];

/**
 * @typedef {object} Ailment
 * @property {string} name
 * @property {string[]} where campaign ids
 * @property {number} weight
 * @property {[number, number]} days activity days affected, untreated
 * @property {Record<string, number>} stats
 * @property {number} [walk] walk speed multiplier
 * @property {number} [drain] climate resource drain multiplier
 * @property {string} [escalatesTo] severe ailment id
 * @property {boolean} [mustTreat] no "suck it up" option
 * @property {string} onset
 */

/** @type {Record<string, Ailment>} */
export const AILMENTS = {
  pinkEye: {
    name: 'Pink Eye', where: ['bootcamp'], weight: 4, days: [2, 3],
    stats: { dexterity: -1, intelligence: -1 },
    onset: 'Your eyes are crusted shut at reveille. Half the squad bay has it.'
  },
  recruitCrud: {
    name: 'Recruit Crud', where: ['bootcamp'], weight: 5, days: [3, 4],
    stats: { endurance: -1 }, escalatesTo: 'pneumonia',
    onset: 'A hacking cough has been moving bunk to bunk for a week. Now it\'s yours.'
  },
  flu: {
    name: 'Flu', where: ['bootcamp', 'belleau', 'korea', 'iraq', 'cukela', 'lopez', 'dunham'], weight: 3, days: [3, 4],
    stats: { endurance: -2, strength: -1 }, drain: 1.3, escalatesTo: 'pneumonia',
    onset: 'Fever, chills, and every muscle aches. You still have to be standing tall at formation.'
  },
  sprainedAnkle: {
    name: 'Sprained Ankle', where: ALL, weight: 3, days: [3, 4],
    stats: { dexterity: -2 }, walk: 0.75,
    onset: 'You came down wrong and rolled it. It\'s already swelling over your boot.'
  },
  blisters: {
    name: 'Blisters', where: ALL, weight: 4, days: [2, 2],
    stats: { endurance: -1 }, walk: 0.9,
    onset: 'Your boots ate your heels. Every step is a reminder.'
  },
  shinSplints: {
    name: 'Shin Splints', where: ['bootcamp'], weight: 3, days: [3, 5],
    stats: { endurance: -2 }, walk: 0.9,
    onset: 'Too many miles on the pavement. Your shins throb from the first step of the morning run.'
  },
  stomachBug: {
    name: 'Stomach Bug', where: ['bootcamp', 'korea', 'iraq', 'lopez', 'dunham', 'meyer'], weight: 3, days: [2, 2],
    stats: { strength: -1, endurance: -1 }, drain: 1.5,
    onset: 'Something at chow disagreed with you. Violently.'
  },
  brokenWrist: {
    name: 'Broken Wrist', where: ['bootcamp'], weight: 1, days: [5, 7],
    stats: { strength: -3 }, mustTreat: true,
    onset: 'You came off an obstacle and caught yourself wrong. The X-ray leaves no room for argument.'
  },
  brokenHand: {
    name: 'Broken Hand', where: FIELD, weight: 1, days: [5, 7],
    stats: { strength: -2, dexterity: -1 }, mustTreat: true,
    onset: 'Your hand got caught between a crate and a truck bed. Two fingers point the wrong way.'
  },
  dysentery: {
    name: 'Dysentery', where: ['tripoli', 'belleau', 'nicaragua', 'wwii', 'vietnam', 'somalia', 'iraq', 'mackie', 'quick', 'daly', 'cukela', 'basilone', 'lucas', 'howard', 'dunham', 'meyer'], weight: 4, days: [3, 4],
    stats: { strength: -1, endurance: -2 }, drain: 1.6, escalatesTo: 'typhoid',
    onset: 'You have dysentery. The water looked clean enough.'
  },
  malaria: {
    name: 'Malaria', where: MALARIAL, weight: 3, days: [3, 5],
    stats: { endurance: -2, intelligence: -1 }, escalatesTo: 'cerebralMalaria',
    onset: 'The mosquitoes finally got you. Shaking chills, then fever, then chills again.'
  },
  jungleRot: {
    name: 'Jungle Rot', where: ['wwii', 'vietnam', 'nicaragua', 'basilone', 'howard'], weight: 3, days: [3, 4],
    stats: { dexterity: -1 }, walk: 0.85,
    onset: 'Your feet haven\'t been dry in a week. The skin is starting to come off with your socks.'
  },
  trenchFoot: {
    name: 'Trench Foot', where: ['belleau', 'korea', 'cukela'], weight: 3, days: [3, 4],
    stats: { dexterity: -1, endurance: -1 }, walk: 0.8,
    onset: 'Cold, wet boots for days on end. Your feet are numb, swollen, and turning colors.'
  },
  frostnip: {
    name: 'Frostnip', where: ['korea'], weight: 4, days: [2, 4],
    stats: { dexterity: -2 },
    onset: 'Your fingers went white on watch last night. They\'re working again. Mostly.'
  },
  spanishFlu: {
    name: 'Spanish Flu', where: ['belleau', 'cukela'], weight: 2, days: [3, 4],
    stats: { endurance: -2, strength: -2 }, escalatesTo: 'pneumonia',
    onset: 'The new influenza is tearing through the brigade. It has found you.'
  },
  trenchFever: {
    name: 'Trench Fever', where: ['belleau', 'cukela'], weight: 2, days: [3, 5],
    stats: { strength: -1, endurance: -1 },
    onset: 'Lice in every seam of your uniform, and now a fever that comes and goes.'
  },
  scurvy: {
    name: 'Scurvy', where: ['tripoli', 'mackie'], weight: 2, days: [4, 5],
    stats: { strength: -1, endurance: -1 },
    onset: 'Weeks of hardtack and salt pork. Your gums are bleeding and old cuts won\'t close.'
  },
  sandflyFever: {
    name: 'Sandfly Fever', where: ['tripoli', 'iraq', 'dunham', 'meyer'], weight: 2, days: [2, 3],
    stats: { endurance: -1, intelligence: -1 },
    onset: 'Tiny bites around your ankles, then a pounding headache and fever.'
  },
  snakebite: {
    name: 'Snakebite', where: [], weight: 0, days: [4, 5],
    stats: { endurance: -2, dexterity: -1 }, walk: 0.8,
    onset: 'Two puncture marks above your boot, and the leg is swelling fast.'
  },
  heatRash: {
    name: 'Heat Rash', where: ['tripoli', 'somalia', 'iraq', 'mackie', 'quick', 'daly', 'dunham', 'meyer'], weight: 3, days: [2, 3],
    stats: { dexterity: -1 },
    onset: 'Prickly heat everywhere your gear touches. Which is everywhere.'
  }
};

/** Run-ending cases. Ironman: medical drop (a recycle token can save the run). Story: medical hold. */
export const SEVERE_AILMENTS = {
  stressFracture: {
    name: 'Stress Fracture', where: ['bootcamp'], weight: 3,
    onset: 'The ache in your hip was not shin splints. The X-ray shows a femoral stress fracture.'
  },
  rhabdo: {
    name: 'Rhabdomyolysis', where: ['bootcamp'], weight: 1,
    onset: 'You pushed past what your muscles could take. The corpsman sees the color of your urine and calls an ambulance.'
  },
  pneumonia: {
    name: 'Pneumonia', where: ALL, weight: 2,
    onset: 'The cough went deep into your lungs. You can\'t catch your breath standing still.'
  },
  typhoid: {
    name: 'Typhoid Fever', where: ['tripoli', 'belleau', 'nicaragua', 'mackie', 'quick', 'daly', 'cukela'], weight: 1,
    onset: 'A fever that won\'t break and a rash across your chest. The surgeon wants you off the line.'
  },
  cholera: {
    name: 'Cholera', where: ['tripoli', 'daly'], weight: 1,
    onset: 'Bad water at the last well. You can\'t keep anything in.'
  },
  cerebralMalaria: {
    name: 'Cerebral Malaria', where: MALARIAL, weight: 1,
    onset: 'The fever climbs until you stop making sense. Your squad carries you to the aid station.'
  },
  severeFrostbite: {
    name: 'Severe Frostbite', where: ['korea'], weight: 2,
    onset: 'Your toes are black. The surgeon at the aid station is talking about amputation.'
  },
  compoundFracture: {
    name: 'Compound Fracture', where: FIELD, weight: 1,
    onset: 'A bad fall onto rocks. Bone through the skin. You are not walking this one off.'
  }
};

function pickWeighted(pool) {
  const total = pool.reduce((sum, [, def]) => sum + def.weight, 0);
  let roll = Math.random() * total;
  for (const [id, def] of pool) {
    roll -= def.weight;
    if (roll <= 0) return id;
  }
  return pool[pool.length - 1]?.[0] ?? null;
}

function poolFor(table, character) {
  const campaignId = getCampaignForCharacter(character).id;
  return Object.entries(table).filter(([, def]) => def.where.includes(campaignId));
}

/** @returns {{ id: string, def: Ailment, daysLeft: number, treated: boolean } | null} */
export function getAilment(character) {
  const state = character?.campaign?.ailment;
  const def = state && AILMENTS[state.id];
  if (!def || isSandbox(character) || isGraduated(character)) return null;
  return { ...state, def };
}

/** Character copy with ailment stat penalties applied, for activity runs. Never save this. */
export function withAilmentEffects(character) {
  const ailment = getAilment(character);
  if (!ailment) return character;
  const stats = { ...character.stats };
  for (const [key, delta] of Object.entries(ailment.def.stats)) {
    stats[key] = clampStat((stats[key] ?? 10) + delta);
  }
  return { ...character, stats };
}

export function getAilmentWalkMultiplier(character) {
  return getAilment(character)?.def.walk ?? 1;
}

export function getAilmentDrainMultiplier(character) {
  return getAilment(character)?.def.drain ?? 1;
}

/** "DEX -2 · Walk -25%" */
export function describeEffects(def) {
  const parts = STAT_KEYS
    .filter(key => def.stats?.[key])
    .map(key => `${formatStatLabel(key)} ${def.stats[key]}`);
  if (def.walk) parts.push(`Walk -${Math.round((1 - def.walk) * 100)}%`);
  if (def.drain) parts.push('Drains faster');
  return parts.join(' · ');
}

function setAilment(character, ailment) {
  return { ...character, campaign: { ...character.campaign, ailment } };
}

/** 1.6x at minimum END and STR, 0.4x at maximum: tough bodies rarely break. */
function hardinessMultiplier(character) {
  const t = (statT(character.stats?.endurance ?? 10) + statT(character.stats?.strength ?? 10)) / 2;
  return 1.6 - 1.2 * t;
}

/** Give an ailment from an event (e.g. a snakebite), already treated. Replaces any current one. */
export function inflictAilment(character, id) {
  const def = AILMENTS[id];
  return setAilment(ensureCampaign(character), { id, daysLeft: rollDays(def.days), treated: true });
}

function catchChance(character) {
  const t = statT(character.stats?.endurance ?? 10);
  return CATCH_CHANCE * (1.3 - 0.6 * t);
}

function rollDays([min, max]) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function overlayPanel(html, buttons) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel schedule-panel sickcall-panel">
        ${html}
        <div class="schedule-actions">
          ${buttons.map((b, i) => `<button type="button" class="btn ${b.cls ?? 'btn-primary'}" data-i="${i}">${b.label}</button>`).join('')}
        </div>
      </div>`;
    overlay.querySelectorAll('[data-i]').forEach(btn => {
      btn.addEventListener('click', () => {
        overlay.remove();
        resolve(buttons[Number(btn.dataset.i)].value);
      }, { once: true });
    });
    document.body.appendChild(overlay);
    overlay.querySelector('[data-i]:last-child')?.focus();
  });
}

function copyFor(character) {
  return isFieldCampaign(character)
    ? { clinic: 'See the Corpsman', clinicCopy: 'The corpsman can patch you up, but you\'ll miss time with your unit.', toughOut: 'Drive On' }
    : { clinic: 'Go to Sick Call', clinicCopy: 'Sick call means missed training, and the D.I.s notice who goes.', toughOut: 'Suck It Up' };
}

async function offerTreatment(character, id) {
  const def = AILMENTS[id];
  const days = rollDays(def.days);
  const copy = copyFor(character);
  const sickDays = Math.max(1, Math.ceil(days / 2));
  const risk = def.escalatesTo ? ' Left untreated, it could turn serious.' : '';
  const treated = await overlayPanel(`
    <h2 class="menu-title">${def.name}</h2>
    <p class="menu-subtitle">${escapeHtml(character.name)} is not feeling well</p>
    <p class="recruiter-copy">${def.onset}</p>
    <p class="schedule-assignment sickcall-effects">${describeEffects(def)}</p>
    <p class="recruiter-copy recruiter-copy--small">${copy.clinicCopy} Treated: ${sickDays} day${sickDays === 1 ? '' : 's'}, readiness ${SICK_CALL_READINESS}.
      ${def.mustTreat ? 'This one is not optional.' : `Untreated: ${days} days.${risk}`}</p>
  `, [
    ...(def.mustTreat ? [] : [{ label: copy.toughOut, cls: 'btn-secondary', value: false }]),
    { label: copy.clinic, value: true }
  ]);

  let updated = setAilment(character, { id, daysLeft: treated ? sickDays : days, treated });
  if (treated) updated = adjustReadiness(updated, SICK_CALL_READINESS);
  return updated;
}

function showRecovered(character, def) {
  return overlayPanel(`
    <h2 class="menu-title">Back to Full Duty</h2>
    <p class="menu-subtitle">${def.name} cleared up</p>
    <p class="recruiter-copy">You wake up feeling like yourself again.</p>
  `, [{ label: 'Outstanding', value: null }]);
}

/**
 * Explain a run-ending case. Story mode: medical hold costs readiness and the run continues.
 * Ironman: the ailment clears (a recycle token may follow); the caller decides if the run ends.
 * @returns {Promise<object>} updated character
 */
export async function showSevereAilment(character, severeId) {
  const def = SEVERE_AILMENTS[severeId];
  const field = isFieldCampaign(character);
  const ironman = isIronman(character);
  const outcome = ironman
    ? (field
      ? 'You are medevaced off the line. Your war is over.'
      : 'You are dropped to Medical Rehabilitation Platoon. Your platoon will graduate without you.')
    : `Story mode: you spend time on medical hold and rejoin ${field ? 'your unit' : 'training'}. Readiness ${MEDICAL_HOLD_READINESS}.`;
  await overlayPanel(`
    <h2 class="menu-title">${def.name}</h2>
    <p class="menu-subtitle">${field ? 'Medevac' : 'Medical Drop'}</p>
    <p class="recruiter-copy">${def.onset}</p>
    <p class="recruiter-copy recruiter-copy--small">${outcome}</p>
  `, [{ label: ironman ? 'Continue' : 'Rejoin', cls: 'btn-danger', value: null }]);

  const cleared = setAilment(character, null);
  return ironman ? cleared : adjustReadiness(cleared, MEDICAL_HOLD_READINESS);
}

export function severeLabel(severeId) {
  return SEVERE_AILMENTS[severeId]?.name ?? null;
}

/**
 * Morning sick call, once per campaign day: heal or worsen the current ailment, maybe catch a new
 * one, and roll the very rare run-ending case.
 * @returns {Promise<{ character: object, severe: string | null }>}
 */
export async function runSickCall(input) {
  let character = ensureCampaign(input);
  if (isSandbox(character) || isGraduated(character)) return { character, severe: null };

  const dayId = getDayId(character.campaign.week, character.campaign.dayInWeek);
  if (character.campaign.ailmentCheckedDay === dayId) return { character, severe: null };
  character = { ...character, campaign: { ...character.campaign, ailmentCheckedDay: dayId } };

  let severe = null;
  let recoveredToday = false;
  const current = getAilment(character);
  if (current) {
    const daysLeft = current.daysLeft - 1;
    if (daysLeft <= 0) {
      character = setAilment(character, null);
      recoveredToday = true;
      await showRecovered(character, current.def);
    } else {
      character = setAilment(character, { ...character.campaign.ailment, daysLeft });
      if (!current.treated && current.def.escalatesTo && Math.random() < ESCALATE_CHANCE * hardinessMultiplier(character)) {
        severe = current.def.escalatesTo;
      }
    }
  }

  if (!severe && (SICK_DEBUG === 'severe' || Math.random() < SEVERE_CHANCE * hardinessMultiplier(character))) {
    severe = pickWeighted(poolFor(SEVERE_AILMENTS, character));
  }
  if (severe) return { character, severe };

  if (!getAilment(character) && !recoveredToday && (SICK_DEBUG === 'always' || Math.random() < catchChance(character))) {
    const id = pickWeighted(poolFor(AILMENTS, character));
    if (id) character = await offerTreatment(character, id);
  }
  return { character, severe: null };
}

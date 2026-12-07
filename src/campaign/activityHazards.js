/**
 * Rare things that go wrong at specific training events, rolled after the activity is graded.
 * Run-ending hazards (negligent discharge, near-drowning, heat stroke, envenomation) are very
 * rare and stat-scaled; in Story mode they cost readiness instead of ending the run. Wildlife on
 * the trails is common and mostly harmless.
 */
import { isIronman, isSandbox, adjustReadiness, setHydration } from './campaignState.js';
import { getCampaignForCharacter, getCampaignClimate } from '../campaigns/campaignRegistry.js';
import { statT } from './activities/lib/minigameKit.js';
import { inflictAilment, AILMENTS, describeEffects } from './ailments.js';

const STORY_READINESS = -10;
const UNSAT_MULTIPLIER = 2;

const SWIM_ACTIVITIES = ['swimStrokes', 'gearShed'];
const TRAIL_ACTIVITIES = ['landNav', 'humpPrep', 'crucibleDay', 'crucibleNight', 'reaperHike'];

/** ~0.5% per snapping-in session at average DEX/INT. */
const ND_CHANCE = 0.005;
/** ~0.3% per pool event at average END/STR. */
const DROWN_CHANCE = 0.003;
/** ~0.06% per endurance event when hydrated; dehydration multiplies it. */
const HEAT_STROKE_CHANCE = 0.0006;
const WILDLIFE_CHANCE = 0.15;
/** Share of rattlesnake bites that are a run-ending envenomation. */
const ENVENOMATION_SHARE = 0.05;

/** `?hazard=nd|drown|heat|wildlife|snake` in dev, for testing. */
const HAZARD_DEBUG = import.meta.env?.DEV ? new URLSearchParams(window.location.search).get('hazard') : null;

/** 1.6x at minimum stats, 0.4x at maximum. */
function statMultiplier(character, keys) {
  const t = keys.reduce((sum, k) => sum + statT(character.stats?.[k] ?? 10), 0) / keys.length;
  return 1.6 - 1.2 * t;
}

function heatMultiplier(character) {
  const hydration = character.campaign?.hydration ?? 100;
  return hydration < 25 ? 6 : hydration < 50 ? 3 : 1;
}

function panel({ title, subtitle, body, note = '', buttons }) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel schedule-panel runend-panel">
        <h2 class="menu-title">${title}</h2>
        <p class="menu-subtitle">${subtitle}</p>
        <p class="recruiter-copy">${body}</p>
        ${note ? `<p class="recruiter-copy recruiter-copy--small">${note}</p>` : ''}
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

/**
 * Show a run-ending hazard. Story mode applies the readiness hit (and `storyFix`) and carries on.
 * @returns {Promise<{ character: object, runEnd: { reason: string, label: string } | null }>}
 */
async function severe(character, { title, label, reason, body, ironmanNote, storyNote, storyFix = c => c }) {
  const ironman = isIronman(character);
  await panel({
    title,
    subtitle: label,
    body,
    note: ironman ? ironmanNote : `Story mode: ${storyNote} Readiness ${STORY_READINESS}.`,
    buttons: [{ label: ironman ? 'Continue' : 'Aye, aye', cls: 'btn-danger', value: null }]
  });
  if (ironman) return { character, runEnd: { reason, label } };
  return { character: storyFix(adjustReadiness(character, STORY_READINESS)), runEnd: null };
}

const negligentDischarge = character => severe(character, {
  title: 'CEASE FIRE!',
  label: 'Negligent Discharge',
  reason: 'nd',
  body: 'Dry fire. Weapon condition 4. And yet a round just went into the berm. The whole line freezes. Every coach, every PMI, every drill instructor is looking at you.',
  ironmanNote: 'There is an investigation. You are dropped from training.',
  storyNote: 'a safety stand-down for the whole series, a page 11 entry, and a drill instructor who will never forget your name.'
});

const nearDrowning = character => severe(character, {
  title: 'Recruit Down!',
  label: 'Near-Drowning',
  reason: 'medical',
  body: 'Your utilities dragged you under and you breathed in the pool. The swim instructors had you on the deck in seconds, but you were not breathing when they got there.',
  ironmanNote: 'You come to in the ambulance. You are medically dropped from training.',
  storyNote: 'a night at Naval Medical Center and remedial swim before you rejoin training.'
});

const heatStroke = character => severe(character, {
  title: 'Heat Stroke',
  label: 'Heat Stroke',
  reason: 'heat',
  body: 'You stopped sweating a mile ago. Then you stopped making sense. The corpsman packs you in ice sheets while someone calls the ambulance.',
  ironmanNote: 'Your core temperature hit 107. You are medically dropped.',
  storyNote: 'IV fluids, ice sheets, and three days on light duty.',
  storyFix: c => setHydration(c, 50)
});

const envenomation = character => severe(character, {
  title: 'Envenomation',
  label: 'Rattlesnake Bite',
  reason: 'medical',
  body: 'The swelling climbs past your knee and your mouth tastes like metal. The corpsman marks the edge of the swelling with a pen and calls for the helicopter.',
  ironmanNote: 'Antivenom and a week in the hospital. You are medically dropped.',
  storyNote: 'antivenom, a week in the hospital, and a lot of jokes about it in the squad bay.'
});

async function rattlesnake(character) {
  const careful = await panel({
    title: 'Rattlesnake!',
    subtitle: 'On the trail',
    body: 'That dry buzz is coming from the brush right next to your boot. A diamondback, coiled, and not happy to see you.',
    buttons: [
      { label: 'Keep Moving', cls: 'btn-secondary', value: false },
      { label: 'Back Away Slowly', value: true }
    ]
  });
  const biteChance = (careful ? 0.08 : 0.35) * statMultiplier(character, ['dexterity']);
  const bitten = HAZARD_DEBUG === 'snake' || Math.random() < biteChance;
  if (!bitten) {
    const delta = careful ? -1 : 1;
    await panel({
      title: 'Snake Avoided',
      subtitle: careful ? 'Slow is smooth' : 'Kept your pace',
      body: careful
        ? 'You give it a wide berth. You lose your pace count and some time, but you keep both legs.'
        : 'You step long and keep going. It strikes at the air behind you. Your pace count survives.',
      note: `Readiness ${delta > 0 ? '+' : ''}${delta}.`,
      buttons: [{ label: 'Carry On', value: null }]
    });
    return { character: adjustReadiness(character, delta), runEnd: null };
  }
  if (HAZARD_DEBUG === 'snake' || Math.random() < ENVENOMATION_SHARE) return envenomation(character);
  const def = AILMENTS.snakebite;
  await panel({
    title: 'Snakebite',
    subtitle: 'Corpsman up!',
    body: `${def.onset} The corpsman gets you to medical. Rattlers often bite without much venom. You got lucky.`,
    note: describeEffects(def),
    buttons: [{ label: 'Roger', value: null }]
  });
  return { character: inflictAilment(character, 'snakebite'), runEnd: null };
}

async function tarantula(character) {
  const calm = Math.random() < 0.35 + 0.5 * statT(character.stats?.leadership ?? 10);
  await panel({
    title: 'Tarantula',
    subtitle: 'On the trail',
    body: calm
      ? 'A tarantula the size of your hand walks across your boot. You don\'t flinch. A drill instructor notices.'
      : 'A tarantula the size of your hand walks across your boot. The noise you make carries across the whole trail.',
    note: `Harmless. Readiness ${calm ? '+1' : '-1'}.`,
    buttons: [{ label: calm ? 'Carry On' : 'Aye, aye', value: null }]
  });
  return { character: adjustReadiness(character, calm ? 1 : -1), runEnd: null };
}

async function bunny(character) {
  await panel({
    title: 'Bunny',
    subtitle: 'On the trail',
    body: 'A cottontail bolts out of the sage, stops dead in the trail, and stares at you. You stare back. Somebody in the platoon names it. The drill instructor pretends he didn\'t hear.',
    buttons: [{ label: 'Carry On', value: null }]
  });
  return { character, runEnd: null };
}

function pickWildlife() {
  if (HAZARD_DEBUG === 'snake') return rattlesnake;
  const roll = Math.random();
  return roll < 0.25 ? rattlesnake : roll < 0.55 ? tarantula : bunny;
}

/**
 * Roll event hazards after an activity. At most one hazard fires.
 * @param {object} character
 * @param {{ activityId: string, stats?: string[] }} dayDef
 * @param {{ grade?: string }} [result]
 * @returns {Promise<{ character: object, runEnd: { reason: string, label: string } | null }>}
 */
export async function runActivityHazards(character, dayDef, result) {
  const none = { character, runEnd: null };
  if (isSandbox(character)) return none;
  const depot = getCampaignForCharacter(character).usesRecruiter;
  const unsat = result?.grade === 'unsat' ? UNSAT_MULTIPLIER : 1;
  const { activityId } = dayDef;

  if (depot && activityId === 'steadyAim'
    && (HAZARD_DEBUG === 'nd' || Math.random() < ND_CHANCE * statMultiplier(character, ['dexterity', 'intelligence']) * unsat)) {
    return negligentDischarge(character);
  }
  if (depot && SWIM_ACTIVITIES.includes(activityId)
    && (HAZARD_DEBUG === 'drown' || Math.random() < DROWN_CHANCE * statMultiplier(character, ['endurance', 'strength']) * unsat)) {
    return nearDrowning(character);
  }
  const hot = getCampaignClimate(character).resourceLabel === 'Water';
  if (hot && (dayDef.stats ?? []).includes('endurance')
    && (HAZARD_DEBUG === 'heat' || Math.random() < HEAT_STROKE_CHANCE * statMultiplier(character, ['endurance']) * heatMultiplier(character))) {
    return heatStroke(character);
  }
  if (depot && TRAIL_ACTIVITIES.includes(activityId)
    && (HAZARD_DEBUG === 'wildlife' || HAZARD_DEBUG === 'snake' || Math.random() < WILDLIFE_CHANCE)) {
    return pickWildlife()(character);
  }
  return none;
}

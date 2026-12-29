import { buildActivityResult } from '../../activityRegistry.js';
import {
  runQTESequence, runChoiceRounds
} from '../lib/minigameKit.js';
import { runLandNav } from './phaseBGames.js';
import { escapeHtml } from '../../../ui/html.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';

export { runHumpPrep } from './humpHike.js';

export { runReactionCourse } from './reactionCourse.js';

export { runCrucibleDay } from './crucibleDay.js';

export { runCrucibleNight } from './crucibleNight.js';

export { runReaperHike } from './reaperHike.js';

export { runWarriorBreakfast } from './warriorBreakfast.js';

export { runGearTurnIn } from './gearTurnIn.js';

export async function runFinalDrill(container, character) {
  const prompts = [
    { label: 'LEFT FACE' },
    { label: 'RIGHT FACE' },
    { label: 'ABOUT FACE' },
    { label: 'FORWARD MARCH' },
    { label: 'HALT' },
    { label: 'LEFT FACE' },
    { label: 'RIGHT FACE' },
    { label: 'HALT' },
    { label: 'ABOUT FACE' },
    { label: 'HALT' }
  ];
  const r = await runQTESequence(container, character, {
    prompts,
    statKeys: ['leadership', 'dexterity'],
    title: 'Final Drill Eval',
    hint: 'A left face · D right face · W forward march · S halt / about face — move only on the command of execution'
  });
  return buildActivityResult(r.score, ['leadership'], r);
}

export async function runBilletBoard(container, character) {
  const rounds = [
    { prompt: 'What are the three core values?', choices: ['Honor, Courage, Commitment', 'Duty, Honor, Country', 'Semper Fi', 'Adapt, Overcome'], answer: 0 },
    { prompt: 'What does JJDIDTIEBUCKLE represent?', choices: ['Leadership traits', 'Rifle parts', 'Chain of command', 'Uniform regs'], answer: 0 },
    { prompt: 'Who is your Battalion Commander?', choices: ['The senior officer present', 'My D.I.', 'The Sergeant Major', 'The President'], answer: 0 },
    { prompt: 'What is your weapon condition?', choices: ['Condition 4 until ordered', 'Always loaded', 'Condition 1 at all times', 'Unloaded in garrison'], answer: 0 },
    { prompt: 'Purpose of the Crucible?', choices: ['Test core values under stress', 'Extra PT', 'Punishment week', 'Family visit prep'], answer: 0 }
  ];
  const r = await runChoiceRounds(container, { rounds, title: "Billet Board", hint: 'Answer with composure — hesitation costs points' });
  return buildActivityResult(r.score, ['leadership', 'intelligence'], r);
}

export async function runFamilyDay(container, character) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    const readiness = character.campaign?.readiness ?? 0;
    const home = getCharacterHometown(character);
    const trip = home ? `They made the trip from ${home.city}. ` : '';
    overlay.innerHTML = `
      <div class="menu-panel schedule-panel">
        <h2 class="menu-title">Family Day</h2>
        <p class="menu-subtitle">${escapeHtml(character.name)} — show them the depot</p>
        <p class="recruiter-copy">${trip}Your family sees a different person than the one who left home. Readiness: ${readiness}%.</p>
        <p class="recruiter-copy">You walk them past the Parade Deck, the Chow Hall, the barracks. They don't fully understand what you went through — but they see the pride.</p>
        <div class="schedule-actions">
          <button type="button" class="btn btn-primary" id="family-ok">Continue</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#family-ok').addEventListener('click', () => {
      overlay.remove();
      resolve(buildActivityResult(0.9, ['leadership'], { narrative: true }));
    }, { once: true });
  });
}

/**
 * Field-campaign narrative beat: the day's briefing told as a story.
 * @param {HTMLElement} container
 * @param {object} character
 * @param {{ title?: string, briefing?: string, locationName?: string }} [dayMeta]
 */
export async function runMissionBriefing(container, character, dayMeta = {}) {
  const story = (dayMeta.briefing ?? '').replace(/^Report to [^.]*\.\s*/, '')
    || 'The unit gathers. Word comes down the line about what happens next.';
  const readiness = character.campaign?.readiness ?? 0;
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel schedule-panel">
        <h2 class="menu-title">${escapeHtml(dayMeta.title ?? 'Mission Briefing')}</h2>
        <p class="menu-subtitle">${escapeHtml(character.name)} — ${escapeHtml(dayMeta.locationName ?? 'Command Post')}</p>
        <p class="recruiter-copy">${escapeHtml(story)}</p>
        <p class="recruiter-copy">The Marines around you have been through it together. Unit readiness: ${readiness}%.</p>
        <div class="schedule-actions">
          <button type="button" class="btn btn-primary" id="briefing-ok">Carry On</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('#briefing-ok').addEventListener('click', () => {
      overlay.remove();
      resolve(buildActivityResult(0.9, ['leadership'], { narrative: true }));
    }, { once: true });
  });
}

/** Field-campaign finale: honors formation, then the battle streamer goes on the colors. */
export async function runCampaignHonors(container, character) {
  const prompts = [
    { label: 'PRESENT ARMS' },
    { label: 'ORDER ARMS' },
    { label: 'EYES RIGHT' },
    { label: 'FORWARD MARCH' },
    { label: 'HALT' },
    { label: 'STREAMER CEREMONY' }
  ];
  const r = await runQTESequence(container, character, {
    prompts,
    statKeys: ['leadership'],
    title: 'Honors Formation',
    hint: 'Honors formation — then the battle streamer goes on the colors'
  });
  return buildActivityResult(Math.max(0.85, r.score), ['leadership'], r);
}

export async function runGraduationParade(container, character) {
  const home = getCharacterHometown(character);
  const prompts = [
    { label: 'PRESENT ARMS' },
    { label: 'ORDER ARMS' },
    { label: 'EYES RIGHT' },
    { label: 'FORWARD MARCH' },
    { label: 'HALT' },
    { label: 'EGA CEREMONY' }
  ];
  const r = await runQTESequence(container, character, {
    prompts,
    statKeys: ['leadership'],
    title: 'Graduation Parade',
    hint: `Final drill — then receive the Eagle, Globe, and Anchor${home ? `. Your family from ${home.short} is in the stands.` : ''}`
  });
  return buildActivityResult(Math.max(0.85, r.score), ['leadership'], r);
}

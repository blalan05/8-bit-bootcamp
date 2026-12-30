import { buildActivityResult } from '../../activityRegistry.js';
import {
  runQTESequence
} from '../lib/minigameKit.js';
import { runLandNav } from './phaseBGames.js';
import { escapeHtml } from '../../../ui/html.js';
import { renderCitation } from '../../../ui/citationView.js';
import { getCampaignForCharacter } from '../../../campaigns/campaignRegistry.js';

export { runHumpPrep } from './humpHike.js';

export { runReactionCourse } from './reactionCourse.js';

export { runCrucibleDay } from './crucibleDay.js';

export { runCrucibleNight } from './crucibleNight.js';

export { runReaperHike } from './reaperHike.js';

export { runWarriorBreakfast } from './warriorBreakfast.js';

export { runGearTurnIn } from './gearTurnIn.js';

export { runFinalDrill } from './finalDrill.js';

export { runBilletBoard } from './billetBoard.js';

export { runFamilyDay } from './familyDay.js';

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
  // Medal of Honor expeditions use this beat to read the citation. Sandbox runs pass no briefing.
  const { recipient } = getCampaignForCharacter(character);
  const body = recipient
    ? `${dayMeta.briefing ? `<p class="recruiter-copy">${escapeHtml(story)}</p>` : ''}${renderCitation(recipient)}`
    : `<p class="recruiter-copy">${escapeHtml(story)}</p>
        <p class="recruiter-copy">The Marines around you have been through it together. Unit readiness: ${readiness}%.</p>`;
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel schedule-panel">
        <h2 class="menu-title">${escapeHtml(dayMeta.title ?? 'Mission Briefing')}</h2>
        <p class="menu-subtitle">${recipient ? escapeHtml(recipient.action[0].toUpperCase() + recipient.action.slice(1)) : `${escapeHtml(character.name)} — ${escapeHtml(dayMeta.locationName ?? 'Command Post')}`}</p>
        ${body}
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

export { runGraduationParade } from './graduationParade.js';

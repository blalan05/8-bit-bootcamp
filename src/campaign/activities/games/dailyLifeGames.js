import { buildActivityResult } from '../../activityRegistry.js';
import { runChoiceRounds } from '../lib/minigameKit.js';
import { isFieldCampaign } from '../../../campaigns/campaignRegistry.js';
import { createLetterScene } from '../scenes/studyScenes.js';

export { runDressDrill } from './dressDrill.js';

export { runHighObstacle } from './confidenceCourse.js';

export { runRappelTower } from './rappelTower.js';

export { runGasChamber } from './gasChamber.js';

export { runNightCleanup } from './fireWatch.js';

const LETTER_ROUNDS = [
  {
    prompt: 'How do you open the letter?',
    choices: ['Tell them you\'re doing fine and training hard.', 'Admit it\'s harder than you expected but you\'re not quitting.', 'Brag about how easy boot camp is.'],
    answer: 1
  },
  {
    prompt: 'What do you tell them about the D.I.?',
    choices: ['He\'s tough but fair — you\'re learning.', 'You hate him and want to come home.', 'You don\'t mention the D.I. at all.'],
    answer: 0
  },
  {
    prompt: 'How do you close?',
    choices: ['Love you. I\'ll make you proud.', 'See you whenever.', 'Don\'t write back, too busy.'],
    answer: 0
  }
];

/** Letters from a deployment: OPSEC and honesty instead of boot camp and the D.I. */
const FIELD_LETTER_ROUNDS = [
  {
    prompt: 'How do you tell them where you are?',
    choices: ['Somewhere far from home. No names, no places.', 'Name the unit, the town, and where you move next.', 'Sketch them a map so they can follow along.'],
    answer: 0
  },
  {
    prompt: 'What do you tell them about the fighting?',
    choices: ['It\'s hard, but the Marines around you are the best people you know.', 'Every detail of the last fight and who didn\'t make it.', 'Nothing. Tell them it\'s a vacation.'],
    answer: 0
  },
  {
    prompt: 'How do you close?',
    choices: ['Love you. I\'ll write again as soon as I can.', 'Don\'t expect me back.', 'Sign off without a word about home.'],
    answer: 0
  }
];

export async function runWriteLetter(container, character) {
  const field = isFieldCampaign(character);
  const r = await runChoiceRounds(container, {
    rounds: field ? FIELD_LETTER_ROUNDS : LETTER_ROUNDS,
    character,
    scene: () => createLetterScene({ field }),
    title: 'Letter Home',
    hint: field ? 'Write home — tone matters, and loose lips sink ships' : 'Compose your first letter — tone matters'
  });
  return buildActivityResult(Math.max(0.6, r.score), ['intelligence'], r);
}

export { runMailCall } from './mailCall.js';

export { runFieldDay } from './fieldDay.js';

export { runFootlockerInspection } from './footlocker.js';

export { runIncentiveTraining } from './incentiveTraining.js';

import { buildActivityResult } from '../../activityRegistry.js';
import {
  mountGame, setProgress, setMeter, flashResult, createLoop, bindKeys,
  windowMsFor, runClickSequence, runChoiceRounds, declarePadKeys, touchCopy,
  PREP_MS, RESULT_PAUSE_MS
} from '../lib/minigameKit.js';
import { isFieldCampaign } from '../../../campaigns/campaignRegistry.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';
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

const MAIL_ROUNDS = [
  {
    prompt: 'A care package arrives for your rack-mate. He offers to share.',
    choices: ['Politely decline — contraband isn\'t worth it.', 'Take one piece and enjoy it quietly.', 'Report it to the D.I. immediately.'],
    answer: 0
  },
  {
    prompt: 'A box from [home]: your mom sent cookies. The whole platoon smells them.',
    choices: ['Share with your fire team after chow.', 'Hide them under your rack.', 'Eat them all yourself tonight.'],
    answer: 0
  },
  {
    prompt: 'A letter says your girlfriend is moving on.',
    choices: ['Read it alone, square yourself away, press on.', 'Throw a fit in the squad bay.', 'Ignore it and pretend it never came.'],
    answer: 0
  }
];

/** Mail reaching a unit in the field. */
const FIELD_MAIL_ROUNDS = [
  {
    prompt: 'A parcel from [home] arrives. Your fire team is watching.',
    choices: ['Split it with the fire team.', 'Stash it in your pack and eat alone.', 'Leave it behind. No room to carry it.'],
    answer: 0
  },
  {
    prompt: 'A letter says things at home are falling apart.',
    choices: ['Read it, put it away, and talk to your squad leader tonight.', 'Stop eating and sleeping over it.', 'Read it aloud to the whole line.'],
    answer: 0
  },
  {
    prompt: 'One Marine in your squad got no mail at all.',
    choices: ['Share yours and read him the funny parts.', 'Wave your letters around.', 'Not your problem.'],
    answer: 0
  }
];

export async function runMailCall(container, character) {
  const field = isFieldCampaign(character);
  const home = getCharacterHometown(character)?.short ?? 'home';
  const rounds = (field ? FIELD_MAIL_ROUNDS : MAIL_ROUNDS)
    .map(r => ({ ...r, prompt: r.prompt.replace('[home]', home) }));
  const r = await runChoiceRounds(container, {
    rounds,
    title: 'Mail Call',
    hint: field ? 'Word from home — handle what arrives like a Marine' : 'Packages and letters after the Crucible'
  });
  return buildActivityResult(Math.max(0.65, r.score), ['leadership'], r);
}

const FIELD_DAY_STATIONS = ['Quarterdeck', 'Head', 'Racks', 'Windows', 'Gear locker'];

export async function runFieldDay(container, character) {
  const r = await runClickSequence(container, {
    items: FIELD_DAY_STATIONS,
    correctOrder: FIELD_DAY_STATIONS,
    timeMs: 18000,
    title: 'Field Day',
    hint: 'Clean stations in order before the white-glove pass'
  });
  return buildActivityResult(r.score, ['endurance', 'leadership'], r);
}

export { runFootlockerInspection } from './footlocker.js';

const IT_COMMANDS = [
  { label: 'PUSH-UPS', keys: ['KeyJ', 'KeyL'], guide: 'Arms: alternate J / L rapidly' },
  { label: 'MOUNTAIN CLIMBERS', keys: ['KeyA', 'KeyD'], guide: 'Legs: alternate A / D rapidly' },
  { label: 'SIDE STRADDLE HOPS', keys: ['KeyI', 'KeyK'], guide: 'Arms up / down: alternate I / K rapidly' },
  { label: 'PUSH-UPS', keys: ['KeyJ', 'KeyL'], guide: 'Arms: alternate J / L rapidly' },
  { label: 'MOUNTAIN CLIMBERS', keys: ['KeyA', 'KeyD'], guide: 'Legs: alternate A / D rapidly' }
];

export async function runIncentiveTraining(container, character) {
  const field = isFieldCampaign(character);
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: field ? 'Remedial PT' : 'Incentive Training',
      hint: field ? 'Squad leader\'s orders — keep pace in the red zone' : 'Quarterdeck — keep pace in the red zone'
    });
    let cmd = 0;
    let pace = 50;
    let hits = 0;
    const total = IT_COMMANDS.length;
    let lastKey = null;

    function nextCommand() {
      if (cmd >= total) {
        unbind();
        ui.dispose();
        resolve(buildActivityResult(hits / total, ['endurance', 'strength'], { hits, total }));
        return;
      }
      const c = IT_COMMANDS[cmd];
      ui.main.innerHTML = `<div class="mg-prompt">${c.label}</div><div class="mg-key-hint">${c.guide}</div>`;
      setProgress(ui, cmd + 1, total);
      pace = 40;
      lastKey = null;
      let presses = 0;
      const need = 12;
      const interval = setInterval(() => {
        pace = Math.max(0, pace - 2);
        setMeter(ui, pace / 100);
        if (pace <= 0) {
          clearInterval(interval);
          ui._onKey = null;
          flashResult(ui, 'miss');
          cmd++;
          setTimeout(nextCommand, RESULT_PAUSE_MS);
        }
      }, 200);

      ui._onKey = (code) => {
        if (!c.keys.includes(code) || lastKey === code) return;
        lastKey = code;
        presses++;
        pace = Math.min(100, pace + 8);
        setMeter(ui, pace / 100);
        if (presses >= need) {
          clearInterval(interval);
          ui._onKey = null;
          hits++;
          flashResult(ui, 'hit');
          cmd++;
          setTimeout(nextCommand, RESULT_PAUSE_MS);
        }
      };
    }

    const unbind = bindKeys(['KeyJ', 'KeyL', 'KeyA', 'KeyD', 'KeyI', 'KeyK'], (code) => ui._onKey?.(code));
    nextCommand();
  });
}

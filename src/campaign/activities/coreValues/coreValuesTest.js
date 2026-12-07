import { buildActivityResult } from '../../activityRegistry.js';
import { CoreValuesScene } from './coreValuesScene.js';

/** The 14 leadership traits (JJ DID TIE BUCKLE) with their Marine Corps definitions. */
const TRAITS = {
  Justice: 'Giving reward and punishment according to the merits of the case in question; administering a system of rewards and punishments impartially and consistently.',
  Judgment: 'The ability to weigh facts and possible courses of action in order to make sound decisions.',
  Dependability: 'The certainty of proper performance of duty.',
  Initiative: 'Taking action in the absence of orders.',
  Decisiveness: 'The ability to make decisions promptly and to announce them in a clear, forceful manner.',
  Tact: 'The ability to deal with others without creating hostility.',
  Integrity: 'Uprightness of character and soundness of moral principles; includes the qualities of truthfulness and honesty.',
  Enthusiasm: 'The display of sincere interest and exuberance in the performance of duty.',
  Bearing: 'Creating a favorable impression in carriage, appearance, and personal conduct at all times.',
  Unselfishness: 'Avoidance of providing for one\'s own comfort and personal advancement at the expense of others.',
  Courage: 'A mental quality that recognizes fear of danger or criticism, but enables one to proceed in the face of it with calmness and firmness.',
  Knowledge: 'Understanding of a science or an art; the range of one\'s information, including professional knowledge and an understanding of your Marines.',
  Loyalty: 'The quality of faithfulness to country, the Corps, the unit, and to one\'s seniors, subordinates, and peers.',
  Endurance: 'The mental and physical stamina measured by the ability to withstand pain, fatigue, stress, and hardship.'
};

/** Traits recruits mix up; wrong answers are drawn from these first. */
const CONFUSABLE = {
  Justice: ['Judgment', 'Integrity', 'Tact', 'Loyalty'],
  Judgment: ['Decisiveness', 'Knowledge', 'Justice', 'Initiative'],
  Dependability: ['Loyalty', 'Endurance', 'Enthusiasm', 'Initiative'],
  Initiative: ['Decisiveness', 'Enthusiasm', 'Dependability', 'Courage'],
  Decisiveness: ['Judgment', 'Initiative', 'Courage', 'Bearing'],
  Tact: ['Bearing', 'Justice', 'Unselfishness', 'Integrity'],
  Integrity: ['Justice', 'Loyalty', 'Bearing', 'Dependability'],
  Enthusiasm: ['Initiative', 'Dependability', 'Endurance', 'Bearing'],
  Bearing: ['Tact', 'Integrity', 'Enthusiasm', 'Courage'],
  Unselfishness: ['Loyalty', 'Tact', 'Justice', 'Dependability'],
  Courage: ['Endurance', 'Decisiveness', 'Bearing', 'Initiative'],
  Knowledge: ['Judgment', 'Initiative', 'Integrity', 'Dependability'],
  Loyalty: ['Dependability', 'Unselfishness', 'Integrity', 'Justice'],
  Endurance: ['Courage', 'Dependability', 'Enthusiasm', 'Bearing']
};

const CORE_VALUES_ROUND = {
  kicker: 'Name the Marine Corps Core Values',
  prompt: 'CORE VALUES',
  board: 'CORE VALUES',
  cue: 'SOUND OFF!',
  answer: 'Honor, Courage, Commitment',
  wrong: ['Honor, Loyalty, Commitment', 'Courage, Integrity, Discipline', 'Duty, Honor, Country']
};

const TRAIT_ROUNDS = 7;
const REVEAL_MS = 1400;

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Alternates "define the trait" and "name the trait" so neither long nor short answers give it away. */
function buildRounds() {
  const traits = shuffle(Object.keys(TRAITS)).slice(0, TRAIT_ROUNDS);
  const rounds = traits.map((trait, i) => {
    const wrongTraits = shuffle(CONFUSABLE[trait]).slice(0, 3);
    if (i % 2 === 0) {
      return {
        kicker: 'Define the leadership trait',
        prompt: trait.toUpperCase(),
        board: trait.toUpperCase(),
        cue: 'DEFINE IT!',
        answer: TRAITS[trait],
        wrong: wrongTraits.map(t => TRAITS[t])
      };
    }
    return {
      kicker: 'Which leadership trait is this?',
      prompt: TRAITS[trait],
      long: true,
      board: 'WHICH TRAIT?',
      cue: 'NAME THE TRAIT!',
      answer: trait,
      wrong: wrongTraits
    };
  });
  rounds.splice(Math.floor(Math.random() * 3) + 2, 0, CORE_VALUES_ROUND);
  return rounds;
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runCoreValues(container, character) {
  return new Promise(resolve => {
    const scene = new CoreValuesScene(container, character);
    const rounds = buildRounds();
    let index = 0;
    let correct = 0;

    function askRound() {
      if (index >= rounds.length) {
        scene.dispose();
        const score = correct / rounds.length;
        resolve(buildActivityResult(score, ['intelligence', 'leadership'], { correct, total: rounds.length }));
        return;
      }

      const round = rounds[index];
      const choices = shuffle([round.answer, ...round.wrong]);
      const answerIndex = choices.indexOf(round.answer);

      scene.showRound(round, choices, index + 1, rounds.length);

      scene.choicesEl.addEventListener('click', function handler(e) {
        const btn = e.target.closest('[data-choice]');
        if (!btn) return;
        scene.choicesEl.removeEventListener('click', handler);
        const picked = Number(btn.dataset.choice);
        if (picked === answerIndex) correct++;
        scene.reveal(picked, answerIndex);
        index++;
        setTimeout(askRound, REVEAL_MS);
      });
    }

    askRound();
  });
}

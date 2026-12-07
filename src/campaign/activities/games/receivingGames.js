import { buildActivityResult } from '../../activityRegistry.js';
import {
  runQTESequence, runChoiceRounds, mountGame, setProgress, flashResult, windowMsFor, RESULT_PAUSE_MS
} from '../lib/minigameKit.js';
import { createFootprintsScene, createBlackFridayScene } from '../scenes/receivingScenes.js';
import { runHaircut, runShots, runGearSearch, createDentalScene } from './processingStations.js';
import { escapeHtml } from '../../../ui/html.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';

const FOOTPRINT_COMMANDS = [
  { label: 'GET ON THE FOOTPRINTS!' },
  { label: 'EYES FRONT!' },
  { label: 'STAND AT ATTENTION!' },
  { label: 'HANDS AT YOUR SIDES!' },
  { label: 'CHIN UP!' },
  { label: 'DO NOT MOVE!' }
];

export async function runYellowFootprints(container, character) {
  const r = await runQTESequence(container, character, {
    prompts: FOOTPRINT_COMMANDS,
    statKeys: ['leadership', 'dexterity'],
    title: 'Yellow Footprints',
    hint: 'Execute every command on the yellow footprints',
    scene: createFootprintsScene
  });
  return buildActivityResult(r.score, ['leadership', 'dexterity'], r);
}

const STATION_COUNT = 5;
const stationTitle = (n, name) => `Station ${n}/${STATION_COUNT} · ${name}`;

const HYGIENE_ITEMS = ['Toothbrush', 'Soap', 'Shower shoes', 'Towel', 'Deodorant', 'Candy bar', 'Cell phone'];
const HYGIENE_CALLS = ['TOOTHBRUSH!', 'SOAP!', 'SHOWER SHOES!'];
const DENTAL_COMMANDS = [
  { label: 'OPEN WIDE!', code: 'KeyI', role: 'OPEN', lock: true },
  { label: 'BITE DOWN!', code: 'KeyK', role: 'BITE', lock: true },
  { label: 'RINSE AND SPIT!', code: 'KeyL', role: 'SPIT', lock: true }
];

/** Station weights: the two hands-on stations carry the grade. */
const PROCESSING_WEIGHTS = { haircut: 0.3, hygiene: 0.15, medical: 0.3, dental: 0.1, gear: 0.15 };

/**
 * Quick station: the D.I. calls an item, click it off the table before the count runs out.
 * Contraband is on the table too.
 */
function runCallPick(container, character, { title, hint, items, calls }) {
  return new Promise(resolve => {
    const ui = mountGame(container, { title, hint });
    let round = 0;
    let hits = 0;
    let timer = null;

    function next() {
      if (round >= calls.length) {
        setTimeout(() => {
          ui.dispose();
          resolve({ score: hits / calls.length, hits, total: calls.length });
        }, RESULT_PAUSE_MS);
        return;
      }
      const call = calls[round];
      const target = items.find(i => call.startsWith(i.toUpperCase()));
      const shuffled = [...items].sort(() => Math.random() - 0.5);
      setProgress(ui, round + 1, calls.length);
      ui.main.innerHTML = `
        <div class="mg-prompt mg-prep-word">STAND BY...</div>
        <div class="mg-countdown">&nbsp;</div>
        <div class="mg-choices">${shuffled.map(item =>
          `<button type="button" class="btn btn-secondary mg-choice" data-item="${item}">${item}</button>`
        ).join('')}</div>`;
      let live = false;

      const settle = (hit) => {
        live = false;
        clearInterval(timer);
        ui.main.onclick = null;
        if (hit) hits++;
        flashResult(ui, hit ? 'hit' : 'miss');
        round++;
        setTimeout(next, RESULT_PAUSE_MS);
      };

      ui.main.onclick = (e) => {
        const btn = e.target.closest('[data-item]');
        if (!btn) return;
        if (!live) { flashResult(ui, 'wait'); return; }
        settle(btn.dataset.item === target);
      };

      setTimeout(() => {
        live = true;
        const prompt = ui.main.querySelector('.mg-prompt');
        prompt.textContent = call;
        prompt.className = 'mg-prompt mg-exec-word';
        const end = Date.now() + windowMsFor(character, ['intelligence'], 2400, 3200);
        const countdown = ui.main.querySelector('.mg-countdown');
        const tick = () => {
          const left = end - Date.now();
          countdown.textContent = Math.max(0, Math.ceil(left / 1000));
          if (left <= 0 && live) settle(false);
        };
        tick();
        timer = setInterval(tick, 100);
      }, 900);
    }
    next();
  });
}

export async function runProcessing(container, character) {
  const haircut = await runHaircut(container, character, stationTitle(1, 'Haircut'));
  const hygiene = await runCallPick(container, character, {
    title: stationTitle(2, 'Hygiene Issue'),
    hint: 'Grab what the D.I. calls. Leave the contraband.',
    items: HYGIENE_ITEMS,
    calls: HYGIENE_CALLS
  });
  const medical = await runShots(container, character, stationTitle(3, 'Medical'));
  const dental = await runQTESequence(container, character, {
    prompts: DENTAL_COMMANDS,
    statKeys: ['endurance'],
    title: stationTitle(4, 'Dental'),
    hint: 'Follow the dental tech\'s commands',
    scene: createDentalScene
  });
  const gear = await runGearSearch(container, character, stationTitle(5, 'Initial Gear Issue'));
  const scores = { haircut: haircut.score, hygiene: hygiene.score, medical: medical.score, dental: dental.score, gear: gear.score };
  const score = Object.entries(PROCESSING_WEIGHTS).reduce((sum, [k, w]) => sum + scores[k] * w, 0);
  return buildActivityResult(score, ['endurance', 'intelligence'], scores);
}

const BLACK_FRIDAY_ROUNDS = [
  {
    prompt: 'The Senior Drill Instructor barks: "WHAT\'S YOUR NAME, RECRUIT?"',
    choices: [
      'Sir, this recruit\'s name is [name], sir!',
      'Uh... my name is...',
      'Sir, recruit [name] reporting as ordered, sir!'
    ],
    answer: 0
  },
  {
    prompt: '"WHERE ARE YOU FROM?"',
    choices: [
      'Sir, this recruit is from [city], sir!',
      'I\'m from [short], Drill Instructor.',
      'Sir, MCRD San Diego, sir!'
    ],
    answer: 0
  },
  {
    prompt: '"WHY ARE YOU HERE?"',
    choices: [
      'Sir, to become a United States Marine, sir!',
      'Sir, because my recruiter said so, sir!',
      'Sir, to get in shape, sir!'
    ],
    answer: 0
  },
  {
    prompt: '"[diLine]DO YOU UNDERSTAND?"',
    choices: [
      'Sir, yes sir!',
      'Sir, no sir!',
      'Sir, aye aye sir!'
    ],
    answer: 0
  }
];

/** Fill [name] / [city] / [short] / [diLine]; saves without a hometown answer "the United States of America". */
function personalizeRounds(rounds, character) {
  const home = getCharacterHometown(character);
  const fill = {
    name: escapeHtml(character?.name || 'Recruit'),
    city: home?.city ?? 'the United States of America',
    short: home?.short ?? 'back home',
    diLine: home ? `${home.diLine} ` : ''
  };
  const sub = text => text.replace(/\[(\w+)\]/g, (m, key) => fill[key] ?? m);
  return rounds.map(r => ({ ...r, prompt: sub(r.prompt), choices: r.choices.map(sub) }));
}

export async function runBlackFriday(container, character) {
  const r = await runChoiceRounds(container, {
    rounds: personalizeRounds(BLACK_FRIDAY_ROUNDS, character),
    title: 'Black Friday',
    hint: 'Respond with proper bearing to your Senior Drill Instructor',
    character,
    scene: createBlackFridayScene
  });
  const score = Math.max(0.5, r.score);
  return buildActivityResult(score, ['leadership'], r);
}

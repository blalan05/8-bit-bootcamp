import { buildActivityResult } from '../../activityRegistry.js';
import {
  mountGame, setProgress, setMeter,
  runQTESequence, runClickSequence, bindKeys, createLoop, touchCopy
} from '../lib/minigameKit.js';

const FROSTBITE_STEPS = [
  'Check extremities',
  'Rewarm gradually',
  'Dry socks and boots',
  'No rubbing — tissue damage',
  'Evacuate to aid station'
];

export async function runFrostbiteCheck(container, character) {
  const r = await runClickSequence(container, {
    items: FROSTBITE_STEPS,
    correctOrder: FROSTBITE_STEPS,
    timeMs: 18000,
    title: 'Frostbite Triage',
    hint: 'Treat frostbite casualties in the correct order'
  });
  return buildActivityResult(r.score, ['intelligence'], r);
}

const WEAPONS_COLD_COMMANDS = [
  { label: 'WORK THE BOLT!' },
  { label: 'HAND-WARM THE ACTION!' },
  { label: 'DRY-FIRE CHECK!' },
  { label: 'CYCLE AND CLEAR!' },
  { label: 'RIFLE IS HOT!' }
];

export async function runWeaponsCold(container, character) {
  const r = await runQTESequence(container, character, {
    prompts: WEAPONS_COLD_COMMANDS,
    statKeys: ['dexterity', 'intelligence'],
    title: 'Frozen Weapons',
    hint: 'Keep the M1 firing in sub-zero temperatures'
  });
  return buildActivityResult(r.score, ['dexterity', 'intelligence'], r);
}

const CONVOY_LIMIT_MS = 60000;
const CONVOY_DRAIN = 0.00102; // per 16 ms: the full march costs 0.85 stamina, enough spare for one lift
const CONVOY_RECOVER = 0.0008; // per 16 ms while resting: 0.05 per second
const CONVOY_LIFT_COST = 0.12;
const CONVOY_RESUME = 0.2;

export async function runConvoyEscort(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Fighting Withdrawal',
      hint: 'Hold W to advance · release on flare or to rest · I (arms up) to lift a straggler'
    });
    let progress = 0;
    let stamina = 1;
    let marching = false;
    let winded = false;
    let flareActive = false;
    let stragglerNeeded = false;
    let ldrBonus = 0;

    ui.main.innerHTML = `<div class="mg-hike-bar"><div class="mg-hike-fill" id="mg-hike-fill"></div></div>`;
    const fill = ui.main.querySelector('#mg-hike-fill');

    const loop = createLoop({
      onTick: (_, elapsed, dt) => {
        if (marching && !flareActive) {
          progress += 0.12 * (dt / 16);
          stamina -= CONVOY_DRAIN * (dt / 16);
          fill.style.width = `${Math.min(100, progress)}%`;
        } else if (!flareActive) {
          stamina = Math.min(1, stamina + CONVOY_RECOVER * (dt / 16));
        }
        if (stamina <= 0) {
          stamina = 0;
          marching = false;
          winded = true;
          ui.hint.textContent = 'Out of breath. Catch it, then hold W again.';
        } else if (winded && stamina >= CONVOY_RESUME) {
          winded = false;
          if (!flareActive) ui.hint.textContent = 'Breath caught. Hold W to advance.';
        }
        setMeter(ui, stamina);
        if (ui.progress) ui.progress.textContent = `${Math.max(0, Math.ceil((CONVOY_LIMIT_MS - elapsed) / 1000))} s left`;
        if (progress >= 100) finish();
        else if (elapsed >= CONVOY_LIMIT_MS) finish(true);
      }
    });

    let flareTimer = setInterval(() => {
      if (Math.random() > 0.55) {
        flareActive = true;
        marching = false;
        ui.hint.textContent = 'FLARE — FREEZE!';
        setTimeout(() => {
          flareActive = false;
          ui.hint.textContent = 'Hold W to advance · I to lift a straggler';
        }, 1500);
      }
    }, 4500);

    let stragglerTimer = setInterval(() => {
      if (Math.random() > 0.6) {
        stragglerNeeded = true;
        ui.hint.textContent = touchCopy('Marine falling out! Press I to lift him (+LDR, -stamina)');
      }
    }, 6000);

    const unbind = bindKeys(['KeyW', 'KeyI'], (code) => {
      if (code === 'KeyW' && stamina > 0 && !winded && !flareActive) marching = true;
      if (code === 'KeyI' && stragglerNeeded) {
        stragglerNeeded = false;
        stamina -= CONVOY_LIFT_COST;
        ldrBonus += 1;
        ui.hint.textContent = 'Good leadership. Keep the column moving.';
      }
    });
    const onKeyUp = (e) => { if (e.code === 'KeyW') marching = false; };
    window.addEventListener('keyup', onKeyUp);

    function finish(timedOut = false) {
      clearInterval(flareTimer);
      clearInterval(stragglerTimer);
      loop.stop();
      unbind();
      window.removeEventListener('keyup', onKeyUp);
      const score = timedOut
        ? Math.min(0.45, 0.35 * (progress / 100) + ldrBonus * 0.04)
        : Math.min(1, 0.75 + ldrBonus * 0.08);
      ui.dispose();
      resolve(buildActivityResult(score, ['endurance', 'leadership'], { progress, ldrBonus }));
    }

    setMeter(ui, 1);
    setProgress(ui, 0, 1);
  });
}

const BRIDGE_REPAIR_STEPS = [
  'Position truck',
  'Offload treadway',
  'Align first section',
  'Bolt sections',
  'Guide vehicles across'
];

export async function runBridgeRepair(container, character) {
  const r = await runClickSequence(container, {
    items: BRIDGE_REPAIR_STEPS,
    correctOrder: BRIDGE_REPAIR_STEPS,
    timeMs: 20000,
    title: 'Bridge Repair',
    hint: 'Assemble treadway sections before the column is cut off'
  });
  return buildActivityResult(r.score, ['intelligence', 'strength'], r);
}

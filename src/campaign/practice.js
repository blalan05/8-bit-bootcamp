/**
 * Free-time practice at depot training areas. Unlocks once that area's training day is done;
 * not graded, nothing saved. The game runs until the player falls out.
 */
import { runDrillCadence } from './activities/drillCadence/drillCadenceTest.js';
import { runMcmapSpar } from './activities/mcmap/mcmapSpar.js';

export const PRACTICE_SPOTS = [
  { id: 'drill', locationName: 'Parade Deck', unlockDay: 'w2d2', title: 'Drill Practice', run: runDrillCadence },
  { id: 'mcmap', locationName: 'MCMAP Pit', unlockDay: 'w3d2', title: 'MCMAP Practice', run: runMcmapSpar }
];

/** Practice spots this character has unlocked. */
export function getPracticeSpots(character) {
  const done = character?.campaign?.completed ?? {};
  return PRACTICE_SPOTS.filter(s => done[s.unlockDay]);
}

/**
 * Run a practice session in its own overlay.
 * @param {object} character
 * @param {typeof PRACTICE_SPOTS[number]} spot
 */
export async function runPractice(character, spot) {
  const overlay = document.createElement('div');
  overlay.className = 'menu-overlay';
  overlay.innerHTML = `
    <div class="menu-panel recruiter-panel campaign-panel">
      <h2 class="menu-title">${spot.title}</h2>
      <p class="menu-subtitle">${spot.locationName} · free time, not graded</p>
      <div class="recruiter-body"></div>
    </div>`;
  document.body.appendChild(overlay);
  try {
    await spot.run(overlay.querySelector('.recruiter-body'), character, { practice: true });
  } finally {
    overlay.remove();
  }
}

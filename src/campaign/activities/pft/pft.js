/**
 * Physical Fitness Test (boot camp): pull-ups, plank, then the 3-mile run, each scored on a
 * 100-point scale like the real PFT (300 max; 1st class from 235). Deployment campaigns reuse
 * this activity as a force march / run, so outside boot camp only the pacing run is played.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { getCampaignForCharacter } from '../../../campaigns/campaignRegistry.js';
import { PullupScene } from '../../../recruiter/pullupScene.js';
import { runPullupMiniGame } from '../../../recruiter/pullupTest.js';
import { runPlank } from './pftPlank.js';
import { runPaceRun, formatClock, RUN_MILES } from './pftRun.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function pullupPoints(reps) {
  if (reps >= 10) return 100;
  if (reps >= 3) return Math.round(40 + (reps - 3) * 60 / 7);
  return reps * 13;
}

export function plankPoints(realSec) {
  if (realSec >= 225) return 100;
  if (realSec >= 63) return Math.round(40 + (realSec - 63) / 162 * 60);
  return Math.round(realSec / 63 * 30);
}

export function runPoints(realSec) {
  if (realSec <= 1080) return 100;
  if (realSec <= 1680) return Math.round(100 - (realSec - 1080) / 600 * 60);
  return Math.round(clamp(40 - (realSec - 1680) / 300 * 40, 0, 40));
}

function pftClass(total) {
  if (total >= 235) return '1st Class';
  if (total >= 200) return '2nd Class';
  if (total >= 150) return '3rd Class';
  return 'Fail';
}

/** Show a card in the activity body and wait for its button (or Enter). */
function card(container, html, button) {
  return new Promise(resolve => {
    container.innerHTML = `<div class="pft-card">${html}<div class="recruiter-actions"><button type="button" class="btn btn-primary" id="pft-go">${button}</button></div></div>`;
    const go = () => {
      window.removeEventListener('keydown', onKey);
      container.innerHTML = '';
      resolve();
    };
    const onKey = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    window.addEventListener('keydown', onKey);
    container.querySelector('#pft-go').addEventListener('click', go, { once: true });
  });
}

function tallyHtml(rows) {
  return `<div class="recruiter-results">${rows.map(([label, value, pts]) =>
    `<div class="recruiter-result-row"><span>${label}</span><span>${value}${pts !== undefined ? ` · <strong>${pts}</strong> pts` : ''}</span></div>`).join('')}</div>`;
}

const splitText = splits => splits.map((s, i) => formatClock(s - (splits[i - 1] ?? 0))).join(' / ');

async function runMarchOnly(container, character, dayMeta) {
  const r = await runPaceRun(container, character, { title: dayMeta?.title ?? 'Force March', label: 'march' });
  const target = r.sustainPace * RUN_MILES * 60;
  const score = clamp(1 - (r.realSeconds - target * 0.95) / (target * 0.45), 0, 1);
  const stats = r.helped ? ['endurance', 'leadership'] : ['endurance'];
  return buildActivityResult(score, stats, { time: r.realSeconds, splits: r.splits, helped: r.helped });
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @param {object} [dayMeta]
 */
export async function runPaceRunner(container, character, dayMeta) {
  if (!getCampaignForCharacter(character)?.usesRecruiter) return runMarchOnly(container, character, dayMeta);

  await card(container, `
    <div class="mg-title">Event 1 of 3: Pull-ups</div>
    <p class="recruiter-copy">Dead hang, chin over the bar, all the way back down. Same rhythm as your IST: <strong>I</strong> pull, <strong>L</strong> at the top, <strong>K</strong> at full hang.</p>`, 'Mount the bar');
  const scene = new PullupScene(container, character);
  const pull = await runPullupMiniGame(scene, character);
  scene.dispose();
  const pullPts = pullupPoints(pull.reps);

  await card(container, `
    <div class="mg-title">Event 2 of 3: Plank</div>
    ${tallyHtml([['Pull-ups', `${pull.reps} reps`, pullPts]])}
    <p class="recruiter-copy">Forearms down, body in a straight line. The D.I. is watching your hips: <strong>W</strong> up, <strong>S</strong> down.</p>`, 'Get in position');
  const plank = await runPlank(container, character);
  const plankPts = plankPoints(plank.realSeconds);

  await card(container, `
    <div class="mg-title">Event 3 of 3: 3-Mile Run</div>
    ${tallyHtml([['Pull-ups', `${pull.reps} reps`, pullPts], ['Plank', formatClock(plank.realSeconds), plankPts]])}
    <p class="recruiter-copy">Alternate <strong>A</strong> / <strong>D</strong>; your rhythm is your pace. The D.I. runs your target pace. Even splits beat a fast first mile.</p>`, 'Step to the line');
  const run = await runPaceRun(container, character, { title: '3-Mile Run', label: 'run' });
  const runPts = runPoints(run.realSeconds);

  const total = pullPts + plankPts + runPts;
  await card(container, `
    <div class="mg-title">PFT: ${total} / 300 · ${pftClass(total)}</div>
    ${tallyHtml([
      ['Pull-ups', `${pull.reps} reps`, pullPts],
      ['Plank', formatClock(plank.realSeconds), plankPts],
      ['3-Mile Run', formatClock(run.realSeconds), runPts],
      ['Mile splits', splitText(run.splits)],
      ...(run.helped === null ? [] : [['Recruit who fell out', run.helped ? 'You paced him in' : 'You left him']])
    ])}`, 'Continue');

  const stats = run.helped ? ['endurance', 'strength', 'leadership'] : ['endurance', 'strength'];
  return buildActivityResult(total / 300, stats, {
    total, pftClass: pftClass(total), reps: pull.reps, plank: plank.realSeconds, run: run.realSeconds,
    splits: run.splits, helped: run.helped
  });
}

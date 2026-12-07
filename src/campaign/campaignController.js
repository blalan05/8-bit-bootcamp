import { saveSlot, deleteSlot } from '../character/saveSlots.js';
import {
  ensureCampaign,
  advanceCampaignDay,
  isSideQuestDone,
  graduateCampaign,
  isGraduated,
  isIronman,
  consumeRecycleToken,
  setHydration
} from './campaignState.js';
import {
  getWeek,
  getDayDefinition,
  getAvailableSideQuests,
  isCampaignComplete,
  findLocation
} from './campaignData.js';
import {
  showSchedule, showWeekComplete, showComingSoon, showGraduation, showRecycled, showRunEnd,
  showTheaterTransition, showPromotion, showMeritoriousBoard
} from './scheduleUI.js';
import { getCampaignMapName, getCampaignMapNameForWeek, getTheaterTransitionForWeek, getCampaignForCharacter } from '../campaigns/campaignRegistry.js';
import { runActivity } from './runActivity.js';
import { offerSideQuest } from './sideQuests/sideQuestRegistry.js';
import { awardGrit } from './metaProgress.js';
import { ensureRank, evaluateOperationPromotion, evaluateMeritoriousPfc, getRankDuty } from './rank.js';
import { getActivity } from './activityRegistry.js';
import { runZeroEncounter } from './zeroEncounter.js';
import { getPracticeSpots, runPractice } from './practice.js';
import { runSickCall, showSevereAilment, severeLabel } from './ailments.js';
import { runActivityHazards } from './activityHazards.js';

/** Leadership event run right after pinning on NCO rank. */
const PROMOTION_EVENTS = { cpl: 'fireteamOrders', sgt: 'squadOrders' };

export const PROXIMITY_THRESHOLD = 8;

/** Chance per boot camp day that a D.I. stops you on the walk ("ZEEEERRROOO!"). */
const ZERO_CHANCE = 0.35;
const ZERO_WALK_MS = [3000, 8000];
/** `?zero=always` in dev: every walk gets stopped quickly, for testing. */
const ZERO_ALWAYS = import.meta.env?.DEV && new URLSearchParams(window.location.search).get('zero') === 'always';

/**
 * Orchestrates the boot camp day loop: schedule -> walk -> activity -> advance -> save.
 */
export class CampaignController {
  /**
   * @param {object} options
   * @param {object} options.character
   * @param {number} options.slotIndex
   * @param {import('../playerCharacter/player.js').Player} options.player
   * @param {object} options.parsedMap
   * @param {{ update: Function }} options.recruitHUD
   * @param {import('./hydration.js').HydrationSystem} [options.hydrationSystem]
   * @param {() => void} [options.onRunEnd]
   * @param {(mapName: string) => object | Promise<object>} [options.onMapChange]
   */
  constructor({ character, slotIndex, player, parsedMap, recruitHUD, hydrationSystem, onRunEnd, onMapChange }) {
    this.character = ensureRank(ensureCampaign(character));
    this.slotIndex = slotIndex ?? character.slotIndex ?? 0;
    this.player = player;
    this.parsedMap = parsedMap;
    this.recruitHUD = recruitHUD;
    this.hydrationSystem = hydrationSystem ?? null;
    this.onRunEnd = onRunEnd ?? null;
    this.onMapChange = onMapChange ?? null;
    this.currentMapName = getCampaignMapName(this.character);

    this.busy = false;
    this.runEnded = false;
    this.awaitingProximity = false;
    this.currentDayDef = null;
    this._activityResolve = null;

    this.promptEl = document.createElement('div');
    this.promptEl.className = 'activity-prompt';
    this.promptEl.innerHTML = `
      <span class="activity-prompt-text" id="activity-prompt-text"></span>
      <button type="button" class="btn btn-primary activity-prompt-btn" id="activity-prompt-btn">Begin</button>
    `;
    this.promptEl.style.display = 'none';
    document.body.appendChild(this.promptEl);

    this.promptTextEl = this.promptEl.querySelector('#activity-prompt-text');
    this.promptBtn = this.promptEl.querySelector('#activity-prompt-btn');
    this.promptBtn.addEventListener('click', () => this.triggerActivity());
    this._onPromptKey = (e) => {
      if (e.key === 'Enter' && this.promptEl.style.display !== 'none' && !this.busy) {
        this.triggerActivity();
      }
    };
    window.addEventListener('keydown', this._onPromptKey);

    this.practiceSpot = null;
    this.practiceEl = document.createElement('div');
    this.practiceEl.className = 'activity-prompt activity-prompt--practice';
    this.practiceEl.innerHTML = `
      <span class="activity-prompt-text"></span>
      <button type="button" class="btn btn-secondary activity-prompt-btn">Practice (P)</button>
    `;
    this.practiceEl.style.display = 'none';
    document.body.appendChild(this.practiceEl);
    this.practiceTextEl = this.practiceEl.querySelector('.activity-prompt-text');
    this.practiceEl.querySelector('button').addEventListener('click', () => this.triggerPractice());
    this._onPracticeKey = (e) => {
      if (e.code === 'KeyP' && this.practiceSpot && !this.busy && !document.querySelector('.menu-overlay')) {
        this.triggerPractice();
      }
    };
    window.addEventListener('keydown', this._onPracticeKey);
  }

  updateCharacter(character) {
    this.character = ensureCampaign(character);
    this.player.character = this.character;
    this.player.updateAppearance();
    this.recruitHUD.update(this.character);
    this.hydrationSystem?.updateCharacter(this.character);
    saveSlot(this.slotIndex, this.character);
  }

  async start() {
    if (isGraduated(this.character)) return;
    await this.dayLoop();
    if (this.runEnded) return;
    if (isCampaignComplete(this.character.campaign.week, this.character) && !isGraduated(this.character)) {
      await this.handleGraduation();
    }
  }

  async handleGraduation() {
    if (getCampaignForCharacter(this.character).usesRecruiter) {
      const board = evaluateMeritoriousPfc(this.character);
      this.updateCharacter(board.character);
      await showMeritoriousBoard(this.character, board);
    }
    const graduated = graduateCampaign(this.character);
    awardGrit(graduated, { graduated: true });
    await showGraduation(graduated);
    this.updateCharacter(graduated);
  }

  /**
   * Handle Ironman run failure. Returns true if the run ended.
   * @param {'performance'|'heat'|'medical'|'nd'} reason
   * @param {string} [detail] e.g. the ailment name for a medical drop
   */
  async handleRunFailure(reason, detail) {
    if (this.runEnded) return true;

    const tokens = this.character.campaign.recycleTokens ?? 0;
    if (tokens > 0) {
      let updated = consumeRecycleToken(this.character);
      if (reason === 'heat') {
        updated = setHydration(updated, 50);
      }
      this.updateCharacter(updated);
      await showRecycled(this.character, reason, detail);
      if (!this.awaitingProximity) {
        this.player.inputEnabled = true;
      }
      return false;
    }

    this.runEnded = true;
    this.busy = true;
    this.player.inputEnabled = false;
    this.hidePrompt();

    const gritEarned = awardGrit(this.character, { graduated: false });
    await showRunEnd(this.character, reason, gritEarned, detail);
    deleteSlot(this.slotIndex);
    this.onRunEnd?.();
    return true;
  }

  async dayLoop() {
    while (!isCampaignComplete(this.character.campaign.week, this.character) && !this.runEnded) {
      const weekDef = getWeek(this.character.campaign.week, this.character);
      if (!weekDef) break;

      if (!weekDef.days?.length) {
        await showComingSoon(weekDef);
        return;
      }

      const dayDef = getDayDefinition(
        this.character.campaign.week,
        this.character.campaign.dayInWeek,
        this.character
      );
      if (!dayDef) break;

      if (this.character.campaign.completed[dayDef.id]) {
        this.advanceDay(weekDef);
        continue;
      }

      await this.runSingleDay(dayDef, weekDef);
      if (this.runEnded) return;
    }
  }

  async runSingleDay(dayDef, weekDef) {
    this.busy = true;
    this.player.inputEnabled = false;

    await showSchedule(this.character, dayDef, weekDef);
    const ended = await this.morningSickCall();
    if (ended) return;
    this.hydrationSystem?.onNewDay();
    await this.hydrationSystem?.showBriefingIfNeeded();

    this.currentDayDef = dayDef;
    this.zeroPlan = this.rollZero();
    this.awaitingProximity = true;
    this.busy = false;
    this.player.inputEnabled = true;

    await new Promise(resolve => {
      this._activityResolve = resolve;
    });

    if (this.runEnded) return;

    const sideQuests = getAvailableSideQuests(
      this.character.campaign.week,
      this.character.campaign.dayInWeek,
      this.character
    );

    for (const sq of sideQuests) {
      if (!isSideQuestDone(this.character, sq.id)) {
        const updated = await offerSideQuest(this.character, sq);
        this.updateCharacter(updated);
      }
    }

    if (this.character.campaign.dayInWeek >= weekDef.days.length) {
      const ended = await this.runRankDuty(weekDef);
      if (ended) return;
    }

    const weekComplete = this.advanceDay(weekDef);
    if (weekComplete) {
      await showWeekComplete(weekDef, this.character);
      await this.maybePromote(weekDef);
      await this.maybeTransitionMap(weekDef.id);
    }
  }

  /** Ailments heal, worsen, or strike. Returns true if an Ironman run ended. */
  async morningSickCall() {
    const { character, severe } = await runSickCall(this.character);
    this.updateCharacter(character);
    if (!severe) return false;
    this.updateCharacter(await showSevereAilment(this.character, severe));
    if (!isIronman(this.character)) return false;
    return this.handleRunFailure('medical', severeLabel(severe));
  }

  /** End-of-operation duty for the Marine's billet. Returns true if an Ironman run ended. */
  async runRankDuty(weekDef) {
    const duty = getRankDuty(this.character, weekDef.id);
    if (!duty) return false;
    const updated = await runActivity(this.character, duty.activityId, {
      dayId: duty.dayId,
      title: `${duty.billet} Duty: ${getActivity(duty.activityId).title}`,
      stats: []
    });
    this.updateCharacter(updated);
    if (isIronman(this.character) && updated._lastResult?.grade === 'unsat') {
      return this.handleRunFailure('performance');
    }
    return false;
  }

  async maybePromote(weekDef) {
    const { character, promotion } = evaluateOperationPromotion(this.character, weekDef);
    if (!promotion) return;
    this.updateCharacter(character);
    await showPromotion(this.character, promotion);

    const eventId = PROMOTION_EVENTS[promotion.to.id];
    if (eventId) {
      const updated = await runActivity(this.character, eventId, { dayId: `promo_${eventId}` });
      this.updateCharacter(updated);
    }
  }

  async maybeTransitionMap(completedWeekId) {
    const nextWeek = this.character.campaign.week;
    const newMapName = getCampaignMapNameForWeek(this.character, nextWeek);
    if (!this.onMapChange || newMapName === this.currentMapName) return;

    const transition = getTheaterTransitionForWeek(this.character, nextWeek);
    if (transition) {
      await showTheaterTransition(transition);
    }

    const parsedMap = await this.onMapChange(newMapName);
    if (parsedMap) {
      this.parsedMap = parsedMap;
      this.currentMapName = newMapName;
    }
  }

  advanceDay(weekDef) {
    const { character, weekComplete } = advanceCampaignDay(
      this.character,
      weekDef.days.length
    );
    this.updateCharacter(character);
    return weekComplete;
  }

  updateProximity() {
    if (!this.awaitingProximity || this.busy || !this.currentDayDef || this.runEnded) {
      this.hidePrompt();
      this.setPracticeSpot(null);
      return;
    }
    this.setPracticeSpot(this.nearbyPracticeSpot());

    const loc = findLocation(this.parsedMap, this.currentDayDef.locationName);
    if (!loc) {
      this.hidePrompt();
      return;
    }

    const dist = Math.hypot(
      this.player.position.x - loc.x,
      this.player.position.z - loc.z
    );

    if (dist <= PROXIMITY_THRESHOLD) {
      this.showPrompt(this.currentDayDef);
    } else {
      this.hidePrompt();
    }
    this.tickZero(dist);
  }

  /** An unlocked practice area the player is standing at, other than today's destination. */
  nearbyPracticeSpot() {
    for (const spot of getPracticeSpots(this.character)) {
      if (spot.locationName === this.currentDayDef.locationName) continue;
      const loc = findLocation(this.parsedMap, spot.locationName);
      if (loc && Math.hypot(this.player.position.x - loc.x, this.player.position.z - loc.z) <= PROXIMITY_THRESHOLD) return spot;
    }
    return null;
  }

  setPracticeSpot(spot) {
    if (spot === this.practiceSpot) return;
    this.practiceSpot = spot;
    if (spot) this.practiceTextEl.textContent = `${spot.title} — ${spot.locationName} (free time, not graded)`;
    this.practiceEl.style.display = spot ? 'flex' : 'none';
  }

  async triggerPractice() {
    const spot = this.practiceSpot;
    if (!spot || this.busy || this.runEnded) return;
    this.busy = true;
    this.player.target = null;
    this.player.inputEnabled = false;
    this.setPracticeSpot(null);
    try {
      await runPractice(this.character, spot);
    } finally {
      this.busy = false;
      this.player.inputEnabled = true;
    }
  }

  /** Boot camp only: maybe a D.I. stops you somewhere on today's walk. */
  rollZero() {
    if (!getCampaignForCharacter(this.character).usesRecruiter || isGraduated(this.character)) return null;
    if (!ZERO_ALWAYS && Math.random() >= ZERO_CHANCE) return null;
    const [min, max] = ZERO_ALWAYS ? [1000, 1000] : ZERO_WALK_MS;
    return { walkMs: min + Math.random() * (max - min), walked: 0, last: 0 };
  }

  tickZero(dist) {
    const plan = this.zeroPlan;
    if (!plan) return;
    const now = performance.now();
    const dt = plan.last ? Math.min(100, now - plan.last) : 0;
    plan.last = now;
    const walking = this.player.target && this.player.inputEnabled && !this.player.paused
      && !document.querySelector('.menu-overlay');
    if (!walking || dist <= PROXIMITY_THRESHOLD * 1.5) return;
    plan.walked += dt;
    if (plan.walked >= plan.walkMs) this.triggerZero();
  }

  async triggerZero() {
    this.zeroPlan = null;
    this.busy = true;
    const target = this.player.target;
    this.player.target = null;
    this.player.inputEnabled = false;
    this.hidePrompt();

    const updated = await runZeroEncounter(this.character, { locationName: this.currentDayDef?.locationName });
    this.updateCharacter(updated);

    this.busy = false;
    this.player.inputEnabled = true;
    if (target) this.player.walkTo(target.x, target.z);
  }

  showPrompt(dayDef) {
    this.promptTextEl.textContent = `${dayDef.title} — ${dayDef.locationName}`;
    this.promptEl.style.display = 'flex';
  }

  hidePrompt() {
    this.promptEl.style.display = 'none';
  }

  async triggerActivity() {
    if (!this.awaitingProximity || this.busy || !this.currentDayDef || this.runEnded) return;

    this.busy = true;
    this.awaitingProximity = false;
    this.player.inputEnabled = false;
    this.hidePrompt();

    const dayDef = this.currentDayDef;
    const updated = await runActivity(
      this.character,
      dayDef.activityId,
      {
        dayId: dayDef.id,
        title: dayDef.title,
        stats: dayDef.stats,
        briefing: dayDef.briefing,
        locationName: dayDef.locationName
      }
    );

    this.updateCharacter(updated);
    this.hydrationSystem?.postActivityDrain(dayDef.stats ?? []);

    const hazard = await runActivityHazards(this.character, dayDef, updated._lastResult);
    this.updateCharacter(hazard.character);
    if (hazard.runEnd) {
      const ended = await this.handleRunFailure(hazard.runEnd.reason, hazard.runEnd.label);
      if (ended) return;
    } else if (isIronman(this.character) && updated._lastResult?.grade === 'unsat') {
      const ended = await this.handleRunFailure('performance');
      if (ended) return;
    }

    this.currentDayDef = null;
    this.busy = false;

    if (this._activityResolve) {
      this._activityResolve();
      this._activityResolve = null;
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._onPromptKey);
    window.removeEventListener('keydown', this._onPracticeKey);
    this.promptEl.remove();
    this.practiceEl.remove();
  }
}

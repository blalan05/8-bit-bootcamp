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
import { grantKeepsake } from './keepsakes.js';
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

const withCampaign = (character, patch) => ({ ...character, campaign: { ...character.campaign, ...patch } });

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
    this.keepsakeSystem?.updateCharacter(this.character);
    // The slot of an ended run is already deleted; never write it back.
    if (!this.runEnded) saveSlot(this.slotIndex, this.character);
  }

  async start() {
    if (isGraduated(this.character)) return;
    this.busy = true;
    this.player.inputEnabled = false;
    if (await this.resolvePendingFailure()) return;
    await this.finishWeek();
    await this.dayLoop();
    if (!this.runEnded) this.busy = false;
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
    let graduated = graduateCampaign(this.character);
    if (getCampaignForCharacter(this.character).usesRecruiter) {
      graduated = grantKeepsake(graduated, 'ega', 'graduation');
    }
    // Save before the dialog so a reload can't award the grit twice.
    this.updateCharacter(graduated);
    awardGrit(graduated, { graduated: true });
    await showGraduation(graduated);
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
      } else {
        updated = withCampaign(updated, { pendingFailure: null });
      }
      this.updateCharacter(updated);
      await showRecycled(this.character, reason, detail);
      // Mid-walk the player gets control back; inside the day flow the controller keeps it.
      if (!this.busy) {
        this.player.inputEnabled = true;
      }
      return false;
    }

    this.runEnded = true;
    this.busy = true;
    this.player.inputEnabled = false;
    this.hidePrompt();

    deleteSlot(this.slotIndex);
    const gritEarned = awardGrit(this.character, { graduated: false });
    await showRunEnd(this.character, reason, gritEarned, detail);
    this.onRunEnd?.();
    return true;
  }

  /** Apply an Ironman failure that was recorded but not resolved before a reload. */
  async resolvePendingFailure() {
    const failure = this.character.campaign.pendingFailure;
    if (!failure) return false;
    return this.handleRunFailure(failure.reason, failure.detail ?? undefined);
  }

  /** Tag an Ironman UNSAT with its failure so both are saved together. */
  withGradeFailure(character) {
    if (!isIronman(character) || character._lastResult?.grade !== 'unsat') return character;
    return withCampaign(character, { pendingFailure: { reason: 'performance', detail: null } });
  }

  /** In Ironman, record a final result immediately so reloading on the results screen can't undo it. */
  earlySave(prepare) {
    if (!isIronman(this.character)) return undefined;
    return (character) => this.updateCharacter(prepare(character));
  }

  async dayLoop() {
    while (!isCampaignComplete(this.character.campaign.week, this.character) && !this.runEnded) {
      const weekDef = getWeek(this.character.campaign.week, this.character);
      if (!weekDef) break;

      if (!weekDef.days?.length) {
        await showComingSoon(weekDef);
        return;
      }

      // Days inserted into the schedule shift an older save's position. Settle any owed
      // aftermath by id, then go back for the first day that has no result.
      const { completed, pendingAftermath, dayInWeek } = this.character.campaign;
      const owed = pendingAftermath && weekDef.days.find(d => d.id === pendingAftermath);
      if (owed && completed[owed.id]) {
        this.busy = true;
        this.player.inputEnabled = false;
        if (await this.runAftermath(owed)) return;
      }
      const missed = weekDef.days.slice(0, dayInWeek - 1).findIndex(d => !completed[d.id]);
      if (missed >= 0) this.updateCharacter(withCampaign(this.character, { dayInWeek: missed + 1 }));

      const dayDef = getDayDefinition(
        this.character.campaign.week,
        this.character.campaign.dayInWeek,
        this.character
      );
      if (!dayDef) break;

      if (this.character.campaign.completed[dayDef.id]) {
        // Reloaded after this day's activity: finish whatever was still owed.
        this.busy = true;
        this.player.inputEnabled = false;
        await this.finishDay(weekDef);
        if (this.runEnded) return;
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
    await this.finishDay(weekDef);
  }

  async finishDay(weekDef) {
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

    if (this.advanceDay(weekDef)) await this.finishWeek();
  }

  /** Week wrap-up. Each step stays saved as pending until done, so a reload resumes it. */
  async finishWeek() {
    const weekId = this.character.campaign.pendingWeek;
    if (weekId == null) return;
    const weekDef = getWeek(weekId, this.character);
    if (weekDef) {
      if (!this.character.campaign.pendingWeekPromoted) {
        await showWeekComplete(weekDef, this.character);
        await this.maybePromote(weekDef);
      }
      const eventId = this.character.campaign.pendingPromoEvent;
      if (eventId) {
        const updated = await runActivity(this.character, eventId, { dayId: `promo_${eventId}` });
        this.updateCharacter(withCampaign(updated, { pendingPromoEvent: null }));
      }
      await this.maybeTransitionMap(weekDef.id);
    }
    this.updateCharacter(withCampaign(this.character, {
      pendingWeek: null, pendingWeekPromoted: false, pendingPromoEvent: null
    }));
  }

  /** Ailments heal, worsen, or strike. Returns true if an Ironman run ended. */
  async morningSickCall() {
    const { character, severe } = await runSickCall(this.character);
    const fatal = severe && isIronman(character);
    this.updateCharacter(fatal
      ? withCampaign(character, { pendingFailure: { reason: 'medical', detail: severeLabel(severe) } })
      : character);
    if (!severe) return false;
    this.updateCharacter(await showSevereAilment(this.character, severe));
    return this.resolvePendingFailure();
  }

  /** End-of-operation duty for the Marine's billet. Returns true if an Ironman run ended. */
  async runRankDuty(weekDef) {
    const duty = getRankDuty(this.character, weekDef.id);
    if (!duty) return false;
    const updated = await runActivity(this.character, duty.activityId, {
      dayId: duty.dayId,
      title: `${duty.billet} Duty: ${getActivity(duty.activityId).title}`,
      stats: [],
      onResult: this.earlySave(c => this.withGradeFailure(c))
    });
    this.updateCharacter(this.withGradeFailure(updated));
    return this.resolvePendingFailure();
  }

  async maybePromote(weekDef) {
    const { character, promotion } = evaluateOperationPromotion(this.character, weekDef);
    this.updateCharacter(withCampaign(character, {
      pendingWeekPromoted: true,
      pendingPromoEvent: promotion ? PROMOTION_EVENTS[promotion.to.id] ?? null : null
    }));
    if (promotion) await showPromotion(this.character, promotion);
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
    this.updateCharacter(weekComplete ? withCampaign(character, { pendingWeek: weekDef.id }) : character);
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
    const prepare = c => withCampaign(c, { pendingAftermath: dayDef.id });
    const updated = await runActivity(
      this.character,
      dayDef.activityId,
      {
        dayId: dayDef.id,
        title: dayDef.title,
        stats: dayDef.stats,
        briefing: dayDef.briefing,
        locationName: dayDef.locationName,
        onResult: this.earlySave(prepare)
      }
    );

    this.updateCharacter(prepare(updated));
    if (await this.runAftermath(dayDef)) return;

    this.currentDayDef = null;
    this.busy = false;

    if (this._activityResolve) {
      this._activityResolve();
      this._activityResolve = null;
    }
  }

  /** Drain, hazards and Ironman consequences after a day's activity. Returns true if the run ended. */
  async runAftermath(dayDef) {
    const result = this.character.campaign.completed[dayDef.id] ?? this.character._lastResult;
    await this.hydrationSystem?.postActivityDrain(dayDef.stats ?? []);
    if (this.runEnded) return true;

    const hazard = await runActivityHazards(this.character, dayDef, result);
    let pendingFailure = null;
    if (hazard.runEnd) pendingFailure = { reason: hazard.runEnd.reason, detail: hazard.runEnd.label ?? null };
    else if (isIronman(this.character) && result?.grade === 'unsat') pendingFailure = { reason: 'performance', detail: null };
    this.updateCharacter(withCampaign(hazard.character, { pendingAftermath: null, pendingFailure }));
    return this.resolvePendingFailure();
  }

  dispose() {
    window.removeEventListener('keydown', this._onPromptKey);
    window.removeEventListener('keydown', this._onPracticeKey);
    this.promptEl.remove();
    this.practiceEl.remove();
  }
}

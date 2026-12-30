/**
 * Builders for the Medal of Honor expeditions. They expand compact authoring rows into the
 * same operation / day / side quest schema the other campaigns use.
 */

/** Stats trained by each reused activity, used when a day does not list its own. */
const DEFAULT_STATS = {
  shipOut: ['leadership', 'intelligence'],
  fieldStrip: ['intelligence', 'dexterity'],
  supplyRun: ['endurance', 'strength'],
  buddyAid: ['intelligence'],
  fieldMedic: ['intelligence'],
  carryWounded: ['strength', 'endurance'],
  nightWatch: ['dexterity', 'intelligence'],
  sentryPost: ['intelligence', 'leadership'],
  pointMan: ['intelligence', 'dexterity'],
  steadyAim: ['dexterity', 'intelligence'],
  rifleQual: ['dexterity', 'intelligence'],
  foxholeDig: ['strength', 'endurance'],
  mortarBracket: ['intelligence', 'dexterity'],
  cannonBattery: ['intelligence', 'dexterity'],
  incomingArtillery: ['dexterity', 'endurance'],
  bunkerRepair: ['strength', 'intelligence'],
  beachLanding: ['dexterity', 'endurance'],
  flagRaising: ['leadership', 'dexterity'],
  convoyEscort: ['endurance', 'leadership'],
  medevacSmoke: ['leadership', 'intelligence'],
  wallBreach: ['dexterity', 'strength'],
  iedSweep: ['dexterity', 'intelligence'],
  turretGunner: ['dexterity', 'intelligence'],
  checkpointSearch: ['intelligence', 'dexterity'],
  gasAlarm: ['dexterity', 'intelligence'],
  jungleAmbush: ['dexterity', 'intelligence'],
  bayonetCourse: ['strength', 'dexterity'],
  highObstacle: ['strength', 'dexterity'],
  obstacleCourse: ['dexterity', 'endurance'],
  obstacleRun: ['dexterity', 'leadership'],
  humpPrep: ['endurance', 'leadership'],
  paceRunner: ['endurance'],
  landNav: ['intelligence', 'endurance'],
  nightMove: ['dexterity'],
  writeLetter: ['intelligence', 'leadership'],
  mailCall: ['leadership', 'intelligence'],
  missionBriefing: ['leadership'],
  campaignHonors: ['leadership']
};

/**
 * @param {string} prefix day id prefix, e.g. 'mk' gives 'mk1d1'
 * @param {{ name: string, theme: string, days: [string, string, string, string][], quest?: object }[]} operations
 *   Each day row is [title, locationName, activityId, briefing].
 */
export function buildOperations(prefix, operations) {
  return operations.map((op, i) => {
    const id = i + 1;
    const week = {
      id,
      name: op.name,
      theme: `Operation ${id} — ${op.theme}`,
      days: op.days.map(([title, locationName, activityId, briefing], d) => ({
        id: `${prefix}${id}d${d + 1}`,
        title,
        briefing: `Report to ${locationName}. ${briefing}`,
        locationName,
        activityId,
        stats: DEFAULT_STATS[activityId] ?? ['leadership']
      }))
    };
    if (op.quest) {
      week.sideQuests = [{
        id: `${prefix}${id}_${op.quest.id}`,
        title: op.quest.title,
        availableAfterDay: op.quest.after ?? 1,
        locationName: op.quest.locationName,
        questId: op.quest.id
      }];
    }
    return week;
  });
}

/**
 * One-question dialogue quest. Choices run best to worst: [text, reply].
 * @param {object} q
 * @param {string} q.stat stat raised by the best choice
 */
export function buildQuest({ id, title, locationName, after = 1, say, prompt, stat = 'leadership', choices }) {
  const rewards = [{ readiness: 5, stat: 1, statKey: stat }, { readiness: 3 }, { readiness: 1 }];
  return {
    id,
    title,
    locationName,
    after,
    script: [
      { say },
      { ask: { prompt, choices: choices.map(([text, reply], i) => ({ text, reward: rewards[i], say: reply })) } }
    ]
  };
}

/** Intro copy for reused activities whose stock wording belongs to another theater. */
const SHARED_COPY = {
  missionBriefing: {
    title: 'The Citation',
    tagline: 'the citation',
    intro: 'Read the official Medal of Honor citation for this action.',
    beginLabel: 'Read the Citation'
  },
  convoyEscort: { tagline: 'keep the column moving' },
  incomingArtillery: { tagline: 'take cover' },
  paceRunner: { tagline: 'hold the pace' },
  steadyAim: { tagline: 'steady your aim' },
  rifleQual: { tagline: 'aimed fire' },
  supplyRun: { tagline: 'load the supplies' },
  shipOut: { tagline: 'check your kit' },
  obstacleRun: {
    tagline: 'move as a team',
    intro: 'Move through with your team. Press each key when its box turns <strong>green</strong>. After the low wall, the wire and the high wall, turn and press <strong>Space</strong> on green to help the next man. At the high wall a buddy boosts you. The team is done when the last man crosses.'
  }
};

/**
 * Assemble one expedition from its authored parts.
 * The Navy Cross (1919) and Silver Star (1932) did not exist before World War I,
 * so earlier expeditions pass their own `honors`.
 */
export function buildExpedition(def) {
  const { prefix, operations, veteran, footer, honors = ['Navy Cross', 'Silver Star'], activityCopy, ...rest } = def;
  const weeks = buildOperations(prefix, operations);
  const quests = operations.flatMap((op, i) => op.quest
    ? [{ ...op.quest, storageId: weeks[i].sideQuests[0].id }]
    : []);
  const { recipient } = def;
  return {
    status: 'available',
    usesRecruiter: false,
    series: 'moh',
    periodLabel: 'Operation',
    unitLabel: 'Marine',
    mapHint: 'Move to the marked location on the map. A prompt will appear when you arrive.',
    ...rest,
    activityCopy: { ...SHARED_COPY, ...activityCopy },
    weeks,
    quests,
    completion: {
      title: 'Medal of Honor Expedition',
      subtitle: `${recipient.action[0].toUpperCase()}${recipient.action.slice(1)}, ${recipient.date.split(' ').pop()}`,
      honors: [
        { min: 80, title: honors[0] },
        { min: 50, title: honors[1] },
        { min: 0, title: veteran }
      ],
      footer: `${footer} The citation is saved in your journal. Free roam or deploy again.`
    }
  };
}

import { scoreToGrade } from './campaignState.js';
import { runDrillCadence } from './activities/drillCadence/drillCadenceTest.js';
import { runCoreValues } from './activities/coreValues/coreValuesTest.js';
import { runIst } from './activities/ist/istTest.js';
import {
  runSteadyAim, runPaceRunner, runFieldStrip, runSwimStrokes,
  runGearShed, runLogTeamLift, runObstacleCourse, runObstacleRun
} from './activities/games/phaseAGames.js';
import {
  runLandNav, runBuddyAid, runMcmapSpar, runPugilDuel, runBayonetCourse,
  runKnowledgeExam, runInspection, runRifleQual, runNightMove
} from './activities/games/phaseBGames.js';
import {
  runHumpPrep, runReactionCourse, runCrucibleDay, runCrucibleNight,
  runReaperHike, runWarriorBreakfast, runGearTurnIn, runFinalDrill,
  runBilletBoard, runFamilyDay, runGraduationParade, runMissionBriefing, runCampaignHonors
} from './activities/games/phaseCGames.js';
import {
  runYellowFootprints, runProcessing, runBlackFriday
} from './activities/games/receivingGames.js';
import {
  runDressDrill, runHighObstacle, runRappelTower, runGasChamber,
  runNightCleanup, runWriteLetter, runMailCall, runFieldDay,
  runFootlockerInspection
} from './activities/games/dailyLifeGames.js';
import {
  runShipOut, runBeachLanding, runFoxholeDig, runMortarBracket,
  runNightWatch, runSupplyRun, runFieldMedic, runFlagRaising
} from './activities/games/wwiiGames.js';
import {
  runFrostbiteCheck, runWeaponsCold, runConvoyEscort, runBridgeRepair
} from './activities/games/koreaGames.js';
import {
  runIncomingArtillery, runBunkerRepair, runMedevacSmoke, runWallBreach
} from './activities/games/vietnamGames.js';
import {
  runIedSweep, runTurretGunner, runCheckpointSearch, runStatueTopple
} from './activities/games/iraqGames.js';
import {
  runCamelCaravan, runMutinyParley, runDerneCharge, runCannonBattery, runDerneColors
} from './activities/games/tripoliGames.js';
import {
  runGasAlarm, runJungleAmbush, runCrowdControl
} from './activities/games/expeditionGames.js';
import { runFireteamOrders, runSquadOrders } from './activities/games/leadershipGames.js';
import {
  runPointMan, runSentryPost, runCarryWounded, runNewGuy, runRunner, runActingTeamLeader,
  runSectorsOfFire, runBoundingOverwatch, runHeadCount, runSquadAttack, runSetDefense, runBriefTheSquad
} from './activities/games/rankDutyGames.js';

/** @type {Record<string, { title: string, subtitle: string, intro: string, beginLabel?: string, run: Function }>} */
export const ACTIVITY_REGISTRY = {
  drillCadence: {
    title: 'Close Order Drill',
    subtitle: 'Parade Deck — on the cadence',
    intro: 'Stand fast on the preparatory command; execute on the <strong>next step</strong> after the command of execution. At the halt: <strong>W</strong> Forward March · <strong>A</strong> Left Face · <strong>D</strong> Right Face · <strong>S</strong> About Face. On the march: <strong>J</strong> Column Left · <strong>L</strong> Column Right · <strong>I</strong> To the Rear · <strong>K</strong> Halt.',
    run: runDrillCadence
  },
  coreValues: {
    title: 'Core Values Class',
    subtitle: 'Lecture Hall — know the code',
    intro: 'Know the code: define the leadership traits, name a trait from its definition, and name the Core Values. Every answer sounds official, so you have to actually know it.',
    run: runCoreValues
  },
  ist: {
    title: 'Initial Strength Test',
    subtitle: 'Pull-up Bars — counted reps',
    intro: 'Press <strong>I</strong> to pull, <strong>L</strong> at chin-over-bar, <strong>K</strong> at full hang.',
    beginLabel: 'Get on the bar',
    run: runIst
  },
  steadyAim: {
    title: 'Snapping In',
    subtitle: 'Rifle Range — BRASS dry fire',
    intro: 'Dry fire with the PMI calling every shot. <strong>W A S D</strong> to centre the front sight post in the rear sight, <strong>hold Space</strong> at the natural pause of your breath (green) to steady the front sight post, then <strong>hold L</strong> to squeeze until the shot breaks with the post in the black. Let go of L early and you jerk the shot.',
    run: runSteadyAim
  },
  paceRunner: {
    title: 'PFT Baseline',
    subtitle: 'Pull-ups · plank · 3-mile run',
    intro: 'Pull-ups, plank, then the 3-mile run, scored like the real PFT (300 max). On the run, alternate <strong>A</strong> / <strong>D</strong>: your rhythm is your pace. Stay with the D.I. and save something for the final kick.',
    run: runPaceRunner
  },
  fieldStrip: {
    title: 'Weapons Maintenance',
    subtitle: 'Armoury — M16A4 field strip',
    intro: 'Clear, field strip, reassemble and functions check your M16A4 on the mat. <strong>A</strong> / <strong>D</strong> select a part (or click it), <strong>Space</strong> to work it. Wrong part costs time; touching a takedown pin before the weapon is cleared is a safety violation.',
    fieldIntro: 'Clear, field strip, reassemble and functions check the rifle on the mat. <strong>A</strong> / <strong>D</strong> select a part (or click it), <strong>Space</strong> to work it. Wrong part costs time; touching a takedown pin before the weapon is cleared is a safety violation.',
    fieldTagline: 'field strip',
    run: runFieldStrip
  },
  swimStrokes: {
    title: 'Swim Qualification',
    subtitle: 'Pool — tower, 50 m swim, tread water',
    intro: 'Three events in utilities. <strong>Tower:</strong> hold <strong>Space</strong> to take the abandon-ship position, <strong>D</strong> to step off on "GO!", and keep holding until you are under. <strong>Swim 50 m:</strong> pull with <strong>J</strong>/<strong>L</strong> (left/right arm), alternating at a steady rhythm. Rushing splashes and slows you. Your air runs down face-down: breathe with <strong>I</strong> just after a right-arm pull. Flip turn with <strong>W</strong> over the T at the far end. <strong>Tread water:</strong> hands and feet. Hold <strong>Space</strong> to scull and tap <strong>A</strong>/<strong>D</strong> for easy kicks to keep your mouth above the surface.',
    run: runSwimStrokes
  },
  gearShed: {
    title: 'Gear Shed',
    subtitle: 'Pool — deep end, one breath',
    intro: 'Go under in helmet, pack, flak and rifle. Shed the gear on one breath and surface with your rifle. <strong>Helmet:</strong> <strong>I</strong> reach the chinstrap, hold <strong>Space</strong> to unbuckle, <strong>I</strong> push it off. <strong>Pack:</strong> <strong>J</strong>/<strong>L</strong> pop the straps (pack before flak). <strong>Flak:</strong> <strong>K</strong> reach the Velcro, hold <strong>Space</strong> to rip it, <strong>K</strong> shrug it off. <strong>Surface:</strong> hold <strong>Space</strong> to grip the rifle and kick up with <strong>W</strong>. Calm is fast: rushing burns air.',
    fieldIntro: 'Go under in full kit. Shed the gear on one breath and surface with your rifle. <strong>Helmet:</strong> <strong>I</strong> reach the chinstrap, hold <strong>Space</strong> to unbuckle, <strong>I</strong> push it off. <strong>Pack:</strong> <strong>J</strong>/<strong>L</strong> pop the straps (pack before flak). <strong>Flak:</strong> <strong>K</strong> reach the Velcro, hold <strong>Space</strong> to rip it, <strong>K</strong> shrug it off. <strong>Surface:</strong> hold <strong>Space</strong> to grip the rifle and kick up with <strong>W</strong>. Calm is fast: rushing burns air.',
    fieldTagline: 'one breath, full kit',
    run: runGearShed
  },
  logTeamLift: {
    title: 'Log Drills',
    subtitle: 'Logs — five recruits, one log',
    intro: 'You are on the front end of the log. The D.I. calls the movement, the team counts the reps: move on the count. <strong>I</strong> lifts, <strong>K</strong> lowers (log up, right shoulder, overhead press, curls). Squats: <strong>S</strong> down, <strong>W</strong> up. Off-beat moves tilt the log; too much and it drops. When a teammate lags, <strong>Space</strong> sounds off and pulls the team back in step.',
    run: runLogTeamLift
  },
  obstacleCourse: {
    title: 'Obstacle Course',
    subtitle: 'Obstacle Course — run the lane on your own',
    intro: 'Your recruit runs on his own. At each obstacle a key box appears: press that key when it turns <strong>green</strong>. At the wire, the high wall and the rope, alternate the two keys shown to get through.',
    fieldIntro: 'Run the lane on your own. At each obstacle a key box appears: press that key when it turns <strong>green</strong>. At the wire, the high wall and the rope, alternate the two keys shown to get through.',
    fieldTagline: 'run the lane on your own',
    run: runObstacleCourse
  },
  obstacleRun: {
    title: 'Fire Team Course',
    subtitle: 'Obstacle Course — the same lane, now as a fire team',
    intro: 'The lane you ran alone, now with your fire team. Same green key boxes, plus the team: after the low wall, the wire and the high wall, turn and press <strong>Space</strong> on green to help the next man. At the high wall a buddy boosts you. The team is done when the last man crosses.',
    run: runObstacleRun
  },
  landNav: {
    title: 'Land Navigation',
    subtitle: 'Trail loop — azimuth and pace count',
    intro: 'Walk a four-leg compass course through the woods: turn to each azimuth (A / D), walk it on your pace count (W), box around obstacles, and record the right stake code (Space). Three of four to pass.',
    run: runLandNav
  },
  buddyAid: {
    title: 'Buddy Aid',
    subtitle: 'Field — care under fire',
    intro: 'Marines down under fire. Drag each one to cover (D), then read his wounds and treat them in MARCH order (1-5): tourniquet, airway, chest seal, pressure dressing, hypothermia wrap. Lose two and you fail.',
    run: runBuddyAid
  },
  mcmapSpar: {
    title: 'MCMAP Intro',
    subtitle: 'MCMAP Pit — Tan Belt',
    intro: 'Tan Belt in the pit. <strong>Training period</strong> first: the instructor demonstrates each technique, then you rep it by the numbers and at combat speed until you have it: <strong>J</strong> jab, <strong>L</strong> cross, <strong>K</strong> hook, <strong>I</strong> uppercut, <strong>W</strong> high block, <strong>S</strong> low block, <strong>Space</strong> back breakfall. Then the <strong>graded drill</strong>: strikes on his call, combos, blocks (do not flinch at feints) and breakfalls. Dexterity sets your timing; strength is your power; what you learned adds snap.',
    fieldIntro: 'Sustainment in the pit. <strong>Training period</strong> first: the instructor demonstrates each technique, then you rep it by the numbers and at combat speed until you have it: <strong>J</strong> jab, <strong>L</strong> cross, <strong>K</strong> hook, <strong>I</strong> uppercut, <strong>W</strong> high block, <strong>S</strong> low block, <strong>Space</strong> back breakfall. Then the <strong>graded drill</strong>: strikes on his call, combos, blocks (do not flinch at feints) and breakfalls. Dexterity sets your timing; strength is your power; what you learned adds snap.',
    fieldTagline: 'strikes, blocks, breakfalls',
    run: runMcmapSpar
  },
  pugilDuel: {
    title: 'Pugil Sticks',
    subtitle: 'Thunderdown — duel',
    intro: 'Bouts with padded sticks: one head strike or two body strikes is a kill. Watch his stick and block on green (<strong>W</strong> high, <strong>S</strong> low), then hit him while he is open: <strong>J</strong> body thrust, <strong>I</strong> head strike.',
    run: runPugilDuel
  },
  bayonetCourse: {
    title: 'Bayonet Course',
    subtitle: 'Assault lane — fixed bayonets',
    intro: 'Run the lane and kill every dummy with the right technique when its box turns green: <strong>J</strong> straight thrust · <strong>L</strong> slash · <strong>I</strong> butt stroke · <strong>K</strong> downward thrust · <strong>W</strong> over walls.',
    run: runBayonetCourse
  },
  knowledgeExam: {
    title: 'Knowledge Exam',
    subtitle: 'Lecture Hall — written exam',
    intro: 'All 11 General Orders word for word, then recruit knowledge: rank, history, leadership, your rifle. <strong>1</strong>–<strong>4</strong> answer, every question timed. Pass mark 80 percent.',
    run: runKnowledgeExam
  },
  inspection: {
    title: 'Uniform Inspection',
    subtitle: 'Barracks — Battalion Commander\'s inspection',
    intro: 'Square away your uniform in the mirror (<strong>W</strong> / <strong>S</strong> pick, <strong>Space</strong> fix), then stand fast: inspection arms, your rifle serial number, a knowledge question. Three gigs and you fail.',
    run: runInspection
  },
  rifleQual: {
    title: 'Table 1 Qualification',
    subtitle: 'Rifle Range — known distance course',
    intro: '20 shots from 200, 300 and 500 yards. Read the range flag and click windage with <strong>Q</strong> / <strong>E</strong>, align with <strong>W A S D</strong>, hold <strong>Space</strong> at the pause, squeeze with <strong>L</strong>, <strong>R</strong> to reload in rapid fire. Expert 88, Marksman 76; below that you are unqualified.',
    run: runRifleQual
  },
  nightMove: {
    title: 'Night Infiltration',
    subtitle: 'Night infiltration course — wire, tracers and flares',
    intro: 'Hold <strong>W</strong> to move, <strong>S</strong> to get lower, <strong>E</strong> to come up. Low crawl the wire, stay under the tracers, and freeze when the flare lights.',
    run: runNightMove
  },
  humpPrep: {
    title: 'Full Gear Hike',
    subtitle: 'Trail loop — interval, water, feet and your buddy',
    intro: 'Hold <strong>W</strong> to keep your interval, <strong>Q</strong> to drink. At the halts refill, fix your feet and rest. Carry a struggling buddy\'s rifle (<strong>I</strong>) before he falls out.',
    run: runHumpPrep
  },
  reactionCourse: {
    title: 'Reaction Course',
    subtitle: 'Fire team leader — plank puzzle',
    intro: 'Lead your team and the ammo can across the red pit. Planks only fit between stumps exactly their length apart: <strong>W A S D</strong> walk, <strong>I J K L</strong> pick up or lay a plank, <strong>Space</strong> the can, <strong>Enter</strong> ask the squad.',
    run: runReactionCourse
  },
  crucibleDay: {
    title: 'Crucible: Day Events',
    subtitle: 'Crucible Trail — Warrior Stations',
    intro: 'Three Warrior Stations on one energy bar: an ammo can resupply under wire, a four-man casualty carry in step, and the team wall. One MRE between stations: eat it or share it.',
    run: runCrucibleDay
  },
  crucibleNight: {
    title: 'Crucible: Night Events',
    subtitle: 'Crucible Trail — night movement in a squad file',
    intro: 'Hold <strong>W</strong> to keep contact with the glow tape ahead. Pass every hand signal back: <strong>I</strong> freeze, <strong>K</strong> take a knee, <strong>J</strong> danger area, <strong>L</strong> move out. Tap <strong>Space</strong> to stay awake.',
    run: runCrucibleNight
  },
  reaperHike: {
    title: 'The Reaper',
    subtitle: 'Crucible Trail — the last hill',
    intro: 'Hold <strong>W</strong> to climb. <strong>S</strong> braces you on the flat shelves, and walks you back down the steep. On the last pitch, hold <strong>I</strong> to haul the recruit who stalls.',
    run: runReaperHike
  },
  warriorBreakfast: {
    title: 'Warrior Breakfast',
    subtitle: 'Chow Hall — the meal nobody rushes',
    intro: 'Hold <strong>Space</strong> to take a serving as the pans come by. At the table, tap <strong>Space</strong> slowly. <strong>W</strong> goes back for seconds once.',
    run: runWarriorBreakfast
  },
  gearTurnIn: {
    title: 'Gear Turn-In',
    subtitle: 'Supply — sign for what you were issued',
    intro: '<strong>A</strong> / <strong>D</strong> pick from the mixed bag. <strong>Space</strong> sets a piece on the counter. <strong>E</strong> takes it back. <strong>1</strong>-<strong>5</strong> picks any open line. <strong>W</strong> signs it. If the bag is short, sign what you have.',
    run: runGearTurnIn
  },
  finalDrill: {
    title: 'Final Drill Eval',
    subtitle: 'Parade Deck — on the call',
    intro: 'Stand fast on the preparatory command. Execute on the <strong>next step</strong> after the command of execution. At the halt: <strong>A</strong> left, <strong>D</strong> right, <strong>S</strong> about, <strong>W</strong> march. On the march: <strong>J</strong> column left, <strong>L</strong> column right, <strong>I</strong> to the rear, <strong>K</strong> halt.',
    run: runFinalDrill
  },
  billetBoard: {
    title: "Battalion Commander's Inspection",
    subtitle: 'Company Office — inspection',
    intro: 'Wait until he finishes, then sound off with <strong>1</strong> to <strong>4</strong>. <strong>S</strong> looks back. Eyes front while the hatch is open.',
    run: runBilletBoard
  },
  familyDay: {
    title: 'Family Day',
    subtitle: 'Family Day — the depot',
    intro: '<strong>A</strong> and <strong>D</strong> walk. Your family follows. Stay close. At a stop, <strong>1</strong> to <strong>4</strong> answer. Be back at the gate before liberty ends.',
    run: runFamilyDay
  },
  graduationParade: {
    title: 'Graduation Parade',
    subtitle: 'Parade Deck — EGA ceremony',
    intro: 'Stand fast on the preparatory command. Execute on the <strong>next step</strong>. <strong>W</strong> march, <strong>K</strong> halt. On the march: <strong>D</strong> eyes right, <strong>A</strong> ready front. At the halt: <strong>S</strong> open ranks, <strong>Space</strong> receives the Eagle, Globe, and Anchor, <strong>D</strong> dismissed.',
    run: runGraduationParade
  },
  missionBriefing: {
    title: 'Mission Briefing',
    subtitle: 'Command Post — word from the line',
    intro: 'The unit gathers. Hear what comes next.',
    run: runMissionBriefing
  },
  campaignHonors: {
    title: 'Campaign Honors',
    subtitle: 'Honors Formation — battle streamer',
    intro: 'Final formation. <strong>I</strong> present arms · <strong>K</strong> order arms · <strong>D</strong> eyes right · <strong>W</strong> march · <strong>S</strong> halt · <strong>Enter</strong> as the streamer goes on the colors.',
    run: runCampaignHonors
  },
  fireteamOrders: {
    title: 'Take the Fireteam',
    subtitle: 'Fireteam Leader — three Marines',
    intro: 'You\'re a Corporal now. Make the calls a fireteam leader makes.',
    run: runFireteamOrders
  },
  squadOrders: {
    title: 'Take the Squad',
    subtitle: 'Squad Leader — three fireteams',
    intro: 'You\'re a Sergeant now. Twelve Marines, three team leaders, one plan.',
    run: runSquadOrders
  },
  pointMan: {
    title: 'Walk Point',
    subtitle: 'Rifleman duty — lead the column',
    intro: 'You\'re on point. Press <strong>S</strong> to halt the column on danger signs. Keep moving on a clear trail.',
    run: runPointMan
  },
  sentryPost: {
    title: 'Stand Your Post',
    subtitle: 'Rifleman duty — night sentry',
    intro: 'The line sleeps while you watch. Handle what comes to your post.',
    run: runSentryPost
  },
  carryWounded: {
    title: 'Carry the Wounded',
    subtitle: 'Rifleman duty — casualty carry',
    intro: 'A Marine is down. <strong>I</strong> lift · <strong>W</strong> move · <strong>S</strong> get down · <strong>K</strong> set him down at the aid station.',
    run: runCarryWounded
  },
  newGuy: {
    title: 'Square Away the New Guy',
    subtitle: 'Senior Marine duty — mentor a replacement',
    intro: 'A replacement just joined. Keep him alive long enough to learn.',
    run: runNewGuy
  },
  runner: {
    title: 'Runner',
    subtitle: 'Senior Marine duty — carry the message',
    intro: 'The word has to get through. Memorize the message, then deliver it word for word.',
    run: runRunner
  },
  actingTeamLeader: {
    title: 'Acting Team Leader',
    subtitle: 'Senior Marine duty — step up',
    intro: 'Your team leader is hit. Take charge on the command of execution.',
    run: runActingTeamLeader
  },
  sectorsOfFire: {
    title: 'Sectors of Fire',
    subtitle: 'Fireteam leader duty — site your Marines',
    intro: 'Place your three Marines so the team covers its sector with no gaps.',
    run: runSectorsOfFire
  },
  boundingOverwatch: {
    title: 'Bounding Overwatch',
    subtitle: 'Fireteam leader duty — fire and movement',
    intro: 'Move your fireteam in pairs: one covers, one moves. <strong>L</strong> fire · <strong>W</strong> move · <strong>S</strong> get down · <strong>K</strong> secure.',
    run: runBoundingOverwatch
  },
  headCount: {
    title: 'After Contact',
    subtitle: 'Fireteam leader duty — consolidate',
    intro: 'The shooting stopped. Consolidate your fireteam and report in the correct order.',
    run: runHeadCount
  },
  squadAttack: {
    title: 'Squad Attack',
    subtitle: 'Squad leader duty — three fireteams',
    intro: 'Take the hill with base of fire and maneuver.',
    run: runSquadAttack
  },
  setDefense: {
    title: 'Set the Defense',
    subtitle: 'Squad leader duty — build the position',
    intro: 'Night is coming. Build the squad\'s defense in the right order.',
    run: runSetDefense
  },
  briefTheSquad: {
    title: 'Brief the Squad',
    subtitle: 'Squad leader duty — pass the order',
    intro: 'The platoon commander gives you the order once. Twelve Marines need it exactly.',
    run: runBriefTheSquad
  },
  yellowFootprints: {
    title: 'Yellow Footprints',
    subtitle: 'Receiving Barracks — first formation',
    intro: 'Step off the bus onto the yellow footprints. Execute every barked command on time.',
    run: runYellowFootprints
  },
  processing: {
    title: 'Haircuts & Medical',
    subtitle: 'Medical — receiving pipeline',
    intro: 'Five receiving stations, back to back. <strong>Drag</strong> the clippers until you are bald · grab the hygiene gear the D.I. calls · <strong>Space</strong> to inject on the mark · follow the dental tech · draw your gear.',
    run: runProcessing
  },
  blackFriday: {
    title: 'Black Friday',
    subtitle: 'Barracks — D.I. pick-up',
    intro: 'Your Senior Drill Instructor takes charge. Respond with proper bearing.',
    run: runBlackFriday
  },
  dressDrill: {
    title: 'Dressing Drill',
    subtitle: 'Barracks — blouses ready, MOVE',
    intro: 'The D.I. calls each article in dressing order and counts down. <strong>Drag</strong> it onto the right spot on your body, then work it on (pull socks up, haul trousers up, thread the belt, button up, lace boots, square the cover) before <strong>ZERO</strong>, then freeze. He will make you <strong>UNDRESS</strong> and do it again, faster. EARS: "Open, sir!" EYEBALLS: "Click!"',
    run: runDressDrill
  },
  writeLetter: {
    title: 'Letter Home',
    subtitle: 'Barracks — first letter',
    intro: 'Compose your first letter home. Your tone and honesty matter.',
    fieldTagline: 'letter home',
    fieldIntro: 'Write home between missions. Be honest, be kind, and give nothing away to the enemy.',
    run: runWriteLetter
  },
  nightCleanup: {
    title: 'Fire Watch',
    subtitle: 'Squad Bay — 0200 to 0300',
    intro: 'You have the post. Walk the dark squad bay (<strong>A</strong>/<strong>D</strong>), shine your light on every rack (<strong>Space</strong>) and log the count. Scrub the scuffs off the deck (hold <strong>L</strong>) without waking anyone: let up when the noise climbs. Challenge anyone at the hatch (<strong>Space</strong>) and report properly. At 0255, wake your relief at the right rack (<strong>W</strong> top bunk, <strong>S</strong> bottom).',
    run: runNightCleanup
  },
  footlockerInspection: {
    title: 'Footlocker Inspection',
    subtitle: 'Barracks — square it away before the D.I. arrives',
    intro: 'Study the standard display card, then square away your footlocker while the D.I. works down the squad bay. Move with <strong>A</strong>/<strong>D</strong>/<strong>W</strong>/<strong>S</strong> (or click), hold <strong>Space</strong> to fix an item (roll, fold, cap, shine, lock), <strong>J</strong> to pick up and swap an item that is out of place. When he reaches your rack, hands off: every discrepancy left gets called out.',
    run: runFootlockerInspection
  },
  highObstacle: {
    title: 'High Obstacle Course',
    subtitle: 'Confidence Course — Stairway to Heaven and Slide for Life',
    intro: 'Climb a 30 ft log ladder: <strong>J</strong> (left hand) and <strong>L</strong> (right hand) when the box turns <strong>green</strong> as your sway brings that hand to the rung. Wrong hand or too early and you slip a rung. <strong>I</strong> swings you over the top, <strong>K</strong> climbs down. Then cross the pool hand over hand on the Slide for Life: steady <strong>J</strong>/<strong>L</strong>, because rushing makes you sway into the water.',
    fieldIntro: 'Climb the ladder: <strong>J</strong> (left hand) and <strong>L</strong> (right hand) when the box turns <strong>green</strong> as your sway brings that hand to the rung. Wrong hand or too early and you slip a rung. <strong>I</strong> swings you over the top, <strong>K</strong> climbs down. Then cross hand over hand: steady <strong>J</strong>/<strong>L</strong>, because rushing makes you sway and fall.',
    fieldTagline: 'climb, then cross',
    run: runHighObstacle
  },
  rappelTower: {
    title: 'Rappelling',
    subtitle: 'Rappell Course — controlled descent',
    intro: 'Down the tower in bounces: <strong>Space</strong> kick out, <strong>K</strong> release the brake hand as you swing out, <strong>K</strong> brake before your feet hit the wall. Call "ON RAPPEL" and "OFF RAPPEL" with <strong>Space</strong>.',
    fieldIntro: 'Down the wall in bounces: <strong>Space</strong> kick out, <strong>K</strong> release the brake hand as you swing out, <strong>K</strong> brake before your feet hit. Call "ON RAPPEL" and "OFF RAPPEL" with <strong>Space</strong>.',
    fieldTagline: 'controlled descent',
    run: runRappelTower
  },
  gasChamber: {
    title: 'Gas Chamber',
    subtitle: 'Gas Chamber — don, clear and check in 9 seconds',
    intro: 'Hold your breath (<strong>Space</strong>), seat the mask (<strong>E</strong>), straps (<strong>W</strong>), clear (<strong>C</strong>), check (<strong>K</strong>), breathe. Then break the seal, unmask and sound off before you walk out.',
    fieldIntro: 'Mask drill before the line. Hold your breath (<strong>Space</strong>), seat the mask (<strong>E</strong>), straps (<strong>W</strong>), clear (<strong>C</strong>), check (<strong>K</strong>), breathe. Then break the seal, unmask and sound off before you walk out.',
    fieldTagline: 'don, clear, and check',
    run: runGasChamber
  },
  mailCall: {
    title: 'Mail Call',
    subtitle: 'Barracks — names, then the box',
    intro: '<strong>Space</strong> sounds off only on your name. Then <strong>A</strong> / <strong>D</strong> face a Marine, <strong>Space</strong> hands a cookie, <strong>W</strong> closes the box. The one with no letter gets two.',
    fieldIntro: 'Mail catches up with the unit. <strong>Space</strong> sounds off only on your name. Then <strong>A</strong> / <strong>D</strong> face a Marine, <strong>Space</strong> hands a cookie, <strong>W</strong> closes the box. The one with no letter gets two.',
    run: runMailCall
  },
  fieldDay: {
    title: 'Field Day',
    subtitle: 'Barracks — white-glove clean',
    intro: 'Run the squad bay from behind the recruit. He runs on his own and turns at each end. <strong>A</strong> and <strong>D</strong> change lanes. Green MOP is a mess. Green RINSE is a bucket. Red AVOID is a footlocker, a rack, or another recruit. Three gigs fails.',
    run: runFieldDay
  },
  shipOut: {
    title: 'Ship Out',
    subtitle: 'Transport Ship — boats away',
    intro: '<strong>A</strong> and <strong>D</strong> pick from the pile. <strong>Space</strong> packs. What you need first comes out first: water, ammunition, first aid, comms. Then stand fast and <strong>Space</strong> on boats away.',
    run: runShipOut
  },
  beachLanding: {
    title: 'Beach Landing',
    subtitle: 'Landing Beach — Higgins boat assault',
    intro: 'Ride the Higgins boat in, hit the ramp on the cadence, and get off the beach.',
    run: runBeachLanding
  },
  foxholeDig: {
    title: 'Dig In',
    subtitle: 'Foxhole Line — shovel strokes',
    intro: 'Alternate <strong>J</strong> and <strong>L</strong> to dig your fighting position.',
    run: runFoxholeDig
  },
  mortarBracket: {
    title: 'Mortar Support',
    subtitle: 'Ridge — adjust fire',
    intro: 'Arrow keys adjust range and deflection. <strong>Space</strong> to fire each volley.',
    run: runMortarBracket
  },
  nightWatch: {
    title: 'Sniper Alley',
    subtitle: 'Jungle Patrol — night watch',
    intro: 'Press <strong>L</strong> on hostile movement. Do NOT fire on friendlies.',
    run: runNightWatch
  },
  supplyRun: {
    title: 'Supply Run',
    subtitle: 'Supply Dump — hump rations',
    intro: 'Load supplies in the correct order before the patrol moves out.',
    run: runSupplyRun
  },
  fieldMedic: {
    title: 'Field Medic',
    subtitle: 'Field Hospital — triage',
    intro: 'Triage casualties and execute field medicine in the correct order.',
    run: runFieldMedic
  },
  flagRaising: {
    title: 'Raising the Colors',
    subtitle: 'Mt. Suribachi — 23 February 1945',
    intro: 'Assemble the pipe, attach the flag, and hoist the colors on Suribachi. <strong>I</strong> heave · <strong>K</strong> secure · <strong>Enter</strong> colors up.',
    run: runFlagRaising
  },
  frostbiteCheck: {
    title: 'Frostbite Triage',
    subtitle: 'Aid Station — frozen casualties',
    intro: 'Treat frostbite casualties in the correct order before evac.',
    run: runFrostbiteCheck
  },
  weaponsCold: {
    title: 'Frozen Weapons',
    subtitle: 'Warming Tents — keep rifles firing',
    intro: 'Work the bolt and hand-warm the action. <strong>L</strong> bolt / dry-fire · <strong>J</strong> warm · <strong>K</strong> cycle · <strong>Enter</strong> rifle hot.',
    run: runWeaponsCold
  },
  convoyEscort: {
    title: 'Fighting Withdrawal',
    subtitle: 'Frozen Reservoir — attack in a different direction',
    intro: 'Hold <strong>W</strong> to advance the column. Freeze on flares. Press <strong>I</strong> to lift a straggler.',
    run: runConvoyEscort
  },
  bridgeRepair: {
    title: 'Bridge Repair',
    subtitle: 'Funchilin Pass — treadway assembly',
    intro: 'Assemble treadway sections in the correct order before the column is cut off.',
    run: runBridgeRepair
  },
  incomingArtillery: {
    title: 'Incoming Barrage',
    subtitle: 'Trenchline — rockets and mortars',
    intro: 'Press <strong>S</strong> to get down on INCOMING — hold position on ALL CLEAR.',
    run: runIncomingArtillery
  },
  bunkerRepair: {
    title: 'Rebuild the Bunker',
    subtitle: 'Combat Base — sandbags and timbers',
    intro: 'Fill sandbags, stack the wall, and brace the bunker before the next barrage.',
    run: runBunkerRepair
  },
  medevacSmoke: {
    title: 'Guide the Medevac',
    subtitle: 'Drop Zone — pop smoke and load casualties',
    intro: 'Pop smoke, clear the LZ, mark approach, then load casualties on the cadence.',
    run: runMedevacSmoke
  },
  wallBreach: {
    title: 'Breach and Clear',
    subtitle: 'University — stack up and clear the room',
    intro: 'Stack up, breach, frag out, clear left and right, then room clear.',
    run: runWallBreach
  },
  iedSweep: {
    title: 'IED Sweep',
    subtitle: 'Highway 1 — mark suspicious objects',
    intro: 'Press <strong>I</strong> to mark SUSPICIOUS OBJECT — hold on ROADSIDE CLUTTER.',
    run: runIedSweep
  },
  turretGunner: {
    title: 'Turret Gunner',
    subtitle: 'Highway 1 — traverse on contact',
    intro: 'Press <strong>A</strong>/<strong>D</strong> on CONTACT LEFT/RIGHT — hold fire on CIVILIAN VEHICLE.',
    run: runTurretGunner
  },
  checkpointSearch: {
    title: 'Checkpoint Duty',
    subtitle: 'Checkpoint — wave, search, or halt',
    intro: 'Read each vehicle\'s cues and choose Wave Through, Search, or Halt.',
    run: runCheckpointSearch
  },
  statueTopple: {
    title: 'Firdos Square',
    subtitle: 'Baghdad — pull down the statue',
    intro: 'Rig the chain, clear the square, signal the M88, then pull it down on the cadence.',
    run: runStatueTopple
  },
  camelCaravan: {
    title: 'The Caravan',
    subtitle: 'Libyan Desert — grab the lead',
    intro: 'Press <strong>J</strong> to grab the lead on CAMEL BOLTS — hold on STEADY COLUMN.',
    run: runCamelCaravan
  },
  mutinyParley: {
    title: 'Mutiny at the Wells',
    subtitle: 'Mercenary Camp — defuse the flashpoint',
    intro: 'Pay Them, Promise Gold, or Stand Firm — read each mercenary flashpoint.',
    run: runMutinyParley
  },
  derneCharge: {
    title: 'Charge the Harbor Battery',
    subtitle: 'Derne — fix bayonets and charge',
    intro: 'Fix bayonets, over the wall, clear the battery, turn the guns, colors up.',
    run: runDerneCharge
  },
  cannonBattery: {
    title: 'Man the Harbor Battery',
    subtitle: 'Derne — load and fire captured guns',
    intro: 'Swab, powder, shot, ram, prime — then fire on the cadence.',
    run: runCannonBattery
  },
  derneColors: {
    title: 'Raise the Colors',
    subtitle: 'Flag Bastion — first US flag over an Old World fortress',
    intro: 'Rig the halyard, clear the bastion, attach the colors, hoist on the cadence.',
    run: runDerneColors
  },
  gasAlarm: {
    title: 'Gas Attack',
    subtitle: 'Belleau Wood — mask up',
    intro: 'Press <strong>I</strong> to mask on GAS! GAS! GAS! — hold on FALSE ALARM.',
    run: runGasAlarm
  },
  jungleAmbush: {
    title: 'Jungle Ambush',
    subtitle: 'Nicaragua — return fire on muzzle flash',
    intro: 'Press <strong>L</strong> on MUZZLE FLASH — hold on VILLAGERS ON THE TRAIL.',
    run: runJungleAmbush
  },
  crowdControl: {
    title: 'Crowd Control',
    subtitle: 'Mogadishu — hold the line at the wire',
    intro: 'Hold the Line, Open the Gate, or Call the Terp — read each crowd situation.',
    run: runCrowdControl
  }
};

export function getActivity(activityId) {
  return ACTIVITY_REGISTRY[activityId] ?? null;
}

export function buildActivityResult(score, stats, details = {}) {
  return {
    score,
    grade: scoreToGrade(score),
    stats,
    details
  };
}

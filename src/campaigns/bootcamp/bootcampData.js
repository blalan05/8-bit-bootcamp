/**
 * 13-week boot camp campaign schedule (MCRD matrix).
 */

export const BOOTCAMP_WEEKS = [
  {
    id: 1,
    name: 'Receiving',
    theme: 'Phase 1 — Receiving, processing, pick-up',
    days: [
      {
        id: 'w1d1',
        title: 'Yellow Footprints',
        briefing: 'Report to the Receiving Barracks. Step off the bus onto the yellow footprints and stand at attention until every command is executed.',
        locationName: 'Receiving Barracks',
        activityId: 'yellowFootprints',
        stats: ['leadership', 'dexterity']
      },
      {
        id: 'w1d2',
        title: 'Haircuts & Medical',
        briefing: 'Report to Medical. Run the receiving pipeline — haircut, hygiene issue, medical screening, dental, and initial gear issue.',
        locationName: 'Medical',
        activityId: 'processing',
        stats: ['endurance', 'intelligence']
      },
      {
        id: 'w1d3',
        title: 'Black Friday',
        briefing: 'Report to the Barracks. Today you are assigned to a company and platoon. Your Senior Drill Instructor takes charge.',
        locationName: 'Barracks',
        activityId: 'blackFriday',
        stats: ['leadership']
      }
    ],
    sideQuests: [
      { id: 'w1_straggler', title: 'The Straggler', availableAfterDay: 1, locationName: 'Barracks', questId: 'theStraggler' },
      { id: 'w1_chow', title: 'Chow Hall Protocol', availableAfterDay: 1, locationName: 'Chow Hall', questId: 'chowProtocol' }
    ]
  },
  {
    id: 2,
    name: 'Drill & PT',
    theme: 'Phase 1 — Dressing drill, close order, baseline fitness',
    days: [
      {
        id: 'w2d1',
        title: 'Dressing Drill',
        briefing: 'Report to the Barracks. The D.I. calls an article of clothing — don it before the countdown expires.',
        locationName: 'Barracks',
        activityId: 'dressDrill',
        stats: ['dexterity']
      },
      {
        id: 'w2d2',
        title: 'Close Order Drill',
        briefing: 'Report to the Parade Deck for close-order drill. Learn the cadence and execute every command on the beat.',
        locationName: 'Parade Deck',
        activityId: 'drillCadence',
        stats: ['leadership', 'dexterity']
      },
      {
        id: 'w2d3',
        title: 'PFT Baseline',
        briefing: 'Report to the 400m track. Alternate stride keys and keep your pace in the green band.',
        locationName: '400m track',
        activityId: 'paceRunner',
        stats: ['endurance']
      },
      {
        id: 'w2d4',
        title: 'Letter Home',
        briefing: 'Report to the Barracks. Write your first letter home — your family is waiting to hear from you.',
        locationName: 'Barracks',
        activityId: 'writeLetter',
        stats: ['intelligence']
      }
    ],
    sideQuests: [
      { id: 'w2_church', title: 'Sunday Service', availableAfterDay: 1, locationName: 'Church Auditorium', questId: 'sundayService' },
      { id: 'w2_remedial_drill', title: 'Remedial Drill', availableAfterDay: 2, locationName: 'Parade Deck', questId: 'remedialDrill', maxStats: { dexterity: 9 } },
      { id: 'w2_body_comp', title: 'Body Composition Program', availableAfterDay: 3, locationName: '400m track', questId: 'bodyCompProgram', maxStats: { endurance: 9 } }
    ]
  },
  {
    id: 3,
    name: 'Fundamentals',
    theme: 'Phase 1 — Core values, MCMAP, firewatch discipline',
    days: [
      {
        id: 'w3d1',
        title: 'Core Values Class',
        briefing: 'Report to the Lecture Hall for Core Values instruction. Know the traits — lives depend on Marines who live the code.',
        locationName: 'Lecture Hall',
        activityId: 'coreValues',
        stats: ['intelligence', 'leadership']
      },
      {
        id: 'w3d2',
        title: 'MCMAP Intro',
        briefing: 'Report to the MCMAP Pit. Execute strike and block combos on command.',
        locationName: 'MCMAP Pit',
        activityId: 'mcmapSpar',
        stats: ['strength', 'dexterity']
      },
      {
        id: 'w3d3',
        title: 'Fire Watch',
        briefing: 'Report to the Barracks. You have the 0200 fire watch: count the racks, clean quietly without waking the platoon, challenge anyone at the hatch, and wake your relief.',
        locationName: 'Barracks',
        activityId: 'nightCleanup',
        stats: ['dexterity']
      }
    ],
    sideQuests: [
      { id: 'w3_housemouse', title: 'House Mouse', availableAfterDay: 1, locationName: 'Barracks', questId: 'houseMouse', maxHeight: 35 },
      { id: 'w3_remedial_knowledge', title: 'Remedial Knowledge', availableAfterDay: 1, locationName: 'Lecture Hall', questId: 'remedialKnowledge', maxStats: { intelligence: 9 } },
      { id: 'w3_remedial_strength', title: 'Remedial Strength', availableAfterDay: 2, locationName: 'Pull-up Bars', questId: 'remedialStrength', maxStats: { strength: 9 } }
    ]
  },
  {
    id: 4,
    name: 'Swim Week',
    theme: 'Phase 2 — Water survival, gear shed, inspections',
    days: [
      { id: 'w4d1', title: 'Swim Qualification', briefing: 'Report to the Pool. Jump from the 10 ft tower, swim 50 meters in utilities, then tread water.', locationName: 'Pool', activityId: 'swimStrokes', stats: ['endurance', 'strength'] },
      { id: 'w4d2', title: 'Gear Shed', briefing: 'Report to the Pool. Go under in full gear, shed it on one breath and surface with your rifle.', locationName: 'Pool', activityId: 'gearShed', stats: ['dexterity', 'endurance'] },
      { id: 'w4d3', title: 'Footlocker Inspection', briefing: 'Report to the Barracks. Square away your footlocker to the standard display before the D.I. reaches your rack.', locationName: 'Barracks', activityId: 'footlockerInspection', stats: ['leadership', 'intelligence'] }
    ],
    sideQuests: [
      { id: 'w4_scared', title: 'Scared of the Water', availableAfterDay: 1, locationName: 'Pool', questId: 'scaredOfWater' }
    ]
  },
  {
    id: 5,
    name: 'Team Week / Interior Guard',
    theme: 'Phase 2 — Log drills, obstacle courses, squad leadership',
    days: [
      { id: 'w5d1', title: 'Log Drills', briefing: 'Report to the Logs. Five recruits, one log: move on the count, and keep your team in step.', locationName: 'Logs', activityId: 'logTeamLift', stats: ['strength', 'leadership'] },
      { id: 'w5d2', title: 'Obstacle Course', briefing: 'Report to the Obstacle Course. Run the lane on your own: over the walls, under the wire, across the trench, up the rope.', locationName: 'Obstacle Course', activityId: 'obstacleCourse', stats: ['dexterity'] },
      { id: 'w5d3', title: 'Fire Team Course', briefing: 'Report to the Obstacle Course. Same lane, now as a fire team: help the next man over, and the team finishes when the last man crosses.', locationName: 'Obstacle Course', activityId: 'obstacleRun', stats: ['dexterity', 'leadership'] },
      { id: 'w5d4', title: 'High Obstacle Course', briefing: 'Report to the Confidence Course. Climb the Stairway to Heaven and cross the Slide for Life. Missed grips cost you height.', locationName: 'Obstacle Course', activityId: 'highObstacle', stats: ['strength', 'dexterity'] },
      { id: 'w5d5', title: 'Reaction Course', briefing: 'Report to the Reaction Course. You lead the fire team: get everyone and the ammo can across the pit with a few planks.', locationName: 'Obstacle Course', activityId: 'reactionCourse', stats: ['intelligence', 'leadership'] }
    ],
    sideQuests: [
      { id: 'w5_blister', title: 'Blister Check', availableAfterDay: 1, locationName: 'Barracks', questId: 'blisterCheck' },
      { id: 'w5_squadleader', title: 'Squad Leader', availableAfterDay: 1, locationName: 'Barracks', questId: 'squadLeader', minStats: { leadership: 13 } }
    ]
  },
  {
    id: 6,
    name: 'Combat Week',
    theme: 'Phase 2 — Pugil sticks, bayonet, rappelling',
    days: [
      { id: 'w6d1', title: 'Pugil Sticks', briefing: 'Report to Thunderdown. Helmets, flak and pugil sticks: block what he throws, then make him pay while he is open.', locationName: 'Thunderdown', activityId: 'pugilDuel', stats: ['strength', 'dexterity'] },
      { id: 'w6d2', title: 'Bayonet Course', briefing: 'Report to Drill Practice. Fix bayonets: thrust, slash, butt stroke and drive through every dummy down the lane.', locationName: 'Drill Practice', activityId: 'bayonetCourse', stats: ['strength', 'dexterity'] },
      { id: 'w6d3', title: 'Rappelling', briefing: 'Report to the Rappell Course. Kick out, release, brake: control the descent with your brake hand.', locationName: 'Rappell Course', activityId: 'rappelTower', stats: ['dexterity'] }
    ]
  },
  {
    id: 7,
    name: 'Grass Week',
    theme: 'Phase 3 — Snapping in, weapons maintenance, knowledge',
    days: [
      { id: 'w7d1', title: 'Snapping In', briefing: 'Report to the Rifle Range. Snap in with the PMI: breathe, hold at the natural pause, and squeeze the shot off with the post in the black.', locationName: 'Rifle Range', activityId: 'steadyAim', stats: ['dexterity', 'intelligence'] },
      { id: 'w7d2', title: 'Weapons Maintenance', briefing: 'Report to the Armoury. Clear the weapon, field strip it, put it back together and pass the functions check.', locationName: 'Armoury', activityId: 'fieldStrip', stats: ['intelligence', 'dexterity'] },
      { id: 'w7d3', title: 'Knowledge Exam', briefing: 'Report to the Lecture Hall for the written exam. All 11 General Orders word for word, then rank, history and your rifle. Score under 80 percent and you fail.', locationName: 'Lecture Hall', activityId: 'knowledgeExam', stats: ['intelligence'] }
    ],
    sideQuests: [
      { id: 'w7_carepkg', title: 'Care Package', availableAfterDay: 1, locationName: 'MCX', questId: 'carePackage' }
    ]
  },
  {
    id: 8,
    name: 'Table 1',
    theme: 'Phase 3 — Live-fire qualification, inspections, buddy aid',
    days: [
      { id: 'w8d1', title: 'Table 1 Qualification', briefing: 'Report to the Rifle Range. Qualification day: 200, 300 and 500 yard lines, slow and rapid fire. Read the flags. Every Marine a rifleman.', locationName: 'Rifle Range', activityId: 'rifleQual', stats: ['dexterity', 'intelligence'] },
      { id: 'w8d2', title: 'Uniform Inspection', briefing: 'Report to the Barracks. Battalion Commander\'s inspection: square away your uniform, know your rifle serial number, and do not eyeball the officer.', locationName: 'Barracks', activityId: 'inspection', stats: ['leadership', 'intelligence'] },
      { id: 'w8d3', title: 'Buddy Aid', briefing: 'Combat lifesaver training. Care under fire: get the casualty to cover. Then MARCH: massive bleeding, airway, respiration, circulation, hypothermia.', locationName: 'Medical', activityId: 'buddyAid', stats: ['intelligence'] }
    ],
    sideQuests: [
      { id: 'w8_companymouse', title: 'Company House Mouse', availableAfterDay: 1, locationName: 'Company Office', questId: 'companyHouseMouse', maxHeight: 35, requiresQuest: 'w3_housemouse' }
    ]
  },
  {
    id: 9,
    name: 'Table 2 / BWT',
    theme: 'Phase 3 — Land nav, gas chamber, night ops, field hike',
    days: [
      { id: 'w9d1', title: 'Land Navigation', briefing: 'Report to the trail loop with your compass. Shoot each azimuth, keep your pace count, and bring back the right stake codes before the course closes.', locationName: 'The trail loop', activityId: 'landNav', stats: ['intelligence'] },
      { id: 'w9d2', title: 'Gas Chamber', briefing: 'Report to the Gas Chamber. Don and clear your mask in nine seconds, break the seal on command, then unmask and sound off in the CS. Do not touch your face.', locationName: 'Gas Chamber', activityId: 'gasChamber', stats: ['endurance'] },
      { id: 'w9d3', title: 'Night Infiltration', briefing: 'Report to Drill Practice for the night infiltration course. Low crawl the wire, stay under the tracers, and freeze when the flares go up.', locationName: 'Drill Practice', activityId: 'nightMove', stats: ['dexterity'] },
      { id: 'w9d4', title: 'Full Gear Hike', briefing: 'Report to the trail loop for a full gear hike. Hold your interval, drink at the halts, take care of your feet, and do not let the man in front of you fall out.', locationName: 'The trail loop', activityId: 'humpPrep', stats: ['endurance', 'leadership'] }
    ],
    sideQuests: [
      { id: 'w9_doubter', title: 'The Doubter', availableAfterDay: 1, locationName: 'Barracks', questId: 'theDoubter' }
    ]
  },
  {
    id: 10,
    name: 'The Crucible',
    theme: 'Phase 3 — 54-hour culminating event',
    days: [
      { id: 'w10d1', title: 'Crucible: Day Events', briefing: 'Report to the Crucible Trail. Warrior Stations: ammo resupply, casualty evacuation and the team wall, on little food and less sleep.', locationName: 'Crucible Trail', activityId: 'crucibleDay', stats: ['endurance', 'strength'] },
      { id: 'w10d2', title: 'Crucible: Night Events', briefing: 'Return to the Crucible Trail. Night movement in a squad file: keep contact, pass the signals back, stay awake.', locationName: 'Crucible Trail', activityId: 'crucibleNight', stats: ['endurance', 'intelligence'] },
      { id: 'w10d3', title: 'The Reaper', briefing: 'The last hill of the Crucible. Climb it, brace on the shelves, and do not leave anyone on the slope.', locationName: 'Crucible Trail', activityId: 'reaperHike', stats: ['endurance', 'leadership'] }
    ]
  },
  {
    id: 11,
    name: 'Warrior Week',
    theme: 'Phase 4 — Recovery, mail call, gear turn-in',
    days: [
      { id: 'w11d1', title: 'Warrior Breakfast', briefing: 'The chow hall after the Crucible. Fill a tray, then sit and eat. Nobody is rushing you.', locationName: 'Chow Hall', activityId: 'warriorBreakfast', stats: ['endurance'] },
      { id: 'w11d2', title: 'Mail Call', briefing: 'Report to the Barracks. He calls names. Sound off on yours, then share what came from home.', locationName: 'Barracks', activityId: 'mailCall', stats: ['leadership'] },
      { id: 'w11d3', title: 'Gear Turn-In', briefing: 'Report to Supply. The sheet is not in bag order. Put each line on the counter and sign it. If the bag is short, say so.', locationName: 'Supply', activityId: 'gearTurnIn', stats: ['intelligence'] }
    ]
  },
  {
    id: 12,
    name: 'Final Drill',
    theme: 'Phase 4 — Field day, parade prep, command inspection',
    days: [
      { id: 'w12d1', title: 'Field Day', briefing: 'Report to the Barracks. Run the squad bay from behind the recruit. He runs on his own down three lanes and turns at each end. Green MOP marks a mess. Green RINSE marks a bucket. Red AVOID marks a footlocker, a rack, or another recruit. Clean the bay before the D.I. white-glove pass.', locationName: 'Barracks', activityId: 'fieldDay', stats: ['endurance', 'leadership'] },
      { id: 'w12d2', title: 'Final Drill Eval', briefing: 'Report to the Parade Deck. The leader calls a preparatory command, then the command of execution. Stand fast, then move on the next step. The platoon dresses on you.', locationName: 'Parade Deck', activityId: 'finalDrill', stats: ['leadership'] },
      { id: 'w12d3', title: "Battalion Commander's Inspection", briefing: 'Report to the Company Office. Stand at attention. Wait until he finishes, then sound off. Eyes front.', locationName: 'Company Office', activityId: 'billetBoard', stats: ['leadership', 'intelligence'] }
    ],
    sideQuests: [
      { id: 'w12_squared', title: 'Squared Away', availableAfterDay: 1, locationName: 'Barracks', questId: 'squaredAway' },
      { id: 'w12_guide', title: 'The Guide', availableAfterDay: 1, locationName: 'Parade Deck', questId: 'guide', minStats: { leadership: 14 }, requiresQuest: 'w5_squadleader' }
    ]
  },
  {
    id: 13,
    name: 'Graduation',
    theme: 'Phase 4 — Family Day, ceremony, MOS school orders',
    days: [
      { id: 'w13d1', title: 'Family Day', briefing: 'Report to the gate. Your family is waiting. Walk them through the depot, and be back before liberty ends.', locationName: 'Family Day', activityId: 'familyDay', stats: ['leadership'] },
      { id: 'w13d2', title: 'Graduation Parade', briefing: 'Report to the Parade Deck. Pass in review, open ranks, receive the Eagle, Globe, and Anchor, then dismissed.', locationName: 'Parade Deck', activityId: 'graduationParade', stats: ['leadership'] },
    ]
  }
];

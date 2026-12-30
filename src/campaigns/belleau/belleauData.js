/**
 * Belleau Wood expedition — Devil Dogs, 1918.
 * locationName must match src/maps/maps.json (belleauwood map).
 */

export const BELLEAU_OPERATIONS = [
  {
    id: 1,
    name: 'Into the Line',
    theme: 'Operation 1 — Ship out, dig in, night watch',
    days: [
      {
        id: 'b1d1',
        title: 'Into the Line',
        briefing: 'Report to The Wheat Field. Marines deploy to the Marne front. Man your stations.',
        locationName: 'The Wheat Field',
        activityId: 'shipOut',
        stats: ['leadership', 'intelligence']
      },
      {
        id: 'b1d2',
        title: 'Weapons Maintenance',
        briefing: 'Report to Supply Dump. Mud and powder fouling stop a rifle. Clear it, field strip it, and pass the functions check.',
        locationName: 'Supply Dump',
        activityId: 'fieldStrip',
        stats: ['intelligence', 'dexterity']
      },
      {
        id: 'b1d3',
        title: 'Climb Hill 142',
        briefing: 'Report to Hill 142. Climb the slope under fire. Missed grips cost you height.',
        locationName: 'Hill 142',
        activityId: 'highObstacle',
        stats: ['strength', 'dexterity']
      },
      {
        id: 'b1d4',
        title: 'Ammo Resupply',
        briefing: 'Report to Supply Dump. Haul ammunition to the trenchline under time pressure. Every crate counts.',
        locationName: 'Supply Dump',
        activityId: 'supplyRun',
        stats: ['endurance', 'strength']
      }
    ],
    sideQuests: [
      { id: 'b1_retreat', title: 'Retreat Hell', availableAfterDay: 1, locationName: 'Command Post', questId: 'retreatHell' }
    ]
  },
  {
    id: 2,
    name: 'The Wheat Field',
    theme: 'Operation 2 — Charge the field, overwatch, casualties',
    days: [
      {
        id: 'b2d1',
        title: 'Charge the Wheat Field',
        briefing: 'Report to The Wheat Field. Force the pace across open ground under machine-gun fire.',
        locationName: 'The Wheat Field',
        activityId: 'paceRunner',
        stats: ['endurance']
      },
      {
        id: 'b2d2',
        title: 'Overwatch',
        briefing: 'Report to Hill 142. Steady your aim and clear the German approaches.',
        locationName: 'Hill 142',
        activityId: 'steadyAim',
        stats: ['dexterity', 'intelligence']
      },
      {
        id: 'b2d3',
        title: 'Mask Drill',
        briefing: 'Report to The Ravine. Don and clear your mask in nine seconds, break the seal on command, then unmask and sound off. Do not touch your face.',
        locationName: 'The Ravine',
        activityId: 'gasChamber',
        stats: ['endurance']
      }
    ]
  },
  {
    id: 3,
    name: 'Gas Attack',
    theme: 'Operation 3 — Mask up, buddy aid, night push',
    days: [
      {
        id: 'b3d1',
        title: 'Gas Attack',
        briefing: 'Report to The Ravine. German gas on the line — mask up on GAS! GAS! GAS!',
        locationName: 'The Ravine',
        activityId: 'gasAlarm',
        stats: ['dexterity', 'intelligence']
      },
      {
        id: 'b3d2',
        title: 'Buddy Aid',
        briefing: 'Report to Aid Station. Treat gas casualties in the correct order.',
        locationName: 'Aid Station',
        activityId: 'buddyAid',
        stats: ['intelligence']
      },
      {
        id: 'b3d3',
        title: 'Night Push',
        briefing: 'Report to The Wood. Push through the forest at night. Freeze when illumination pops.',
        locationName: 'The Wood',
        activityId: 'nightMove',
        stats: ['dexterity']
      }
    ],
    sideQuests: [
      { id: 'b3_nickname', title: 'The Nickname', availableAfterDay: 1, locationName: 'Hunting Lodge', questId: 'theNickname' }
    ]
  },
  {
    id: 4,
    name: 'The Wood Itself',
    theme: 'Operation 4 — Bayonets, close quarters, mortars',
    days: [
      {
        id: 'b4d1',
        title: 'Bayonets in the Wood',
        briefing: 'Report to The Wood. Fix bayonets and clear the German positions in the trees.',
        locationName: 'The Wood',
        activityId: 'bayonetCourse',
        stats: ['strength', 'dexterity']
      },
      {
        id: 'b4d2',
        title: 'Close Quarters',
        briefing: 'Report to Hunting Lodge. Room-to-room fighting in the lodge ruins.',
        locationName: 'Hunting Lodge',
        activityId: 'pugilDuel',
        stats: ['strength', 'dexterity']
      },
      {
        id: 'b4d3',
        title: 'Mortars on the Line',
        briefing: 'Report to Command Post. Bracket the German positions in the wood.',
        locationName: 'Command Post',
        activityId: 'mortarBracket',
        stats: ['intelligence', 'dexterity']
      }
    ]
  },
  {
    id: 5,
    name: 'Devil Dogs',
    theme: 'Operation 5 — Final assault, letters home, honors',
    days: [
      {
        id: 'b5d1',
        title: 'Final Assault',
        briefing: 'Report to Lucy-le-Bocage. Final push to clear the wood. Engage from standing, kneeling, and prone.',
        locationName: 'Lucy-le-Bocage',
        activityId: 'rifleQual',
        stats: ['dexterity', 'intelligence']
      },
      {
        id: 'b5d2',
        title: 'Mail Call',
        briefing: 'Report to Command Post. Mail catches up with the company. Sound off on your name, then share what came from home.',
        locationName: 'Command Post',
        activityId: 'mailCall',
        stats: ['leadership', 'intelligence']
      },
      {
        id: 'b5d3',
        title: 'Campaign Honors',
        briefing: 'Report to The Wheat Field. Formation in the field. Teufel Hunden — earn your expedition honors.',
        locationName: 'The Wheat Field',
        activityId: 'campaignHonors',
        stats: ['leadership']
      }
    ]
  }
];

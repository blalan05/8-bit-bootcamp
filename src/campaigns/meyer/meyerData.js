/**
 * Medal of Honor expedition — Cpl. Dakota L. Meyer, Ganjgal, 2009.
 * locationName must match src/maps/maps.json (ganjgal map).
 * Meyer is a living recipient, so the copy stays with the official citation and the public record.
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const MEYER = buildExpedition({
  id: 'meyer',
  prefix: 'dm',
  title: 'CPL. DAKOTA L. MEYER',
  subtitle: 'Afghanistan — Ganjgal, 2009',
  mapName: 'ganjgal',
  climate: {
    resourceLabel: 'Water',
    pickupStyle: 'canteen',
    exhaustionTitle: 'Heat and Altitude Exhaustion',
    exhaustionCopy: 'The heat and the thin mountain air put you on the ground. Your team got you into the shade — readiness -5, water restored to 50%.',
    pickupHint: 'Find water on the map before your next climb.',
    casualtyLabel: 'Heat Casualty',
    pickupName: 'canteen',
    briefingTitle: 'Watch Your Water'
  },
  recipient: {
    name: 'Dakota L. Meyer',
    rank: 'Cpl.',
    unit: 'Embedded Training Team 2-8, Regional Corps Advisory Command 3-7',
    action: 'Ganjgal',
    date: '8 September 2009',
    place: 'Ganjgal, Kunar Province, Afghanistan',
    citation: 'Corporal Meyer maintained security at a patrol rally point while other members of his team moved on foot with two platoons of Afghan National Army and Border Police into the village of Ganjgal for a pre-dawn meeting with village elders. Moving into the village, the patrol was ambushed by more than 50 enemy fighters firing rocket propelled grenades, mortars, and machine guns from houses and fortified positions on the slopes above. Hearing over the radio that four U.S. team members were cut off, Corporal Meyer seized the initiative. With a fellow Marine driving, Corporal Meyer took the exposed gunner\'s position in a gun-truck as they drove down the steeply terraced terrain in a daring attempt to disrupt the enemy attack and locate the trapped U.S. team. Disregarding intense enemy fire now concentrated on their lone vehicle, Corporal Meyer killed a number of enemy fighters with the mounted machine guns and his rifle, some at near point blank range, as he and his driver made three solo trips into the ambush area. During the first two trips, he and his driver evacuated two dozen Afghan soldiers, many of whom were wounded. When one machine gun became inoperable, he directed a return to the rally point to switch to another gun-truck for a third trip into the ambush area where his accurate fire directly supported the remaining U.S. personnel and Afghan soldiers fighting their way out of the ambush. Despite a shrapnel wound to his arm, Corporal Meyer made two more trips into the ambush area in a third gun-truck accompanied by four other Afghan vehicles to recover more wounded Afghan soldiers and search for the missing U.S. team members. Still under heavy enemy fire, he dismounted the vehicle on the fifth trip and moved on foot to locate and recover the bodies of his team members. Corporal Meyer\'s daring initiative and bold fighting spirit throughout the 6-hour battle significantly disrupted the enemy\'s attack and inspired the members of the combined force to fight on. His unwavering courage and steadfast devotion to his U.S. and Afghan comrades in the face of almost certain death reflected great credit upon himself and upheld the highest traditions of the Marine Corps and the United States Naval Service.',
    history: 'President Barack Obama presented the medal to Meyer at the White House on 15 September 2011. He was the first living Marine to receive the Medal of Honor since the Vietnam War.'
  },
  briefing: {
    officer: 'SSgt. Brennan',
    lines: [
      'You are attached to the force supporting Embedded Training Team 2-8 in Kunar Province, Afghanistan. Corporal Dakota Meyer serves on that team.',
      'Embedded teams live and patrol alongside Afghan forces. The valleys here are narrow, steep, and watched from above.',
      'On 8 September 2009 a combined patrol will move into the village of Ganjgal for a meeting with village elders.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Ganjgal Veteran',
  footer: 'The battle in the Ganjgal valley lasted about six hours.',
  activityCopy: {
    nightWatch: { tagline: 'identify before you fire' }
  },
  fieldNotes: {
    shipOut: { topic: 'Embedded Training Teams', text: 'Small teams of U.S. advisers lived, trained, and patrolled with Afghan army and police units. In 2009, Embedded Training Team 2-8 served in Kunar Province.' },
    incomingArtillery: { topic: 'The Ganjgal Valley', text: 'Ganjgal sits in a valley ringed by steep slopes and terraced fields. On 8 September 2009, more than 50 enemy fighters ambushed the patrol from houses and fortified positions above.' },
    missionBriefing: { topic: 'Five Trips', text: 'Meyer and his fellow Marines made five trips into the ambush area in three different gun-trucks. On the first two trips they evacuated about two dozen Afghan soldiers.' },
    campaignHonors: { topic: 'The Fallen of Ganjgal', text: 'Five Americans died from the battle: 1st Lt. Michael Johnson, GySgt. Edwin Johnson, SSgt. Aaron Kenefick, Hospital Corpsman James Layton, and Army Sgt. 1st Class Kenneth Westbrook. Afghan soldiers and an interpreter were also killed.' }
  },
  keepsake: {
    id: 'moh_valleyMap',
    name: 'Valley Map',
    blurb: 'A folded map of the Ganjgal valley, with the wash, the terraces, and the patrol rally point marked in pencil.',
    locationName: 'Rally Point',
    effects: { stats: { endurance: 1 }, walk: 0.96 }
  },
  operations: [
    {
      name: 'Camp Joyce',
      theme: 'Arrive in Kunar, ready your rifle, first contact',
      days: [
        ['Arrive in Kunar', 'Camp Joyce', 'shipOut', 'Check your kit and carry extra water. The climbs here are steep.'],
        ['Weapons Maintenance', 'Motor Pool', 'fieldStrip', 'Dust and grit work into every weapon. Clean and function check your rifle.'],
        ['Contact on the Road', 'Rocky Slope', 'turretGunner', 'Take the turret on your first mounted patrol. Engage threats and hold fire on civilians.']
      ],
      quest: buildQuest({
        id: 'mohMeyerPartners', title: 'Working With Partners', locationName: 'Camp Joyce',
        say: 'Advisers here operate alongside Afghan soldiers every day. Trust between the two forces is built before anyone leaves the wire.',
        prompt: 'An Afghan squad is rehearsing a patrol drill nearby.',
        choices: [
          ['Join the rehearsal and learn how they move and signal.', 'You will recognize each other\'s signals in the field.'],
          ['Watch from the side and take notes.', 'You pick up a few of their habits.'],
          ['Stick to your own gear.', 'You will be learning their ways on the move.']
        ]
      })
    },
    {
      name: 'Mountain Country',
      theme: 'Climb to the observation post, dig in, sweep the route',
      days: [
        ['Climb to the Post', 'Observation Post', 'humpPrep', 'The trail up is steep and hot. Keep your interval and drink water.'],
        ['Fortify the Post', 'Observation Post', 'bunkerRepair', 'Fill sandbags and brace the position before dark.'],
        ['Sweep the Route', 'Rocky Slope', 'iedSweep', 'Check the route for anything out of place before the vehicles move.']
      ]
    },
    {
      name: 'Before Dawn',
      theme: 'Load out, move by night, secure the rally point',
      days: [
        ['Load the Trucks', 'Motor Pool', 'supplyRun', 'Load water, ammunition, and medical supplies for the patrol.'],
        ['Move Under Darkness', 'Rally Point', 'nightMove', 'The patrol moves in before dawn. Stay low and keep quiet.'],
        ['Secure the Rally Point', 'Rally Point', 'sentryPost', 'The foot patrol is heading toward the village. Hold security at the rally point.']
      ],
      quest: buildQuest({
        id: 'mohMeyerRally', title: 'Ready at the Rally Point', locationName: 'Rally Point', after: 2,
        say: 'The vehicles stay behind while the foot patrol moves up the wash. If the patrol needs help, it starts here.',
        prompt: 'How do you use the quiet before first light?',
        stat: 'intelligence',
        choices: [
          ['Check the radios, stage ammunition, and face the trucks outward.', 'Everything at the rally point is ready to move.'],
          ['Do a quick radio check.', 'At least the net is up.'],
          ['Rest until the patrol comes back.', 'You will be scrambling if the call comes.']
        ]
      })
    },
    {
      name: 'Ambush in the Valley',
      theme: 'The citation, cover the withdrawal, aid the wounded',
      days: [
        ['The Citation', 'Rally Point', 'missionBriefing', 'This is the record of what Corporal Meyer did in the Ganjgal valley on 8 September 2009.'],
        ['Mortars in the Wash', 'The Wash', 'incomingArtillery', 'Mortar rounds are falling along the wash. Get down on INCOMING.'],
        ['Cover the Withdrawal', 'Terraced Fields', 'nightWatch', 'Cover the combined force fighting its way out. Engage hostile movement and hold on friendlies.'],
        ['Treat the Wounded', 'Rally Point', 'buddyAid', 'Wounded are coming back to the rally point. Treat them in MARCH order.']
      ]
    },
    {
      name: 'Out of the Valley',
      theme: 'Bring everyone out, mail call, honors',
      days: [
        ['Bring Everyone Out', 'Landing Zone', 'medevacSmoke', 'Helicopters are inbound. Mark the zone and load the casualties.'],
        ['Mail Call', 'Camp Joyce', 'mailCall', 'Mail has reached camp. Answer to your name and look after the Marine who got none.'],
        ['Formation at Camp Joyce', 'Camp Joyce', 'campaignHonors', 'Remember those who fought at Ganjgal and receive your expedition honors.']
      ]
    }
  ]
});

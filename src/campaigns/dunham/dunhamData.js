/**
 * Medal of Honor expedition — Cpl. Jason L. Dunham, Karabilah, 2004.
 * locationName must match src/maps/maps.json (karabilah map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const DUNHAM = buildExpedition({
  id: 'dunham',
  prefix: 'jd',
  title: 'CPL. JASON L. DUNHAM',
  subtitle: 'Iraq War — Karabilah, 2004',
  mapName: 'karabilah',
  recipient: {
    name: 'Jason L. Dunham',
    rank: 'Cpl.',
    unit: '4th Platoon, Company K, 3rd Battalion, 7th Marines',
    action: 'Karabilah',
    date: '14 April 2004',
    place: 'Karabilah, Iraq',
    posthumous: true,
    citation: 'For conspicuous gallantry and intrepidity at the risk of his life above and beyond the call of duty while serving as a Rifle Squad Leader, 4th Platoon, Company K, Third Battalion, Seventh Marines (Reinforced), Regimental Combat Team 7, First Marine Division (Reinforced), on 14 April 2004. Corporal Dunham\'s squad was conducting a reconnaissance mission in the town of Karabilah, Iraq, when they heard rocket-propelled grenade and small arms fire erupt approximately two kilometers to the west. Corporal Dunham led his Combined Anti-Armor Team towards the engagement to provide fire support to their Battalion Commander\'s convoy, which had been ambushed as it was traveling to Camp Husaybah. As Corporal Dunham and his Marines advanced, they quickly began to receive enemy fire. Corporal Dunham ordered his squad to dismount their vehicles and led one of his fire teams on foot several blocks south of the ambushed convoy. Discovering seven Iraqi vehicles in a column attempting to depart, Corporal Dunham and his team stopped the vehicles to search them for weapons. As they approached the vehicles, an insurgent leaped out and attacked Corporal Dunham. Corporal Dunham wrestled the insurgent to the ground and in the ensuing struggle saw the insurgent release a grenade. Corporal Dunham immediately alerted his fellow Marines to the threat. Aware of the imminent danger and without hesitation, Corporal Dunham covered the grenade with his helmet and body, bearing the brunt of the explosion and shielding his Marines from the blast. In an ultimate and selfless act of bravery in which he was mortally wounded, he saved the lives of at least two fellow Marines. By his undaunted courage, intrepid fighting spirit, and unwavering devotion to duty, Corporal Dunham gallantly gave his life for his country, thereby reflecting great credit upon himself and upholding the highest traditions of the Marine Corps and the United States Naval Service.',
    history: 'Dunham died of his wounds at Bethesda on 22 April 2004. He was the first Marine awarded the Medal of Honor since the Vietnam War. President George W. Bush presented it to his parents in January 2007.'
  },
  briefing: {
    officer: 'Sgt. Alvarez',
    lines: [
      'You are with Kilo Company, 3rd Battalion, 7th Marines, in western Iraq near the Syrian border.',
      'Corporal Jason Dunham from Scio, New York, leads one of our squads. He extended his enlistment to stay with his Marines for this deployment.',
      'We patrol the towns along the Euphrates between Karabilah and Husaybah. Stay sharp on every vehicle and every corner.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Kilo 3/7 Veteran',
  footer: 'Kilo Company carried on through the rest of its deployment.',
  activityCopy: {
    nightWatch: { tagline: 'identify before you fire' }
  },
  fieldNotes: {
    shipOut: { topic: 'Born on the Tenth', text: 'Jason Dunham was born on 10 November 1981, the Marine Corps birthday. He grew up in Scio, New York, and enlisted in 2000.' },
    missionBriefing: { topic: 'He Extended to Stay', text: 'Dunham\'s enlistment was due to end during the 2004 deployment. He extended it so he could stay with his squad through the deployment.' },
    campaignHonors: { topic: 'USS Jason Dunham', text: 'The destroyer USS Jason Dunham was commissioned in 2010. Marines remember Dunham as an example of a leader putting his men first.' }
  },
  keepsake: {
    id: 'moh_squadNotebook',
    name: 'Squad Leader\'s Notebook',
    blurb: 'A pocket notebook of the kind squad leaders carry for rosters, grid coordinates, and reminders. Looking after every Marine starts here.',
    locationName: 'Motor Pool',
    effects: { stats: { leadership: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'Camp Husaybah',
      theme: 'Join the company, ready your rifle, first patrol',
      days: [
        ['Join Kilo Company', 'Camp Husaybah', 'shipOut', 'Check your kit before your first patrol outside the wire.'],
        ['Weapons Maintenance', 'Motor Pool', 'fieldStrip', 'Fine desert dust gets everywhere. Clean and function check your rifle.'],
        ['Contact on the Road', 'Main Road', 'turretGunner', 'Ride the gun on today\'s patrol. Engage threats and hold fire on civilians.']
      ],
      quest: buildQuest({
        id: 'mohDunhamChecks', title: 'Pre-Combat Checks', locationName: 'Motor Pool',
        say: 'Good squad leaders check every Marine\'s gear before a patrol. Today a new rifleman is rushing.',
        prompt: 'The convoy rolls in five minutes.',
        choices: [
          ['Go through his gear with him, item by item.', 'You find an empty canteen and a missing dressing. Fixed in time.'],
          ['Remind him to double-check.', 'He gives it another quick look.'],
          ['Assume he has it handled.', 'You hope he does.']
        ]
      })
    },
    {
      name: 'Along the Euphrates',
      theme: 'Checkpoints, route sweeps, resupply',
      days: [
        ['Vehicle Checkpoint', 'Checkpoint', 'checkpointSearch', 'Traffic is backing up at the checkpoint. Wave through, search, or halt.'],
        ['Sweep the Route', 'Main Road', 'iedSweep', 'Check the road for anything out of place before the convoy moves.'],
        ['Resupply Run', 'Motor Pool', 'supplyRun', 'Load water and ammunition for the next patrol.']
      ]
    },
    {
      name: 'Recon in Karabilah',
      theme: 'Patrol the town, then move toward the ambush',
      days: [
        ['Dismounted Patrol', 'Karabilah Streets', 'pointMan', 'Lead the patrol through town. Halt at any sign of danger.'],
        ['Move to the Sound', 'Ambush Site', 'turretGunner', 'The battalion commander\'s convoy is under attack to the west. Cover the move from the turret.'],
        ['Push South on Foot', 'South Blocks', 'convoyEscort', 'Dismount and move south by teams. Keep the squad together and pick up anyone who falls behind.']
      ],
      quest: buildQuest({
        id: 'mohDunhamSecurity', title: 'Hold Security', locationName: 'South Blocks', after: 2,
        say: 'Part of the squad is moving ahead on foot. The rest stay to secure the vehicles and the street.',
        prompt: 'Everyone wants to go forward.',
        stat: 'intelligence',
        choices: [
          ['Take your sector and keep the way back open.', 'The team in front can count on what is behind them.'],
          ['Watch the street and monitor the radio.', 'The squad stays informed.'],
          ['Drift forward to see what is happening.', 'Your gap in security gets noticed.']
        ]
      })
    },
    {
      name: 'The Fourteenth of April',
      theme: 'The citation, secure the street, evacuate the wounded',
      days: [
        ['The Citation', 'Command Post', 'missionBriefing', 'This is the record of what Corporal Dunham did in Karabilah on 14 April 2004.'],
        ['Secure the Street', 'South Blocks', 'nightWatch', 'Lock down the area around the casualties. Engage threats and hold on friendlies.'],
        ['Buddy Aid', 'South Blocks', 'buddyAid', 'Marines are wounded. Get them to cover and treat them in MARCH order.'],
        ['Medevac', 'Landing Zone', 'medevacSmoke', 'A helicopter is inbound. Mark the zone and load the casualties.']
      ]
    },
    {
      name: 'Carry On',
      theme: 'Finish the patrol, mail call, remembrance',
      days: [
        ['Back on Patrol', 'Karabilah Streets', 'rifleQual', 'The company still has a sector to hold. Provide overwatch for the patrol.'],
        ['Mail Call', 'Camp Husaybah', 'mailCall', 'Mail has arrived at camp. Answer to your name and look after the Marine who got none.'],
        ['Company Formation', 'Camp Husaybah', 'campaignHonors', 'Kilo Company forms up. Remember Corporal Dunham and receive your expedition honors.']
      ]
    }
  ]
});

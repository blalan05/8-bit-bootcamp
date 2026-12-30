/**
 * Medal of Honor expedition — SSgt. Jimmie E. Howard, Hill 488, 1966.
 * locationName must match src/maps/maps.json (hill488 map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const HOWARD = buildExpedition({
  id: 'howard',
  prefix: 'jh',
  title: 'SSGT. JIMMIE E. HOWARD',
  subtitle: 'Vietnam War — Hill 488, 1966',
  mapName: 'hill488',
  recipient: {
    name: 'Jimmie E. Howard',
    rank: 'SSgt.',
    unit: 'Company C, 1st Reconnaissance Battalion, 1st Marine Division',
    action: 'Hill 488',
    date: '16 June 1966',
    place: 'Near Chu Lai, Republic of Vietnam',
    citation: 'For conspicuous gallantry and intrepidity at the risk of his life above and beyond the call of duty. G/Sgt. Howard and his 18-man platoon were occupying an observation post deep within enemy-controlled territory. Shortly after midnight a Viet Cong force of estimated battalion size approached the marines\' position and launched a vicious attack with small-arms, automatic-weapons, and mortar fire. Reacting swiftly and fearlessly in the face of the overwhelming odds, G/Sgt. Howard skillfully organized his small but determined force into a tight perimeter defense and calmly moved from position to position to direct his men\'s fire. Throughout the night, during assault after assault, his courageous example and firm leadership inspired and motivated his men to withstand the unrelenting fury of the hostile fire in the seemingly hopeless situation. He constantly shouted encouragement to his men and exhibited imagination and resourcefulness in directing their return fire. When fragments of an exploding enemy grenade wounded him severely and prevented him from moving his legs, he distributed his ammunition to the remaining members of his platoon and proceeded to maintain radio communications and direct air strikes on the enemy with uncanny accuracy. At dawn, despite the fact that five men were killed and all but one wounded, his beleaguered platoon was still in command of its position. When evacuation helicopters approached his position, G/Sgt. Howard warned them away and called for additional air strikes and directed devastating small-arms fire and air strikes against enemy automatic-weapons positions in order to make the landing zone as secure as possible. Through his extraordinary courage and resolute fighting spirit, G/Sgt. Howard was largely responsible for preventing the loss of his entire platoon. His valiant leadership and courageous fighting spirit served to inspire the men of his platoon to heroic endeavor in the face of overwhelming odds, and reflect the highest credit upon G/Sgt. Howard, the Marine Corps, and the U.S. Naval Service.',
    history: 'Howard was a staff sergeant during the battle and a gunnery sergeant when he received the medal in 1967. Six members of the platoon were killed in all. Company C, 1st Battalion, 5th Marines landed that morning to relieve them.'
  },
  briefing: {
    officer: 'Sgt. Whitaker',
    lines: [
      'You are going out with a recon platoon from Charlie Company, 1st Reconnaissance Battalion. Staff Sergeant Jimmie Howard, a Korea veteran, is in charge.',
      'Eighteen of us, sixteen Marines and two corpsmen, will set up an observation post on Hill 488 west of Chu Lai.',
      'Our job is to watch the valley and call in artillery. We will be deep in enemy territory with no one close by.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Hill 488 Veteran',
  footer: 'Howard\'s platoon held the hilltop until relief arrived.',
  activityCopy: {
    mortarBracket: { tagline: 'call for fire' }
  },
  fieldNotes: {
    shipOut: { topic: 'Recon on the High Ground', text: 'In June 1966, 1st Reconnaissance Battalion placed observation teams on hilltops around the Hiep Duc valley to spot enemy movement and direct artillery and air strikes.' },
    mortarBracket: { topic: 'Calling for Fire', text: 'From Hill 488, Howard\'s team spent two days spotting enemy troops and directing artillery onto them. The same skill later kept the platoon alive.' },
    incomingArtillery: { topic: 'Warning on Nui Vu', text: 'On the evening of 15 June 1966, a Special Forces team warned that a large enemy force was moving toward Hill 488. The platoon stayed to hold the hill.' },
    missionBriefing: { topic: 'The Most Decorated Platoon', text: 'Every member of the platoon on Hill 488 was decorated for valor, with one Medal of Honor, four Navy Crosses, and thirteen Silver Stars. It is often called the most decorated small unit in Marine Corps history.' },
    campaignHonors: { topic: 'Howard\'s Hill', text: 'Marines came to call Nui Vu "Howard\'s Hill." The destroyer USS Howard is named for him. He retired as a first sergeant.' }
  },
  keepsake: {
    id: 'moh_radioHandset',
    name: 'Radio Handset',
    blurb: 'A field radio handset like the one Howard used through the night on Hill 488 to call in supporting fire.',
    locationName: 'Observation Post',
    effects: { stats: { intelligence: 1 }, walk: 0.96 }
  },
  operations: [
    {
      name: 'Insertion',
      theme: 'Prepare at Chu Lai, fly in, first sighting',
      days: [
        ['Kit Up at Chu Lai', 'Helo Pad', 'shipOut', 'Helicopters lift at dusk. Check your kit and your radio batteries.'],
        ['Weapons Maintenance', 'Supply Tent', 'fieldStrip', 'Out there, nobody brings you a spare. Clean and check your rifle.'],
        ['Movement Below', 'Observation Post', 'nightWatch', 'Figures on the trails below the hill. Know friend from foe before anyone fires.']
      ],
      quest: buildQuest({
        id: 'mohHowardCanteens', title: 'Extra Canteens', locationName: 'Supply Tent',
        say: 'The platoon may be on that bare hilltop for days. Every pound has to be carried.',
        prompt: 'What extra weight do you take?',
        stat: 'endurance',
        choices: [
          ['Extra water and ammunition, and leave the comfort items.', 'Heavy now. Worth it later.'],
          ['A couple of extra magazines.', 'Better than going light.'],
          ['Pack light and count on resupply.', 'Resupply is never guaranteed on a hill like that.']
        ]
      })
    },
    {
      name: 'Eyes on the Valley',
      theme: 'Set the perimeter, watch the trails, call for fire',
      days: [
        ['Set the Perimeter', 'Hilltop Perimeter', 'foxholeDig', 'The hilltop is rock and brush. Scrape out what cover you can.'],
        ['Map the Trails', 'Observation Post', 'landNav', 'Fix your position and mark the routes through the valley.'],
        ['Call for Fire', 'Valley Trail', 'mortarBracket', 'Enemy troops are moving in the open. Adjust artillery onto them.']
      ]
    },
    {
      name: 'One More Day',
      theme: 'Stay another day, watch the approach, stand to',
      days: [
        ['Check the Escape Route', 'East Slope', 'pointMan', 'Look over the route off the east side. Halt at any sign of danger.'],
        ['Warning at Dusk', 'Hilltop Perimeter', 'sentryPost', 'Reports say a large enemy force is heading this way. Stand your post.'],
        ['First Contact', 'East Slope', 'incomingArtillery', 'The probe has begun and mortar rounds are falling. Get down on INCOMING.']
      ],
      quest: buildQuest({
        id: 'mohHowardRounds', title: 'Count Your Rounds', locationName: 'Hilltop Perimeter', after: 2,
        say: 'Ammunition is limited and the night has just started. Word passes to fire only at sure targets.',
        prompt: 'The Marine next to you is burning through magazines.',
        stat: 'intelligence',
        choices: [
          ['Calm him down and get him firing single aimed shots.', 'His fire slows and starts to count.'],
          ['Pass him one of your magazines.', 'That buys time and solves little.'],
          ['Focus on your own sector.', 'His ammunition keeps dwindling.']
        ]
      })
    },
    {
      name: 'The Long Night',
      theme: 'The citation, hold the perimeter, care for the wounded',
      days: [
        ['The Citation', 'Hilltop Perimeter', 'missionBriefing', 'This is the record of how Staff Sergeant Howard led his platoon through the night on Hill 488.'],
        ['Hold the Perimeter', 'Hilltop Perimeter', 'nightWatch', 'Assaults come from every side. Engage hostile movement and hold on friendlies.'],
        ['Share the Ammunition', 'Observation Post', 'supplyRun', 'Gather what is left and pass it to the men still firing.'],
        ['Buddy Aid', 'Hilltop Perimeter', 'buddyAid', 'The corpsmen need help. Pull the wounded into cover and treat them.']
      ]
    },
    {
      name: 'Relief at Dawn',
      theme: 'Bring in the helicopters, mail call, honors',
      days: [
        ['Bring In the Helicopters', 'Landing Zone', 'medevacSmoke', 'Charlie Company, 1/5 has fought up the slope. Mark the zone and load the wounded.'],
        ['Mail Call', 'Chu Lai Base', 'mailCall', 'Back at Chu Lai, mail is waiting. Answer to your name and share what came from home.'],
        ['Platoon Formation', 'Chu Lai Base', 'campaignHonors', 'Honor the eighteen of Hill 488 and receive your expedition honors.']
      ]
    }
  ]
});

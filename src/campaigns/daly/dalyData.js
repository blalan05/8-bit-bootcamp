/**
 * Medal of Honor expedition — Pvt. Daniel J. Daly, Peking, 1900.
 * locationName must match src/maps/maps.json (peking map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const DALY = buildExpedition({
  id: 'daly',
  prefix: 'dy',
  title: 'PVT. DANIEL J. DALY',
  subtitle: 'China Relief Expedition — Peking, 1900',
  mapName: 'peking',
  recipient: {
    name: 'Daniel J. Daly',
    rank: 'Pvt.',
    unit: 'U.S. Legation Guard, Peking',
    action: 'the Siege of Peking',
    date: '14 August 1900',
    place: 'Peking, China',
    citation: 'In the presence of the enemy during the battle of Peking, China, 14 August 1900, Daly distinguished himself by meritorious conduct.',
    history: 'The citation gives 14 August 1900, the day the relief force reached Peking. Capt. Newt Hall\'s report instead credits Daly for the night of 15 July, when Daly volunteered to stay alone in an exposed bastion on the Tartar Wall while Hall went back for help building a barricade. Later accounts describe Daly holding off attacks through the night. Daly received a second Medal of Honor for Haiti in 1915.'
  },
  briefing: {
    officer: 'Sgt. Brennan',
    lines: [
      'You are with the Marine guard sent to protect the American legation in Peking. Private Dan Daly, a former New York newsboy, is in the detachment.',
      'The Boxer uprising has reached the capital. Foreign diplomats and thousands of Chinese Christians are trapped in the Legation Quarter.',
      'The Tartar Wall overlooks our legation. Whoever holds that wall holds the quarter.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Legation Guard',
  honors: ['Cited in General Orders', 'Commended by the Commander'],
  footer: 'The legations held for 55 days until relief arrived.',
  activityCopy: {
    bunkerRepair: { tagline: 'build the barricade', intro: 'Fill sandbags, stack the wall, and brace the barricade before the next attack.' }
  },
  fieldNotes: {
    shipOut: { topic: 'The Legation Guard', text: 'About fifty Marines under Capt. John T. Myers reached Peking on 31 May 1900. The siege of the Legation Quarter began on 20 June.' },
    highObstacle: { topic: 'The Tartar Wall', text: 'The Tartar Wall rose about forty feet above the Legation Quarter. Whoever held the stretch beside the legations could fire down into them, so the Marines fought to keep it.' },
    missionBriefing: { topic: 'Alone in the Bastion', text: 'Capt. Newt Hall reported that on the night of 15 July 1900, Pvt. Daly asked to remain alone in a bastion on the Tartar Wall. Hall praised Daly\'s "courage and fidelity."' },
    campaignHonors: { topic: 'Twice Awarded', text: 'Only two Marines have received the Medal of Honor for two separate actions: Daniel Daly (Peking 1900, Haiti 1915) and Smedley Butler (Veracruz 1914, Haiti 1915).' },
    incomingArtillery: { topic: 'Holding the Wall', text: 'Artillery and rifle fire swept the top of the Tartar Wall throughout the siege. Marines and their allies built barricades across it and fought from behind them.' }
  },
  keepsake: {
    id: 'moh_tartarBrick',
    name: 'Tartar Wall Brick',
    blurb: 'A chipped brick from the wall above the American legation, where Marines held their barricades through the summer of 1900.',
    locationName: 'Tartar Wall',
    effects: { stats: { strength: 1 }, walk: 0.95 }
  },
  operations: [
    {
      name: 'The Legation Guard',
      theme: 'Arrive in Peking, ready your rifle, first contact',
      days: [
        ['March Into Peking', 'Railway Station', 'shipOut', 'The guard has come up by rail from Tientsin. Check your kit before the march into the city.'],
        ['Weapons Maintenance', 'American Legation', 'fieldStrip', 'Dust from the road is in every rifle. Clean yours and check that it works.'],
        ['First Night at the Gate', 'Legation Street', 'nightWatch', 'The siege has begun. Fire on hostile movement and hold on friendlies.']
      ],
      quest: buildQuest({
        id: 'mohDalySandbags', title: 'Sandbags From Silk', locationName: 'British Legation',
        say: 'The defenders have run out of sacking. Civilians inside the legations are sewing sandbags from curtains and silk.',
        prompt: 'They need more hands before dark.',
        stat: 'endurance',
        choices: [
          ['Give up your rest and fill bags alongside them.', 'The barricade goes up a course higher tonight.'],
          ['Round up more cloth from the empty houses.', 'More cloth means more bags.'],
          ['Take your rest. Someone else will fill them.', 'The work goes slower without you.']
        ]
      })
    },
    {
      name: 'Onto the Wall',
      theme: 'Climb the ramp, build the barricade, supply the line',
      days: [
        ['Up the Ramp', 'Wall Ramp', 'highObstacle', 'The ramp to the top of the Tartar Wall is under fire. Climb and cross.'],
        ['Build the Barricade', 'Tartar Wall', 'bunkerRepair', 'Stack sandbags across the top of the wall before the next attack.'],
        ['Supply the Wall', 'American Legation', 'supplyRun', 'The men on the wall need ammunition and water. Load it in order.']
      ]
    },
    {
      name: 'The Night Assault',
      theme: 'Assault the enemy barricade, tend the wounded',
      days: [
        ['Myers\' Assault', 'Forward Barricade', 'bayonetCourse', 'Before dawn on 3 July, Capt. Myers leads an assault on the enemy barricade. Fix bayonets.'],
        ['Shells on the Wall', 'Tartar Wall', 'incomingArtillery', 'Artillery is sweeping the top of the wall. Get down on INCOMING.'],
        ['Buddy Aid', 'Legation Hospital', 'buddyAid', 'Capt. Myers and others are wounded. Get the casualties to cover and treat them.']
      ],
      quest: buildQuest({
        id: 'mohDalyRations', title: 'Siege Rations', locationName: 'British Legation', after: 2,
        say: 'Food is running short inside the Legation Quarter. The mess is down to mule meat and rice.',
        prompt: 'A younger Marine is hiding that he gave his share away.',
        choices: [
          ['Split your ration with him and tell the sergeant he needs watching.', 'He eats, and the sergeant keeps an eye on him.'],
          ['Quietly leave him part of your bread.', 'He gets through the day.'],
          ['Mind your own ration.', 'He looks weaker by evening.']
        ]
      })
    },
    {
      name: 'Alone in the Bastion',
      theme: 'The citation, move up the wall, hold through the night',
      days: [
        ['The Citation', 'American Legation', 'missionBriefing', 'This is the record of Private Daly\'s conduct on the Tartar Wall.'],
        ['Out to the Bastion', 'Forward Bastion', 'nightMove', 'Capt. Hall has sent men forward to join Daly in the bastion. Move low along the wall.'],
        ['Hold Until Dawn', 'Forward Bastion', 'nightWatch', 'Watch the approaches to the bastion. Fire on hostile movement and hold on friendlies.']
      ]
    },
    {
      name: 'Relief of Peking',
      theme: 'Last stand on the wall, mail call, honors',
      days: [
        ['Last Watch on the Wall', 'Tartar Wall', 'rifleQual', 'The relief columns are at the gates. Keep up aimed fire from the wall until they break through.'],
        ['Mail Call', 'British Legation', 'mailCall', 'The first mail in two months has arrived. Answer to your name and share what came from home.'],
        ['The Guard Forms Up', 'Water Gate', 'campaignHonors', 'The siege is over. Honor the legation guard and receive your expedition honors.']
      ]
    }
  ]
});

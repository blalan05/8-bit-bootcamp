/**
 * Medal of Honor expedition — Sgt. John H. Quick, Cuzco Well, 1898.
 * locationName must match src/maps/maps.json (cuzco map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const QUICK = buildExpedition({
  id: 'quick',
  prefix: 'qk',
  title: 'SGT. JOHN H. QUICK',
  subtitle: 'Spanish-American War — Cuzco Well, 1898',
  mapName: 'cuzco',
  climate: {
    resourceLabel: 'Water',
    pickupStyle: 'canteen',
    exhaustionTitle: 'Heat Prostration',
    exhaustionCopy: 'The Cuban sun dropped you in the scrub. Your squad carried you into the shade — readiness -5, water restored to 50%.',
    pickupHint: 'Find canteens on the map before your next march.',
    casualtyLabel: 'Heat Casualty',
    pickupName: 'canteen',
    briefingTitle: 'Guard Your Canteen'
  },
  recipient: {
    name: 'John H. Quick',
    rank: 'Sgt.',
    unit: 'Company C, 1st Marine Battalion',
    action: 'Cuzco Well',
    date: '14 June 1898',
    place: 'Cuzco, near Guantanamo Bay, Cuba',
    citation: 'In action during the battle of Cuzco, Cuba, 14 June 1898. Distinguishing himself during this action, Quick signaled the U.S.S. Dolphin on three different occasions while exposed to a heavy fire from the enemy.',
    history: 'With no signal flag on hand, Quick improvised one from a cloth and stood on the skyline with his back to the Spanish guns so USS Dolphin could shift her fire. Pvt. John Fitzgerald also received the Medal of Honor for signaling that day. War correspondent Stephen Crane watched Quick and wrote about his calm under fire.'
  },
  briefing: {
    officer: 'Sgt. Doyle',
    lines: [
      'You are with the 1st Marine Battalion at Guantanamo Bay. Sergeant John Quick of Company C is one of the steadiest men here.',
      'The Navy needs this bay as a coaling station. Spanish troops have been sniping at Camp McCalla day and night.',
      'Their only fresh water for miles is the well at Cuzco. Captain Elliott will lead Marines and Cuban fighters out to destroy it.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Cuzco Veteran',
  honors: ['Cited in General Orders', 'Commended by the Commander'],
  footer: 'With the well destroyed, Spanish forces pulled back from Guantanamo Bay.',
  activityCopy: {
    mortarBracket: { tagline: 'adjust naval gunfire' },
    incomingArtillery: { tagline: 'shells falling close' }
  },
  fieldNotes: {
    shipOut: { topic: 'Camp McCalla', text: 'The 1st Marine Battalion under Lt. Col. Robert Huntington landed at Guantanamo Bay on 10 June 1898 to secure an anchorage for the fleet.' },
    incomingArtillery: { topic: 'Shells Falling Short', text: 'During the fight at Cuzco Well, shells from USS Dolphin began landing dangerously close to a platoon of Marines. The ship had to be signaled to shift her fire.' },
    missionBriefing: { topic: 'Wigwag Signaling', text: 'Before radio, troops ashore talked to ships with a single flag swung left and right in code. The signalman had to stand in plain view long enough to spell out every word.' },
    mortarBracket: { topic: 'Fire From the Sea', text: 'At Cuzco Well, USS Dolphin fired in support of the Marines ashore. Adjusting that fire by flag was an early example of Marines directing naval gunfire.' },
    campaignHonors: { topic: 'Sergeant Major Quick', text: 'Quick went on to serve at Veracruz in 1914 and in France during World War I, where he received the Navy Cross and the Distinguished Service Cross. He retired as a sergeant major.' }
  },
  keepsake: {
    id: 'moh_signalCloth',
    name: 'Signal Kerchief',
    blurb: 'A blue polka-dot kerchief like the one used as a makeshift signal flag on the ridge above Cuzco Well.',
    locationName: 'Signal Ridge',
    dx: -4,
    effects: { stats: { intelligence: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'Camp McCalla',
      theme: 'Land at Guantanamo, ready your rifle, first contact',
      days: [
        ['Land at Guantanamo', 'Supply Beach', 'shipOut', 'The battalion is going ashore. Check your kit and fill your canteen.'],
        ['Weapons Maintenance', 'Camp McCalla', 'fieldStrip', 'Salt air and sand foul a rifle fast. Clean yours and check that it works.'],
        ['Snipers in the Brush', 'Trench Line', 'nightWatch', 'Shots are coming from the brush after dark. Fire on hostile movement and hold on friendlies.']
      ],
      quest: buildQuest({
        id: 'mohQuickGuides', title: 'Cuban Scouts', locationName: 'Camp McCalla',
        say: 'Cuban insurgents have joined the battalion. They know every trail between here and Cuzco.',
        prompt: 'One of the scouts is pointing out paths on a rough sketch.',
        stat: 'intelligence',
        choices: [
          ['Sit with him and learn the trails and water sources.', 'You will know this ground when it matters.'],
          ['Copy the sketch for later.', 'A sketch helps. The scout knows more.'],
          ['Trust the officers to handle directions.', 'You march out knowing little about the route.']
        ]
      })
    },
    {
      name: 'Holding the Camp',
      theme: 'Dig in, haul water, stand watch',
      days: [
        ['Deepen the Trenches', 'Trench Line', 'foxholeDig', 'The camp sits exposed on the hill. Dig the fighting trenches deeper.'],
        ['Water From the Beach', 'Supply Beach', 'supplyRun', 'Every drop of water comes ashore from the ships. Load the supplies in order.'],
        ['Outpost Duty', 'Cactus Scrub', 'sentryPost', 'Take the outpost beyond the trenches. Stand your post.']
      ]
    },
    {
      name: 'The March to Cuzco',
      theme: 'March in the heat, take the ridge, open fire',
      days: [
        ['March Along the Coast', 'Coastal Trail', 'humpPrep', 'Six miles of hills and cactus in brutal heat. Keep your interval and watch your water.'],
        ['Race for the Ridge', 'Ridge Line', 'paceRunner', 'Spanish troops are moving for the same high ground. Get there first.'],
        ['Fire Into the Valley', 'Ridge Line', 'steadyAim', 'The enemy holds the ranch and thicket below. Make each shot count.']
      ],
      quest: buildQuest({
        id: 'mohQuickCanteen', title: 'Dry Canteens', locationName: 'Ridge Line', after: 2,
        say: 'By midday most canteens on the ridge are empty. The Marine beside you has stopped sweating.',
        prompt: 'You have a few swallows left.',
        stat: 'leadership',
        choices: [
          ['Get him into shade, share your water, and call for the surgeon.', 'He comes around in the shade.'],
          ['Pass him your canteen and keep firing.', 'It helps him hold on.'],
          ['Save it. You may need it later.', 'Someone else drags him off the skyline.']
        ]
      })
    },
    {
      name: 'Signal the Dolphin',
      theme: 'The citation, shift the naval gunfire, cover the signalman',
      days: [
        ['The Citation', 'Signal Ridge', 'missionBriefing', 'This is the record of what Sergeant Quick did on the ridge above Cuzco Well.'],
        ['Shells on the Ridge', 'Ridge Line', 'incomingArtillery', 'The Dolphin\'s first shells are falling near our own men. Get down on INCOMING.'],
        ['Shift Fire', 'Signal Ridge', 'mortarBracket', 'Quick is signaling the corrections. Help walk the Dolphin\'s fire onto the enemy.'],
        ['Heat Casualties', 'Aid Tent', 'buddyAid', 'Wounded and heat-stricken men need care. Treat the most serious first.']
      ]
    },
    {
      name: 'The Well at Cuzco',
      theme: 'Secure the valley, mail call, honors',
      days: [
        ['Secure the Valley', 'Cuzco Well', 'rifleQual', 'The Spanish are falling back. Cover the Marines moving down to destroy the well.'],
        ['Mail Call', 'Camp McCalla', 'mailCall', 'A supply ship brought mail. Answer to your name and share what came from home.'],
        ['Battalion Muster', 'Camp McCalla', 'campaignHonors', 'The battalion forms up. Honor the men of Cuzco Well and receive your expedition honors.']
      ]
    }
  ]
});

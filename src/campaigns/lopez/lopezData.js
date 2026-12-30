/**
 * Medal of Honor expedition — 1st Lt. Baldomero Lopez, Inchon, 1950.
 * locationName must match src/maps/maps.json (inchon map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const LOPEZ = buildExpedition({
  id: 'lopez',
  prefix: 'bl',
  title: '1ST LT. BALDOMERO LOPEZ',
  subtitle: 'Korean War — Inchon, 1950',
  mapName: 'inchon',
  recipient: {
    name: 'Baldomero Lopez',
    rank: '1st Lt.',
    unit: 'Company A, 1st Battalion, 5th Marines, 1st Marine Division',
    action: 'the Inchon Landing',
    date: '15 September 1950',
    place: 'Red Beach, Inchon, Korea',
    posthumous: true,
    citation: 'For conspicuous gallantry and intrepidity at the risk of his life above and beyond the call of duty as a rifle platoon commander of Company A, in action against enemy aggressor forces. With his platoon 1st Lt. Lopez was engaged in the reduction of immediate enemy beach defenses after landing with the assault waves. Exposing himself to hostile fire, he moved forward alongside a bunker and prepared to throw a hand grenade into the next pillbox whose fire was pinning down that sector of the beach. Taken under fire by an enemy automatic weapon and hit in the right shoulder and chest as he lifted his arm to throw, he fell backward and dropped the deadly missile. After a moment, he turned and dragged his body forward in an effort to retrieve the grenade and throw it. In critical condition from pain and loss of blood, and unable to grasp the hand grenade firmly enough to hurl it, he chose to sacrifice himself rather than endanger the lives of his men and, with a sweeping motion of his wounded right arm, cradled the grenade under him and absorbed the full impact of the explosion. His exceptional courage, fortitude, and devotion to duty reflect the highest credit upon 1st Lt. Lopez and the U.S. Naval Service. He gallantly gave his life for his country.',
    history: 'A photograph taken minutes earlier shows Lopez leading his men over the seawall. It became one of the best-known images of the Korean War. His parents received his medal in August 1951.'
  },
  briefing: {
    officer: 'Sgt. Navarro',
    lines: [
      'You are with Company A, 1st Battalion, 5th Marines. First Lieutenant Baldomero Lopez from Tampa leads one of our rifle platoons.',
      'We are landing at Inchon, far behind North Korean lines. The tides there rise and fall about thirty feet, so we get only a few hours of high water.',
      'Red Beach has no sand to speak of. We go in on the evening tide and climb a seawall on ladders.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Red Beach Veteran',
  footer: 'Inchon fell within a day, and Seoul was liberated before the end of September.',
  activityCopy: {
    beachLanding: { tagline: 'assault landing' },
    highObstacle: { tagline: 'scale the seawall' }
  },
  fieldNotes: {
    shipOut: { topic: 'From Tampa to Inchon', text: 'Baldomero Lopez enlisted in the Navy in 1943, graduated from the Naval Academy in 1947, and chose the Marine Corps. He volunteered for infantry duty when the Korean War began.' },
    beachLanding: { topic: 'Tides of Inchon', text: 'At low tide, miles of mudflats blocked the approach to Inchon. The assault waves had to land during the brief windows of high water.' },
    incomingArtillery: { topic: 'Cemetery Hill', text: 'Just inland from Red Beach stood Cemetery Hill, an early objective for the 1st Battalion, 5th Marines. Taking it secured the beachhead before nightfall.' },
    highObstacle: { topic: 'Ladders at Red Beach', text: 'Inchon\'s seawalls stood between the landing craft and the city. Marines of the 5th Regiment carried scaling ladders in their boats to climb them.' },
    missionBriefing: { topic: 'Operation Chromite', text: 'The landing at Inchon on 15 September 1950 cut behind North Korean forces pressing on the Pusan Perimeter. Lopez was killed within minutes of crossing the seawall.' },
    campaignHonors: { topic: 'Remembering Lopez', text: 'The Navy named a cargo ship, the 1st Lt. Baldomero Lopez, in his honor. A room in Bancroft Hall at the Naval Academy is dedicated to him.' }
  },
  keepsake: {
    id: 'moh_ladderRung',
    name: 'Scaling Ladder Rung',
    blurb: 'A worn wooden rung from one of the ladders Marines used to climb the seawall at Red Beach.',
    locationName: 'Sea Wall',
    effects: { stats: { dexterity: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'Bound for Inchon',
      theme: 'Embark, ready your rifle, rehearse the climb',
      days: [
        ['Embark for Inchon', 'Landing Craft', 'shipOut', 'The 5th Marines are loading out. Check your kit.'],
        ['Weapons Maintenance', 'Supply Dock', 'fieldStrip', 'Clean and check your rifle before the landing.'],
        ['Ladder Rehearsal', 'Sea Wall', 'highObstacle', 'Rehearse the climb. Get up and over without losing your grip.']
      ],
      quest: buildQuest({
        id: 'mohLopezReservists', title: 'Called-Up Reservists', locationName: 'Landing Craft',
        say: 'The division was filled out in a hurry. Several men in the platoon were civilians in the Reserve a few weeks ago.',
        prompt: 'One of them admits he is nervous about the ladders.',
        choices: [
          ['Pair up with him and go over the plan again.', 'He knows his place in the boat now.'],
          ['Tell him everyone is nervous.', 'It settles him a little.'],
          ['Shrug it off.', 'He keeps to himself for the rest of the night.']
        ]
      })
    },
    {
      name: 'Waiting on the Tide',
      theme: 'Load out, watch the bombardment, brief the plan',
      days: [
        ['Load the Boats', 'Supply Dock', 'supplyRun', 'Everything the platoon needs tonight goes in with us. Load it in order.'],
        ['Soften the Shore', 'Inchon Harbor', 'mortarBracket', 'Supporting fire is pounding the waterfront. Adjust onto the beach defenses.'],
        ['Study the Waterfront', 'Command Post', 'landNav', 'Learn the route from Red Beach to the high ground beyond before dark.']
      ]
    },
    {
      name: 'Red Beach',
      theme: 'Ride in on the evening tide and go over the wall',
      days: [
        ['Evening Tide', 'Landing Craft', 'beachLanding', 'The tide is in. Ride the landing craft to the seawall.'],
        ['Over the Seawall', 'Sea Wall', 'obstacleRun', 'Ladders up. Get over the wall and help the next Marine across.'],
        ['Pinned Down', 'Sea Wall', 'incomingArtillery', 'Fire is sweeping the edge of the beach. Get down on INCOMING.']
      ],
      quest: buildQuest({
        id: 'mohLopezLadder', title: 'A Ladder Short', locationName: 'Sea Wall', after: 1,
        say: 'One boat has grounded against the wall without enough ladders to go around.',
        prompt: 'Marines are bunching up at the base of the wall.',
        stat: 'strength',
        choices: [
          ['Brace yourself and boost the next man up.', 'One after another, they clear the wall.'],
          ['Wave them toward the nearest ladder.', 'The line moves, slowly.'],
          ['Climb and keep going.', 'You are over. They are still below.']
        ]
      })
    },
    {
      name: 'Beyond the Wall',
      theme: 'The citation, hold the beachhead, aid the wounded',
      days: [
        ['The Citation', 'Command Post', 'missionBriefing', 'This is the record of what Lieutenant Lopez did just beyond the seawall on 15 September 1950.'],
        ['Hold the Beachhead', 'Barricade Row', 'nightWatch', 'The platoon pushes past the beach defenses. Engage hostile movement and hold on friendlies.'],
        ['Buddy Aid', 'Aid Station', 'buddyAid', 'Wounded Marines are being brought back to the wall. Treat the most serious first.'],
        ['Casualty Carry', 'Inchon Harbor', 'carryWounded', 'Move a wounded Marine back toward the evacuation point.']
      ]
    },
    {
      name: 'Into Inchon',
      theme: 'Secure the city, mail call, honors',
      days: [
        ['Secure the High Ground', 'Barricade Row', 'rifleQual', 'The battalion is taking its objectives above the harbor. Keep up aimed fire.'],
        ['Mail Call', 'Command Post', 'mailCall', 'Mail has reached the company. Answer to your name and share what came from home.'],
        ['Company Formation', 'Inchon Harbor', 'campaignHonors', 'Company A forms up. Remember Lieutenant Lopez and receive your expedition honors.']
      ]
    }
  ]
});

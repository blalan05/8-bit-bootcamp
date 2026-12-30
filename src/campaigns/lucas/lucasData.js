/**
 * Medal of Honor expedition — Pfc. Jacklyn H. Lucas, Iwo Jima, 1945.
 * locationName must match src/maps/maps.json (iwojima map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const LUCAS = buildExpedition({
  id: 'lucas',
  prefix: 'jl',
  title: 'PFC. JACKLYN H. LUCAS',
  subtitle: 'World War II — Iwo Jima, 1945',
  mapName: 'iwojima',
  recipient: {
    name: 'Jacklyn H. Lucas',
    rank: 'Pfc.',
    unit: '1st Battalion, 26th Marines, 5th Marine Division',
    action: 'Iwo Jima',
    date: '20 February 1945',
    place: 'Iwo Jima, Volcano Islands',
    citation: 'For conspicuous gallantry and intrepidity at the risk of his life above and beyond the call of duty while serving with the 1st Battalion, 26th Marines, 5th Marine Division, during action against enemy Japanese forces on Iwo Jima, Volcano Islands, 20 February 1945. While creeping through a treacherous, twisting ravine which ran in close proximity to a fluid and uncertain front line on D-day plus one, Pfc. Lucas and three other men were suddenly ambushed by a hostile patrol which savagely attacked with rifle fire and grenades. Quick to act when the lives of the small group were endangered by two grenades which landed directly in front of them, Pfc. Lucas unhesitatingly hurled himself over his comrades upon one grenade and pulled the other under him, absorbing the whole blasting forces of the explosions in his own body in order to shield his companions from the concussion and murderous flying fragments. By his inspiring action and valiant spirit of self-sacrifice, he not only protected his comrades from certain injury or possible death but also enabled them to rout the Japanese patrol and continue the advance. His exceptionally courageous initiative and loyalty reflect the highest credit upon Pfc. Lucas and the U.S. Naval Service.',
    history: 'Lucas had enlisted at 14 by lying about his age and later stowed away on a transport to reach the battle. He was 17 on Iwo Jima. He survived, and President Truman presented his medal in October 1945.'
  },
  briefing: {
    officer: 'Sgt. Pruitt',
    lines: [
      'You are with 1st Battalion, 26th Marines, 5th Marine Division. One of the riflemen, Jack Lucas, stowed away to get here. He just turned seventeen.',
      'Iwo Jima is eight square miles of volcanic ash. The defenders are dug into caves and pillboxes across the island.',
      'We land tomorrow. Stay with your fire team once we are off the beach.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Iwo Jima Veteran',
  footer: 'The fight for Iwo Jima went on for five weeks.',
  fieldNotes: {
    shipOut: { topic: 'The Stowaway', text: 'Stuck in a rear-area job in Hawaii, Jack Lucas hid aboard a transport bound for Iwo Jima in January 1945. He turned himself in at sea and was assigned to the 26th Marines.' },
    beachLanding: { topic: '19 February 1945', text: 'The 4th and 5th Marine Divisions landed on Iwo Jima on 19 February 1945. Steep terraces of soft ash made it hard to get men and vehicles off the beach.' },
    incomingArtillery: { topic: 'Registered Fire', text: 'Japanese defenders had registered their mortars and artillery on the landing beaches in advance. Much of that fire came from hidden positions inland and on Mt. Suribachi.' },
    foxholeDig: { topic: 'Black Sand', text: 'Iwo Jima\'s loose volcanic ash swallowed boots and stalled vehicles. Foxhole walls slid back in almost as fast as Marines dug.' },
    missionBriefing: { topic: 'The Youngest Marine', text: 'At 17, Lucas was the youngest Marine to receive the Medal of Honor in World War II. Twenty-seven Medals of Honor were awarded for the battle of Iwo Jima.' },
    campaignHonors: { topic: 'Uncommon Valor', text: 'Adm. Chester Nimitz said of Iwo Jima that "uncommon valor was a common virtue." The words are carved on the Marine Corps War Memorial.' }
  },
  keepsake: {
    id: 'moh_blackSand',
    name: 'Vial of Black Sand',
    blurb: 'A small vial of volcanic ash from Iwo Jima. Veterans and their families have carried sand like this home for generations.',
    locationName: 'Black Sand Beach',
    effects: { stats: { endurance: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'D-Day',
      theme: 'Prepare aboard ship, land on Iwo Jima',
      days: [
        ['Prepare to Land', 'Invasion Beach', 'shipOut', 'The 5th Marine Division is about to land. Check your kit.'],
        ['Weapons Maintenance', 'Supply Line', 'fieldStrip', 'Check your rifle one last time before going ashore.'],
        ['Hit the Beach', 'Invasion Beach', 'beachLanding', 'The ramps are down. Get across the beach.']
      ],
      quest: buildQuest({
        id: 'mohLucasStowaway', title: 'The Stowaway', locationName: 'Supply Line',
        say: 'Word is going around that the new rifleman stowed away from Hawaii just to join the landing.',
        prompt: 'Some of the men are not sure what to make of him.',
        choices: [
          ['Bring him into the team and make sure he has the gear he needs.', 'He has a rifle and a place in the team.'],
          ['Reserve judgment until you see him ashore.', 'Fair enough. Tomorrow will tell.'],
          ['Keep your distance from the new kid.', 'He eats alone that night.']
        ]
      })
    },
    {
      name: 'Black Sand',
      theme: 'Dig into the ash, survive the barrage, haul supplies',
      days: [
        ['Dig Into the Ash', 'Black Sand Beach', 'foxholeDig', 'The ash keeps sliding back. Dig in anyway.'],
        ['Fire From Suribachi', 'Black Sand Beach', 'incomingArtillery', 'Mortars and artillery are ranging the beach. Get down on INCOMING.'],
        ['Supplies Off the Beach', 'Supply Line', 'supplyRun', 'Vehicles are stuck in the ash. Get ammunition and water forward by hand.']
      ]
    },
    {
      name: 'First Night Ashore',
      theme: 'Hold through the night, move out at dawn',
      days: [
        ['Night on the Line', 'Pillbox Row', 'nightWatch', 'Infiltrators probe the line after dark. Fire on hostile movement and hold on friendlies.'],
        ['Into the Ravines', 'Cave Network', 'pointMan', 'D-plus-one. Lead the way through broken ground and watch for danger.'],
        ['Under Fire', 'Pillbox Row', 'steadyAim', 'Rifle fire from hidden positions. Find the source and return fire.']
      ],
      quest: buildQuest({
        id: 'mohLucasTeam', title: 'Four-Man Team', locationName: 'Cave Network', after: 2,
        say: 'The front line is broken and confused. Your four-man team is edging ahead through a narrow ravine.',
        prompt: 'The team ahead has dropped out of sight.',
        stat: 'intelligence',
        choices: [
          ['Halt, signal the next team, and keep your spacing.', 'Contact is restored before you move on.'],
          ['Push on quickly to catch up.', 'You catch them, bunched up and exposed.'],
          ['Pick your own route around.', 'You lose several minutes finding the others.']
        ]
      })
    },
    {
      name: 'Ambush in the Ravine',
      theme: 'The citation, drive off the ambush, save the wounded',
      days: [
        ['The Citation', 'Command Post', 'missionBriefing', 'This is the record of what Pfc. Lucas did in a ravine on Iwo Jima on 20 February 1945.'],
        ['Drive Off the Ambush', 'Cave Network', 'nightWatch', 'The enemy patrol is still close. Engage hostile movement and protect your team.'],
        ['Buddy Aid', 'Pillbox Row', 'buddyAid', 'A corpsman is working on Lucas. Help with the wounded and treat the worst injuries first.'],
        ['Carry to the Aid Station', 'Field Hospital', 'carryWounded', 'Stretcher bearers need another pair of hands. Get the casualty back.']
      ]
    },
    {
      name: 'The Advance Goes On',
      theme: 'Continue the attack, mail call, honors',
      days: [
        ['Press the Attack', 'Motoyama Airfield', 'rifleQual', 'The battalion pushes on toward the airfield. Keep up aimed fire.'],
        ['Mail Call', 'Command Post', 'mailCall', 'Mail has reached the island. Answer to your name and share what came from home.'],
        ['Colors Over Iwo', 'Command Post', 'campaignHonors', 'The company forms up. Honor the Marines of Iwo Jima and receive your expedition honors.']
      ]
    }
  ]
});

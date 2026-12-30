/**
 * Medal of Honor expedition — Sgt. John Basilone, Guadalcanal, 1942.
 * locationName must match src/maps/maps.json (guadalcanal map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const BASILONE = buildExpedition({
  id: 'basilone',
  prefix: 'jb',
  title: 'SGT. JOHN BASILONE',
  subtitle: 'World War II — Guadalcanal, 1942',
  mapName: 'guadalcanal',
  recipient: {
    name: 'John Basilone',
    rank: 'Sgt.',
    unit: '1st Battalion, 7th Marines, 1st Marine Division',
    action: 'the Lunga Perimeter',
    date: '24–25 October 1942',
    place: 'Lunga Area, Guadalcanal, Solomon Islands',
    citation: 'For extraordinary heroism and conspicuous gallantry in action against enemy Japanese forces, above and beyond the call of duty, while serving with the 1st Battalion, 7th Marines, 1st Marine Division in the Lunga area, Guadalcanal, Solomon Islands, on 24 and 25 October 1942. While the enemy was hammering at the Marines\' defensive positions, Sgt. Basilone, in charge of two sections of heavy machine guns, fought valiantly to check the savage and determined assault. In a fierce frontal attack with the Japanese blasting his guns with grenades and mortar fire, one of Sgt. Basilone\'s sections, with its guncrews, was put out of action, leaving only two men able to carry on. Moving an extra gun into position, he placed it in action, then, under continual fire, repaired another and personally manned it, gallantly holding his line until replacements arrived. A little later, with ammunition critically low and the supply lines cut off, Sgt. Basilone, at great risk of his life and in the face of continued enemy attack, battled his way through hostile lines with urgently needed shells for his gunners, thereby contributing in large measure to the virtual annihilation of a Japanese regiment. His great personal valor and courageous initiative were in keeping with the highest traditions of the U.S. Naval Service.',
    history: 'Basilone was the first enlisted Marine to receive the Medal of Honor in World War II. After a war bond tour at home he asked to return to combat. He was killed on Iwo Jima on 19 February 1945 and was awarded the Navy Cross posthumously.'
  },
  briefing: {
    officer: 'Sgt. Kowalski',
    lines: [
      'You are joining 1st Battalion, 7th Marines on Guadalcanal. Sergeant John Basilone runs two sections of heavy machine guns. The men call him Manila John.',
      'Henderson Field is the reason we are on this island. Our battalion holds the line south of the airfield.',
      'The Japanese are moving through the jungle for a major attack. Keep the guns fed and the line holds.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Lunga Defender',
  footer: 'The line south of Henderson Field held.',
  fieldNotes: {
    shipOut: { topic: 'Manila John', text: 'Basilone grew up in Raritan, New Jersey, and served in the Army in the Philippines before enlisting in the Marines in 1940. That earlier service earned him the nickname "Manila John."' },
    missionBriefing: { topic: 'The Fight for Henderson Field', text: 'In late October 1942, Japanese forces attacked the perimeter south of Henderson Field. Lt. Col. Chesty Puller\'s 1st Battalion, 7th Marines held that sector, reinforced during the night by soldiers of the 164th Infantry.' },
    campaignHonors: { topic: 'Return to the Fight', text: 'Offered a safer posting after his war bond tour, Basilone asked to go back to the Fleet Marine Force. He died leading his machine gun platoon on the first day at Iwo Jima.' },
    incomingArtillery: { topic: 'October on Guadalcanal', text: 'In mid-October 1942, Japanese battleships shelled Henderson Field at night, wrecking aircraft and fuel. The ground assault on the perimeter followed days later.' }
  },
  keepsake: {
    id: 'moh_beltLink',
    name: 'Machine Gun Belt',
    blurb: 'A length of cloth ammunition belt from the Lunga perimeter. On the night of 24 October 1942, every belt carried forward kept a gun firing.',
    locationName: 'Foxhole Line',
    dx: -4,
    dz: 3,
    effects: { stats: { dexterity: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'The 7th Marines Arrive',
      theme: 'Come ashore, ready your weapon, first patrol',
      days: [
        ['Ashore at Lunga Point', 'Landing Beach', 'shipOut', 'The 7th Marines have reached Guadalcanal. Check your kit and move inland.'],
        ['Weapons Maintenance', 'Supply Dump', 'fieldStrip', 'Jungle damp gets into everything. Strip your weapon, clean it, and check it.'],
        ['Contact on the Trail', 'Jungle Patrol', 'nightWatch', 'Movement in the undergrowth ahead. Fire on hostile movement and hold on friendlies.']
      ],
      quest: buildQuest({
        id: 'mohBasiloneGun', title: 'Blindfolded', locationName: 'Foxhole Line',
        say: 'Sergeant Basilone\'s gunners practice clearing stoppages in the dark. A new assistant gunner keeps fumbling the belt.',
        prompt: 'The section has an hour before dusk.',
        stat: 'dexterity',
        choices: [
          ['Run the drill with him until he can do it by feel.', 'By dusk his hands know the gun.'],
          ['Show him once and let him practice.', 'He is getting there.'],
          ['Tell him to figure it out on watch.', 'Night is a hard place to learn.']
        ]
      })
    },
    {
      name: 'South of the Airfield',
      theme: 'Dig in, wire the line, patrol the jungle',
      days: [
        ['Dig the Gun Pits', 'Foxhole Line', 'foxholeDig', 'Dig in the machine gun positions south of Henderson Field.'],
        ['Wire the Perimeter', 'Ridge', 'bunkerRepair', 'Sandbag the pits and string wire across the front.'],
        ['Jungle Patrol', 'Jungle Trail', 'pointMan', 'Take point on a patrol beyond the wire. Halt the column at any sign of danger.']
      ]
    },
    {
      name: 'The Bombardment',
      theme: 'Survive the shelling, tend the wounded, stand watch',
      days: [
        ['Shells Over Henderson', 'Henderson Field', 'incomingArtillery', 'Naval gunfire is hammering the airfield. Get down on INCOMING.'],
        ['Buddy Aid', 'Field Hospital', 'buddyAid', 'Casualties from the bombardment need help. Treat the worst wounds first.'],
        ['Listening Post', 'Jungle Patrol', 'sentryPost', 'An outpost forward of the wire is watching the trails. Stand your post.']
      ],
      quest: buildQuest({
        id: 'mohBasiloneRain', title: 'Rain on the Line', locationName: 'Foxhole Line', after: 2,
        say: 'Heavy rain is filling the gun pits, and the outpost has reported a large enemy column moving up.',
        prompt: 'What do you do with the last minutes of quiet?',
        stat: 'intelligence',
        choices: [
          ['Keep the ammunition belts out of the mud and check every gun.', 'When the attack comes, the guns are ready.'],
          ['Bail out your own pit.', 'Your pit is drier. The others manage.'],
          ['Try to sleep through it.', 'You wake to shouting down the line.']
        ]
      })
    },
    {
      name: 'Hold the Line',
      theme: 'The citation, bring up ammunition, hold through the night',
      days: [
        ['The Citation', 'Command Tent', 'missionBriefing', 'This is the record of what Sergeant Basilone did on the nights of 24 and 25 October 1942.'],
        ['Ammunition Forward', 'Supply Dump', 'supplyRun', 'The guns are running dry. Load ammunition and get it moving to the line.'],
        ['Through the Lines', 'Jungle Trail', 'nightMove', 'Enemy troops have slipped behind the wire. Work your way forward under fire.'],
        ['Guns on the Line', 'Foxhole Line', 'nightWatch', 'Another assault is coming out of the dark. Engage hostile movement and hold on friendlies.']
      ]
    },
    {
      name: 'Daylight on the Perimeter',
      theme: 'Clear the front, mail call, honors',
      days: [
        ['Clear the Wire', 'Ridge', 'rifleQual', 'At first light, clear the remaining enemy in front of the perimeter.'],
        ['Mail Call', 'Command Tent', 'mailCall', 'Mail has finally reached the battalion. Answer to your name and share what came from home.'],
        ['Battalion Formation', 'Henderson Field', 'campaignHonors', 'The battalion forms up. Honor the men who held the line and receive your expedition honors.']
      ]
    }
  ]
});

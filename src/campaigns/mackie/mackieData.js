/**
 * Medal of Honor expedition — Cpl. John F. Mackie, Drewry's Bluff, 1862.
 * locationName must match src/maps/maps.json (drewrysbluff map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const MACKIE = buildExpedition({
  id: 'mackie',
  prefix: 'mk',
  title: 'CPL. JOHN F. MACKIE',
  subtitle: 'Civil War — Drewry\'s Bluff, 1862',
  mapName: 'drewrysbluff',
  climate: {
    resourceLabel: 'Water',
    pickupStyle: 'canteen',
    exhaustionTitle: 'Heat Collapse',
    exhaustionCopy: 'The heat inside the ironclad\'s hull put you down. The ship\'s surgeon cooled you off — readiness -5, water restored to 50%.',
    pickupHint: 'Find canteens on the map before your next duty.',
    casualtyLabel: 'Heat Casualty',
    pickupName: 'canteen',
    briefingTitle: 'Heat Below Decks'
  },
  recipient: {
    name: 'John F. Mackie',
    rank: 'Cpl.',
    unit: 'Marine Guard, USS Galena',
    action: 'Drewry\'s Bluff',
    date: '15 May 1862',
    place: 'James River, Virginia',
    citation: 'On board the U.S.S. Galena in the attack on Fort Darling, at Drewry\'s Bluff, James River, on 15 May 1862. As enemy shellfire raked the deck of his ship, Cpl. Mackie fearlessly maintained his musket fire against the rifle pits along the shore and, when ordered to fill vacancies at guns caused by men wounded and killed in action, manned the weapon with skill and courage.',
    history: 'Mackie was the first Marine to receive the Medal of Honor. The Union squadron could not silence Fort Darling and withdrew downriver. Mackie received his medal in July 1863 aboard USS Seminole off Sabine Pass, Texas.'
  },
  briefing: {
    officer: 'Sgt. Hale',
    lines: [
      'You are joining the Marine Guard aboard the ironclad USS Galena. Corporal John Mackie of New York serves in the same guard.',
      'Commander John Rodgers is taking a squadron up the James River toward Richmond. Fort Darling sits on Drewry\'s Bluff, about ninety feet above the water.',
      'Our job is to keep the sharpshooters on the banks quiet. If the gun crews fall, Marines fill the gaps.',
      'Every operation on the schedule is a duty. Report to each location on the map.'
    ]
  },
  veteran: 'Galena Veteran',
  honors: ['Cited in General Orders', 'Commended by the Commander'],
  footer: 'The Galena withdrew, but Mackie\'s conduct became the first Medal of Honor action by a Marine.',
  activityCopy: {
    cannonBattery: { tagline: 'serve the gun', intro: 'Swab, powder, shot, ram, prime — then fire the ship\'s gun on the cadence.' },
    incomingArtillery: { tagline: 'shellfire' }
  },
  fieldNotes: {
    shipOut: { topic: 'The Marine Guard', text: 'In the Civil War most Marines served in small detachments aboard warships. They stood guard, fired muskets at close range, and helped crew the ship\'s guns.' },
    incomingArtillery: { topic: 'Plunging Fire', text: 'The Confederate guns at Fort Darling sat high above the James River. Their plunging fire pierced the Galena\'s thin iron armor again and again.' },
    cannonBattery: { topic: 'Serving the Guns', text: 'When casualties thinned the Galena\'s gun crews, Cpl. Mackie and other Marines took over a gun and kept it firing. Loading a muzzle-loader meant swab, powder, shot, ram, and prime.' },
    buddyAid: { topic: 'The Ship\'s Surgeon', text: 'Navy hospital corpsmen did not exist until 1898. In 1862 the wounded aboard ship were carried below to the surgeon and treated by whatever hands were free.' },
    missionBriefing: { topic: 'The First Marine Recipient', text: 'Congress created the Navy Medal of Honor in December 1861 for enlisted sailors and Marines. John F. Mackie was the first Marine to receive it. Sixteen more Marines received it for the Civil War.' },
    campaignHonors: { topic: 'Honors Before 1919', text: 'The Navy Cross dates from 1919 and the Silver Star from 1932. In the Civil War, the Medal of Honor was the only military decoration, and other brave conduct was praised in reports and general orders.' }
  },
  keepsake: {
    id: 'moh_galenaPlate',
    name: 'Galena Armor Fragment',
    blurb: 'A scrap of iron plate from USS Galena. Plunging fire from Drewry\'s Bluff punched through her armor again and again.',
    locationName: 'Gun Deck',
    dx: -4,
    effects: { stats: { endurance: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'Aboard the Galena',
      theme: 'Join the guard, ready your musket, first contact',
      days: [
        ['Report Aboard', 'Hampton Roads Anchorage', 'shipOut', 'The squadron is getting under way for the James River. Check your kit and stand by.'],
        ['Weapons Maintenance', 'Marine Berth', 'fieldStrip', 'River damp rusts a lock overnight. Clean your weapon and check that it works.'],
        ['Sharpshooters on the Bank', 'River Bend', 'nightWatch', 'Movement along the wooded bank. Fire on hostile movement and hold on friendlies.']
      ],
      quest: buildQuest({
        id: 'mohMackieDrill', title: 'Gun Drill', locationName: 'Gun Deck',
        say: 'The gunner\'s mate offers to drill the Marines on the big guns. Corporal Mackie has already stepped up to learn.',
        prompt: 'Do you join the drill?',
        stat: 'dexterity',
        choices: [
          ['Join Mackie and learn every station on the gun.', 'Good. If a crew goes down, you can step in.'],
          ['Watch from the rail and pick up what you can.', 'Better than nothing. Watching is slower than doing.'],
          ['Tell him guns are sailors\' work.', 'Aboard ship, every job can become yours.']
        ]
      })
    },
    {
      name: 'Up the James',
      theme: 'Supply the guard, stand watch, ready the guns',
      days: [
        ['Pass Up Ammunition', 'Powder Magazine', 'supplyRun', 'The magazine crew needs hands. Load the supplies in order before we reach the bluff.'],
        ['Anchor Watch', 'Quarterdeck', 'sentryPost', 'The squadron anchors for the night below the bluff. Stand your post.'],
        ['Range the Guns', 'Gun Deck', 'mortarBracket', 'The officers are working out the range to Fort Darling. Adjust range and deflection.']
      ]
    },
    {
      name: 'Under the Bluff',
      theme: 'Close on Fort Darling, take fire, tend the wounded',
      days: [
        ['Fire on the Rifle Pits', 'Forecastle', 'steadyAim', 'Confederate riflemen line the shore. Steady your aim and answer them.'],
        ['Plunging Fire', 'Gun Deck', 'incomingArtillery', 'Shells from the bluff are coming down through the deck. Get down on INCOMING.'],
        ['Buddy Aid', 'Sick Bay', 'buddyAid', 'Wounded men are coming below. Get each one to cover and treat the worst wounds first.']
      ],
      quest: buildQuest({
        id: 'mohMackieCrew', title: 'Short-Handed Gun', locationName: 'Gun Deck', after: 2,
        say: 'A shell has torn through the Galena\'s side. One gun crew is down to two men.',
        prompt: 'The order comes for Marines to fill in.',
        stat: 'strength',
        choices: [
          ['Follow Mackie to the gun and take a station.', 'The gun is back in action.'],
          ['Carry powder up from the magazine for them.', 'The crew needs that too.'],
          ['Stay at your post and wait to be named.', 'Someone else fills the gap.']
        ]
      })
    },
    {
      name: 'Mackie at the Gun',
      theme: 'The citation, serve the gun, carry the wounded',
      days: [
        ['The Citation', 'Quarterdeck', 'missionBriefing', 'This is the record of what Corporal Mackie did aboard the Galena on 15 May 1862.'],
        ['Man the Gun', 'Gun Deck', 'cannonBattery', 'Take your place beside Mackie\'s crew. Load, prime, and fire on the cadence.'],
        ['Carry Them Below', 'Forecastle', 'carryWounded', 'A shipmate is down on deck. Get him below to the surgeon.']
      ]
    },
    {
      name: 'Downriver',
      theme: 'Cover the withdrawal, mail call, honors',
      days: [
        ['Cover the Withdrawal', 'River Bend', 'rifleQual', 'Ammunition is nearly spent and the squadron is falling back. Keep aimed fire on the banks.'],
        ['Mail Call', 'Marine Berth', 'mailCall', 'Mail has caught up with the ship. Answer to your name and share what came from home.'],
        ['Muster the Guard', 'Hampton Roads Anchorage', 'campaignHonors', 'The guard forms up. Honor the men of the Galena and receive your expedition honors.']
      ]
    }
  ]
});

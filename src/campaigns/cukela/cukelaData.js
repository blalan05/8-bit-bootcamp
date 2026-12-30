/**
 * Medal of Honor expedition — Sgt. Louis Cukela, Soissons, 1918.
 * locationName must match src/maps/maps.json (villers map).
 */
import { buildExpedition, buildQuest } from '../moh/mohKit.js';

export const CUKELA = buildExpedition({
  id: 'cukela',
  prefix: 'ck',
  title: 'SGT. LOUIS CUKELA',
  subtitle: 'World War I — Soissons, 1918',
  mapName: 'villers',
  recipient: {
    name: 'Louis Cukela',
    rank: 'Sgt.',
    unit: '66th Company, 5th Regiment, 2d Division',
    action: 'the Battle of Soissons',
    date: '18 July 1918',
    place: 'Forest of Retz, near Villers-Cotterêts, France',
    citation: 'For extraordinary heroism while serving with the 66th Company, 5th Regiment, during action in the Forest de Retz, near Viller-Cottertes, France, 18 July 1918. Sgt. Cukela advanced alone against an enemy strong point that was holding up his line. Disregarding the warnings of his comrades, he crawled out from the flank in the face of heavy fire and worked his way to the rear of the enemy position. Rushing a machine-gun emplacement, he killed or drove off the crew with his bayonet, bombed out the remaining part of the strong point with German hand grenades, and captured two machine guns and four men.',
    history: 'This is the Navy citation. Because the Marines fought in an Army division, Cukela received both the Army and Navy Medals of Honor for the same action. He had been promoted to gunnery sergeant on 1 July, but the warrant had not reached him in the field.'
  },
  briefing: {
    officer: 'Sgt. Mercer',
    lines: [
      'You are with the 66th Company, 5th Marines. Sergeant Louis Cukela came to America from the Adriatic coast in 1913 and has been with the regiment since it reached France.',
      'Belleau Wood is behind us. The Allies are about to strike the German flank near Soissons.',
      'We move up through the Forest of Retz in the dark and attack at dawn. Expect machine guns in the woods and wheat beyond.',
      'Every operation on the schedule is a mission. Report to each location on the map.'
    ]
  },
  veteran: 'Soissons Veteran',
  footer: 'The Soissons counterattack turned the tide on the Western Front.',
  fieldNotes: {
    shipOut: { topic: 'From Immigrant to Marine', text: 'Louis Cukela was born in 1888 in what is now Croatia. He emigrated to Minneapolis in 1913, served two years in the Army, and enlisted in the Marine Corps in January 1917.' },
    gasAlarm: { topic: 'Gas in 1918', text: 'By 1918 both sides used gas shells heavily. Marines carried box respirators and drilled until they could mask in seconds.' },
    incomingArtillery: { topic: 'Surprise at Soissons', text: 'The Allied attack on 18 July 1918 opened without a long preliminary bombardment. Marines advanced behind a rolling barrage into open wheat fields swept by German artillery and machine guns.' },
    missionBriefing: { topic: 'Two Medals, One Action', text: 'Five Marines received both the Army and Navy Medals of Honor for a single action in World War I. Cukela and Sgt. Matej Kocak, both of the 66th Company, were honored for actions on 18 July 1918.' },
    campaignHonors: { topic: 'Aisne-Marne', text: 'The Allied counteroffensive that opened on 18 July 1918 near Soissons forced the Germans out of the Marne salient. Cukela later received a commission and retired as a major.' }
  },
  keepsake: {
    id: 'moh_retzCompass',
    name: 'Trench Compass',
    blurb: 'A brass marching compass from the Forest of Retz, where companies found their way to the line of departure in rain and darkness.',
    locationName: 'Assembly Area',
    effects: { stats: { intelligence: 1 }, walk: 0.97 }
  },
  operations: [
    {
      name: 'Into the Forest',
      theme: 'Move up, ready your rifle, first contact',
      days: [
        ['Move Up by Night', 'Forest Road', 'shipOut', 'Trucks have dropped the regiment short of the front. Check your kit before the march.'],
        ['Weapons Maintenance', 'Supply Dump', 'fieldStrip', 'Rain and mud have caked every rifle. Clean yours and check that it works.'],
        ['Patrol at the Edge', 'Forest Edge', 'nightWatch', 'Shapes are moving beyond the trees. Fire on hostile movement and hold on friendlies.']
      ],
      quest: buildQuest({
        id: 'mohCukelaReplacement', title: 'Replacements', locationName: 'Assembly Area',
        say: 'The company lost many men at Belleau Wood. Fresh replacements are filling the gaps, and one of them has never seen a German machine gun.',
        prompt: 'He asks you what to do when one opens up.',
        choices: [
          ['Walk him through it: get down, find cover, move by rushes.', 'He listens hard. He may remember it tomorrow.'],
          ['Tell him to stay close to you.', 'He sticks to your side.'],
          ['Tell him he will learn soon enough.', 'He walks off looking lost.']
        ]
      })
    },
    {
      name: 'Night March',
      theme: 'Find the way, keep the column together, bring up ammunition',
      days: [
        ['Lost in the Woods', 'Forest of Retz', 'landNav', 'The forest tracks all look alike in the dark. Navigate the column to the assembly area.'],
        ['Keep the Column Moving', 'Forest Road', 'convoyEscort', 'Mud and traffic choke the road. Keep moving and help anyone who falls behind.'],
        ['Ammunition Forward', 'Supply Dump', 'supplyRun', 'Load extra bandoliers and get them to the company before dawn.']
      ]
    },
    {
      name: 'Dawn Attack',
      theme: 'Jump off, push through gas and shellfire',
      days: [
        ['Over the Top', 'Assembly Area', 'paceRunner', 'The barrage has lifted. Keep pace with the assault line.'],
        ['Gas in the Woods', 'Forest of Retz', 'gasAlarm', 'Gas shells are bursting among the trees. Mask up on the alarm.'],
        ['Barrage at the Edge', 'Forest Edge', 'incomingArtillery', 'German artillery is answering. Get down on INCOMING.']
      ],
      quest: buildQuest({
        id: 'mohCukelaRunner', title: 'Cut Off', locationName: 'Forest Edge', after: 2,
        say: 'In the thick woods the company has lost touch with the unit on its left.',
        prompt: 'Someone has to find them.',
        stat: 'endurance',
        choices: [
          ['Volunteer to carry word across the gap.', 'You find them. The line is joined again.'],
          ['Pass the report up to the command post.', 'Headquarters knows, though it takes time.'],
          ['Keep moving and hope they catch up.', 'The gap stays open.']
        ]
      })
    },
    {
      name: 'The Strongpoint',
      theme: 'The citation, flank the guns, assault with the bayonet',
      days: [
        ['The Citation', 'Command Post', 'missionBriefing', 'This is the record of what Sergeant Cukela did in the Forest of Retz on 18 July 1918.'],
        ['Crawl the Flank', 'Forest of Retz', 'nightMove', 'Cukela has gone forward alone. Work along the flank, stay low, and keep moving.'],
        ['Rush the Guns', 'German Strongpoint', 'bayonetCourse', 'The company surges forward behind him. Close with the bayonet.'],
        ['Buddy Aid', 'Aid Station', 'buddyAid', 'The advance has been costly. Get the wounded to cover and treat them.']
      ]
    },
    {
      name: 'Toward Vierzy',
      theme: 'Push across the wheat, mail call, honors',
      days: [
        ['Across the Wheat', 'Wheat Fields', 'rifleQual', 'German guns still cover the open fields toward Vierzy. Return aimed fire.'],
        ['Mail Call', 'Command Post', 'mailCall', 'Mail has caught up with the company. Answer to your name and share what came from home.'],
        ['Company Formation', 'Vierzy', 'campaignHonors', 'The company forms up. Honor the 66th and receive your expedition honors.']
      ]
    }
  ]
});

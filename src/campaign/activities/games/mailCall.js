/**
 * Mail Call. Squad bay the day after the Crucible. The lesson makes you wait out a wrong name,
 * sound off on yours, and hand Kim a cookie. The test is the real call: six names, then the box.
 * The Marine with no letter gets two cookies. The others get one. Leadership widens the sound-off window.
 * Field campaigns keep the choice rounds. A squad bay is the wrong room for a command tent.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT, runChoiceRounds } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';
import { isFieldCampaign } from '../../../campaigns/campaignRegistry.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';

const W = 160;
const H = 80;
const WW = 80;
const KEYS = ['Space', 'KeyA', 'KeyD', 'KeyE', 'KeyW'];
const EYE = '#14141f';
const TXT = '#2a2418';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const GOLD = '#e8c040';
const CAMO = '#4e5840';
const CAMO_D = '#3a4030';
const WALL = '#e7dcc8';
const FLOOR = '#b7aa96';
const HAT = '#8a6840';
const KHAKI = '#cbb98a';
const BOX = '#c49858';
const COOKIE = '#e4b15a';
const ENV = '#f7f4ee';

const GAP_MS = 420;
const MATES = [
  { name: 'RIOS', skin: '#9a6a48', mail: true },
  { name: 'OKAFOR', skin: '#6a4a30', mail: true },
  { name: 'KIM', skin: '#d0a070', mail: false }
];

const BANK = ['REEVES', 'RIVERA', 'RAMIREZ', 'ROLLINS', 'HAYES', 'HANSON', 'DIAZ', 'DUNN', 'BROOKS', 'BAKER', 'NGUYEN', 'NELSON', 'PATEL', 'PARKS', 'OWENS', 'OLSON', 'KELLY', 'KLEIN', 'OKADA', 'OLIVER', 'SANTIAGO', 'SHEPARD', 'JENSEN', 'JARVIS', 'GIBBS', 'GARCIA', 'WATSON', 'WALSH', 'YATES', 'YOUNG', 'CLARK', 'COLE', 'MURPHY', 'MOORE', 'THOMAS', 'TAYLOR', 'BURNS', 'BAILEY', 'DALE', 'DAWSON', 'LANE', 'LOPEZ', 'MARTINEZ', 'MYERS', 'WELLS', 'WHITE', 'HUGHES', 'HARPER', 'QUINN', 'POTTER', 'FROST', 'VAUGHN', 'INGRAM'];
const FILLERS = ['HALE', 'DIAZ', 'BROOKS', 'PATEL', 'NGUYEN', 'OWENS'];

const FIELD_MAIL_ROUNDS = [
  {
    prompt: 'A parcel from [home] arrives. Your fire team is watching.',
    choices: ['Split it with the fire team.', 'Stash it in your pack and eat alone.', 'Leave it behind. No room to carry it.'],
    answer: 0
  },
  {
    prompt: 'A letter says things at home are falling apart.',
    choices: ['Read it, put it away, and talk to your squad leader tonight.', 'Stop eating and sleeping over it.', 'Read it aloud to the whole line.'],
    answer: 0
  },
  {
    prompt: 'One Marine in your squad got no mail at all.',
    choices: ['Share yours and read him the funny parts.', 'Wave your letters around.', 'Not your problem.'],
    answer: 0
  }
];

function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function lastOf(name) {
  const raw = String(name || 'Recruit').trim().split(/\s+/).pop() || 'Recruit';
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return { raw: raw.toUpperCase(), pixel: (clean || 'RECRUIT').slice(0, 11) };
}

function decoyFor(pixel) {
  for (let n = Math.min(4, pixel.length); n >= 1; n--) {
    const hit = BANK.find(b => b !== pixel && b.startsWith(pixel.slice(0, n)));
    if (hit) return hit;
  }
  const made = `${pixel.slice(0, 2)}SON`;
  return made === pixel ? 'QUINN' : made;
}

function buildCalls(practice, pixel) {
  const decoy = decoyFor(pixel);
  if (practice) return [{ name: decoy, you: false }, { name: pixel, you: true }];
  const fillers = FILLERS.filter(n => n !== pixel && n !== decoy);
  return [
    { name: fillers[0], you: false },
    { name: decoy, you: false },
    { name: fillers[1], you: false },
    { name: pixel, you: true },
    { name: fillers[2], you: false },
    { name: fillers[3], you: false }
  ];
}

async function runFieldMailCall(container, character) {
  const home = getCharacterHometown(character)?.short ?? 'home';
  const rounds = FIELD_MAIL_ROUNDS.map(r => ({ ...r, prompt: r.prompt.replace('[home]', home) }));
  const r = await runChoiceRounds(container, {
    rounds,
    title: 'Mail Call',
    hint: 'Word from home. Handle what arrives like a Marine'
  });
  return buildActivityResult(Math.max(0.65, r.score), ['leadership'], r);
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runMailCall(container, character) {
  if (isFieldCampaign(character)) return runFieldMailCall(container, character);
  const who = lastOf(character?.name);
  const home = getCharacterHometown(character)?.short ?? 'home';
  const leadT = avgStatT(character, ['leadership']);
  const windowMs = Math.round(800 + 750 * leadT);
  const me = recruitColors(character);

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Mail Call',
      hint: '<strong>Space</strong> sounds off on your name · <strong>A</strong> / <strong>D</strong> face a Marine · <strong>Space</strong> hands a cookie · <strong>W</strong> closes the box'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    let phase = 'brief';
    let brief = null;
    let done = false;
    let practice = true;
    let t = 0;
    let B = null;
    const say = { text: '', ms: 0, who: 'di' };
    const speak = (text, ms, who = 'di') => Object.assign(say, { text, ms, who });

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    function showBrief(title, lines, onReady) {
      phase = 'brief';
      brief = { onReady };
      setStatus(`${title}<span class="mg-step-hint">${lines.join('<br>')}</span>`);
      if (ui.progress) ui.progress.textContent = 'Instruction period';
      replyRow.innerHTML = '<button type="button" class="btn mg-reply">READY (Space)</button>';
      replyRow.querySelector('button').addEventListener('click', readyUp);
    }

    function readyUp() {
      if (phase !== 'brief' || !brief) return;
      const next = brief.onReady;
      brief = null;
      replyRow.innerHTML = '';
      next();
    }

    function briefLesson() {
      showBrief('Mail Call: the lesson', [
        `He calls names. Yours is <strong>${esc(who.raw)}</strong>. <strong>Space</strong> sounds off only on that one.`,
        'Then the box from ' + esc(home) + '. <strong>A</strong> and <strong>D</strong> face a Marine. <strong>Space</strong> hands a cookie. The one with no letter gets two. The others get one.',
        '<strong>E</strong> eats. <strong>W</strong> closes the box. Close it, or eat, while anyone has none and he takes the box.',
        'First he calls a wrong name, then yours. Then hand Kim the cookie. Nothing counts, and he will not let you out until both are right.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Mail Call', [
        `Six names. Yours is <strong>${esc(who.raw)}</strong>. Sound off only on that one.`,
        'Then the box from ' + esc(home) + '. The Marine with no letter gets two. The others get one. The rest is yours.',
        'No labels this time.'
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      B = {
        mode: 'names',
        calls: buildCalls(isPractice, who.pixel),
        index: 0,
        beat: 0,
        letter: false,
        wrong: false,
        sounded: false,
        hold: 0,
        cookies: 0,
        got: [0, 0, 0],
        face: 0,
        over: false,
        afterMs: 0
      };
      replyRow.innerHTML = '';
      setStatus('...');
    }

    const call = () => B.calls[B.index];
    const windowOpen = () => practice || B.beat < windowMs;

    function nextName() {
      B.index += 1;
      B.beat = 0;
      B.sounded = false;
      B.hold = 0;
      if (B.index >= B.calls.length) openBox();
    }

    function openBox() {
      B.mode = 'box';
      B.cookies = practice ? 3 : 6;
      B.got = [0, 0, 0];
      B.face = practice ? 2 : 0;
      speak(practice ? 'HE GOT NOTHING.' : 'OPEN IT.', 1400, 'di');
    }

    function updateNames(dt) {
      const c = call();
      B.beat += dt;
      if (practice && c.you && B.letter) {
        B.hold += dt;
        if (B.hold > 650) openBox();
        return;
      }
      if (!practice) {
        if (B.beat >= windowMs + GAP_MS) nextName();
        return;
      }
      if (!c.you && B.beat >= 2600) nextName();
      else if (c.you && B.beat >= 4200) {
        B.beat = 0;
        speak('AGAIN.', 800, 'di');
      }
    }

    function soundOff() {
      if (phase !== 'play' || !B || B.over || B.mode !== 'names') return;
      if (!windowOpen() || B.sounded) return;
      const c = call();
      B.sounded = true;
      if (c.you && !B.wrong) {
        B.letter = true;
        B.hold = 0;
        speak('HERE, SIR.', 900, 'you');
        return;
      }
      B.wrong = true;
      B.letter = false;
      if (practice) {
        speak('NOT YOU.', 900, 'di');
        start(true);
        speak('NOT YOU.', 900, 'di');
        return;
      }
      speak('BACK IN THE BAG.', 1000, 'di');
    }

    function give() {
      if (phase !== 'play' || !B || B.over || B.mode !== 'box' || B.cookies <= 0) return;
      if (practice) {
        B.got[2] += 1;
        B.cookies -= 1;
        B.over = true;
        B.afterMs = 1500;
        speak('GOOD. NOW THE CALL.', 1400, 'di');
        return;
      }
      B.got[B.face] += 1;
      B.cookies -= 1;
      if (B.cookies === 0) finishBox();
    }

    function eat() {
      if (phase !== 'play' || !B || B.over || B.mode !== 'box' || B.cookies <= 0) return;
      if (practice) {
        speak('HE GOT NOTHING.', 1000, 'di');
        return;
      }
      if (B.got.some(n => n === 0)) {
        finish('taken');
        return;
      }
      B.cookies -= 1;
      if (B.cookies === 0) finishBox();
    }

    function closeBox() {
      if (phase !== 'play' || !B || B.over || B.mode !== 'box') return;
      if (practice) {
        speak('HE GOT NOTHING.', 1000, 'di');
        return;
      }
      finishBox();
    }

    function finishBox() {
      finish(B.got.some(n => n === 0) ? 'taken' : 'done');
    }

    function face(dir) {
      if (phase !== 'play' || !B || B.over || B.mode !== 'box' || practice) return;
      B.face = (B.face + dir + 3) % 3;
    }

    function update(dt) {
      if (dt <= 0) return;
      t += dt;
      say.ms -= dt;
      if (!B || B.over) {
        if (B?.over && practice && B.afterMs > 0) {
          B.afterMs -= dt;
          if (B.afterMs <= 0) briefTest();
        }
        return;
      }
      if (phase !== 'play') return;
      if (B.mode === 'names') updateNames(dt);
    }

    function advice() {
      if (!B) return ['', ''];
      if (B.mode === 'names') {
        if (practice) {
          return call().you
            ? ['Space', '<strong>That is you.</strong> Sound off. Space.']
            : ['', '<strong>Not you.</strong> Wait. Space here and he starts the names over.'];
        }
        return ['Space', 'Sound off with <strong>Space</strong> only when he calls your name.'];
      }
      if (practice) {
        return ['Space', '<strong>Kim got nothing.</strong> Hand him one. Space gives. E eats. W closes the box.'];
      }
      const name = MATES[B.face].name[0] + MATES[B.face].name.slice(1).toLowerCase();
      return ['Space', `Facing <strong>${name}</strong>. A and D change who. Space hands a cookie. E eats. W closes the box.`];
    }

    function drawRoom() {
      px(g, 0, 0, WALL, WW, 40);
      px(g, 0, 0, '#ddd2bc', WW, 6);
      px(g, 4, 8, '#6e5c48', 16, 8);
      px(g, 4, 8, '#8a7460', 16, 2);
      px(g, 24, 8, '#6e5c48', 16, 8);
      px(g, 24, 8, '#8a7460', 16, 2);
      px(g, 0, 26, FLOOR, WW, 14);
      px(g, 0, 26, '#c8bba6', WW, 2);
    }

    function drawDI(x, feet) {
      px(g, x - 1, feet - 16, HAT, 10, 1);
      px(g, x + 1, feet - 18, HAT, 6, 2);
      px(g, x + 2, feet - 14, '#c49870', 4, 3);
      px(g, x + 1, feet - 11, KHAKI, 6, 7);
      px(g, x + 1, feet - 4, '#3a342c', 2, 4);
      px(g, x + 5, feet - 4, '#3a342c', 2, 4);
      px(g, x + 8, feet - 9, '#5c4030', 5, 6);
      px(g, x + 9, feet - 10, '#5c4030', 3, 1);
    }

    function drawRecruit(x, feet, skin, opts = {}) {
      px(g, x, feet - 2, CAMO_D, 2, 2);
      px(g, x + 3, feet - 2, CAMO_D, 2, 2);
      px(g, x, feet - 8, CAMO, 6, 6);
      px(g, x + 1, feet - 7, GOLD, 2, 1);
      px(g, x - 2, feet - 8, CAMO, 2, opts.armUp ? 2 : 4);
      if (opts.armUp) px(g, x - 2, feet - 12, CAMO, 2, 4);
      px(g, x + 6, feet - 8, CAMO, 2, 3);
      px(g, x + 1, feet - 11, skin, 4, 3);
      px(g, x, feet - 13, CAMO_D, 6, 2);
      if (opts.mark) {
        px(g, x + 1, feet - 16, ACCENT, 4, 1);
        px(g, x + 2, feet - 15, ACCENT, 2, 1);
      }
      if (opts.envelope) {
        px(g, x + 6, feet - 10, '#c8b898', 4, 3);
        px(g, x + 6, feet - 10, ENV, 4, 2);
      }
    }

    function drawNames() {
      drawRoom();
      drawDI(2, 32);
      const skins = ['#c4a080', me.skin, '#8a6848', '#d0b090'];
      for (let i = 0; i < 4; i++) {
        drawRecruit(18 + i * 12, 32, skins[i], {
          mark: i === 1,
          armUp: i === 1 && say.who === 'you' && say.ms > 0
        });
      }
      if (windowOpen() && B.index < B.calls.length) {
        const name = call().name;
        drawPixelText(g, name, (WW - textWidth(name)) / 2, 1, TXT);
      }
    }

    function drawBox() {
      drawRoom();
      drawRecruit(4, 32, me.skin, { mark: true });
      px(g, 13, 22, '#8a5a30', 10, 6);
      px(g, 14, 23, '#f0d8a8', 8, 4);
      const shown = Math.min(B.cookies, 6);
      for (let i = 0; i < shown; i++) {
        px(g, 15 + (i % 3) * 3, 24 + Math.floor(i / 3) * 2, COOKIE, 2, 2);
      }
      const mates = practice ? [MATES[2]] : MATES;
      const spots = practice ? [36] : [26, 36, 46];
      mates.forEach((m, i) => {
        const x = spots[i];
        const on = practice || B.face === i;
        if (on) px(g, x - 1, 31, ACCENT, 8, 1);
        drawRecruit(x, 32, m.skin, { envelope: !practice && m.mail });
        const n = practice ? B.got[2] : B.got[i];
        for (let c = 0; c < n; c++) px(g, x + c * 3, 28, COOKIE, 2, 2);
      });
    }

    function drawHud() {
      const [key] = advice();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      if (say.ms <= 0 && practice && B && !B.over) {
        const tag = B.mode === 'box' ? 'HAND HIM ONE' : call().you ? 'THAT IS YOU' : 'NOT YOU';
        drawPixelText(g, tag, (W - textWidth(tag)) / 2, 16, TXT);
      }
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const sx = say.who === 'you' ? 70 : 24;
        const bx = clamp(sx, 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 14, color: EYE, tailX: clamp(sx, bx + 2, bx + bw - 3) });
      }
      if (!practice && B.mode === 'names' && windowOpen()) {
        const k = clamp(1 - B.beat / windowMs, 0, 1);
        px(g, 50, 24, EYE, 60, 4);
        px(g, 51, 25, k > 0.35 ? ACCENT : '#ff8a4a', Math.max(0, Math.round(58 * k)), 2);
      }
      const boxes = B.mode === 'names'
        ? [['SPC', 'HERE', key === 'Space' ? blink : B.letter ? GO : GREY]]
        : [
          ['SPC', 'GIVE', key === 'Space' ? blink : GREY],
          ['W', 'DONE', GREY]
        ];
      let x = B.mode === 'names' ? 128 : 116;
      for (const [kk, verb, fill] of boxes) {
        const w = Math.max(textWidth(kk), textWidth(verb)) + 6;
        drawKeyBox(g, x + w / 2, 62, kk, verb, fill);
        x += w + 4;
      }
    }

    function render() {
      if (phase === 'brief' || !B) {
        px(g, 0, 0, WALL, W, H);
        return;
      }
      g.save();
      g.scale(2, 2);
      if (B.mode === 'box') drawBox();
      else drawNames();
      g.restore();
      drawHud();
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      const hint = advice()[1];
      const head = practice ? 'Lesson' : 'Mail call';
      const detail = B.mode === 'names' && windowOpen()
        ? (call().you ? esc(who.raw) : call().name)
        : '';
      setStatus(`${head}${detail ? `: ${detail}` : ''}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice
          ? 'Instruction period · nothing counts'
          : B.mode === 'names'
            ? `Name ${Math.min(B.index + 1, B.calls.length)} of ${B.calls.length}`
            : `Cookies left ${B.cookies}`;
      }
      const meter = B.mode === 'names'
        ? B.index / B.calls.length
        : practice ? (B.got[2] > 0 ? 1 : 0) : clamp((B.got[0] + B.got[1] + B.got[2]) / 4, 0, 1);
      setMeter(ui, meter);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (e.repeat || !B || B.over) return;
      if (e.code === 'Space') {
        if (B.mode === 'names') soundOff();
        else give();
      } else if (e.code === 'KeyA') face(-1);
      else if (e.code === 'KeyD') face(1);
      else if (e.code === 'KeyE') eat();
      else if (e.code === 'KeyW') closeBox();
    };
    const onUp = () => {};
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefLesson();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done && phase !== 'brief') update(dt);
        updateHud();
        render();
      }
    });

    function finish(reason) {
      if (done || !B || B.over) return;
      B.over = true;
      done = true;
      const clean = B.got[0] >= 1 && B.got[1] >= 1 && B.got[2] >= 2;
      const score = reason === 'taken'
        ? 0.3
        : clean && B.letter ? 0.9
          : clean ? 0.74
            : B.letter ? 0.66
              : 0.55;
      const why = reason === 'taken'
        ? 'He took the box back'
        : clean && B.letter ? 'Your letter, and the box went around'
          : clean ? 'The box went around. Your letter went back in the bag'
            : B.letter ? 'You got your letter. The Marine with no letter only got one'
              : 'The box was short, and your letter went back in the bag';
      const failed = reason === 'taken';
      setStatus(`${failed ? `<span style="color:#ff6b6b">FAILED: ${why}</span>` : 'Mail call done'}`
        + `<span class="mg-step-hint">${why}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership'], {
          passed: !failed && score >= 0.5,
          reason,
          score,
          letter: B.letter,
          got: B.got.slice(),
          clean
        }));
      }, 2400);
    }
  });
}

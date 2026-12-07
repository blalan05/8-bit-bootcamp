/**
 * "ZEEEEERRRROOO!" — any drill instructor can stop a recruit on the depot between activities.
 * Freeze before he finishes the word, stay frozen (do not scratch that itch), answer whatever
 * he asks, then "CARRY ON!" → "AYE AYE, SIR!" and the walk resumes. Mistakes cost readiness;
 * a clean stop earns a little.
 */
import { mountGame, setProgress, setMeter, flashResult, createLoop, windowMsFor } from './activities/lib/minigameKit.js';
import { createBuffer, spriteFromRows, px, recruitColors } from './activities/lib/pixelArt.js';
import { DI_CALLOUTS, drawBubble, textWidth } from './activities/lib/diVoice.js';
import { mountStage } from './activities/games/processingStations.js';
import { drawDrillInstructor, drawCammieRecruit, CAMO, CAMO_TILE, FOOT_Y } from './activities/scenes/receivingScenes.js';
import { adjustReadiness, isSandbox } from './campaignState.js';
import { escapeHtml } from '../ui/html.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const ZERO_RED = '#c82020';

const ZERO_WORD = 'ZEEEEERRRROOOO!';
const YELL_MS = 1500;
const FREEZE_GRACE_MS = 250;
const OVERWALK_MS = 700;
const ITCH_AT_MS = 500;
const ANSWER_PAUSE_MS = 900;
const RELEASE_MS = 1600;
const CALLOUT_CHANCE = 0.5;
const DI_SPEED = 0.08;
const RECRUIT_WALK = 0.014;
const STRIDE_MS = 170;

/** Knowledge a D.I. might demand on the spot. Correct choice first; shuffled on display. */
const KNOWLEDGE = [
  {
    prompt: '"WHAT ARE YOUR CORE VALUES, RECRUIT?"',
    choices: ['Sir, honor, courage, and commitment, sir!', 'Sir, loyalty, duty, and respect, sir!', 'Sir, pride, discipline, and teamwork, sir!']
  },
  {
    prompt: '"WHEN IS THE MARINE CORPS BIRTHDAY?"',
    choices: ['Sir, 10 November 1775, sir!', 'Sir, 4 July 1776, sir!', 'Sir, 11 November 1918, sir!']
  },
  {
    prompt: '"WHERE WAS THE MARINE CORPS BORN?"',
    choices: ['Sir, Tun Tavern, Philadelphia, sir!', 'Sir, Parris Island, sir!', 'Sir, Boston Harbor, sir!']
  },
  {
    prompt: '"WHAT IS THE MARINE CORPS MOTTO?"',
    choices: ['Sir, Semper Fidelis, Always Faithful, sir!', 'Sir, Semper Paratus, Always Ready, sir!', 'Sir, First to Fight, sir!']
  },
  {
    prompt: '"WHAT IS YOUR FIRST GENERAL ORDER?"',
    choices: [
      'Sir, to take charge of this post and all government property in view, sir!',
      'Sir, to walk my post in a military manner, keeping always on the alert, sir!',
      'Sir, to report all violations of orders I am instructed to enforce, sir!'
    ]
  },
  {
    prompt: '"WHAT IS YOUR THIRD GENERAL ORDER?"',
    choices: [
      'Sir, to report all violations of orders I am instructed to enforce, sir!',
      'Sir, to take charge of this post and all government property in view, sir!',
      'Sir, to quit my post only when properly relieved, sir!'
    ]
  },
  {
    prompt: '"FIRST LINE OF THE MARINES\' HYMN. NOW!"',
    choices: ['Sir, from the Halls of Montezuma, sir!', 'Sir, anchors aweigh, my boys, sir!', 'Sir, off we go into the wild blue yonder, sir!']
  }
];

const RELEASE = {
  prompt: '"CARRY ON, RECRUIT!"',
  choices: ['Sir, aye aye, sir!', 'Sir, yes, sir!', 'Okay, Drill Instructor.']
};

function buildQuestions(locationName) {
  const pool = [...KNOWLEDGE].sort(() => Math.random() - 0.5);
  const questions = [];
  if (locationName) {
    const place = escapeHtml(locationName);
    questions.push({
      prompt: '"WHERE ARE YOU GOING, RECRUIT?"',
      choices: [`Sir, this recruit is going to ${place}, sir!`, 'Sir, this recruit is going to the PX, sir!', 'Uh... back to the barracks?']
    });
  } else {
    questions.push(pool.pop());
  }
  questions.push(pool.pop());
  return questions;
}

/** Daytime depot: stucco building with a red tile roof and arcade, palm, sidewalk. */
function buildDepotStreet() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#8ec5e8', W, 40);
  for (const [x, y, w] of [[18, 6, 16], [70, 3, 22], [128, 8, 14]]) {
    px(g, x, y, '#f4f8fc', w, 2);
    px(g, x + 3, y - 1, '#f4f8fc', w - 6, 1);
  }
  // Building
  px(g, 24, 16, '#e8dcc0', 136, 42);
  px(g, 24, 16, '#d8ccb0', 136, 1);
  px(g, 20, 10, '#b04a30', 140, 6);
  g.fillStyle = '#8a3420';
  for (let x = 20; x < W; x += 3) g.fillRect(x, 12, 1, 4);
  px(g, 20, 15, '#7a2a18', 140, 1);
  // Arcade
  for (let x = 30; x < W; x += 18) {
    px(g, x, 34, '#5a4a38', 12, 24);
    px(g, x + 1, 32, '#5a4a38', 10, 2);
    px(g, x + 3, 31, '#5a4a38', 6, 1);
    px(g, x, 34, '#3a2e22', 1, 24);
  }
  for (let x = 30; x < W; x += 18) px(g, x + 3, 20, '#4a5a6a', 6, 7);
  // Palm
  px(g, 8, 14, '#7a5a38', 3, 46);
  px(g, 9, 14, '#5a4028', 1, 46);
  for (const [dx, dy, w] of [[-8, 12, 9], [2, 11, 10], [-6, 9, 7], [3, 8, 8], [-2, 7, 6]]) px(g, 9 + dx, dy, '#3a7a3a', w, 2);
  // Sidewalk
  px(g, 0, 58, '#c8c0b0', W, H - 58);
  px(g, 0, 58, '#a8a090', W, 1);
  g.fillStyle = '#b0a898';
  for (let x = 6; x < W; x += 20) g.fillRect(x, 59, 1, H - 59);
  px(g, 0, 76, '#9a9284', W, 1);
  return canvas;
}

/**
 * Show the stop as an overlay. Resolves with the (possibly) updated character.
 * @param {object} character
 * @param {{ locationName?: string }} [opts]
 */
export function runZeroEncounter(character, { locationName } = {}) {
  return new Promise(resolve => {
    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel recruiter-panel campaign-panel recruiter-panel--pullup">
        <h2 class="menu-title">ZERO!</h2>
        <p class="menu-subtitle">${locationName ? `En route to ${escapeHtml(locationName)}` : 'On the depot'}</p>
        <div class="recruiter-body"></div>
        <div class="recruiter-actions"></div>
      </div>`;
    document.body.appendChild(overlay);
    const panel = overlay.querySelector('.campaign-panel');
    const body = overlay.querySelector('.recruiter-body');
    const actions = overlay.querySelector('.recruiter-actions');

    const ui = mountGame(body, {
      title: 'A drill instructor stops you',
      hint: 'Freeze before he finishes ZERO (<strong>Space</strong> or FREEZE). Stay frozen. Answer him. Carry on when told.'
    });
    const { stage, status } = mountStage(ui);
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');
    const g = stage.ctx;
    const street = buildDepotStreet();
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
    const skin = recruitColors(character).skin;
    const answerMs = windowMsFor(character, ['intelligence'], 5500, 7500);
    const calloutMs = windowMsFor(character, ['leadership'], 1500, 2200);
    const holdMs = 2200 + Math.random() * 800;
    const walkMs = 900 + Math.random() * 900;

    const questions = buildQuestions(locationName);
    const callout = Math.random() < CALLOUT_CHANCE ? DI_CALLOUTS[Math.floor(Math.random() * DI_CALLOUTS.length)] : null;
    const steps = questions.length + (callout ? 1 : 0) + 1;

    const di = { x: -14, tx: 12, yell: false, mouth: 0, point: false };
    const r = { x: 44, skin, stride: 0, flinch: 0, snap: 0, sound: 0, dart: 0, sweat: false };
    const diSays = { text: '', color: EYE, ms: 0 };
    const recruitSays = { text: '', color: EYE, ms: 0 };
    const log = { froze: true, still: true, answers: 0, callout: null, reply: false };

    let phase = 'walk';
    let phaseT = 0;
    let t = 0;
    let stepT = 0;
    let shout = 0;
    let walking = true;
    let itch = false;
    let asked = null;
    let qIndex = 0;
    let mistakes = 0;

    const say = (who, text, ms, color = EYE) => Object.assign(who, { text, ms, color });
    const setStatus = (text, cls = '') => {
      status.innerHTML = text;
      status.className = `mg-prompt ${cls}`;
    };
    const go = (next) => { phase = next; phaseT = 0; };

    function miss(text, bubble = '') {
      mistakes++;
      r.flinch = 500;
      r.sweat = true;
      shout = 700;
      if (bubble) say(diSays, bubble, 900, ZERO_RED);
      flashResult(ui, 'miss', text);
    }

    function freeze() {
      walking = false;
      r.snap = 350;
    }

    function setReplies(options) {
      replyRow.classList.toggle('mg-reply-row--stack', options.some(o => o.label.length > 24));
      replyRow.innerHTML = options.map((o, i) =>
        `<button type="button" class="btn btn-secondary mg-reply${o.cls ? ` ${o.cls}` : ''}" data-i="${i}">${o.label}</button>`
      ).join('');
    }

    /** Multiple choice under a timer; done(hit, timedOut). */
    function ask(q, timeMs, done) {
      const options = q.choices.map((label, i) => ({ label, correct: i === 0 })).sort(() => Math.random() - 0.5);
      asked = { options, timeMs, done };
      setStatus(q.prompt);
      setReplies(options);
      say(diSays, '?', timeMs);
      go('asking');
    }

    function answer(i) {
      if (phase !== 'asking' || !asked) return;
      const { options, done } = asked;
      const opt = options[i];
      asked = null;
      replyRow.innerHTML = '';
      diSays.ms = 0;
      done(Boolean(opt?.correct), !opt);
    }

    function onFreezeInput() {
      if (phase === 'yell' && walking) {
        freeze();
        replyRow.innerHTML = '';
        setStatus('FROZEN.', 'mg-prep-word');
        flashResult(ui, 'hit', 'FROZE');
      } else if (phase === 'hold' && log.still) {
        log.still = false;
        itch = false;
        replyRow.innerHTML = '';
        miss('YOU MOVED!', 'I SAID ZERO!');
      }
    }

    replyRow.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.freeze !== undefined || btn.dataset.itch !== undefined) { onFreezeInput(); return; }
      answer(Number(btn.dataset.i));
    });
    stage.canvas.addEventListener('pointerdown', onFreezeInput);
    const onKey = (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      e.preventDefault();
      onFreezeInput();
    };
    window.addEventListener('keydown', onKey);

    function nextQuestion() {
      if (qIndex < questions.length) {
        const q = questions[qIndex++];
        setProgress(ui, qIndex, steps);
        ask(q, answerMs, (hit, timedOut) => {
          if (hit) {
            log.answers++;
            r.sound = 700;
            say(recruitSays, 'SIR!', 700);
            flashResult(ui, 'hit');
          } else {
            miss(timedOut ? 'TOO SLOW' : 'WRONG', timedOut ? 'SOUND OFF!' : 'WRONG!');
          }
          go('pause');
        });
        return;
      }
      if (callout && log.callout === null) {
        setProgress(ui, questions.length + 1, steps);
        setStatus(callout.call, 'mg-exec-word mg-exec-word--live');
        say(diSays, callout.call, calloutMs);
        shout = 500;
        asked = {
          options: DI_CALLOUTS.map(c => ({ label: c.reply, correct: c.id === callout.id })).sort(() => Math.random() - 0.5),
          timeMs: calloutMs,
          done: (hit, timedOut) => {
            log.callout = hit;
            if (hit) {
              r.sound = 600;
              say(recruitSays, callout.reply, 800);
              flashResult(ui, 'hit', callout.reply);
            } else {
              miss(timedOut ? 'TOO SLOW' : 'WRONG REPLY', callout.call);
            }
            go('pause');
          }
        };
        setReplies(asked.options);
        go('asking');
        return;
      }
      setProgress(ui, steps, steps);
      say(diSays, 'CARRY ON!', answerMs, EYE);
      shout = 500;
      ask(RELEASE, answerMs, (hit, timedOut) => {
        log.reply = hit;
        if (hit) {
          r.sound = 700;
          say(recruitSays, 'AYE AYE, SIR!', 1000);
          flashResult(ui, 'hit', 'AYE AYE, SIR!');
        } else {
          miss(timedOut ? 'TOO SLOW' : 'AYE AYE, RECRUIT!', 'AYE AYE!');
        }
        di.tx = -24;
        walking = true;
        r.sweat = false;
        setStatus('Carry on.', 'mg-prep-word');
        go('release');
      });
    }

    function showResult() {
      loop.stop();
      window.removeEventListener('keydown', onKey);
      ui.dispose();
      panel.classList.remove('recruiter-panel--pullup');
      const sandbox = isSandbox(character);
      const delta = mistakes === 0 ? 2 : mistakes === 1 ? 0 : -Math.min(4, mistakes);
      const updated = sandbox ? character : adjustReadiness(character, delta);
      const row = (ok, text) => `<p class="promotion-check promotion-check--${ok ? 'ok' : 'no'}">${text}</p>`;
      overlay.querySelector('.menu-title').textContent = mistakes === 0 ? 'Squared Away' : mistakes === 1 ? 'Carry On' : 'Remedial Attention';
      body.innerHTML = `
        <p class="recruiter-copy">${mistakes === 0
          ? 'The drill instructor lets you go without another word. That is as good as it gets.'
          : mistakes === 1 ? 'Close enough. This time.' : 'He takes your name. You will see him again.'}</p>
        <div class="recruiter-results">
          ${row(log.froze, 'Froze on ZERO')}
          ${row(log.still, 'Stayed frozen')}
          ${row(log.answers === questions.length, `Answered ${log.answers} / ${questions.length}`)}
          ${callout ? row(log.callout, `${callout.call} — "${callout.reply}"`) : ''}
          ${row(log.reply, '"Aye aye, sir!" to carry on')}
          ${sandbox ? '' : `<div class="recruiter-result-row"><span>Readiness</span><span class="stat-delta ${delta >= 0 ? 'stat-delta--up' : 'stat-delta--down'}">${delta >= 0 ? '+' : ''}${delta}</span></div>`}
        </div>`;
      actions.innerHTML = '<button type="button" class="btn btn-primary" id="zero-continue">Carry On</button>';
      overlay.querySelector('#zero-continue').addEventListener('click', () => {
        overlay.remove();
        resolve(updated);
      }, { once: true });
    }

    function render() {
      g.drawImage(street, 0, 0);
      drawCammieRecruit(g, camo, t, r);
      if (itch && Math.floor(t / 250) % 2 === 0) px(g, Math.round(r.x) - 1, FOOT_Y - 28, '#e05050', 2, 1);
      drawDrillInstructor(g, camo, t, di);
      if (diSays.ms > 0) {
        const w = textWidth(diSays.text) + 5;
        const x = Math.max(1, Math.min(W - w - 1, Math.round(di.x) - 6));
        drawBubble(g, diSays.text, { x, y: 10, tailX: Math.round(di.x) + 2, color: diSays.color });
      }
      if (recruitSays.ms > 0) {
        const w = textWidth(recruitSays.text) + 5;
        const x = Math.max(1, Math.min(W - w - 1, Math.round(r.x) + 6));
        drawBubble(g, recruitSays.text, { x, y: 24, tailX: Math.round(r.x) + 4, color: recruitSays.color });
      }
    }

    const approach = (cur, target, speed, dt) => {
      const d = target - cur;
      return Math.abs(d) <= speed * dt ? target : cur + Math.sign(d) * speed * dt;
    };

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        t += dt;
        phaseT += dt;
        for (const k of ['flinch', 'snap', 'sound', 'dart']) r[k] = Math.max(0, r[k] - dt);
        diSays.ms -= dt;
        recruitSays.ms -= dt;
        shout = Math.max(0, shout - dt);
        di.x = approach(di.x, di.tx, DI_SPEED, dt);
        if (walking) {
          r.x += RECRUIT_WALK * dt * (phase === 'release' ? 1.6 : 1);
          stepT += dt;
          if (stepT >= STRIDE_MS) { stepT = 0; r.stride = r.stride === 0 ? 1 : 0; }
        }

        if (phase === 'walk') {
          setStatus(`Walking${locationName ? ` to ${escapeHtml(locationName)}` : ''}...`, 'mg-prep-word');
          if (phaseT >= walkMs) {
            go('yell');
            setStatus(`${ZERO_WORD}`, 'mg-exec-word mg-exec-word--zero');
            setReplies([{ label: 'FREEZE!', cls: 'mg-reply--freeze' }]);
            replyRow.querySelector('button').dataset.freeze = '';
          }
        } else if (phase === 'yell') {
          shout = 120;
          const shown = ZERO_WORD.slice(0, Math.max(1, Math.ceil(ZERO_WORD.length * Math.min(1, phaseT / (YELL_MS * 0.85)))));
          say(diSays, shown, 200, ZERO_RED);
          if (phaseT >= YELL_MS + FREEZE_GRACE_MS) {
            if (walking) {
              log.froze = false;
              replyRow.innerHTML = '';
              setStatus('"DID I SAY KEEP WALKING?!"', 'mg-exec-word mg-exec-word--zero');
              miss('LATE', 'ZERO!');
              go('overwalk');
            } else {
              go('hold');
              di.tx = Math.round(r.x) - 17;
            }
          }
        } else if (phase === 'overwalk') {
          if (phaseT >= OVERWALK_MS) {
            freeze();
            go('hold');
            di.tx = Math.round(r.x) - 17;
          }
        } else if (phase === 'hold') {
          if (!itch && log.still && phaseT >= ITCH_AT_MS) {
            itch = true;
            setStatus('Frozen. Your nose itches...', 'mg-prep-word');
            setReplies([{ label: 'Scratch your nose', cls: 'mg-reply--itch' }]);
            replyRow.querySelector('button').dataset.itch = '';
          }
          if (phaseT >= holdMs) {
            itch = false;
            replyRow.innerHTML = '';
            nextQuestion();
          }
        } else if (phase === 'asking') {
          setMeter(ui, asked ? Math.max(0, 1 - phaseT / asked.timeMs) : 0);
          if (asked && phaseT >= asked.timeMs) answer(-1);
        } else if (phase === 'pause') {
          setMeter(ui, 0);
          if (phaseT >= ANSWER_PAUSE_MS) nextQuestion();
        } else if (phase === 'release') {
          setMeter(ui, 0);
          if (phaseT >= RELEASE_MS) { go('done'); showResult(); return; }
        }

        di.point = phase === 'yell' || phase === 'overwalk';
        di.yell = shout > 0;
        di.mouth = shout > 0 ? 2 : phase === 'asking' ? 1 : 0;
        render();
      }
    });

    setProgress(ui, 0, steps);
    render();
  });
}

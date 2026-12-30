/**
 * Graduation Parade. Pass in review on the Parade Deck, open ranks, the Eagle, Globe, and Anchor,
 * then dismissed. Same cadence as close order drill: preparatory command, command of execution,
 * next step. W marches, K halts. On the march, D is eyes right and A is ready front.
 * At the halt after the pass: S opens ranks, Space receives the emblem, D is dismissed.
 * The lesson calls each command. A miss, and he calls it again. Nothing counts.
 * The test is the parade. Early, late, the wrong movement, or a miss is a gig. Three gigs fails.
 * Leadership widens the timing window.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px } from '../lib/pixelArt.js';
import { drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import {
  DECK_W, DECK_BOUNDS, DIRS,
  buildParadeDeck, drawRecruitTop, drawDITop, drawFootfall, drawDeckBubble
} from '../drillCadence/drillCadenceScene.js';
import { getCharacterHometown } from '../../../character/createCharacter.js';

const KEYS = ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyK', 'Space'];
const EYE = '#14141f';
const BEAT_MS = 536;
const STEP_PX = 2;
const OPEN_PX = 4;
const FOLLOW_MS = 480;
const GIGS_FAIL = 3;
const RANK_GAP = 7;
const OPEN_GAP = 12;

const CMDS = {
  march: { prep: 'FORWARD', exec: 'MARCH!', key: 'KeyW', call: 'FORWARD MARCH' },
  eyes: { prep: 'EYES', exec: 'RIGHT!', key: 'KeyD', call: 'EYES RIGHT' },
  front: { prep: 'READY', exec: 'FRONT!', key: 'KeyA', call: 'READY FRONT' },
  halt: { prep: 'PLATOON', exec: 'HALT!', key: 'KeyK', call: 'PLATOON HALT' },
  open: { prep: 'OPEN RANKS', exec: 'MARCH!', key: 'KeyS', call: 'OPEN RANKS' },
  emblem: { prep: 'EMBLEM', exec: 'RECEIVE!', key: 'Space', call: 'RECEIVE THE EMBLEM' },
  dismiss: { prep: 'PLATOON', exec: 'DISMISSED!', key: 'KeyD', call: 'DISMISSED' }
};

const LESSON = ['march', 'eyes', 'front', 'halt', 'open', 'emblem', 'dismiss'];
const CARD = ['march', 'eyes', 'front', 'halt', 'open', 'emblem', 'dismiss'];

const FILES = 4;
const RANKS = 3;
const YOU_FILE = 1;
const YOU_RANK = 1;

function offsetOf(file, rank, dir, gap = RANK_GAP) {
  const lx = (file - YOU_FILE) * RANK_GAP;
  const ly = (rank - YOU_RANK) * gap;
  const table = [[lx, ly], [-ly, lx], [-lx, -ly], [ly, -lx]];
  return table[dir];
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runGraduationParade(container, character) {
  const leadT = avgStatT(character, ['leadership']);
  const sharpMs = Math.round(120 + 80 * leadT);
  const goodMs = Math.round(240 + 140 * leadT);
  const lateMs = goodMs + 220;
  const deck = buildParadeDeck();
  const home = getCharacterHometown(character);
  const from = home ? home.city : '';

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Graduation Parade',
      hint: 'Stand fast on the preparatory command. Execute on the <strong>next step</strong>. <strong>W</strong> march, <strong>K</strong> halt. On the march: <strong>D</strong> eyes right, <strong>A</strong> ready front. At the halt: <strong>S</strong> open ranks, <strong>Space</strong> receives the emblem, <strong>D</strong> dismissed.'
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
    let beat = -1;
    let B = null;
    const say = { text: '', ms: 0 };
    const speak = (text, ms) => Object.assign(say, { text, ms });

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
      const family = from ? `Your family from ${from} is in the stands.` : 'Your family is in the stands.';
      showBrief('Graduation: the lesson', [
        family,
        'He calls a preparatory command. Stand fast. Execute on the next step, the ringed foot.',
        '<strong>W</strong> forward march. On the march: <strong>D</strong> eyes right, <strong>A</strong> ready front, <strong>K</strong> platoon halt.',
        'At the halt: <strong>S</strong> open ranks. The unit leader walks the ranks. <strong>Space</strong> receives the emblem. <strong>D</strong> dismissed.',
        'Seven commands. A miss, and he calls it again. Nothing counts.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Graduation Parade', [
        'Pass in review. March past the reviewing stand, eyes right, ready front, then halt.',
        'Open ranks so the unit leader can walk the ranks and give out the Eagle, Globe, and Anchor.',
        'Then dismissed. Early, late, the wrong movement, or a miss is a gig. Three gigs fails.'
      ], () => start(false));
    }

    function makePlatoon() {
      const list = [];
      for (let rank = 0; rank < RANKS; rank++) {
        for (let file = 0; file < FILES; file++) {
          const [ox, oy] = offsetOf(file, rank, 1);
          list.push({
            file,
            rank,
            x: 40 + ox,
            y: 50 + oy,
            dir: 1,
            marching: false,
            foot: 0,
            you: file === YOU_FILE && rank === YOU_RANK,
            eyes: false,
            openLeft: 0
          });
        }
      }
      return list;
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      done = false;
      t = 0;
      beat = -1;
      say.text = '';
      say.ms = 0;
      B = {
        card: isPractice ? LESSON : CARD,
        index: 0,
        gigs: 0,
        platoon: makePlatoon(),
        call: null,
        gap: 2,
        followAt: 0,
        dressed: true,
        over: false,
        afterMs: 0,
        pose: null,
        emblem: false,
        open: false,
        opening: false,
        dismissed: false,
        dismissMs: 0,
        leaderReady: false,
        walking: false,
        di: { x: 28, y: 36, dir: 1, marching: false, foot: 0 }
      };
      replyRow.innerHTML = '';
      setStatus('...');
    }

    const you = () => B.platoon.find(r => r.you);
    const nextId = () => B.card[B.index];
    const gapNow = () => (B.open ? OPEN_GAP : RANK_GAP);

    function commandOf(code) {
      if (B.dismissed || B.opening || B.walking) return null;
      if (you().marching) {
        if (code === 'KeyD') return 'eyes';
        if (code === 'KeyA') return 'front';
        if (code === 'KeyK') return 'halt';
        return null;
      }
      if (code === 'KeyW' && !B.open) return 'march';
      if (code === 'KeyS' && !B.open) return 'open';
      if (code === 'Space' && B.open && !B.emblem) return 'emblem';
      if (code === 'KeyD' && B.emblem) return 'dismiss';
      return null;
    }

    function apply(cmd) {
      const lead = you();
      if (cmd === 'march') {
        for (const r of B.platoon) r.marching = true;
      } else if (cmd === 'halt') {
        for (const r of B.platoon) r.marching = false;
      } else if (cmd === 'eyes') lead.eyes = true;
      else if (cmd === 'front') lead.eyes = false;
      else if (cmd === 'open') {
        B.open = true;
        B.opening = true;
        for (const r of B.platoon) {
          r.openLeft = RANKS - 1 - r.rank;
          r.marching = r.openLeft > 0;
        }
      } else if (cmd === 'emblem') B.emblem = true;
      else if (cmd === 'dismiss') {
        B.dismissed = true;
        B.dismissMs = 1600;
        for (const r of B.platoon) {
          r.dir = 2;
          r.marching = true;
          r.eyes = false;
        }
      }
    }

    function snapshot() {
      return {
        emblem: B.emblem,
        open: B.open,
        opening: B.opening,
        dismissed: B.dismissed,
        leaderReady: B.leaderReady,
        walking: B.walking,
        di: { ...B.di },
        men: B.platoon.map(r => ({
          x: r.x, y: r.y, dir: r.dir, marching: r.marching, foot: r.foot, eyes: r.eyes, openLeft: r.openLeft
        }))
      };
    }

    function restore(pose) {
      B.emblem = pose.emblem;
      B.open = pose.open;
      B.opening = pose.opening;
      B.dismissed = pose.dismissed;
      B.leaderReady = pose.leaderReady;
      B.walking = pose.walking;
      Object.assign(B.di, pose.di);
      B.platoon.forEach((r, i) => Object.assign(r, pose.men[i]));
      B.dressed = true;
      B.followAt = 0;
    }

    function dress() {
      if (B.dismissed || B.opening) return;
      const lead = you();
      const gap = gapNow();
      for (const r of B.platoon) {
        r.dir = lead.dir;
        r.marching = lead.marching;
        r.eyes = lead.eyes;
        if (r.you) continue;
        const [ox, oy] = offsetOf(r.file, r.rank, lead.dir, gap);
        r.x = lead.x + ox;
        r.y = lead.y + oy;
      }
      B.dressed = true;
    }

    function issue() {
      const id = nextId();
      if (!id) return;
      if (id === 'emblem' && !B.leaderReady) {
        B.walking = true;
        B.di.marching = true;
        return;
      }
      B.pose = snapshot();
      B.call = {
        id,
        cmd: CMDS[id],
        prepBeat: beat + 1,
        execBeat: beat + 3,
        targetBeat: beat + 4,
        resolved: false
      };
    }

    function recall() {
      if (B.pose) restore(B.pose);
      B.call = null;
      B.gap = 2;
      B.walking = false;
      B.di.marching = false;
    }

    function gig(why) {
      if (practice) {
        speak('AGAIN.', 900);
        recall();
        return;
      }
      B.gigs += 1;
      speak(why, 800);
      if (B.gigs >= GIGS_FAIL) finish('gigs');
      else recall();
    }

    function settle(kind) {
      const call = B.call;
      call.resolved = true;
      apply(call.id);
      B.index += 1;
      // The move is banked; a stray press before the next call must not undo it.
      B.pose = null;
      B.dressed = false;
      B.followAt = t + FOLLOW_MS;
      if (kind === 'sharp') speak('SHARP.', 700);
      else if (kind === 'good') speak('GOOD.', 700);
      else speak(kind === 'early' ? 'EARLY.' : 'LATE.', 700);
    }

    function press(code) {
      if (phase !== 'play' || !B || B.over || done) return;
      if (B.walking || B.opening || B.dismissed) return;
      const call = B.call;
      const execT = call ? call.execBeat * BEAT_MS : Infinity;
      if (!call || call.resolved || beat < call.prepBeat) {
        gig('AS YOU WERE.');
        return;
      }
      if (t < execT) {
        gig('STAND FAST.');
        return;
      }
      if (commandOf(code) !== call.id) {
        gig('WRONG MOVE.');
        return;
      }
      const diff = t - call.targetBeat * BEAT_MS;
      if (Math.abs(diff) <= sharpMs) settle('sharp');
      else if (Math.abs(diff) <= goodMs) settle('good');
      else if (practice) {
        speak(diff < 0 ? 'EARLY.' : 'LATE.', 800);
        recall();
      } else {
        settle(diff < 0 ? 'early' : 'late');
        B.gigs += 1;
        if (B.gigs >= GIGS_FAIL) finish('gigs');
      }
    }

    function stepMarch() {
      for (const r of B.platoon) {
        if (!r.marching) continue;
        const [dx, dy] = DIRS[r.dir];
        r.x = Math.max(DECK_BOUNDS.x0, Math.min(DECK_BOUNDS.x1, r.x + dx * STEP_PX));
        r.y = Math.max(DECK_BOUNDS.y0, Math.min(DECK_BOUNDS.y1, r.y + dy * STEP_PX));
        r.foot = r.foot ? 0 : 1;
      }
    }

    function stepOpen() {
      let left = 0;
      for (const r of B.platoon) {
        if (r.openLeft <= 0) {
          r.marching = false;
          continue;
        }
        const [dx, dy] = DIRS[r.dir];
        r.x = Math.max(DECK_BOUNDS.x0, Math.min(DECK_BOUNDS.x1, r.x + dx * OPEN_PX));
        r.y = Math.max(DECK_BOUNDS.y0, Math.min(DECK_BOUNDS.y1, r.y + dy * OPEN_PX));
        r.foot = r.foot ? 0 : 1;
        r.openLeft -= 1;
        r.marching = r.openLeft > 0;
        left += r.openLeft;
      }
      if (left <= 0) {
        B.opening = false;
        B.dressed = false;
        B.followAt = t;
      }
    }

    function walkLeader(dt) {
      if (!B.walking) return;
      const lead = you();
      const rearX = Math.min(...B.platoon.map(r => r.x));
      const tx = rearX - 10;
      const ty = lead.y;
      const dx = tx - B.di.x;
      const dy = ty - B.di.y;
      const dist = Math.hypot(dx, dy);
      const step = 28 * dt / 1000;
      B.di.dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 1 : 3) : (dy >= 0 ? 2 : 0);
      B.di.foot = Math.floor(t / BEAT_MS) % 2;
      if (dist <= step + 0.4) {
        B.di.x = tx;
        B.di.y = ty;
        B.di.marching = false;
        B.walking = false;
        B.leaderReady = true;
        B.gap = 1;
        speak('RANKS OPEN.', 800);
      } else {
        B.di.x += dx / dist * step;
        B.di.y += dy / dist * step;
      }
    }

    function onBeat(b) {
      if (B.opening) stepOpen();
      else if (you().marching && !B.dismissed) stepMarch();
      const call = B.call;
      if (call && !call.resolved) {
        if (b === call.prepBeat) speak(call.cmd.prep, BEAT_MS * 2 - 40);
        if (b === call.execBeat) speak(call.cmd.exec, BEAT_MS);
        if (b > call.targetBeat && t - call.targetBeat * BEAT_MS > lateMs) {
          call.resolved = true;
          gig('MISSED IT.');
        }
      }
      if (!B.call && B.dressed && !B.opening && !B.walking && B.index < B.card.length && !B.over && !B.dismissed) {
        if (B.gap > 0) B.gap -= 1;
        else issue();
      }
      if (B.call?.resolved && B.dressed && !B.opening) {
        B.call = null;
        const prev = B.card[B.index - 1];
        B.gap = prev === 'march' || prev === 'eyes' ? 6 : 2;
      }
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
      if (B.walking) walkLeader(dt);
      if (B.dismissed) {
        B.dismissMs -= dt;
        for (const r of B.platoon) {
          r.y = Math.min(DECK_BOUNDS.y1 + 4, r.y + 22 * dt / 1000);
          r.foot = Math.floor(t / 180) % 2;
        }
        B.di.y = Math.min(DECK_BOUNDS.y1, B.di.y + 16 * dt / 1000);
        if (B.dismissMs <= 0) {
          if (practice) {
            B.over = true;
            B.afterMs = 1400;
            speak('GOOD.', 800);
          } else finish('done');
        }
        return;
      }
      if (!B.dressed && !B.opening && t >= B.followAt) dress();
      const nextBeat = Math.floor(t / BEAT_MS);
      while (beat < nextBeat) {
        beat += 1;
        onBeat(beat);
        if (B.over) break;
      }
      const call = B.call;
      if (call && !call.resolved && beat > call.targetBeat && t - call.targetBeat * BEAT_MS > lateMs) {
        call.resolved = true;
        gig('MISSED IT.');
      }
      if (practice && B.index >= B.card.length && B.dismissed && B.dismissMs <= 0) {
        B.over = true;
        B.afterMs = 1400;
        speak('GOOD.', 800);
      }
    }

    function drawStands() {
      for (let i = 0; i < 8; i++) {
        const x = 18 + i * 16;
        px(g, x, 2, i % 2 ? '#c45a4a' : '#3a6a9a', 3, 3);
        px(g, x, 1, '#d0a070', 3, 2);
      }
    }

    function render() {
      g.drawImage(deck, 0, 0);
      drawStands();
      if (phase === 'brief' || !B) return;
      const ordered = B.platoon.slice().sort((a, b) => a.y - b.y);
      for (const r of ordered) drawRecruitTop(g, { ...r, jitter: 0 }, t);
      drawDITop(g, B.di.x, B.di.y, B.di.dir, B.di.marching, B.di.foot);
      const lead = you();
      if (lead.eyes) px(g, Math.round(lead.x) - 1, Math.round(lead.y) - 3, '#ffd94a', 2, 1);
      const call = B.call;
      const foot = ((beat % 2) + 2) % 2;
      const pulse = (t - Math.max(0, beat) * BEAT_MS) < BEAT_MS * 0.45;
      const ring = call && !call.resolved && beat >= call.execBeat ? ((call.targetBeat % 2) + 2) % 2 : -1;
      drawFootfall(g, foot, pulse, ring);
      if (say.ms > 0 && say.text) drawDeckBubble(g, say.text, B.di.x, B.di.y - 14, EYE);
      if (B.emblem && !B.dismissed) {
        px(g, Math.round(lead.x) + 4, Math.round(lead.y) - 8, '#c8a040', 6, 4);
        drawPixelText(g, 'EGA', Math.round(lead.x) + 2, Math.round(lead.y) - 14, EYE);
      }
      const tag = practice ? 'LESSON' : `GIG ${B.gigs}`;
      drawPixelText(g, tag, DECK_W - textWidth(tag) - 3, 10, B.gigs ? '#ff6b6b' : EYE);
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      const call = B.call;
      const id = B.card[Math.min(B.index, B.card.length - 1)];
      const cmd = CMDS[id] || CMDS.dismiss;
      let line = practice ? `Lesson: ${cmd.call}` : 'Graduation Parade';
      if (B.walking) line = 'The unit leader walks the ranks.';
      else if (B.opening) line = 'Open ranks.';
      else if (B.dismissed) line = 'Dismissed.';
      else if (call && !call.resolved && beat >= call.execBeat) line = `${call.cmd.prep}, ${call.cmd.exec}`;
      else if (call && !call.resolved && beat >= call.prepBeat) line = `${call.cmd.prep}... stand fast.`;
      else if (you().marching) line = you().eyes ? 'Eyes right.' : 'Marching.';
      else if (B.open && !B.emblem) line = 'Ranks open. Stand fast.';
      const key = cmd.key === 'Space' ? 'Space' : cmd.key.replace('Key', '');
      const hint = practice
        ? `Press <strong>${key}</strong> on the next step.`
        : `Stand fast, then the next step. Gigs ${B.gigs} of ${GIGS_FAIL}.`;
      setStatus(`${line}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        ui.progress.textContent = practice ? 'Instruction period · nothing counts' : `Gigs ${B.gigs} of ${GIGS_FAIL}`;
      }
      setMeter(ui, B.index / B.card.length);
    }

    const onDown = (e) => {
      if (e.code === 'Space' && phase === 'brief' && !e.repeat) {
        e.preventDefault();
        readyUp();
        return;
      }
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done || e.repeat) return;
      if (phase === 'brief') return;
      press(e.code);
    };
    window.addEventListener('keydown', onDown);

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
      const score = reason === 'gigs' ? 0.32 : B.gigs === 0 ? 0.92 : B.gigs === 1 ? 0.74 : 0.6;
      const why = reason === 'gigs'
        ? 'Three gigs. The parade is over'
        : B.gigs === 0
          ? 'Clean parade. You received the Eagle, Globe, and Anchor'
          : B.gigs === 1
            ? 'One gig. Graduation is still a pass'
            : 'Two gigs. Graduation is still a pass';
      const failed = reason === 'gigs';
      setStatus(`${failed ? `<span style="color:#ff6b6b">FAILED: ${why}</span>` : 'Graduation complete'}`
        + `<span class="mg-step-hint">${why}</span>`);
      if (ui.progress) ui.progress.textContent = failed ? 'FAILED' : 'COMPLETE';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['leadership'], {
          passed: !failed,
          reason,
          score,
          gigs: B.gigs
        }));
      }, 2400);
    }
  });
}

/**
 * Final Drill. The parade deck, on the leader's call. He gives a preparatory command, then the
 * command of execution, and you execute on the next step. The platoon dresses on you a beat later.
 * Stand fast on the preparatory command. Early, late, the wrong movement, or a miss is a gig.
 * Three gigs fails. Leadership widens the timing window.
 * Keys match close order drill: at the halt A left, D right, S about, W march. On the march
 * J column left, L column right, I to the rear, K halt.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, avgStatT } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px } from '../lib/pixelArt.js';
import { drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import {
  DECK_W, DECK_H, DECK_BOUNDS, DIRS,
  buildParadeDeck, drawRecruitTop, drawDITop, drawFootfall, drawDeckBubble
} from '../drillCadence/drillCadenceScene.js';

const KEYS = ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyI', 'KeyJ', 'KeyK', 'KeyL'];
const EYE = '#14141f';
const ACCENT = '#ffd94a';
const BEAT_MS = 536;
const STEP_PX = 2;
const FOLLOW_MS = 480;
const GIGS_FAIL = 3;
const GAP_BEATS = 2;

const HALT_KEYS = { KeyA: 'left', KeyD: 'right', KeyS: 'about', KeyW: 'march' };
const MARCH_KEYS = { KeyJ: 'colL', KeyL: 'colR', KeyI: 'rear', KeyK: 'halt' };

const CMDS = {
  left: { prep: 'LEFT', exec: 'FACE!', key: 'KeyA', call: 'LEFT FACE' },
  right: { prep: 'RIGHT', exec: 'FACE!', key: 'KeyD', call: 'RIGHT FACE' },
  about: { prep: 'ABOUT', exec: 'FACE!', key: 'KeyS', call: 'ABOUT FACE' },
  march: { prep: 'FORWARD', exec: 'MARCH!', key: 'KeyW', call: 'FORWARD MARCH' },
  colL: { prep: 'COLUMN LEFT', exec: 'MARCH!', key: 'KeyJ', call: 'COLUMN LEFT' },
  colR: { prep: 'COLUMN RIGHT', exec: 'MARCH!', key: 'KeyL', call: 'COLUMN RIGHT' },
  rear: { prep: 'TO THE REAR', exec: 'MARCH!', key: 'KeyI', call: 'TO THE REAR' },
  halt: { prep: 'PLATOON', exec: 'HALT!', key: 'KeyK', call: 'PLATOON HALT' }
};

const LESSON = ['left', 'march', 'halt', 'about'];
const CARD = ['left', 'march', 'colL', 'halt', 'right', 'about', 'march', 'halt'];

const FILES = 4;
const RANKS = 3;
const YOU_FILE = 1;
const YOU_RANK = 1;

function turnDir(dir, q) {
  return (dir + q + 4) % 4;
}

function offsetOf(file, rank, dir) {
  const lx = (file - YOU_FILE) * 7;
  const ly = (rank - YOU_RANK) * 7;
  const table = [[lx, ly], [-ly, lx], [-lx, -ly], [ly, -lx]];
  return table[dir];
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runFinalDrill(container, character) {
  const leadT = avgStatT(character, ['leadership']);
  const sharpMs = Math.round(120 + 80 * leadT);
  const goodMs = Math.round(240 + 140 * leadT);
  const lateMs = goodMs + 220;
  const deck = buildParadeDeck();

  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Final Drill Eval',
      hint: 'Stand fast on the preparatory command. Execute on the <strong>next step</strong>, the ringed foot. At the halt: <strong>A</strong> left, <strong>D</strong> right, <strong>S</strong> about, <strong>W</strong> march. On the march: <strong>J</strong> column left, <strong>L</strong> column right, <strong>I</strong> to the rear, <strong>K</strong> halt.'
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
      showBrief('Final Drill: the lesson', [
        'He calls a preparatory command. Stand fast.',
        'He calls the command of execution. Execute on the next step, the ringed foot.',
        'At the halt: <strong>A</strong> left face, <strong>D</strong> right face, <strong>S</strong> about face, <strong>W</strong> forward march.',
        'On the march: <strong>J</strong> column left, <strong>L</strong> column right, <strong>I</strong> to the rear, <strong>K</strong> platoon halt.',
        'Four commands. A miss, and he calls it again. Nothing counts.'
      ], () => start(true));
    }

    function briefTest() {
      showBrief('Final Drill', [
        'The leader calls each command. Stand fast on the preparatory word.',
        'Execute on the next step after the command of execution.',
        'Early, late, the wrong movement, or a miss is a gig. Three gigs fails.',
        'At the halt: A left, D right, S about, W march. On the march: J column left, L column right, I to the rear, K halt.'
      ], () => start(false));
    }

    function makePlatoon() {
      const list = [];
      for (let rank = 0; rank < RANKS; rank++) {
        for (let file = 0; file < FILES; file++) {
          const [ox, oy] = offsetOf(file, rank, 0);
          list.push({
            file,
            rank,
            x: 80 + ox,
            y: 46 + oy,
            dir: 0,
            marching: false,
            foot: 0,
            you: file === YOU_FILE && rank === YOU_RANK,
            drift: 0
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
        gap: GAP_BEATS,
        followAt: 0,
        dressed: true,
        over: false,
        afterMs: 0,
        pose: null,
        grade: ''
      };
      replyRow.innerHTML = '';
      setStatus('...');
    }

    const you = () => B.platoon.find(r => r.you);
    const nextId = () => B.card[B.index];

    function commandOf(code) {
      const r = you();
      if (r.marching) return MARCH_KEYS[code] || null;
      return HALT_KEYS[code] || null;
    }

    function apply(cmd, r) {
      if (cmd === 'left') r.dir = turnDir(r.dir, -1);
      else if (cmd === 'right') r.dir = turnDir(r.dir, 1);
      else if (cmd === 'about' || cmd === 'rear') r.dir = turnDir(r.dir, 2);
      else if (cmd === 'colL') r.dir = turnDir(r.dir, -1);
      else if (cmd === 'colR') r.dir = turnDir(r.dir, 1);
      else if (cmd === 'march') r.marching = true;
      else if (cmd === 'halt') r.marching = false;
    }

    function snapshot() {
      return B.platoon.map(r => ({ x: r.x, y: r.y, dir: r.dir, marching: r.marching, foot: r.foot }));
    }

    function restore(pose) {
      B.platoon.forEach((r, i) => Object.assign(r, pose[i], { drift: 0 }));
      B.dressed = true;
      B.followAt = 0;
    }

    function dress() {
      const lead = you();
      for (const r of B.platoon) {
        r.dir = lead.dir;
        r.marching = lead.marching;
        r.drift = 0;
        if (r.you) continue;
        const [ox, oy] = offsetOf(r.file, r.rank, lead.dir);
        r.x = lead.x + ox;
        r.y = lead.y + oy;
      }
      B.dressed = true;
    }

    function issue() {
      const id = nextId();
      if (!id) return;
      const cmd = CMDS[id];
      B.pose = snapshot();
      B.call = {
        id,
        cmd,
        prepBeat: beat + 1,
        execBeat: beat + 3,
        targetBeat: beat + 4,
        resolved: false
      };
      B.grade = '';
    }

    function recall() {
      if (B.pose) restore(B.pose);
      B.call = null;
      B.gap = GAP_BEATS;
      B.grade = '';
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
      B.grade = kind;
      apply(call.id, you());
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
      const want = commandOf(code);
      if (want !== call.id) {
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

    function onBeat(b) {
      if (you().marching) stepMarch();
      const call = B.call;
      if (call && !call.resolved) {
        if (b === call.prepBeat) speak(call.cmd.prep, BEAT_MS * 2 - 40);
        if (b === call.execBeat) speak(call.cmd.exec, BEAT_MS);
        if (b > call.targetBeat && t - call.targetBeat * BEAT_MS > lateMs) {
          call.resolved = true;
          gig('MISSED IT.');
        }
      }
      if (!B.call && B.dressed && B.index < B.card.length && !B.over) {
        if (B.gap > 0) B.gap -= 1;
        else issue();
      }
      if (B.call?.resolved && B.dressed) {
        B.call = null;
        B.gap = GAP_BEATS;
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
      if (!B.dressed && t >= B.followAt) dress();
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
      if (practice && B.index >= B.card.length && B.dressed) {
        B.over = true;
        B.afterMs = 1400;
        speak('GOOD.', 800);
      }
      if (!practice && B.index >= B.card.length && B.dressed) finish('done');
    }

    function render() {
      g.drawImage(deck, 0, 0);
      if (phase === 'brief' || !B) return;
      drawDITop(g, 24, 40, 1, false, 0);
      const ordered = B.platoon.slice().sort((a, b) => a.y - b.y);
      for (const r of ordered) {
        drawRecruitTop(g, { ...r, x: r.x + r.drift, jitter: 0 }, t);
      }
      const call = B.call;
      const foot = ((beat % 2) + 2) % 2;
      const pulse = (t - Math.max(0, beat) * BEAT_MS) < BEAT_MS * 0.45;
      const ring = call && !call.resolved && beat >= call.execBeat ? ((call.targetBeat % 2) + 2) % 2 : -1;
      drawFootfall(g, foot, pulse, ring);
      if (say.ms > 0 && say.text) drawDeckBubble(g, say.text, 24, 22, EYE);
      if (practice && call && !call.resolved && B.index < B.card.length) {
        const key = call.cmd.key.replace('Key', '');
        px(g, 132, 64, EYE, 22, 12);
        px(g, 133, 65, ACCENT, 20, 10);
        drawPixelText(g, key, 140, 67, EYE);
      }
      const gigText = practice ? 'LESSON' : `GIG ${B.gigs}`;
      drawPixelText(g, gigText, DECK_W - textWidth(gigText) - 3, 10, B.gigs ? '#ff6b6b' : EYE);
    }

    function updateHud() {
      if (done || phase !== 'play' || !B || B.over) return;
      const call = B.call;
      if (practice) {
        const id = B.card[Math.min(B.index, B.card.length - 1)];
        const cmd = CMDS[id];
        let line = `Lesson: ${cmd.call}`;
        if (call && !call.resolved && beat >= call.execBeat) line = `${cmd.prep}, ${cmd.exec}`;
        else if (call && !call.resolved && beat >= call.prepBeat) line = `${cmd.prep}... stand fast.`;
        setStatus(`${line}<span class="mg-step-hint">Press <strong>${cmd.key.replace('Key', '')}</strong> on the next step. The platoon dresses on you.</span>`);
        if (ui.progress) ui.progress.textContent = 'Instruction period · nothing counts';
        setMeter(ui, B.index / B.card.length);
      } else {
        let line = 'Final drill';
        if (call && !call.resolved && beat >= call.execBeat) line = `${call.cmd.prep}, ${call.cmd.exec}`;
        else if (call && !call.resolved && beat >= call.prepBeat) line = `${call.cmd.prep}...`;
        else if (you().marching) line = 'Marching.';
        else line = 'At attention.';
        setStatus(`${line}<span class="mg-step-hint">Stand fast, then the next step. Movement ${Math.min(B.index + 1, B.card.length)} of ${B.card.length}. Gigs ${B.gigs} of ${GIGS_FAIL}.</span>`);
        if (ui.progress) ui.progress.textContent = `Gigs ${B.gigs} of ${GIGS_FAIL}`;
        setMeter(ui, B.index / B.card.length);
      }
    }

    const onDown = (e) => {
      if (e.code === 'Space') {
        if (phase === 'brief' && !e.repeat) {
          e.preventDefault();
          readyUp();
        }
        return;
      }
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done || e.repeat) return;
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
        ? 'Three gigs. The platoon is off the step'
        : B.gigs === 0
          ? 'Clean card. The platoon moved on your step'
          : B.gigs === 1
            ? 'One gig. The drill is still a pass'
            : 'Two gigs. The drill is still a pass';
      const failed = reason === 'gigs';
      setStatus(`${failed ? `<span style="color:#ff6b6b">FAILED: ${why}</span>` : 'Drill complete'}`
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

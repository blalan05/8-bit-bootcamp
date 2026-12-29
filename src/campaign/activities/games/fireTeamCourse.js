/**
 * Obstacle Course (individual) and Fire Team Course (team): the recruit runs the lane on his own.
 *  Every obstacle shows a big key box as you close in. Timing obstacles (low wall, trench, team high wall)
 *  turn GREEN when it is time to press; press early or the wrong key and you fumble, never press and
 *  you crash into it and lose time. Effort obstacles (wire, rope, solo high wall) stop you until you
 *  alternate the two keys shown.
 * Team mode adds the fire team: at the high wall a buddy kneels and you step off his back (Space), and
 *  after the low wall, the wire and the high wall you turn and help the next man (Space when green).
 *  A missed help costs team time. The team's time is what counts.
 * Dexterity widens the green window and cuts presses; leadership widens the help window.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, clamp, lerp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyW', 'KeyA', 'KeyD', 'KeyI', 'KeyK'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';

const GROUND = 68;
const START_X = 20;
const RUN_SPEED = 0.05;
const PROMPT_DIST = 56;
const CRASH_MS = 1200;
const LOCK_MS = 500;
const HELP_DELAY = 600;
const HELP_PENALTY = 1500;
const PRACTICE_END = 320;
const FINISH_X = 650;
const WORLD_W = 700;
const ROPE_TOP = 26;

const KEY_LABEL = { KeyW: 'W', KeyA: 'A', KeyD: 'D', KeyI: 'I', KeyK: 'K', Space: 'SPACE' };

/**
 * The lane, in order. Tap obstacles: press `key` while the box is green. Mash: alternate `keys`.
 * `help` (team mode only): after clearing it you turn and help the next man.
 */
const LOW_WALL = { id: 'lowWall', name: 'low wall', kind: 'tap', key: 'KeyW', verb: 'VAULT', x: 110, w: 5, h: 9, land: 16, animMs: 450, arc: 12, help: 'PULL' };
const WIRE = { id: 'wire', name: 'barbed wire', kind: 'mash', keys: ['KeyA', 'KeyD'], verb: 'CRAWL', x: 210, end: 266, presses: 12, help: 'LIFT' };
const TRENCH = { id: 'trench', name: 'trench', kind: 'tap', key: 'KeyW', verb: 'JUMP', x: 350, w: 14, land: 22, animMs: 480, arc: 9 };
const HIGH_WALL_TEAM = { id: 'highWall', name: 'high wall', kind: 'tap', key: 'Space', verb: 'BOOST', x: 465, w: 6, h: 17, land: 16, animMs: 800, arc: 22, help: 'PULL' };
const HIGH_WALL_SOLO = { id: 'highWall', name: 'high wall', kind: 'mash', keys: ['KeyI', 'KeyK'], verb: 'CLIMB', x: 465, w: 6, h: 17, land: 10, presses: 8, climbX: 462, top: 15 };
const ROPE = { id: 'rope', name: 'rope climb', kind: 'mash', keys: ['KeyI', 'KeyK'], verb: 'CLIMB', x: 565, w: 12, land: 6, presses: 10, climbX: 569, top: ROPE_TOP - 10 };

const MODES = {
  solo: {
    title: 'Obstacle Course',
    course: [LOW_WALL, WIRE, TRENCH, HIGH_WALL_SOLO, ROPE],
    par: 17000,
    stats: ['dexterity']
  },
  team: {
    title: 'Fire Team Course',
    course: [LOW_WALL, WIRE, TRENCH, HIGH_WALL_TEAM, ROPE],
    par: 18000,
    stats: ['dexterity', 'leadership']
  }
};

/** Scenery; deployments can pass their own later */
const THEMES = {
  bootcamp: {
    skyTop: [120, 170, 215], skyBot: [200, 215, 225], hill: '#6a7a4a', hillFar: '#8a9a6a',
    grass: '#7a8a4a', dirt: '#8a7050', dirtDark: '#6a5038', wall: '#8a8070', wallTop: '#a8a090'
  }
};

const BUDDY_LOOKS = [['#c89070', '#3a2a1a'], ['#8a5a3a', '#1a1410'], ['#e0b890', '#8a6a3a']];

function drawSoldier(g, x, mode, colors, { t = 0, lift = 0, me = false } = {}) {
  const camo = me ? '#5f7a34' : '#556b2f';
  const dark = '#3d4f22';
  const helmet = '#4d5a28';
  const rifle = '#1c1c26';
  x = Math.round(x);
  const base = Math.round(GROUND - lift);
  if (mode === 'prone' || mode === 'crawl' || mode === 'crash') {
    const wig = mode === 'crawl' ? Math.round(Math.sin(t * 0.03)) : 0;
    px(g, x - 7, base - 3, camo, 10, 3);
    px(g, x - 9, base - 2 + wig, dark, 3, 2);
    px(g, x + 3, base - 4, colors.skin, 3, 3);
    px(g, x + 2, base - 5, helmet, 5, 2);
    if (mode === 'crash') {
      const blink = Math.floor(t / 150) % 2;
      px(g, x + 1 + blink * 3, base - 9, ACCENT, 2, 2);
      px(g, x + 5 - blink * 3, base - 11, ACCENT, 1, 1);
    } else px(g, x + 5, base - 2, rifle, 6, 1);
    return;
  }
  if (mode === 'kneel') {
    px(g, x - 3, base - 3, dark, 6, 3);
    px(g, x - 2, base - 9, camo, 4, 6);
    px(g, x - 1, base - 12, colors.skin, 3, 3);
    px(g, x - 2, base - 13, helmet, 5, 2);
    px(g, x + 2, base - 6, colors.skin, 3, 2);
    return;
  }
  const stride = mode === 'run' ? Math.sin(t * 0.025) : 0;
  const s = Math.round(stride * 2);
  if (mode === 'climb') {
    drawLine(g, x, base - 6, x - 1, base - 1, dark, 2);
    drawLine(g, x, base - 6, x + 1, base - 3, dark, 2);
  } else {
    drawLine(g, x, base - 6, x - 1 + s, base - 1, dark, 2);
    drawLine(g, x, base - 6, x + 1 - s, base - 1, dark, 2);
  }
  px(g, x - 2, base - 12, camo, 4, 7);
  px(g, x - 1, base - 15, colors.skin, 3, 3);
  px(g, x - 2, base - 16, helmet, 5, 2);
  if (mode === 'climb') {
    px(g, x + 1, base - 19, camo, 2, 6);
    px(g, x + 1, base - 20, colors.skin, 2, 1);
  } else if (mode === 'reach') {
    px(g, x - 6, base - 11, camo, 5, 2);
    px(g, x - 8, base - 11, colors.skin, 2, 2);
  } else {
    px(g, x, base - 10, rifle, 7, 1);
    px(g, x + 1, base - 9, camo, 2, 2);
  }
}

/** A key box: key letter(s) on top, the action under it */
export function drawKeyBox(g, cx, y, key, verb, fill) {
  const kw = textWidth(key);
  const vw = textWidth(verb);
  const w = Math.max(kw, vw) + 6;
  const x = Math.round(cx - w / 2);
  const h = verb ? 15 : 9;
  px(g, x, y, EYE, w, h);
  px(g, x + 1, y + 1, fill, w - 2, h - 2);
  drawPixelText(g, key, x + Math.round((w - kw) / 2), y + 2, EYE);
  if (!verb) return;
  px(g, x + 2, y + 8, EYE, w - 4, 1);
  drawPixelText(g, verb, x + Math.round((w - vw) / 2), y + 9, EYE);
}

/** Individual obstacle course */
export function runObstacleCourse(container, character, opts = {}) {
  return runCourse(container, character, { ...opts, team: false });
}

/** Fire team course: same lane, plus the team */
export function runObstacleRun(container, character, opts = {}) {
  return runCourse(container, character, { ...opts, team: true });
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 * @param {{ team: boolean, theme?: string }} opts
 */
function runCourse(container, character, { team, theme = 'bootcamp' }) {
  const th = THEMES[theme] ?? THEMES.bootcamp;
  const cfg = team ? MODES.team : MODES.solo;
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: cfg.title,
      hint: team
        ? 'You run on your own · press the key in the box when it turns <strong>green</strong> · <strong>Space</strong> when a buddy needs a hand'
        : 'You run on your own · press the key in the box when it turns <strong>green</strong> · alternate the two keys at the wire (<strong>A</strong>/<strong>D</strong>), wall and rope (<strong>I</strong>/<strong>K</strong>)'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const leadT = clamp((speedFor(character, ['leadership']) - 0.7) / 0.6, 0, 1);
    const zone = Math.round(22 + 10 * dexT);
    const pressFactor = 1.1 - 0.2 * dexT;
    const helpWindow = Math.round(700 + 400 * leadT);
    const me = recruitColors(character);
    const buddyColors = BUDDY_LOOKS.map(([skin, hair]) => ({ skin, hair }));
    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let run = null;
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newRun(course, end) {
      return {
        course: course.map(o => ({ ...o, presses: o.presses ? Math.round(o.presses * pressFactor) : 0, clean: true })),
        end, oi: 0, x: START_X, lift: 0, mode: 'run', modeT: 0,
        lockMs: 0, progress: 0, nextKey: 0, anim: null, time: 0, crashes: 0, fumbles: 0,
        buddies: [1, 2, 3].map(i => ({ x: START_X - 10 * i, lift: 0, mode: 'run', next: 0, hop: null })),
        resolved: new Set(),
        help: null, pendingHelp: null, helps: [], penalty: 0
      };
    }
    run = newRun([], PRACTICE_END);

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

    function briefPractice() {
      const lines = team
        ? [
          'Same lane as the individual course, now as a fire team. You still run on your own and press the green keys.',
          'New: after the low wall, the wire and the high wall you <strong>stop and turn</strong> for the next man. A <strong>SPACE</strong> box appears; press it when it turns <strong>green</strong> (he is in reach). Miss him and he falls back: the team loses time.',
          'At the high wall a buddy kneels: press <strong>Space</strong> on green to step off his back, then pull him up.',
          'The team is only done when the last man crosses. Practice: the low wall and the wire.'
        ]
        : [
          'Your recruit runs the lane <strong>on his own</strong>. You only handle the obstacles.',
          'As you close on an obstacle, a <strong>key box</strong> appears over it. When the box turns <strong>green</strong>, press that key. Too early or the wrong key and you fumble. Miss it and you crash into it.',
          'At the barbed wire you drop and stop. Alternate the two keys shown (<strong>A</strong>, <strong>D</strong>, <strong>A</strong>, <strong>D</strong>...) to crawl through. The high wall and the rope work the same way with <strong>I</strong>/<strong>K</strong>.',
          'Practice: the low wall and the wire.'
        ];
      showBrief(cfg.title, lines, () => {
        phase = 'practice';
        run = newRun(cfg.course.slice(0, 2), PRACTICE_END);
        speak('MOVE OUT!', 1200);
      });
    }

    function briefRun() {
      const lines = team
        ? [
          'Low wall (<strong>W</strong>, then pull), barbed wire (<strong>A</strong>/<strong>D</strong>, then lift), trench (<strong>W</strong>), high wall (<strong>Space</strong> boost, then pull), rope (<strong>I</strong>/<strong>K</strong>), finish flag.',
          `Team par is ${cfg.par / 1000} seconds. Half your score is team time, half is clean obstacles and helps.`
        ]
        : [
          'Low wall (<strong>W</strong>), barbed wire (<strong>A</strong>/<strong>D</strong>), trench (<strong>W</strong>), high wall (<strong>I</strong>/<strong>K</strong>), rope climb (<strong>I</strong>/<strong>K</strong>), finish flag.',
          `Par is ${cfg.par / 1000} seconds. Half your score is time, half is clearing obstacles clean (no fumble, no crash).`
        ];
      showBrief(`${cfg.title}: for the record`, lines, () => {
        phase = 'run';
        run = newRun(cfg.course, FINISH_X);
        speak('MOVE OUT!', 1200);
      });
    }

    // ------------------------------------------------------------------ rules

    const current = () => run.course[run.oi];
    const contactX = o => (o.kind === 'tap' || o.climbX ? o.x - 5 : o.x - 4);
    const distTo = o => contactX(o) - run.x;
    const promptShown = o => o && (['wait', 'mash', 'crash'].includes(run.mode) || (run.mode === 'run' && distTo(o) <= PROMPT_DIST));
    const isGreen = o => o && o.kind === 'tap' && run.lockMs <= 0
      && (run.mode === 'wait' || (run.mode === 'run' && distTo(o) <= zone));
    const helpGreen = () => run.mode === 'help' && run.lockMs <= 0
      && run.modeT >= HELP_DELAY && run.modeT < HELP_DELAY + helpWindow;
    const teamTime = () => run.time + run.penalty;

    function setMode(mode) {
      run.mode = mode;
      run.modeT = 0;
    }

    function resume() {
      if (run.pendingHelp) {
        run.help = { ...run.pendingHelp, clean: true };
        run.pendingHelp = null;
        setMode('help');
        speak(`${run.help.verb}! NEXT MAN!`, 900);
      } else setMode('run');
    }

    function startAnim(x1, ms, arc, y0 = run.lift) {
      run.anim = { x0: run.x, x1, ms, arc, y0 };
      setMode('cross');
    }

    function fumble(text) {
      if (run.mode === 'help') run.help.clean = false;
      else current().clean = false;
      if (phase === 'run') run.fumbles++;
      run.lockMs = LOCK_MS;
      flashResult(ui, 'miss', text);
    }

    function crash(o) {
      o.clean = false;
      if (phase === 'run') run.crashes++;
      run.x = contactX(o);
      setMode('crash');
      speak(`${KEY_LABEL[o.key]}! ${o.verb} IT!`, 1400, RED);
      flashResult(ui, 'miss', `CRASHED INTO THE ${o.name.toUpperCase()}`);
    }

    function clearObstacle(o) {
      if (o.clean) flashResult(ui, 'hit', 'CLEAN');
      if (team && o.help) run.pendingHelp = { verb: o.help, at: o.id };
      run.oi++;
    }

    function endHelp(ok) {
      const h = run.help;
      if (!ok) {
        h.clean = false;
        run.penalty += HELP_PENALTY;
        speak('HE FELL BACK! TEAM TIME!', 1200, RED);
        flashResult(ui, 'miss', 'BUDDY FELL BACK');
      } else {
        flashResult(ui, 'hit', h.clean ? 'TEAMMATE THROUGH' : 'THROUGH');
      }
      run.helps.push(h);
      run.resolved.add(h.at);
      run.help = null;
      setMode('run');
    }

    function press(code) {
      if (run.mode === 'help') {
        if (run.lockMs > 0) return;
        // Leftover presses from the mash obstacle just cleared are not a wrong key
        if (run.course[run.oi - 1]?.keys?.includes(code)) return;
        if (code !== 'Space') return fumble('WRONG KEY: SPACE');
        if (!helpGreen()) return fumble('WAIT FOR GREEN: HE IS NOT IN REACH');
        return endHelp(true);
      }
      const o = current();
      if (!o || !promptShown(o) || run.mode === 'crash' || run.mode === 'cross') return;
      if (o.kind === 'tap') {
        if (run.lockMs > 0) return;
        if (code !== o.key) return fumble(`WRONG KEY: ${KEY_LABEL[o.key]}`);
        if (!isGreen(o)) return fumble('TOO EARLY: WAIT FOR GREEN');
        clearObstacle(o);
        startAnim(o.x + o.w + o.land, o.animMs, o.arc);
        if (o.id === 'highWall') speak('UP AND OVER!', 900);
        return;
      }
      if (run.mode !== 'mash') return;
      if (code !== o.keys[run.nextKey]) {
        if (o.keys.includes(code)) {
          o.clean = false;
          flashResult(ui, 'miss', `ALTERNATE: ${o.keys.map(k => KEY_LABEL[k]).join(' THEN ')}`);
        }
        return;
      }
      run.nextKey = 1 - run.nextKey;
      run.progress++;
      const p = run.progress / o.presses;
      if (o.id === 'wire') run.x = lerp(o.x - 4, o.end, p);
      else run.lift = p * o.top;
      if (run.progress >= o.presses) {
        clearObstacle(o);
        if (o.id === 'wire') {
          run.x = o.end + 4;
          resume();
        } else {
          startAnim(o.x + o.w + o.land, 450, 4);
        }
      }
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'practice' && phase !== 'run') return;
      const R = run;
      R.time += dt;
      R.modeT += dt;
      R.lockMs -= dt;
      const o = current();

      if (R.mode === 'run') {
        R.x += RUN_SPEED * dt;
        if (o) {
          if (o.kind === 'tap' && R.x >= contactX(o)) crash(o);
          else if (o.kind === 'mash' && R.x >= contactX(o)) {
            R.x = o.climbX ?? contactX(o);
            R.progress = 0;
            R.nextKey = 0;
            setMode('mash');
            if (o.id === 'wire') speak('GET DOWN! CRAWL!', 1200);
            else speak('CLIMB! CLIMB!', 1200);
          }
        }
      } else if (R.mode === 'crash' && R.modeT >= CRASH_MS) {
        setMode('wait');
      } else if (R.mode === 'cross') {
        const a = R.anim;
        const p = clamp(R.modeT / a.ms, 0, 1);
        R.x = lerp(a.x0, a.x1, p);
        R.lift = lerp(a.y0, 0, p) + a.arc * Math.sin(Math.PI * p);
        if (p >= 1) {
          R.lift = 0;
          resume();
        }
      } else if (R.mode === 'help' && R.modeT >= HELP_DELAY + helpWindow) {
        endHelp(false);
      }

      if (team) updateBuddies(dt);

      if (R.x >= R.end && R.mode === 'run') {
        if (phase === 'practice') {
          speak('GOOD. NOW THE WHOLE COURSE.', 1500);
          briefRun();
        } else finish();
      }
    }

    /**
     * Buddies follow you but queue at each obstacle in order. At a help obstacle the first man waits
     * for your help (at the high wall he runs ahead and kneels to boost you first).
     */
    function updateBuddies(dt) {
      const course = run.course;
      run.buddies.forEach((b, i) => {
        if (b.hop) {
          const hp = b.hop;
          hp.t += dt;
          const p = clamp(hp.t / hp.ms, 0, 1);
          b.x = lerp(hp.x0, hp.x1, p);
          b.lift = hp.arc * Math.sin(Math.PI * p);
          if (p >= 1) {
            b.hop = null;
            b.lift = 0;
            b.next++;
          }
          return;
        }
        const ob = course[b.next];
        const near = ob ? ob.x - 5 : Infinity;
        const booster = i === 0 && ob?.id === 'highWall' && !run.resolved.has('highWall');
        const boosting = booster && (current()?.id !== 'highWall' || promptShown(current()));
        const needsHelp = ob && ob.help && !run.resolved.has(ob.id);
        const ahead = run.buddies[i - 1];
        const blocked = i > 0 && ob && (needsHelp || (ahead.next <= b.next && !(ahead.hop && ahead.hop.t > 200)));
        const stopX = blocked ? near - 9 * (needsHelp ? i : 1) : near;
        if (ob && b.x >= stopX - 0.01) {
          b.x = stopX;
          b.lift = 0;
          if (blocked) {
            b.mode = 'stand';
            return;
          }
          if (needsHelp) {
            const pulled = run.help?.at === ob.id ? clamp(run.modeT / HELP_DELAY, 0, 1) : 0;
            if (ob.id === 'wire') b.mode = 'crawl';
            else if (ob.id === 'highWall' && !run.help) b.mode = 'kneel';
            else {
              b.mode = 'climb';
              b.lift = pulled * (ob.h - 2);
            }
            return;
          }
          const x1 = ob.id === 'wire' ? ob.end + 4 : ob.x + (ob.w ?? 10) + (ob.land ?? 10);
          const ms = ob.id === 'wire' ? 500 : ob.kind === 'mash' ? 600 : 420;
          const arc = ob.id === 'wire' ? 0 : ob.id === 'rope' ? 14 : (ob.arc ?? 10);
          b.hop = { x0: b.x, x1, ms, arc, t: 0 };
          b.mode = ob.id === 'wire' ? 'crawl' : 'run';
          return;
        }
        const maxX = boosting ? near : Math.min(run.x - 10 * (i + 1), stopX);
        const speed = boosting ? 0.2 : 0.08;
        const nx = Math.max(b.x, Math.min(maxX, b.x + speed * dt));
        b.mode = nx - b.x > 0.2 ? 'run' : 'stand';
        b.x = nx;
      });
    }

    function soldierMode() {
      const o = current();
      if (run.mode === 'crash') return 'crash';
      if (run.mode === 'mash') return o?.id === 'wire' ? 'crawl' : 'climb';
      if (run.mode === 'wait') return 'stand';
      if (run.mode === 'help') return 'reach';
      return 'run';
    }

    // ----------------------------------------------------------------- render

    function render() {
      const camX = clamp(Math.round(run.x - 40), 0, WORLD_W - W);
      for (let y = 0; y < 44; y++) {
        const k = y / 44;
        const c = th.skyTop.map((v, i) => Math.round(lerp(v, th.skyBot[i], k)));
        px(g, 0, y, `rgb(${c[0]}, ${c[1]}, ${c[2]})`, W, 1);
      }
      px(g, 0, 44, th.hillFar, W, 12);
      for (let x = 0; x < W; x++) {
        const wx = x + camX * 0.3;
        const h = 8 + Math.round(5 * Math.sin(wx * 0.03) + 3 * Math.sin(wx * 0.07));
        px(g, x, 44 - h, th.hillFar, 1, h);
        const wx2 = x + camX * 0.6;
        const h2 = 4 + Math.round(4 * Math.sin(wx2 * 0.05 + 1));
        px(g, x, 50 - h2, th.hill, 1, h2 + 6);
      }
      px(g, 0, 56, th.grass, W, GROUND - 56);
      px(g, 0, GROUND, th.dirt, W, H - GROUND);
      g.fillStyle = th.dirtDark;
      for (let x = -(camX % 7); x < W; x += 7) g.fillRect(x, GROUND + 3 + ((x + camX) % 5), 2, 1);
      const sx = wx => Math.round(wx - camX);

      // Finish flag
      px(g, sx(run.end), GROUND - 24, '#c8c8d0', 1, 24);
      px(g, sx(run.end) + 1, GROUND - 24, RED, 8, 5);
      for (let y = GROUND; y < H; y += 2) px(g, sx(run.end), y, '#f0f0f0', 1, 1);

      for (const o of run.course) drawObstacle(o, sx);

      if (team) {
        for (let i = run.buddies.length - 1; i >= 0; i--) {
          const b = run.buddies[i];
          drawSoldier(g, sx(b.x), b.mode, buddyColors[i], { t: t + i * 200, lift: b.lift });
        }
      }

      drawSoldier(g, sx(run.x), soldierMode(), me, { t, lift: run.lift, me: true });

      if (run.mode === 'help') drawHelpPrompt(sx);
      else {
        const o = current();
        if (promptShown(o)) drawPrompt(o, sx);
      }

      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        const ax = sx(run.x);
        drawBubble(g, say.text, { x: clamp(ax - w / 2, 1, W - w - 1), y: 2, tailX: ax, color: say.color });
      }
    }

    function drawObstacle(o, sx) {
      const x = sx(o.x);
      if (x < -40 || x > W + 40) return;
      if (o.id === 'lowWall' || o.id === 'highWall') {
        px(g, x, GROUND - o.h, th.wall, o.w, o.h);
        px(g, x, GROUND - o.h, th.wallTop, o.w, 1);
        for (let y = GROUND - o.h + 4; y < GROUND; y += 4) px(g, x, y, th.wallTop, o.w, 1);
      } else if (o.id === 'wire') {
        const e = sx(o.end);
        for (let p = o.x; p <= o.end; p += 14) px(g, sx(p), GROUND - 8, '#6a5038', 1, 8);
        px(g, e, GROUND - 8, '#6a5038', 1, 8);
        for (let p = o.x; p < o.end; p++) {
          px(g, sx(p), GROUND - 7 + (p % 4 < 2 ? 0 : 1), '#a0a0a8');
          if (p % 5 === 0) px(g, sx(p), GROUND - 8, '#d8d8e0');
        }
      } else if (o.id === 'trench') {
        px(g, x, GROUND, '#3a2a1a', o.w, H - GROUND);
        px(g, x - 3, GROUND - 2, '#a89868', 3, 2);
        px(g, x + o.w, GROUND - 2, '#a89868', 3, 2);
      } else if (o.id === 'rope') {
        px(g, x - 2, GROUND - ROPE_TOP - 2, '#6a4428', 2, ROPE_TOP + 2);
        px(g, x + 12, GROUND - ROPE_TOP - 2, '#6a4428', 2, ROPE_TOP + 2);
        px(g, x - 2, GROUND - ROPE_TOP - 2, '#8a6038', 16, 2);
        px(g, x + 5, GROUND - ROPE_TOP, '#c8b080', 1, ROPE_TOP - 3);
      }
    }

    function drawPrompt(o, sx) {
      const anchor = o.kind === 'mash' ? (run.mode === 'mash' ? run.x + 22 : o.x + 10) : o.x + o.w / 2;
      const cx = clamp(sx(anchor), 20, W - 20);
      const y = 18;
      if (o.kind === 'tap') {
        const green = isGreen(o);
        const fill = run.lockMs > 0 ? '#ff7a7a' : green ? GO : ACCENT;
        drawKeyBox(g, cx, y, KEY_LABEL[o.key], green ? 'NOW!' : o.verb, fill);
        return;
      }
      const idle = run.mode === 'mash' ? '#c8c8b0' : ACCENT;
      drawKeyBox(g, cx - 6, y, KEY_LABEL[o.keys[0]], '', run.mode === 'mash' && run.nextKey === 0 ? GO : idle);
      drawKeyBox(g, cx + 6, y, KEY_LABEL[o.keys[1]], '', run.mode === 'mash' && run.nextKey === 1 ? GO : idle);
      const vw = textWidth(o.verb);
      px(g, Math.round(cx - vw / 2) - 1, y + 10, EYE, vw + 2, 7);
      drawPixelText(g, o.verb, Math.round(cx - vw / 2), y + 11, '#f8f8f0');
      if (run.mode === 'mash') {
        const bw = 30;
        px(g, Math.round(cx - bw / 2), y + 18, EYE, bw, 3);
        px(g, Math.round(cx - bw / 2) + 1, y + 19, GO, Math.round((bw - 2) * run.progress / o.presses), 1);
      }
    }

    function drawHelpPrompt(sx) {
      const cx = clamp(sx(run.x) - 6, 20, W - 20);
      const green = helpGreen();
      const fill = run.lockMs > 0 ? '#ff7a7a' : green ? GO : ACCENT;
      drawKeyBox(g, cx, 18, 'SPACE', green ? 'NOW!' : run.help.verb, fill);
      if (green) {
        const left = 1 - (run.modeT - HELP_DELAY) / helpWindow;
        px(g, cx - 12, 35, EYE, 24, 3);
        px(g, cx - 11, 36, GO, Math.round(22 * left), 1);
      }
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (run.mode === 'help') {
        const what = run.help.at === 'wire' ? 'Hold the wire up for the next man' : run.help.at === 'highWall' ? 'Reach down and pull your buddy up the wall' : 'Turn and give the next man a hand over';
        return `${what}: press <strong>SPACE</strong> when the box turns <strong>green</strong>.`;
      }
      const o = current();
      if (!o) return 'Sprint to the flag!';
      if (run.mode === 'crash') return `You ran into the ${o.name}. Get up...`;
      if (o.kind === 'tap') {
        const k = `<strong>${KEY_LABEL[o.key]}</strong>`;
        if (run.mode === 'wait') return `Press ${k} to ${o.verb.toLowerCase()} the ${o.name}.`;
        if (!promptShown(o)) return `Next: ${o.name}. Get ready for ${k}.`;
        if (o.id === 'highWall') return `Your buddy kneels at the high wall. Press ${k} when the box turns green to step off his back.`;
        return `${o.name[0].toUpperCase()}${o.name.slice(1)}: press ${k} when the box turns <strong>green</strong>.`;
      }
      const ks = o.keys.map(k => `<strong>${KEY_LABEL[k]}</strong>`).join(', ');
      if (run.mode === 'mash') return `${o.id === 'wire' ? 'Under the wire' : o.id === 'rope' ? 'On the rope' : 'Up the wall'}: alternate ${ks}, ${ks}... as fast as you can.`;
      return `Next: ${o.name}. You will stop there: alternate ${ks}.`;
    }

    function cleanCount() {
      const obstacles = run.course.slice(0, run.oi).filter(o => o.clean).length;
      return obstacles + run.helps.filter(h => h.clean).length;
    }
    const cleanTotal = () => run.course.length + (team ? run.course.filter(o => o.help).length : 0);

    function updateHud() {
      if (done || phase === 'brief') return;
      setStatus(`${phase === 'practice' ? 'Practice' : cfg.title}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        ui.progress.textContent = phase === 'practice'
          ? 'Instruction period · not scored'
          : `${team ? 'Team time' : 'Time'} ${(teamTime() / 1000).toFixed(1)} s / par ${cfg.par / 1000} s · clean ${cleanCount()} / ${cleanTotal()}`;
      }
      setMeter(ui, phase === 'run' ? clamp(1 - teamTime() / (cfg.par * 1.6), 0, 1) : 1);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if (phase === 'practice' || phase === 'run') press(e.code);
    };
    window.addEventListener('keydown', onDown);

    briefPractice();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        updateHud();
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const ms = teamTime();
      const clean = cleanCount();
      const total = cleanTotal();
      const timeScore = clamp(1 - Math.max(0, ms - cfg.par) / (cfg.par * 0.6) * 0.7, 0.3, 1);
      const score = 0.5 * timeScore + 0.5 * clean / total;
      speak(score >= 0.85 ? 'OUTSTANDING!' : score >= 0.5 ? 'FINISHED. TIGHTEN UP.' : 'TOO SLOW!', 1800);
      setStatus(`Course complete · ${team ? 'team time ' : ''}${(ms / 1000).toFixed(1)} s (par ${cfg.par / 1000}) · ${clean} of ${total} clean`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, cfg.stats, {
          ms: Math.round(ms), clean, total, crashes: run.crashes, fumbles: run.fumbles, penalty: run.penalty, score
        }));
      }, 1800);
    }
  });
}

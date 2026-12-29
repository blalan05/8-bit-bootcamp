/**
 * Fire watch: a one-hour post in the dark squad bay, 0200 to 0300.
 *  1. Count the racks: walk the bay (A/D) and shine your light on each rack (Space), then
 *     log the count.
 *  2. Scrub the scuffs on the deck (hold L) without waking anyone: scrubbing makes noise,
 *     noise fades when you stop, and a sleeper wakes if it tops out.
 *  3. Someone comes through the hatch: challenge him (Space, "HALT! WHO GOES THERE?") and
 *     answer properly, whether it is the duty drill instructor or a recruit back from the head.
 *  4. Wake your relief at the right rack and bunk (W top, S bottom).
 * Dexterity: quieter scrubbing and a longer window to challenge.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, createBuffer, recruitColors, spriteFromRows } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawCammieRecruit, headShape, CAMO, CAMO_TILE } from '../scenes/receivingScenes.js';

const W = 160;
const H = 80;
const EYE = '#14141f';
const RED = '#c82020';
const RACK_XS = [30, 62, 94, 126];
const RACK_W = 26;
const BUNK_Y = { top: 20, bottom: 36 };
const HATCH = { x: 3, w: 13, y: 22, h: 50 };
const KEYS = ['KeyA', 'KeyD', 'Space', 'KeyL', 'KeyW', 'KeyS'];
const WALK_SPEED = 0.04;
const SCRUB_MS = 2200;
const SCUFFS = 3;
const POST_MS = 100000;
const SKINS = ['#e0b08a', '#8a5a3a', '#c68e5e', '#f0c8a0', '#6a4028', '#d4a070', '#a8724a', '#e8bc94'];

const shuffle = arr => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function buildBay() {
  const { canvas, ctx: g } = createBuffer(W, H);
  px(g, 0, 0, '#8a8470', W, 6);
  px(g, 0, 6, '#c9c2a8', W, 50);
  px(g, 0, 40, '#b4ad94', W, 16);
  px(g, 0, 40, '#a49d84', W, 1);
  // Hatch and exit sign
  px(g, HATCH.x - 1, HATCH.y - 1, '#5a5448', HATCH.w + 2, HATCH.h + 1);
  px(g, HATCH.x, HATCH.y, '#6e6656', HATCH.w, HATCH.h);
  px(g, HATCH.x + HATCH.w - 3, HATCH.y + 24, '#c8b060', 2, 2);
  px(g, HATCH.x + 2, HATCH.y - 7, '#c02020', 9, 4);
  px(g, HATCH.x + 3, HATCH.y - 6, '#ff8080', 7, 2);
  for (const x of RACK_XS) {
    px(g, x, 14, '#6a7068', 2, 42);
    px(g, x + RACK_W - 2, 14, '#6a7068', 2, 42);
    for (const y of [BUNK_Y.top, BUNK_Y.bottom]) {
      px(g, x + 2, y, '#e8e8e0', RACK_W - 4, 4);
      px(g, x + 2, y + 4, '#4a5048', RACK_W - 4, 1);
    }
    px(g, x + 5, 50, '#2f3a26', 16, 6);
    px(g, x + 5, 50, '#45523a', 16, 1);
  }
  px(g, 0, 56, '#5c6658', W, H - 56);
  px(g, 0, 56, '#7a8476', W, 1);
  g.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let y = 58; y < H; y += 3) g.fillRect(0, y, W, 1);
  return canvas;
}

function drawSleeper(g, rackX, bunk, t) {
  const y = BUNK_Y[bunk.level];
  const x = rackX + 2;
  if (!bunk.occupied) {
    px(g, x, y - 1, '#4f5a32', RACK_W - 4, 2);
    px(g, x, y - 2, '#f2f2ea', 6, 1);
    return;
  }
  if (bunk.awake > 0) {
    // Sitting up on his elbow, glaring
    px(g, x + 6, y - 3, '#4f5a32', RACK_W - 10, 3);
    headShape(g, x + 1, y - 9, 6, 6, bunk.skin);
    px(g, x + 5, y - 7, EYE);
    return;
  }
  const roll = bunk.stir > 0 ? Math.round(Math.sin(t / 90)) : 0;
  px(g, x, y - 3, '#f2f2ea', 6, 2);
  headShape(g, x + 1, y - 5 + roll, 5, 4, bunk.skin);
  px(g, x + 6, y - 3 + roll, '#4f5a32', RACK_W - 8, 3);
  px(g, x + 12, y - 4 + roll, '#5a6638', 6, 1);
  if (bunk.stir <= 0 && Math.floor((t + bunk.phase) / 900) % 3 === 0) {
    const zx = x + 4 + Math.floor(((t + bunk.phase) % 900) / 300);
    const zy = y - 9 - Math.floor(((t + bunk.phase) % 900) / 300);
    px(g, zx, zy, '#c8d0f0', 3, 1);
    px(g, zx + 1, zy + 1, '#c8d0f0', 1, 1);
    px(g, zx, zy + 2, '#c8d0f0', 3, 1);
  }
}

function drawScuff(g, s) {
  if (s.done >= 1) return;
  const a = 1 - s.done;
  g.fillStyle = `rgba(20, 22, 18, ${0.85 * a})`;
  g.fillRect(s.x - 4, 75, 9, 2);
  g.fillRect(s.x - 2, 74, 5, 1);
  g.fillRect(s.x + 2, 77, 3, 1);
}

function drawVisitor(g, v, open) {
  if (open <= 0) return;
  const { x, y, w, h } = HATCH;
  const ow = Math.round(w * open);
  px(g, x, y, '#f0e8c8', ow, h);
  if (!v || open < 1) return;
  const cx = x + 6 + Math.round(v.step);
  const sil = '#1a1a22';
  px(g, cx - 4, y + 18, sil, 9, 22);
  px(g, cx - 3, y + 40, sil, 3, 10);
  px(g, cx + 1, y + 40, sil, 3, 10);
  headShape(g, cx - 3, y + 10, 7, 8, sil);
  if (v.kind === 'di') {
    px(g, cx - 6, y + 9, sil, 13, 2);
    px(g, cx - 3, y + 6, sil, 7, 3);
  }
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runNightCleanup(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Fire Watch',
      hint: '<strong>A</strong>/<strong>D</strong> walk · <strong>Space</strong> shine your light / challenge · hold <strong>L</strong> scrub (quietly) · <strong>W</strong>/<strong>S</strong> wake the top/bottom bunk.'
    });
    const { stage, status } = mountStage(ui);
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    const bay = buildBay();
    const dark = createBuffer(W, H);
    const figure = createBuffer(W, H);
    const camo = g.createPattern(spriteFromRows(CAMO_TILE, CAMO), 'repeat');
    const colors = recruitColors(character);
    const lastName = String(character?.name ?? 'Recruit').trim().split(/\s+/).pop().toUpperCase()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const dexT = (speedFor(character, ['dexterity']) - 0.7) / 0.6;
    const noiseRise = 62 * (1.25 - 0.45 * dexT);
    const challengeMs = Math.round(1800 + dexT * 1000);

    // Bunks: 8, one or two empty (a recruit in the head, a rack nobody sleeps in)
    const bunks = [];
    RACK_XS.forEach((x, r) => {
      for (const level of ['top', 'bottom']) {
        bunks.push({ rack: r, level, occupied: true, stir: 0, awake: 0, skin: SKINS[bunks.length], phase: Math.random() * 900 });
      }
    });
    const empties = shuffle(bunks.map((_, i) => i)).slice(0, 1 + Math.floor(Math.random() * 2));
    empties.forEach(i => { bunks[i].occupied = false; });
    const inHeadIdx = empties[0];
    const relief = shuffle(bunks.filter(b => b.occupied))[0];

    const scuffs = shuffle([40, 56, 76, 92, 108, 124, 140]).slice(0, SCUFFS).sort((a, b) => a - b).map(x => ({ x, done: 0 }));
    const you = { x: 22, skin: colors.skin, stride: undefined, flinch: 0, sound: 0, dart: 0 };
    let facing = 1;
    const held = { KeyA: false, KeyD: false, KeyL: false };
    let shine = 0;
    let shineRack = -1;
    const checked = new Set();
    let noise = 0;
    let wakes = 0;
    let hatchOpen = 0;
    let visitor = null;
    let hatchAt = Infinity;
    let hatchDone = false;
    let challenge = null;
    let reliefTries = 0;
    let t = 0;
    let phase = 'count';
    let choosing = false;
    let done = false;
    const marks = { count: 0, scrub: 0, challenge: 0, report: 0, relief: 0 };
    const say = { text: '', ms: 0, color: EYE, x: 80 };
    const speak = (text, ms, color = EYE, x = you.x) => Object.assign(say, { text, ms, color, x });

    const occupiedCount = () => bunks.filter(b => b.occupied).length;
    const nearRack = () => RACK_XS.findIndex(x => Math.abs(you.x - (x + RACK_W / 2)) <= 12);
    const clock = () => {
      const late = phase === 'relief' || phase === 'end';
      const m = late ? 55 : Math.min(54, Math.floor((t / POST_MS) * 60));
      return `02${String(m).padStart(2, '0')}`;
    };

    function setStatus(html) {
      if (status.innerHTML !== html) status.innerHTML = html;
    }

    function setReplies(options, onPick) {
      choosing = true;
      replyRow.classList.toggle('mg-reply-row--stack', options.some(o => o.length > 24));
      replyRow.innerHTML = options.map((o, i) => `<button type="button" class="btn btn-secondary mg-reply" data-i="${i}">${o}</button>`).join('');
      replyRow.onclick = (e) => {
        const b = e.target.closest('[data-i]');
        if (!b) return;
        replyRow.onclick = null;
        replyRow.innerHTML = '';
        choosing = false;
        onPick(Number(b.dataset.i));
      };
    }

    function logCount() {
      const n = occupiedCount();
      const opts = shuffle([n - 1, n, n + 1, n + 2]);
      setStatus('Log the count<span class="mg-step-hint">Fire watch logbook: recruits on deck</span>');
      setReplies(opts.map(v => `${v} recruits in their racks`), (i) => {
        if (opts[i] === n) {
          marks.count = 1;
          flashResult(ui, 'hit', 'COUNT LOGGED');
        } else {
          flashResult(ui, 'miss', `WRONG COUNT (${n})`);
        }
        phase = 'scrub';
      });
    }

    function startHatch() {
      hatchDone = true;
      phase = 'hatch';
      held.KeyL = false;
      const fromHead = Math.random() < 0.5;
      visitor = { kind: fromHead ? 'recruit' : 'di', step: 0 };
      challenge = { t0: t, done: false };
      flashResult(ui, 'wait', 'THE HATCH');
    }

    function doChallenge(late) {
      challenge.done = true;
      if (!late) {
        marks.challenge = 1;
        speak('HALT! WHO GOES THERE?', 1400, EYE, you.x);
      } else {
        speak(visitor.kind === 'di' ? 'FIRE WATCH! ASLEEP?!' : 'UH... FIRE WATCH?', 1600, RED, HATCH.x + 20);
        flashResult(ui, 'miss', 'NO CHALLENGE');
      }
      setTimeout(() => {
        if (done) return;
        if (visitor.kind === 'di') {
          speak('DUTY DRILL INSTRUCTOR.', 1600, EYE, HATCH.x + 20);
          const n = occupiedCount();
          const right = `Good evening, sir! Recruit ${lastName}, fire watch, all secure, ${n} recruits on deck, sir!`;
          const opts = shuffle([
            right,
            'Evening, sir. Everything is fine in here.',
            `Sir, Recruit ${lastName}, fire watch, all secure, ${n + 2} recruits on deck, sir!`,
            'Sir, nothing to report, sir!'
          ]);
          setStatus('Report to the duty drill instructor');
          setReplies(opts, (i) => {
            const ok = opts[i] === right;
            if (ok) { marks.report = 1; flashResult(ui, 'hit', 'GOOD REPORT'); speak('CARRY ON.', 1200, EYE, HATCH.x + 20); }
            else { flashResult(ui, 'miss', 'BAD REPORT'); speak('SOUND OFF PROPERLY!', 1400, RED, HATCH.x + 20); }
            leaveHatch();
          });
        } else {
          speak('RECRUIT, BACK FROM THE HEAD.', 1600, EYE, HATCH.x + 20);
          const opts = shuffle([
            'Log him in and let him get back in his rack.',
            'Send him back to the head.',
            'Wake the platoon to check him.'
          ]);
          setStatus('A recruit is back from the head');
          setReplies(opts, (i) => {
            const ok = opts[i].startsWith('Log him');
            if (ok) { marks.report = 1; flashResult(ui, 'hit', 'LOGGED IN'); }
            else { flashResult(ui, 'miss', opts[i].startsWith('Wake') ? 'WOKE THE PLATOON' : 'NOT YOUR CALL'); wakes += opts[i].startsWith('Wake') ? 1 : 0; }
            bunks[inHeadIdx].occupied = true;
            leaveHatch();
          });
        }
      }, 1300);
    }

    function leaveHatch() {
      setTimeout(() => {
        visitor = null;
        challenge = null;
        phase = scuffs.every(s => s.done >= 1) ? 'relief' : 'scrub';
      }, 1200);
    }

    function wake(level) {
      const r = nearRack();
      if (r < 0) return;
      const bunk = bunks.find(b => b.rack === r && b.level === level);
      reliefTries++;
      if (bunk === relief) {
        marks.relief = reliefTries === 1 ? 1 : 0.5;
        bunk.awake = 99999;
        speak('ON DECK. I HAVE THE POST.', 1800, EYE, RACK_XS[r] + 6);
        flashResult(ui, 'hit', 'RELIEVED');
        phase = 'end';
        setTimeout(finish, 1900);
      } else {
        if (bunk.occupied) {
          bunk.awake = 1400;
          speak('NOT ME. GO AWAY.', 1200, RED, RACK_XS[r] + 6);
        }
        flashResult(ui, 'miss', 'WRONG RACK');
      }
    }

    function press(code) {
      if (done || choosing) return;
      if (code === 'Space') {
        if (phase === 'hatch' && challenge && !challenge.done) { doChallenge(false); return; }
        shine = 1100;
        shineRack = nearRack();
        if (phase === 'count' && shineRack >= 0 && !checked.has(shineRack)) {
          checked.add(shineRack);
          if (checked.size === RACK_XS.length) setTimeout(() => { if (!done) logCount(); }, 900);
        }
        return;
      }
      if (phase === 'relief' && (code === 'KeyW' || code === 'KeyS')) wake(code === 'KeyW' ? 'top' : 'bottom');
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.code in held) held[e.code] = true;
      if (!e.repeat) press(e.code);
    };
    const onUp = (e) => {
      if (e.code in held) held[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    function update(dt) {
      t += dt;
      say.ms -= dt;
      shine = Math.max(0, shine - dt);
      for (const b of bunks) {
        b.stir = Math.max(0, b.stir - dt);
        if (b.awake < 99999) b.awake = Math.max(0, b.awake - dt);
      }
      hatchOpen = Math.max(0, Math.min(1, hatchOpen + (visitor ? dt : -dt) / 400));

      const canWalk = !choosing && phase !== 'end' && phase !== 'hatch' && !(held.KeyL && phase === 'scrub');
      const dir = canWalk ? (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0) : 0;
      if (dir) {
        facing = dir;
        you.x = Math.max(20, Math.min(152, you.x + dir * WALK_SPEED * dt));
        you.stride = Math.floor(t / 180) % 2;
      } else you.stride = undefined;

      let scrubbing = false;
      if (phase === 'scrub' && held.KeyL && !choosing) {
        const s = scuffs.find(sc => sc.done < 1 && Math.abs(sc.x - you.x) <= 6);
        if (s) {
          scrubbing = true;
          s.done = Math.min(1, s.done + dt / SCRUB_MS);
          if (s.done >= 1) {
            flashResult(ui, 'hit', 'SCUFF GONE');
            if (hatchAt === Infinity) hatchAt = t + 1500 + Math.random() * 3000;
          }
        }
      }
      noise = Math.max(0, noise + (scrubbing ? noiseRise : -30) * dt / 1000);
      if (noise >= 70) {
        const near = bunks.filter(b => b.occupied && Math.abs(RACK_XS[b.rack] + RACK_W / 2 - you.x) < 26);
        near.forEach(b => { b.stir = 300; });
      }
      if (noise >= 100) {
        wakes++;
        noise = 45;
        const near = bunks.filter(b => b.occupied && b.awake <= 0)
          .sort((a, b) => Math.abs(RACK_XS[a.rack] - you.x) - Math.abs(RACK_XS[b.rack] - you.x))[0];
        if (near) near.awake = 1800;
        speak('KEEP IT DOWN!', 1300, RED, near ? RACK_XS[near.rack] + 6 : you.x);
        flashResult(ui, 'miss', 'WOKE A RECRUIT');
      }

      if (phase === 'scrub') {
        const allDone = scuffs.every(s => s.done >= 1);
        if (!hatchDone && (t >= hatchAt || allDone)) startHatch();
        else if (hatchDone && allDone) phase = 'relief';
      }
      if (phase === 'hatch' && visitor && hatchOpen >= 1) visitor.step = Math.min(6, visitor.step + dt / 120);
      if (challenge && !challenge.done && t - challenge.t0 >= challengeMs + 400) doChallenge(true);

      updateHud(scrubbing);
    }

    function updateHud(scrubbing) {
      if (done) return;
      const left = scuffs.filter(s => s.done < 1).length;
      if (ui.progress) ui.progress.textContent = `${clock()} · Noise ${Math.round(noise)}%`;
      setMeter(ui, 1 - noise / 100);
      if (choosing) return;
      if (phase === 'count') {
        setStatus(`Count the racks: ${checked.size} / ${RACK_XS.length}<span class="mg-step-hint">Walk to each rack (A/D) and shine your light on it (Space)</span>`);
      } else if (phase === 'scrub') {
        setStatus(`Scrub the scuffs: ${SCUFFS - left} / ${SCUFFS}<span class="mg-step-hint">${scrubbing ? (noise >= 70 ? 'Easy... someone is stirring. Let up.' : 'Scrubbing...') : 'Stand on a scuff and hold L. Let up before the noise wakes anyone.'}</span>`);
      } else if (phase === 'hatch') {
        setStatus(challenge && !challenge.done ? 'The hatch! Challenge him: <strong>Space</strong>' : 'At the hatch...');
      } else if (phase === 'relief') {
        const r = relief.rack + 1;
        setStatus(`0255: wake your relief<span class="mg-step-hint">Rack ${r}, ${relief.level} bunk. Stand at the rack, <strong>${relief.level === 'top' ? 'W' : 'S'}</strong> for the ${relief.level} bunk.</span>`);
      }
    }

    function render() {
      g.drawImage(bay, 0, 0);
      RACK_XS.forEach((x, r) => {
        px(g, x + 9, 8, '#3a3a3a', 8, 5);
        px(g, x + 10, 9, '#d8d0b0', 6, 3);
        px(g, x + 12, 9, '#3a3a3a', 2, 1);
        px(g, x + 12 + (r % 2), 11, '#3a3a3a', 1, 1);
        for (const level of ['top', 'bottom']) drawSleeper(g, x, bunks.find(b => b.rack === r && b.level === level), t);
      });
      for (const s of scuffs) drawScuff(g, s);
      drawVisitor(g, visitor, hatchOpen);
      const f = figure.ctx;
      f.globalCompositeOperation = 'source-over';
      f.clearRect(0, 0, W, H);
      drawCammieRecruit(f, camo, t, you);
      const handX = Math.round(you.x) + (facing > 0 ? 6 : -8);
      px(f, handX, 58, '#2a2a2a', 3, 2);
      f.globalCompositeOperation = 'source-atop';
      f.fillStyle = 'rgba(6, 10, 30, 0.5)';
      f.fillRect(0, 0, W, H);

      // Night: darkness with the flashlight cone, exit sign glow and the open hatch
      const d = dark.ctx;
      d.globalCompositeOperation = 'source-over';
      d.clearRect(0, 0, W, H);
      d.fillStyle = 'rgba(6, 10, 30, 0.84)';
      d.fillRect(0, 0, W, H);
      d.globalCompositeOperation = 'destination-out';
      const hx = handX + (facing > 0 ? 3 : 0);
      const aimY = shine > 0 ? 28 : 76;
      const reach = shine > 0 && shineRack >= 0 ? RACK_XS[shineRack] + RACK_W / 2 : hx + facing * 34;
      const spread = shine > 0 ? 18 : 8;
      for (const [alpha, grow] of [[0.55, 1.4], [0.9, 1]]) {
        d.fillStyle = `rgba(0, 0, 0, ${alpha})`;
        d.beginPath();
        d.moveTo(hx, 59);
        d.lineTo(reach, aimY - spread * grow);
        d.lineTo(reach, aimY + spread * grow);
        d.closePath();
        d.fill();
      }
      if (shine > 0 && shineRack >= 0) {
        d.fillStyle = `rgba(0, 0, 0, ${0.85 * Math.min(1, shine / 300)})`;
        d.fillRect(RACK_XS[shineRack] - 1, BUNK_Y.top - 8, RACK_W + 2, BUNK_Y.bottom - BUNK_Y.top + 16);
      }
      d.fillStyle = 'rgba(0, 0, 0, 0.35)';
      d.fillRect(HATCH.x - 2, HATCH.y - 10, HATCH.w + 4, 12);
      if (hatchOpen > 0) {
        d.fillStyle = `rgba(0, 0, 0, ${0.8 * hatchOpen})`;
        d.beginPath();
        d.moveTo(HATCH.x, HATCH.y);
        d.lineTo(HATCH.x + HATCH.w * hatchOpen, HATCH.y);
        d.lineTo(HATCH.x + HATCH.w + 30 * hatchOpen, H);
        d.lineTo(HATCH.x, H);
        d.closePath();
        d.fill();
      }
      g.drawImage(dark.canvas, 0, 0);
      g.drawImage(figure.canvas, 0, 0);
      px(g, handX + (facing > 0 ? 3 : -1), 58, '#ffe890', 1, 2);
      px(g, HATCH.x + 2, HATCH.y - 7, '#c02020', 9, 4);
      px(g, HATCH.x + 3, HATCH.y - 6, '#ff9090', 7, 2);

      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(1, Math.min(W - w - 1, say.x - w / 2)), y: 1, tailX: say.x, color: say.color });
      }
    }

    function finish() {
      if (done) return;
      done = true;
      const scrubbed = scuffs.reduce((a, s) => a + s.done, 0) / SCUFFS;
      marks.scrub = Math.max(0, scrubbed - wakes * 0.25);
      const score = (marks.count + marks.scrub + marks.challenge + marks.report + marks.relief) / 5;
      setStatus(`Post relieved · count ${marks.count ? 'right' : 'wrong'} · ${wakes} woken · ${marks.challenge ? 'challenged' : 'no challenge'} · report ${marks.report ? 'good' : 'bad'}`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity'], { ...marks, wakes, score }));
      }, 1800);
    }

    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        render();
      }
    });
    speak('FIRE WATCH. YOU HAVE THE POST.', 1800, EYE, 60);
  });
}

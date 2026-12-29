/**
 * Pugil Sticks: side-view bouts in the pugil pit.
 * The opponent winds up where you can see it: stick drawn back high = head strike (block W), dropped low
 * = body thrust (block S). The block key box turns green just before impact; early = flinch. Feints start
 * one way and switch: the box follows the stick. A clean block knocks him open; then J (body thrust,
 * fast, two win) or I (head strike, slower, one wins) light green. Swinging into his guard gets parried
 * and countered. A kill (one head strike or two body strikes) ends the bout.
 * Practice bout vs a slow partner, then three bouts. Score = bouts won, less hits taken.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, drawLine, recruitColors, clamp, lerp, shade } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const GROUND = 70;
const KEYS = ['Space', 'KeyW', 'KeyS', 'KeyJ', 'KeyI'];
const EYE = '#14141f';
const RED = '#c82020';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const STICK = '#8a6a40';
const PAD = '#e0d8c0';
const FLAK = '#4a5a30';
const BOOT = '#3a2a1a';

const YOU_X = 60;
const OPP_X = 100;
const SWING_MS = 150;
const THRUST_MS = 140;
const HEAD_WIND_MS = 170;
const HEAD_SWING_MS = 170;
const RETURN_MS = 150;
const FLINCH_MS = 380;
const BLOCK_HOLD_MS = 380;
const HIT_MS = 320;
const PARRY_MS = 260;
const BOUT_MS = 30000;
const END_MS = 2000;

/** Stick poses: F = top pad, R = bottom pad, relative to the hip (forward = +x), y on screen */
const GUARD = { F: [12, 30], R: [2, 56] };
const WIND = { high: { F: [-8, 22], R: [6, 46] }, low: { F: [4, 50], R: [-14, 46] } };
const STRIKE = { high: { F: [33, 32], R: [12, 42] }, low: { F: [33, 48], R: [10, 50] } };
const BLOCK = { high: { F: [14, 18], R: [6, 42] }, low: { F: [10, 42], R: [16, 64] } };
const OPEN = { F: [-4, 30], R: [12, 58] };
const DOWN = { F: [18, 66], R: [-8, 68], crouch: 6, lean: -2 };

const PRACTICE = { name: 'PARTNER', windup: 1300, feint: 0, open: 1000, idle: [1100, 1600], skin: '#c89068' };
const OPPONENTS = [
  { name: 'DIAZ', windup: 950, feint: 0.15, open: 520, idle: [700, 1300], skin: '#8a5a3a' },
  { name: 'KOWALSKI', windup: 800, feint: 0.3, open: 460, idle: [550, 1100], skin: '#e0b090' },
  { name: 'BRANDT', windup: 680, feint: 0.45, open: 400, idle: [450, 950], skin: '#a07050' }
];
const WEIGHTS = [0.3, 0.33, 0.37];

const lerpPose = (a, b, k) => ({
  F: [lerp(a.F[0], b.F[0], k), lerp(a.F[1], b.F[1], k)],
  R: [lerp(a.R[0], b.R[0], k), lerp(a.R[1], b.R[1], k)]
});
const ease = k => 1 - (1 - k) * (1 - k);

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runPugilDuel(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Pugil Sticks',
      hint: '<strong>W</strong> block high · <strong>S</strong> block low · press on <strong>green</strong> · then <strong>J</strong> body thrust or <strong>I</strong> head strike'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const dexT = clamp((speedFor(character, ['dexterity']) - 0.7) / 0.6, 0, 1);
    const strT = clamp((speedFor(character, ['strength']) - 0.7) / 0.6, 0, 1);
    const greenMs = 230 + 130 * dexT;
    const openBonus = 160 * dexT;
    const headScale = 1 - 0.25 * strT;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let index = -1;
    let B = null;
    const results = [];
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

    function newBout(opp) {
      return {
        opp, time: 0, over: false, endT: 0, winner: null,
        you: { state: 'guard', t: 0, height: null, atk: null, pts: 0, hitsTaken: 0 },
        foe: { state: 'idle', t: 0, dur: rand(opp.idle), pts: 0, atk: null },
        flash: { you: 0, foe: 0 }, clack: 0, blocks: 0, coached: 0
      };
    }
    const rand = ([a, b]) => a + Math.random() * (b - a);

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
      showBrief('Pugil Sticks: the pit', [
        'Helmet, flak, padded stick. The D.I. calls a <strong>kill</strong> on one clean head strike or two body strikes.',
        'Watch his stick. Drawn back <strong>high</strong> = a head strike: block with <strong>W</strong>. Dropped <strong>low</strong> = a body thrust: block with <strong>S</strong>. The key box turns <strong>green</strong> just before impact: press then. Early and you flinch.',
        'A clean block knocks him <strong>open</strong>. Then hit back: <strong>J</strong> body thrust (fast and safe; two win) or <strong>I</strong> head strike (one wins, but it is slower: hesitate and he recovers and parries). Swing into his guard and he parries and counters.',
        'Practice: a slow partner, no clock.'
      ], () => {
        phase = 'practice';
        B = newBout(PRACTICE);
        speak('PUGIL STICKS UP! FIGHT!', 1300);
      });
    }

    function briefBout() {
      const opp = OPPONENTS[index];
      const lines = [`Recruit ${opp.name}${index === 0 ? '' : index === 1 ? ' is quicker and feints more' : ' is the platoon\'s best: fast, feints, and recovers quickly'}. ${BOUT_MS / 1000} seconds; no kill by then and the D.I. decides on strikes landed.`];
      if (index === 0) {
        lines.unshift('Three bouts for the record. <strong>Feints</strong>: he starts one way and switches. The key box follows his stick, so wait for green.');
      }
      showBrief(`Bout ${index + 1} of ${OPPONENTS.length}: Recruit ${opp.name}`, lines, () => {
        phase = 'run';
        B = newBout(opp);
        speak('READY... FIGHT!', 1100);
      });
    }

    function nextBout() {
      index++;
      if (index >= OPPONENTS.length) finish();
      else briefBout();
    }

    // ------------------------------------------------------------------ rules

    const impactAt = a => a.dur + SWING_MS;
    const toImpact = foe => (foe.atk ? impactAt(foe.atk) - foe.t : Infinity);
    const curHeight = foe => (foe.atk.feint && foe.t >= foe.atk.switchAt ? foe.atk.final : foe.atk.first);
    const attacking = foe => !!foe.atk && (foe.state === 'windup' || foe.state === 'swing');
    const foeOpen = foe => foe.state === 'open';
    // A counter may cancel the block pose, so the whole opening is usable
    const canAttack = (you, foe) => you.state === 'guard' || (you.state === 'block' && foeOpen(foe));

    function startAttack(fast) {
      const { foe, opp } = B;
      const feint = !fast && Math.random() < opp.feint;
      const final = Math.random() < 0.5 ? 'high' : 'low';
      const first = feint ? (final === 'high' ? 'low' : 'high') : final;
      const dur = fast ? opp.windup * 0.75 : opp.windup;
      foe.atk = { first, final, feint, dur, switchAt: Math.max(dur * 0.3, dur + SWING_MS - greenMs - 180), blocked: false };
      foe.state = 'windup';
      foe.t = 0;
    }

    function setYou(state) {
      B.you.state = state;
      B.you.t = 0;
    }
    function setFoe(state, dur = 0) {
      B.foe.state = state;
      B.foe.t = 0;
      B.foe.dur = dur;
    }

    function block(height) {
      const { you, foe } = B;
      if (you.state !== 'guard' && you.state !== 'block') return;
      if (!attacking(foe)) {
        you.height = height;
        setYou('block');
        return;
      }
      if (toImpact(foe) > greenMs) {
        setYou('flinch');
        flashResult(ui, 'miss', 'FLINCHED: WAIT FOR GREEN');
        return;
      }
      you.height = height;
      setYou('block');
      foe.atk.blocked = height === curHeight(foe);
    }

    function attack(kind) {
      const { you, foe } = B;
      if (!canAttack(you, foe)) return;
      you.atk = kind;
      setYou('attack');
      // Parry is decided now if he is not open; otherwise at impact
      if (!foeOpen(foe)) {
        you.atk = `${kind}-parried`;
        foe.atk = null;
        foe.parryHeight = kind === 'head' ? 'high' : 'low';
        setFoe('parry', PARRY_MS);
        flashResult(ui, 'miss', 'PARRIED: WAIT UNTIL HE IS OPEN');
      }
    }

    function attackImpactMs(kind) {
      return kind.startsWith('head') ? (HEAD_WIND_MS + HEAD_SWING_MS) * headScale : THRUST_MS;
    }

    function landYourStrike(kind) {
      const { foe } = B;
      if (!foeOpen(foe)) {
        foe.parryHeight = kind === 'head' ? 'high' : 'low';
        setFoe('parry', PARRY_MS);
        B.clack = 120;
        flashResult(ui, 'miss', 'TOO SLOW: HE RECOVERED');
        return;
      }
      B.flash.foe = 160;
      B.clack = 0;
      if (kind === 'head') {
        B.you.pts = 2;
        flashResult(ui, 'hit', 'HEAD STRIKE');
      } else {
        B.you.pts = Math.min(2, B.you.pts + 1);
        flashResult(ui, 'hit', 'BODY STRIKE');
      }
      if (B.you.pts >= 2) return endBout('you', kind === 'head' ? 'KILL! CLEAN HEAD STRIKE!' : 'KILL! TWO BODY STRIKES!');
      speak('GOOD STRIKE! KEEP ON HIM!', 1000);
      setFoe('stagger', HIT_MS);
    }

    function landFoeStrike() {
      const { you, foe } = B;
      const h = foe.atk.final;
      if (foe.atk.blocked && you.state === 'block') {
        B.clack = 140;
        B.blocks++;
        setFoe('open', B.opp.open + openBonus);
        foe.atk = null;
        flashResult(ui, 'hit', 'BLOCKED: HE IS OPEN');
        if (phase === 'practice' && B.coached < 2) {
          B.coached++;
          speak('HE IS OPEN! HIT HIM!', 1100);
        }
        return;
      }
      foe.atk = null;
      B.flash.you = 160;
      setYou('hit');
      you.hitsTaken += h === 'high' ? 2 : 1;
      foe.pts = h === 'high' ? 2 : Math.min(2, foe.pts + 1);
      flashResult(ui, 'miss', h === 'high' ? 'HEAD STRIKE TAKEN' : 'BODY STRIKE TAKEN');
      setFoe('recover', 250);
      if (foe.pts >= 2) return endBout('foe', h === 'high' ? 'KILL! YOU TOOK ONE TO THE HEAD!' : 'KILL! TWO TO THE BODY!');
      speak(h === 'high' ? 'BLOCK HIGH!' : 'BLOCK LOW!', 900, RED);
    }

    function endBout(winner, text) {
      B.over = true;
      B.winner = winner;
      B.endT = 0;
      speak(text, END_MS - 200, winner === 'you' ? EYE : RED);
    }

    function decideOnTime() {
      const { you, foe } = B;
      if (you.pts > foe.pts) endBout('you', 'TIME! DECISION: YOU!');
      else endBout('foe', you.pts === foe.pts ? 'TIME! NO DECISION!' : 'TIME! DECISION: HIM!');
    }

    function boutDone() {
      if (phase === 'practice') {
        speak(B.winner === 'you' ? 'GOOD. NOW FOR REAL.' : 'YOU WILL LEARN. NOW FOR REAL.', 1500);
        nextBout();
        return;
      }
      results.push({ won: B.winner === 'you', hitsTaken: B.you.hitsTaken, landed: B.you.pts, blocks: B.blocks, ms: Math.round(B.time) });
      nextBout();
    }

    function updateBout(dt) {
      const { you, foe, opp } = B;
      B.flash.you -= dt;
      B.flash.foe -= dt;
      B.clack -= dt;
      if (B.over) {
        if (B.finished) return;
        B.endT += dt;
        if (B.endT >= END_MS) {
          B.finished = true;
          boutDone();
        }
        return;
      }
      if (phase === 'run') {
        B.time += dt;
        if (B.time >= BOUT_MS) return decideOnTime();
      }

      // You
      you.t += dt;
      if (you.state === 'block' && you.t >= BLOCK_HOLD_MS) setYou('guard');
      else if (you.state === 'flinch' && you.t >= FLINCH_MS) setYou('guard');
      else if (you.state === 'hit' && you.t >= HIT_MS) setYou('guard');
      else if (you.state === 'attack') {
        const kind = you.atk;
        const impact = attackImpactMs(kind);
        if (!kind.endsWith('parried') && you.t >= impact && !you.landed) {
          you.landed = true;
          landYourStrike(kind);
          if (B.over) return;
        }
        if (you.t >= impact + RETURN_MS) {
          you.landed = false;
          setYou('guard');
        }
      }

      // Opponent
      foe.t += dt;
      if (foe.state === 'idle' && foe.t >= foe.dur) startAttack(false);
      else if (foe.state === 'windup' && foe.t >= foe.atk.dur) foe.state = 'swing';
      else if (foe.state === 'swing' && foe.t >= impactAt(foe.atk)) landFoeStrike();
      else if ((foe.state === 'open' || foe.state === 'stagger') && foe.t >= foe.dur) setFoe('recover', 220);
      else if (foe.state === 'recover' && foe.t >= foe.dur) setFoe('idle', rand(opp.idle));
      else if (foe.state === 'parry' && foe.t >= foe.dur) startAttack(true);
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (B && (phase === 'practice' || phase === 'run')) updateBout(dt);
    }

    // ------------------------------------------------------------------ render

    function youPose() {
      const { you } = B;
      const k = you.t;
      if (you.state === 'block') return lerpPose(GUARD, BLOCK[you.height], clamp(k / 70, 0, 1));
      if (you.state === 'flinch') return { ...lerpPose(GUARD, OPEN, 0.4 * Math.sin(Math.PI * clamp(k / FLINCH_MS, 0, 1))), lean: -1 };
      if (you.state === 'hit') return { ...lerpPose(GUARD, OPEN, 0.5), lean: -2 };
      if (you.state === 'attack') {
        const kind = you.atk.replace('-parried', '');
        if (kind === 'thrust') {
          if (k < THRUST_MS) return { ...lerpPose(GUARD, STRIKE.low, ease(k / THRUST_MS)), lean: 2 };
          return lerpPose(STRIKE.low, GUARD, clamp((k - THRUST_MS) / RETURN_MS, 0, 1));
        }
        const hw = HEAD_WIND_MS * headScale;
        const hs = HEAD_SWING_MS * headScale;
        if (k < hw) return lerpPose(GUARD, WIND.high, ease(k / hw));
        const s = k - hw;
        if (s < hs) return { ...lerpPose(WIND.high, STRIKE.high, ease(s / hs)), lean: 2 };
        return lerpPose(STRIKE.high, GUARD, clamp((s - hs) / RETURN_MS, 0, 1));
      }
      return GUARD;
    }

    function foePose() {
      const { foe } = B;
      const k = foe.t;
      if (attacking(foe)) {
        const a = foe.atk;
        let pose;
        if (!a.feint || k < a.switchAt) {
          const reach = a.feint ? a.switchAt * 0.8 : a.dur * 0.7;
          pose = lerpPose(GUARD, WIND[a.first], ease(clamp(k / reach, 0, 1)));
        } else {
          pose = lerpPose(WIND[a.first], WIND[a.final], ease(clamp((k - a.switchAt) / 160, 0, 1)));
        }
        if (foe.state === 'swing') return { ...lerpPose(WIND[a.final], STRIKE[a.final], ease(clamp((k - a.dur) / SWING_MS, 0, 1))), lean: 2 };
        return pose;
      }
      if (foe.state === 'open') return { ...lerpPose(GUARD, OPEN, clamp(k / 90, 0, 1)), lean: -2 };
      if (foe.state === 'stagger') return { ...OPEN, lean: -3, crouch: 1 };
      if (foe.state === 'parry') return lerpPose(GUARD, BLOCK[foe.parryHeight], clamp(k / 60, 0, 1));
      if (foe.state === 'recover') return lerpPose(OPEN, GUARD, clamp(k / foe.dur, 0, 1));
      return GUARD;
    }

    function drawPit() {
      px(g, 0, 0, '#9ec8e8', W, 30);
      px(g, 0, 22, '#b8d8ee', W, 8);
      for (let x = 0; x < W; x += 7) px(g, x, 26 - ((x * 13) % 5), '#4a6a3a', 7, 6 + ((x * 13) % 5));
      px(g, 0, 30, '#5a7a3a', W, 16);
      // Ring of recruits watching
      for (let i = 0; i < 22; i++) {
        const x = 3 + i * 7 + (i % 2);
        if (x > 70 && x < 90) continue;
        const y = 34 + (i % 3);
        px(g, x, y + 4, i % 4 === 0 ? '#556b2f' : '#6a7f3a', 5, 8);
        px(g, x + 1, y, ['#c89068', '#8a5a3a', '#e0b090', '#a07050'][i % 4], 3, 4);
        if (Math.floor(t / 300 + i) % 5 === 0) px(g, x + (i % 2 ? 4 : 0), y - 2, ['#c89068', '#8a5a3a'][i % 2], 1, 3);
      }
      // D.I. referee behind the fighters
      px(g, 77, 31, '#c8a050', 7, 2);
      px(g, 78, 29, '#c8a050', 5, 2);
      px(g, 78, 33, '#c89068', 5, 4);
      px(g, 77, 37, '#c8b890', 7, 9);
      px(g, 0, 46, '#3a3a3a', W, 3);
      px(g, 0, 49, '#c8a468', W, H - 49);
      for (let i = 0; i < 60; i++) px(g, (i * 29) % W, 50 + ((i * 17) % 28), i % 2 ? '#b89458' : '#d8b478');
    }

    /** Side view, `dir` 1 faces right. Pose gives stick pads relative to the hip. */
    function drawPugilist(x, dir, skin, helmet, pose, flash) {
      const X = dx => Math.round(x + dir * dx);
      const lean = pose.lean ?? 0;
      const crouch = pose.crouch ?? 0;
      const hipY = 54 + crouch;
      const sh = [1 + lean, 40 + crouch];
      const line = (a, b, c, s) => drawLine(g, X(a[0]), Math.round(a[1]), X(b[0]), Math.round(b[1]), c, s);
      const rect = (dx, y, w, h, c) => px(g, dir > 0 ? Math.round(x + dx) : Math.round(x - dx - w + 1), y, c, w, h);

      px(g, x - 10, GROUND, 'rgba(0, 0, 0, 0.3)', 20, 2);
      for (const [foot, knee, c] of [[[-8, GROUND], [-4, 62], shade('#556b2f', 0.8)], [[8, GROUND], [5, 62], '#556b2f']]) {
        line([0, hipY], knee, c, 3);
        line(knee, [foot[0], foot[1] - 1], c, 3);
        rect(foot[0] - 1, foot[1] - 2, 5, 2, BOOT);
      }
      for (let y = sh[1]; y <= hipY; y++) {
        const off = Math.round(lerp(sh[0], 0, (y - sh[1]) / (hipY - sh[1])));
        rect(off - 4, y, 9, 1, y < hipY - 3 ? FLAK : '#556b2f');
      }
      // Helmet with face cage
      const hx = sh[0] - 4;
      const hy = sh[1] - 11;
      const hc = flash > 0 ? '#ffffff' : helmet;
      rect(hx, hy, 9, 10, hc);
      rect(hx + 1, hy - 1, 7, 1, hc);
      rect(hx + 5, hy + 3, 3, 5, skin);
      rect(hx + 6, hy + 4, 1, 1, EYE);
      rect(hx + 8, hy + 2, 1, 7, '#c8c8c8');
      rect(hx + 5, hy + 5, 4, 1, '#c8c8c8');
      // Stick and arms
      const F = pose.F;
      const R = pose.R;
      const h1 = [lerp(R[0], F[0], 0.3), lerp(R[1], F[1], 0.3)];
      const h2 = [lerp(R[0], F[0], 0.62), lerp(R[1], F[1], 0.62)];
      line([sh[0], sh[1] + 1], h1, shade(FLAK, 0.8), 2);
      line(R, F, STICK, 2);
      for (const p of [F, R]) rect(Math.round(p[0]) - 2, Math.round(p[1]) - 2, 5, 5, PAD);
      line([sh[0] + 1, sh[1] + 1], h2, FLAK, 2);
      for (const hnd of [h1, h2]) rect(Math.round(hnd[0]) - 1, Math.round(hnd[1]) - 1, 3, 3, '#2a2a2a');
    }

    function drawPips(x, label, pts, right) {
      const w = textWidth(label);
      const lx = right ? x - w : x;
      drawPixelText(g, label, lx, 2, '#14141f');
      for (let i = 0; i < 2; i++) {
        const px0 = right ? lx - 8 - i * 6 : lx + w + 3 + i * 6;
        px(g, px0, 2, EYE, 5, 5);
        px(g, px0 + 1, 3, i < pts ? RED : '#e8e8e8', 3, 3);
      }
    }

    function render() {
      drawPit();
      if (!B) return;
      const { you, foe } = B;
      const fp = foePose();
      const yp = youPose();
      const youDown = B.over && B.winner === 'foe' && B.endT > 300;
      const foeDown = B.over && B.winner === 'you' && B.endT > 300;
      drawPugilist(OPP_X, -1, B.opp.skin, '#b02828', foeDown ? DOWN : fp, B.flash.foe);
      drawPugilist(YOU_X, 1, me.skin, '#2848a8', youDown ? DOWN : yp, B.flash.you);
      if (B.clack > 0) {
        const cx = Math.round((YOU_X + OPP_X) / 2);
        for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [2, -2], [-2, 2]]) px(g, cx + dx, 36 + dy, '#fff6c0', 1, 1);
      }

      drawPips(2, 'YOU', you.pts, false);
      drawPips(W - 2, B.opp.name, foe.pts, true);
      if (phase === 'run') {
        const left = Math.max(0, Math.ceil((BOUT_MS - B.time) / 1000));
        const txt = String(left);
        drawPixelText(g, txt, W / 2 - textWidth(txt) / 2, 2, left <= 5 ? RED : EYE);
      }

      if (!B.over) {
        if (attacking(foe) && (you.state === 'guard' || you.state === 'block')) {
          const h = curHeight(foe);
          const green = toImpact(foe) <= greenMs;
          const key = h === 'high' ? 'W' : 'S';
          drawKeyBox(g, 38, 22, key, green ? 'BLOCK!' : h === 'high' ? 'HIGH' : 'LOW', green ? GO : ACCENT);
        } else if (foeOpen(foe) && canAttack(you, foe)) {
          drawKeyBox(g, 118, 22, 'J', 'BODY', GO);
          drawKeyBox(g, 140, 22, 'I', 'HEAD', GO);
        }
      }
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: clamp(W / 2 - w / 2, 1, W - w - 1), y: 9, tailX: 80, color: say.color });
      }
    }

    // ------------------------------------------------------------------ loop

    function hint() {
      if (!B) return '';
      if (B.over) return B.winner === 'you' ? 'The D.I. calls the kill for you.' : 'The D.I. calls the kill against you.';
      const { you, foe } = B;
      if (attacking(foe)) {
        const h = curHeight(foe);
        return `He is winding up <strong>${h}</strong>${foe.atk.feint && foe.t < foe.atk.switchAt ? ' (watch for a switch)' : ''}: <strong>${h === 'high' ? 'W' : 'S'}</strong> when the box turns <strong>green</strong>.`;
      }
      if (foeOpen(foe)) return 'He is <strong>open</strong>: <strong>J</strong> body thrust or <strong>I</strong> head strike, now!';
      if (you.state === 'flinch') return 'Flinched. Reset your guard...';
      return 'Guard up. Watch his stick: high = <strong>W</strong>, low = <strong>S</strong>. Don\'t swing into his guard.';
    }

    function updateHud() {
      if (done || phase === 'brief') return;
      const label = phase === 'practice' ? 'Practice bout' : `Bout ${index + 1} of ${OPPONENTS.length} vs Recruit ${B.opp.name}`;
      setStatus(`${label}<span class="mg-step-hint">${hint()}</span>`);
      if (ui.progress) {
        if (phase === 'practice') ui.progress.textContent = 'Instruction period · not scored';
        else ui.progress.textContent = `Bouts won ${results.filter(r => r.won).length} of ${results.length}`;
      }
      setMeter(ui, phase === 'run' ? 1 - clamp(B.time / BOUT_MS, 0, 1) : 1);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
        return;
      }
      if ((phase !== 'practice' && phase !== 'run') || !B || B.over) return;
      if (e.code === 'KeyW') block('high');
      else if (e.code === 'KeyS') block('low');
      else if (e.code === 'KeyJ') attack('thrust');
      else if (e.code === 'KeyI') attack('head');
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
      phase = 'done';
      const scores = results.map(r => (r.won ? clamp(1 - 0.12 * r.hitsTaken, 0.6, 1) : 0.15 * r.landed));
      const score = scores.reduce((s, v, i) => s + v * WEIGHTS[i], 0);
      const wins = results.filter(r => r.won).length;
      const taken = results.reduce((s, r) => s + r.hitsTaken, 0);
      setStatus(`Pugil sticks complete · ${wins}/${OPPONENTS.length} bouts won · ${taken} strike points taken`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['strength', 'dexterity'], { wins, total: OPPONENTS.length, taken, bouts: results, score }));
      }, 1800);
    }
  });
}

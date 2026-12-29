/**
 * Crucible day events: three Warrior Stations on one shared energy bar, each opened with the Medal of Honor citation
 * it is named for. Ammo resupply (Basilone): relay twelve ammo cans across a field and under wire against the clock,
 * carrying one or two at a time. Casualty evacuation (Dunham): a four-man stretcher carry in step with the call
 * (A left, D right, hold W to lift over logs); five jolts and the casualty is hurt. Team wall (Carpenter): choose the
 * climb order so the men still at the bottom can boost each climber and someone strong enough is on top to pull
 * the last man over. Between stations one MRE: eat it yourself or split it with the team.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['KeyA', 'KeyD', 'KeyS', 'KeyE', 'KeyW', 'KeyT', 'KeyR', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const CAMO = '#5a6040';
const CAMO_D = '#454a32';
const HELMET = '#4a5036';
const BOOT = '#2a2a22';
const CAN = '#4e5a2c';
const CAN_D = '#2e3418';
const SKY = '#a8c4d4';
const DIRT = '#9a8458';
const DIRT_D = '#7a6844';

// Ammo resupply
const FIELD_M = 30;
const WIRE = [11, 19];
const CANS = 12;
const AMMO_MS = 120000;
const WALK = [3.0, 2.2, 1.5];
const CRAWL = [1.0, 0.7, 0.45];
const WALK_COST = [0.15, 0.38, 0.65];
const CRAWL_COST = [0.3, 0.55, 0.75];
const MX = m => 8 + m * 2.1;

// Casualty evacuation
const BEATS = 64;
const PRACTICE_BEATS = 8;
const BEAT_MS = 650;
const PRACTICE_BEAT_MS = 900;
const LOGS = [20, 36, 50];
const LOG_BEATS = 4;
const MAX_JOLTS = 5;

// Team wall
const WALL_MS = 80000;
const LIFT_X = 1.75;
const BOOST_COST = 2;
const PULL_COST = 1;
const CLIMB_MS = 2600;
const RESET_MS = 8000;

const MRE_YOU = 30;
const MRE_SHARE = 12;

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runCrucibleDay(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Crucible: Day Events',
      hint: 'Warrior Stations · one energy bar for the whole day · watch the key boxes'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = clamp((speedFor(character, ['endurance']) - 0.7) / 0.6, 0, 1);
    const strT = clamp((speedFor(character, ['strength']) - 0.7) / 0.6, 0, 1);
    const drainMul = (1.15 - 0.3 * endT) * (1.1 - 0.2 * strT);
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let E = 100;
    let S = null;
    const results = [];
    const held = { KeyA: false, KeyD: false, KeyS: false, KeyW: false };
    const say = { text: '', ms: 0, color: EYE, x: 80 };
    const speak = (text, ms, color = EYE, x = 80) => Object.assign(say, { text, ms, color, x });
    const team = [
      { name: 'RIOS', w: 9, s: 9, e: 100, skin: '#9a6a48' },
      { name: 'OKAFOR', w: 7, s: 7, e: 100, skin: '#6a4a30' },
      { name: 'KIM', w: 4, s: 4, e: 100, skin: '#d0a070' }
    ];
    const you = { name: 'YOU', w: 6, s: 5 + Math.round(2 * strT), skin: me.skin };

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

    const drain = n => { E = Math.max(0, E - n * drainMul); };

    // ================================================================== station 1: ammo resupply

    function briefAmmo() {
      showBrief('Warrior Station 1: Ammo Resupply', [
        '<em>Sgt John Basilone, Guadalcanal, October 1942. His machine gunners held off a Japanese regiment for two days and nights. When the ammunition ran low he fought his way through enemy lines and carried back the belts his guns needed. Medal of Honor.</em>',
        'Move all <strong>12 ammo cans</strong> from the pile to the far line before time runs out. Your three teammates carry too.',
        '<strong>A / D</strong> walk. <strong>E</strong> at the pile picks up a can (press twice for two); <strong>E</strong> at the far line drops them. Two cans means fewer trips but slower and far more tiring.',
        'Under the <strong>wire</strong> you must <strong>hold S</strong> and crawl, dragging the cans. Standing up in the wire stops you.',
        'Your first can is the walk-through: the clock starts when you drop it.'
      ], startAmmo);
    }

    function startAmmo() {
      phase = 'play';
      S = {
        kind: 'ammo',
        m: 0.5,
        load: 0,
        pile: CANS,
        delivered: 0,
        clockMs: AMMO_MS,
        clockOn: false,
        dir: 1,
        mates: team.map((tm, i) => ({ tm, m: 0.4, load: 0, dir: 1, cap: tm.name === 'RIOS' ? 2 : 1, base: [1, 0.95, 0.85][i], wait: i * 900 })),
        wireWarn: 0
      };
      speak('PICK UP A CAN. GET IT ACROSS.', 1800, EYE, MX(1) * 2);
    }

    const inWire = m => m > WIRE[0] && m < WIRE[1];

    function updateAmmo(dt) {
      const s = dt / 1000;
      if (S.clockOn) {
        S.clockMs -= dt;
        if (S.clockMs <= 0) { endAmmo(false); return; }
      }
      const dir = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0);
      const pace = 0.6 + 0.4 * E / 100;
      S.moving = false;
      if (dir) {
        S.dir = dir;
        const crawling = held.KeyS;
        const next = S.m + dir * 0.01;
        if ((inWire(S.m) || inWire(next)) && !crawling) {
          if (S.wireWarn <= 0) speak('GET DOWN! CRAWL UNDER THE WIRE!', 1500, RED, MX(S.m) * 2);
          S.wireWarn = 1500;
        } else {
          const v = (crawling ? CRAWL : WALK)[S.load] * pace;
          S.m = clamp(S.m + dir * v * s, 0, FIELD_M);
          drain((crawling ? CRAWL_COST : WALK_COST)[S.load] * s);
          S.moving = true;
        }
      } else if (S.load === 0) {
        E = Math.min(100, E + 0.4 * s);
      }
      S.wireWarn -= dt;
      S.prone = held.KeyS;
      if (S.clockOn) for (const mt of S.mates) updateMate(mt, dt, s);
      if (S.pile === 0 && S.load === 0 && S.mates.every(mt => mt.load === 0)) endAmmo(true);
    }

    function updateMate(mt, dt, s) {
      if (mt.wait > 0) { mt.wait -= dt; return; }
      if (mt.load === 0 && mt.m <= 0.6) {
        if (S.pile <= 0) { mt.moving = false; return; }
        const n = Math.min(mt.cap, S.pile);
        S.pile -= n;
        mt.load = n;
        mt.dir = 1;
        mt.wait = 700;
        return;
      }
      if (mt.load > 0 && mt.m >= FIELD_M - 0.6) {
        S.delivered += mt.load;
        mt.load = 0;
        mt.dir = -1;
        mt.wait = 500;
        return;
      }
      const crawling = inWire(mt.m);
      const pace = mt.base * (0.45 + 0.55 * mt.tm.e / 100);
      const v = (crawling ? CRAWL : WALK)[Math.min(mt.load, 2)] * pace * (mt.load ? 1 : 0.85);
      mt.m = clamp(mt.m + mt.dir * v * s, 0, FIELD_M);
      mt.prone = crawling;
      mt.moving = true;
      mt.tm.e = Math.max(0, mt.tm.e - (mt.load ? 0.55 : 0.12) * s);
    }

    function actAmmo(code) {
      if (code !== 'KeyE') return;
      if (S.m <= 1.5) {
        if (S.load >= 2) { speak('TWO IS ALL YOU CAN CARRY.', 1200, EYE, MX(S.m) * 2); return; }
        if (S.pile <= 0) { speak('PILE IS EMPTY.', 1000, EYE, MX(S.m) * 2); return; }
        S.pile--;
        S.load++;
      } else if (S.m >= FIELD_M - 1.5 && S.load > 0) {
        S.delivered += S.load;
        S.load = 0;
        if (!S.clockOn) {
          S.clockOn = true;
          speak('GOOD. NOW THE REST. THE CLOCK IS RUNNING!', 2200, EYE, MX(S.m) * 2);
        }
      }
    }

    function endAmmo(ok) {
      const left = S.clockMs / AMMO_MS;
      const score = ok ? 0.7 + 0.3 * left : 0;
      results.push({ station: 'ammo', ok, delivered: S.delivered, score });
      S.over = true;
      speak(ok ? 'ALL CANS ACROSS. THAT IS HOW BASILONE DID IT.' : `TIME! ONLY ${S.delivered} OF ${CANS} CANS!`, 2600, ok ? EYE : RED, 80);
      afterStation(() => mre(briefEvac));
    }

    function adviceAmmo() {
      if (S.over) return [null, ''];
      if (S.m <= 1.5 && S.load < 2 && S.pile > 0) {
        return ['E', S.load === 0 ? '<strong>E</strong>: pick up a can. Press again for a second one.' : 'One can. <strong>E</strong> again for a second, or <strong>D</strong> to go.'];
      }
      if (S.m >= FIELD_M - 1.5 && S.load > 0) return ['E', '<strong>E</strong>: drop your cans.'];
      const ahead = S.m + S.dir * 0.6;
      if ((inWire(S.m) || inWire(ahead)) && !held.KeyS) return ['S', 'Wire. <strong>Hold S</strong> and crawl under it.'];
      if (S.load > 0) return ['D', `<strong>D</strong>: carry ${S.load === 2 ? 'both cans' : 'the can'} to the far line.`];
      if (S.pile > 0) return ['A', '<strong>A</strong>: back to the pile for more.'];
      return [null, 'Pile is empty. Wait for your team to finish.'];
    }

    function drawField() {
      px(g, 0, 0, SKY, 80, 40);
      px(g, 0, 10, '#7a9a68', 80, 4);
      px(g, 0, 14, '#8a9a60', 80, 4);
      px(g, 0, 18, DIRT, 80, 22);
      for (let x = 0; x < 80; x += 7) px(g, x + ((x * 13) % 5), 22 + ((x * 7) % 9), DIRT_D, 1, 1);
      // Start and finish lines
      px(g, MX(0) - 1, 18, '#e8e0c8', 1, 13);
      px(g, MX(FIELD_M) + 1, 18, '#e8e0c8', 1, 13);
      // Wire
      for (let m = WIRE[0]; m <= WIRE[1]; m += 2) {
        const x = Math.round(MX(m));
        px(g, x, 20, '#6a5a3a', 1, 10);
      }
      for (let x = Math.round(MX(WIRE[0])); x <= MX(WIRE[1]); x++) {
        if (x % 2) px(g, x, 23, '#3a3a3a', 1, 1);
        else px(g, x, 24, '#3a3a3a', 1, 1);
      }
      // Pile
      for (let i = 0; i < S.pile; i++) drawCan(1 + (i % 3) * 4, 29 - Math.floor(i / 3) * 3);
      // Delivered
      for (let i = 0; i < S.delivered; i++) drawCan(68 + (i % 3) * 4, 29 - Math.floor(i / 3) * 3);
    }

    function drawCan(x, y) {
      px(g, x, y, CAN, 3, 2);
      px(g, x + 1, y - 1, CAN_D, 1, 1);
    }

    function drawMan(x, gy, o = {}) {
      x = Math.round(x);
      const skin = o.skin ?? '#b07850';
      const d = o.dir ?? 1;
      if (o.prone) {
        px(g, x - 4, gy - 2, CAMO, 8, 2);
        px(g, x - 4 * d - (d < 0 ? 1 : 0) - 1, gy - 1, BOOT, 2, 1);
        px(g, x + 4 * d - (d < 0 ? 2 : 0), gy - 3, skin, 2, 2);
        px(g, x + 4 * d - (d < 0 ? 2 : 0) - 1, gy - 4, HELMET, 3, 1);
        if (o.load) for (let i = 0; i < o.load; i++) drawCan(x + (5 + i * 3) * d - (d < 0 ? 3 : 0), gy - 2);
        return;
      }
      const f = o.walking ? Math.floor((t + (o.phase ?? 0)) / 180) % 2 : 0;
      px(g, x - 2 + f, gy - 1, BOOT, 2, 1);
      px(g, x + 1 - f, gy - 1, BOOT, 2, 1);
      px(g, x - 1 + f, gy - 5, CAMO_D, 1, 4);
      px(g, x + 1 - f, gy - 5, CAMO_D, 1, 4);
      px(g, x - 2, gy - 9, CAMO, 4, 4);
      px(g, x - 1, gy - 11, skin, 2, 2);
      px(g, x - 2, gy - 12, HELMET, 4, 1);
      if (o.arms !== false) px(g, x + (d > 0 ? 2 : -3), gy - 8, CAMO, 1, 3);
      if (o.load) for (let i = 0; i < o.load; i++) drawCan(x + (d > 0 ? 2 : -5), gy - 5 + i * 2);
    }

    function renderAmmo() {
      g.save();
      g.scale(2, 2);
      drawField();
      S.mates.forEach((mt, i) => drawMan(MX(mt.m), 27 - i, { prone: mt.prone, walking: mt.moving, dir: mt.dir, load: mt.load, skin: mt.tm.skin, phase: i * 70 }));
      drawMan(MX(S.m), 30, { prone: S.prone, walking: S.moving, dir: S.dir, load: S.load, skin: me.skin });
      const mx = Math.round(MX(S.m));
      const my = S.prone ? 24 : 16;
      px(g, mx - 1, my, ACCENT, 3, 1);
      px(g, mx, my + 1, ACCENT, 1, 1);
      g.restore();
      drawEnergy();
      const ct = `CANS ${S.delivered} OF ${CANS}`;
      drawPixelText(g, ct, W - textWidth(ct) - 2, 2, EYE);
      const tt = S.clockOn ? `TIME ${Math.ceil(S.clockMs / 1000)}` : 'WALK THROUGH';
      drawPixelText(g, tt, W - textWidth(tt) - 2, 9, S.clockOn && S.clockMs < 20000 ? RED : EYE);
      const [key] = adviceAmmo();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      const fill = (k, on) => on ? GO : key === k ? blink : GREY;
      drawKeyBox(g, 14, 64, 'A', 'BACK', fill('A', held.KeyA));
      drawKeyBox(g, 38, 64, 'D', 'GO', fill('D', held.KeyD));
      drawKeyBox(g, 64, 64, 'S', 'CRAWL', fill('S', held.KeyS));
      const eVerb = S.m >= FIELD_M - 1.5 ? 'DROP' : 'PICK UP';
      drawKeyBox(g, 96, 64, 'E', eVerb, fill('E', false));
    }

    // ================================================================== MRE

    function mre(next) {
      phase = 'mre';
      S = { kind: 'mre', next };
      setStatus('Chow: one MRE between stations<span class="mg-step-hint">On the Crucible you get about three meals for 54 hours. <strong>E</strong>: eat it yourself (+30 your energy). <strong>T</strong>: split it four ways (+12 energy for you and each teammate; a fresher team keeps its feet better under the stretcher and climbs faster).</span>');
      if (ui.progress) ui.progress.textContent = 'Chow';
    }

    function actMre(code) {
      if (code === 'KeyE') {
        E = Math.min(100, E + MRE_YOU);
        S.ate = 'self';
        speak('EAT FAST, RECRUIT.', 1400);
      } else if (code === 'KeyT') {
        E = Math.min(100, E + MRE_SHARE);
        for (const tm of team) tm.e = Math.min(100, tm.e + MRE_SHARE);
        S.ate = 'share';
        speak('THAT IS A TEAM.', 1400);
      } else return;
      results.push({ station: 'mre', ate: S.ate });
      const next = S.next;
      S.over = true;
      S.afterMs = 1200;
      S.then = next;
    }

    function renderMre() {
      px(g, 0, 0, '#3a3a2a', W, H);
      px(g, 0, 50, '#5a5038', W, 30);
      // MRE bag
      px(g, 64, 18, '#8a7a50', 32, 26);
      px(g, 64, 18, '#6a5a38', 32, 3);
      drawPixelText(g, 'MRE', 74, 28, EYE);
      drawPixelText(g, 'MEAL', 72, 35, EYE);
      drawEnergy();
      const avg = Math.round(team.reduce((a, tm) => a + tm.e, 0) / team.length);
      const tt = `TEAM ${avg}`;
      drawPixelText(g, tt, W - textWidth(tt) - 2, 2, '#e8e0c8');
      if (!S.over) {
        drawKeyBox(g, 50, 60, 'E', 'EAT IT', ACCENT);
        drawKeyBox(g, 110, 60, 'T', 'SHARE IT', ACCENT);
      }
    }

    // ================================================================== station 2: casualty evacuation

    function briefEvac() {
      showBrief('Warrior Station 2: Casualty Evacuation', [
        '<em>Cpl Jason Dunham, Karabilah, Iraq, April 2004. When an insurgent dropped a grenade among his Marines, he covered it with his helmet and his body. He died of his wounds eight days later. Medal of Honor.</em>',
        'Four of you carry a casualty on a stretcher. Stay in step with the call: <strong>A</strong> on LEFT, <strong>D</strong> on RIGHT, as each step reaches the line.',
        'At a <strong>log</strong>, <strong>hold W</strong> to lift the stretcher over it while you keep stepping.',
        'A missed step, the wrong foot, a step off the beat or an unlifted log <strong>jolts</strong> the casualty. Five jolts and he is hurt: the station fails. Tired legs make the timing tighter.',
        'The first 8 steps are slow practice and do not count.'
      ], startEvac);
    }

    function startEvac() {
      phase = 'play';
      S = { kind: 'evac', ms: 0, beats: [], next: 0, nextT: 1200, jolts: 0, practiceJolts: 0, logJolted: {}, dist: 0, stepFoot: 0, lastHit: -1, flash: 0 };
      for (let i = 0; i < 12; i++) addBeat();
      speak('READY... STEP OFF ON THE LEFT!', 1600, EYE, 60);
    }

    function addBeat() {
      const i = S.next++;
      if (i >= BEATS + PRACTICE_BEATS) return;
      const k = i - PRACTICE_BEATS;
      const lift = LOGS.some(l => k >= l && k < l + LOG_BEATS);
      S.beats.push({ i, t: S.nextT, foot: i % 2 ? 'R' : 'L', lift, practice: i < PRACTICE_BEATS, judged: false });
      const avgE = team.reduce((a, tm) => a + tm.e, 0) / team.length;
      const stumble = i >= PRACTICE_BEATS && Math.random() < 0.08 * (1 - avgE / 100) * 2;
      S.nextT += (i < PRACTICE_BEATS ? PRACTICE_BEAT_MS : BEAT_MS) * (stumble ? 1.5 : 1);
      if (stumble) S.beats[S.beats.length - 1].stumble = true;
    }

    const logOf = b => LOGS.find(l => b.i - PRACTICE_BEATS >= l && b.i - PRACTICE_BEATS < l + LOG_BEATS);
    const evacWindow = () => 190 * (0.7 + 0.3 * E / 100);

    function jolt(b, why) {
      if (b?.practice) { S.practiceJolts++; speak(why, 1100, RED, 60); return; }
      S.jolts++;
      S.flash = 400;
      speak(why, 1100, RED, 60);
      if (S.jolts >= MAX_JOLTS) endEvac(false);
    }

    function updateEvac(dt) {
      const s = dt / 1000;
      S.ms += dt;
      S.flash -= dt;
      const win = evacWindow();
      for (const b of S.beats) {
        if (S.over) return;
        if (b.judged) continue;
        if (b.lift && !b.liftChecked && S.ms >= b.t) {
          b.liftChecked = true;
          const log = logOf(b);
          if (!held.KeyW && !S.logJolted[log]) {
            S.logJolted[log] = true;
            jolt(b, 'LIFT! HOLD W OVER THE LOG!');
          }
        }
        if (S.ms > b.t + win) {
          b.judged = true;
          jolt(b, 'MISSED STEP!');
        }
      }
      if (S.over) return;
      S.beats = S.beats.filter(b => !b.judged || S.ms - b.t < 600);
      while (S.beats.length < 12 && S.next < BEATS + PRACTICE_BEATS) addBeat();
      const moving = S.ms > 1000 && S.next > 0;
      if (moving) S.dist += s * 1.4;
      drain((0.3 + (held.KeyW ? 0.4 : 0)) * s);
      const lastBeat = S.beats[S.beats.length - 1];
      if (S.next >= BEATS + PRACTICE_BEATS && S.beats.every(b => b.judged) && (!lastBeat || S.ms > lastBeat.t + 400)) endEvac(true);
      const stumbler = S.beats.find(b => b.stumble && !b.announced && b.t - S.ms < 900);
      if (stumbler) {
        stumbler.announced = true;
        const tm = team[Math.floor(Math.random() * team.length)];
        speak(`${tm.name} STUMBLES! WAIT FOR THE CALL!`, 1200, EYE, 60);
      }
    }

    function stepKey(code) {
      const foot = code === 'KeyA' ? 'L' : 'R';
      const win = evacWindow();
      const b = S.beats.filter(x => !x.judged).sort((a, c) => Math.abs(a.t - S.ms) - Math.abs(c.t - S.ms))[0];
      if (!b || Math.abs(b.t - S.ms) > win) {
        jolt(b ?? { practice: false }, 'OFF THE BEAT!');
        return;
      }
      b.judged = true;
      if (b.foot !== foot) { jolt(b, 'WRONG FOOT!'); return; }
      S.stepFoot = foot === 'L' ? 0 : 1;
      S.lastHit = S.ms;
    }

    function endEvac(ok) {
      if (S.over) return;
      S.over = true;
      const score = ok ? clamp(1 - 0.08 * S.jolts, 0.6, 1) : 0;
      results.push({ station: 'evac', ok, jolts: S.jolts, score });
      speak(ok ? 'CASUALTY DELIVERED. GOOD CARRY.' : 'YOU HURT YOUR CASUALTY. STATION FAILED.', 2600, ok ? EYE : RED, 80);
      afterStation(() => mre(briefWall));
    }

    function adviceEvac() {
      if (S.over) return [null, ''];
      const next = S.beats.find(b => !b.judged);
      const k = next ? next.i - PRACTICE_BEATS : 0;
      const pre = next?.practice ? 'Practice steps. ' : '';
      if (next?.lift || LOGS.some(l => k >= l - 2 && k < l)) return ['W', `${pre}Log! <strong>Hold W</strong> to lift and keep stepping.`];
      return [next?.foot === 'R' ? 'D' : 'A', `${pre}Press <strong>${next?.foot === 'R' ? 'D' : 'A'}</strong> as the ${next?.foot === 'R' ? 'RIGHT' : 'LEFT'} step reaches the line.`];
    }

    function renderEvac() {
      px(g, 0, 0, SKY, W, 40);
      px(g, 0, 26, '#7a9a68', W, 8);
      px(g, 0, 34, DIRT, W, 12);
      const scroll = (S.dist * 8) % 16;
      for (let x = -16; x < W; x += 16) px(g, Math.round(x - scroll + 8), 40, DIRT_D, 2, 1);
      // Logs, scrolled by beats
      const nextB = S.beats.find(b => !b.judged);
      const curK = (nextB ? nextB.i : S.next) - PRACTICE_BEATS;
      for (const l of LOGS) {
        const off = (l + 1.5 - curK) * 9;
        const lx = Math.round(56 + off);
        if (lx > -20 && lx < W + 10) {
          px(g, lx, 38, '#6a4a2a', 10, 4);
          px(g, lx, 38, '#8a6a3a', 10, 1);
          px(g, lx + 9, 38, '#c0a070', 1, 4);
        }
      }
      // Bearers and stretcher
      const lift = held.KeyW ? 3 : 0;
      const jolted = S.flash > 0 ? 1 : 0;
      const bx = [30, 44, 78, 92];
      const skins = [me.skin, team[0].skin, team[1].skin, team[2].skin];
      const poleY = 33 - lift + jolted;
      px(g, bx[0] - 2, poleY, '#6a5a3a', bx[3] - bx[0] + 6, 1);
      px(g, bx[0] + 4, poleY - 1, '#4a5a30', bx[3] - bx[0] - 6, 1);
      px(g, bx[1] + 7, poleY - 3, '#556b3a', 20, 2);
      px(g, bx[1] + 27, poleY - 3, BOOT, 3, 2);
      px(g, bx[1] + 4, poleY - 4, '#b08060', 3, 3);
      bx.forEach((x, i) => {
        const f = i === 0 ? S.stepFoot : (Math.floor(S.ms / BEAT_MS) + i) % 2;
        const gy = 42;
        px(g, x - 2 + f, gy - 1, BOOT, 3, 1);
        px(g, x + 1 - f, gy - 1, BOOT, 3, 1);
        px(g, x - 1 + f, gy - 7, CAMO_D, 2, 6);
        px(g, x + 1 - f, gy - 7, CAMO_D, 2, 6);
        px(g, x - 2, gy - 13, CAMO, 5, 6);
        px(g, x + 2, gy - 11, CAMO, 2, poleY - (gy - 11) + 1);
        px(g, x - 1, gy - 16, skins[i], 3, 3);
        px(g, x - 2, gy - 17, HELMET, 5, 1);
      });
      px(g, bx[0] - 1, 21, ACCENT, 3, 1);
      px(g, bx[0], 22, ACCENT, 1, 1);
      // Beat lane
      const ly = 47;
      px(g, 0, ly, '#20202c', W, 14);
      const hitX = 20;
      px(g, hitX - 1, ly, '#ffffff', 2, 14);
      const pxPerMs = 0.05;
      for (const b of S.beats) {
        if (b.judged) continue;
        const x = Math.round(hitX + (b.t - S.ms) * pxPerMs);
        if (x > W + 6) continue;
        if (b.lift) px(g, x - 5, ly + 1, '#8a6a3a', 10, 2);
        const col = b.practice ? '#9ab0ff' : b.foot === 'L' ? '#ffd94a' : '#6dd0ff';
        px(g, x - 3, ly + 4, EYE, 7, 9);
        px(g, x - 2, ly + 5, col, 5, 7);
        drawPixelText(g, b.foot === 'L' ? 'A' : 'D', x - 1, ly + 6, EYE);
      }
      drawEnergy();
      const jt = `JOLTS ${S.jolts} OF ${MAX_JOLTS}`;
      drawPixelText(g, jt, W - textWidth(jt) - 2, 2, S.jolts >= 3 ? RED : EYE);
      const [key] = adviceEvac();
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      const recent = S.ms - S.lastHit < 200;
      drawKeyBox(g, 40, 64, 'A', 'LEFT', recent && S.stepFoot === 0 ? GO : key === 'A' ? blink : GREY);
      drawKeyBox(g, 80, 64, 'D', 'RIGHT', recent && S.stepFoot === 1 ? GO : key === 'D' ? blink : GREY);
      drawKeyBox(g, 122, 64, 'W', 'LIFT', held.KeyW ? GO : key === 'W' ? blink : GREY);
    }

    // ================================================================== station 3: team wall

    function briefWall() {
      showBrief('Warrior Station 3: The Wall', [
        '<em>LCpl Kyle Carpenter, Helmand Province, Afghanistan, November 2010. When a grenade landed on their rooftop position he threw himself between it and a fellow Marine. He survived his wounds. Medal of Honor.</em>',
        'Get all four of you over the wall before time runs out. <strong>1 2 3 4</strong> picks the next man to climb, <strong>Space</strong> sends him.',
        'A climber needs a <strong>LIFT</strong> of 1.75 times his <strong>WT</strong>: the <strong>STR</strong> of every man still at the bottom, plus the strongest man already on top pulling. Each boost costs the boosters 2 STR, each pull costs the puller 1.',
        'The <strong>last man</strong> has nobody to boost him. The strongest man on top must pull him alone: that man\'s STR must reach the last man\'s WT.',
        'A man without enough lift falls back: 4 seconds lost and his boosters tire anyway. Stuck? <strong>R</strong> calls everyone down to catch their breath and start over: STR comes back, but it costs 8 seconds. Watch the clock.'
      ], startWall);
    }

    function startWall() {
      phase = 'play';
      const men = [you, ...team].map(m => ({ ...m, ref: m, str: m.s, up: false, climbMs: 0 }));
      S = { kind: 'wall', men, clockMs: WALL_MS, pick: null, climbing: null, resets: 0, fails: 0 };
      speak('FOUR OF YOU. ONE WALL. FIGURE IT OUT.', 1800, EYE, 80);
    }

    const bottomMen = () => S.men.filter(m => !m.up && m !== S.climbing);
    const topMen = () => S.men.filter(m => m.up);
    const puller = () => topMen().sort((a, b) => b.str - a.str)[0] ?? null;

    function liftFor(m) {
      const boosters = bottomMen().filter(x => x !== m);
      const pull = puller();
      if (!boosters.length) return { lift: pull ? pull.str : 0, need: m.w, last: true, boosters, pull };
      return { lift: boosters.reduce((a, x) => a + x.str, 0) + (pull ? pull.str : 0), need: Math.ceil(LIFT_X * m.w), last: false, boosters, pull };
    }

    function actWall(code) {
      if (S.climbing) return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
      if (idx >= 0) {
        const m = S.men[idx];
        if (m.up) { speak(`${m.name === 'YOU' ? 'YOU ARE' : `${m.name} IS`} ALREADY OVER.`, 1000); return; }
        S.pick = m;
        return;
      }
      if (code === 'Space') {
        if (!S.pick) { speak('PICK A MAN FIRST. 1 TO 4.', 1000); return; }
        const m = S.pick;
        const r = liftFor(m);
        S.climbing = m;
        S.pick = null;
        S.climbOk = r.lift >= r.need;
        S.climbMs = CLIMB_MS * (m.ref === you ? 1.6 - 0.6 * E / 100 : 1.6 - 0.6 * (m.ref.e ?? 100) / 100);
        S.climbTotal = S.climbMs;
        for (const b of r.boosters) b.str = Math.max(0, b.str - (S.climbOk ? BOOST_COST : 1));
        if (r.pull) r.pull.str = Math.max(0, r.pull.str - PULL_COST);
        if (r.boosters.includes(S.men[0]) || S.men[0] === m) drain(4);
        return;
      }
      if (code === 'KeyR') {
        if (!topMen().length) return;
        S.resets++;
        S.clockMs -= RESET_MS;
        for (const m of S.men) { m.up = false; m.str = m.s; }
        S.pick = null;
        speak('EVERYBODY DOWN! START OVER!', 1600, RED);
      }
    }

    function updateWall(dt) {
      S.clockMs -= dt;
      if (S.clockMs <= 0) { endWall(false); return; }
      if (!S.climbing) return;
      S.climbMs -= dt;
      if (S.climbMs > 0) return;
      const m = S.climbing;
      S.climbing = null;
      if (S.climbOk) {
        m.up = true;
        if (S.men.every(x => x.up)) { endWall(true); return; }
        speak(`${m.name === 'YOU' ? 'YOU ARE' : `${m.name} IS`} OVER!`, 1000);
      } else {
        S.fails++;
        S.clockMs -= 4000;
        const r = liftFor(m);
        speak(r.last ? 'NOBODY UP TOP CAN PULL HIM. THINK.' : `${m.name === 'YOU' ? 'YOU' : m.name} CANNOT MAKE IT. NOT ENOUGH LIFT.`, 1800, RED);
      }
    }

    function endWall(ok) {
      if (S.over) return;
      S.over = true;
      const score = ok ? 0.7 + 0.3 * clamp(S.clockMs / WALL_MS, 0, 1) : 0;
      results.push({ station: 'wall', ok, resets: S.resets, fails: S.fails, score });
      speak(ok ? 'ALL FOUR OVER. NOBODY LEFT BEHIND.' : 'TIME! YOUR TEAM IS STILL ON THE WRONG SIDE.', 2600, ok ? EYE : RED, 80);
      afterStation(finish);
    }

    function adviceWall() {
      if (S.over) return [null, ''];
      if (S.climbing) return [null, `${S.climbing.name === 'YOU' ? 'You are' : `${S.climbing.name} is`} climbing...`];
      if (!S.pick) {
        const hint = S.fails >= 2 ? ' Hint: who will be strong enough on top to pull the last man?' : '';
        return ['1', `Pick the next man to climb: <strong>1 2 3 4</strong>.${hint}`];
      }
      const r = liftFor(S.pick);
      const okTxt = r.lift >= r.need ? 'enough' : '<strong>not enough</strong>';
      return ['Space', `${r.last ? 'PULL' : 'LIFT'} ${r.lift}, NEED ${r.need}: ${okTxt}. <strong>Space</strong> to send him, or pick someone else.`];
    }

    function renderWall() {
      px(g, 0, 0, SKY, W, 52);
      px(g, 0, 40, '#7a9a68', W, 4);
      px(g, 0, 44, DIRT, W, 10);
      // Wall
      px(g, 70, 14, '#8a6a40', 14, 30);
      px(g, 70, 14, '#a08050', 14, 2);
      for (let y = 18; y < 44; y += 5) px(g, 70, y, '#6a5030', 14, 1);
      const bottoms = S.men.filter(m => !m.up && m !== S.climbing);
      const tops = S.men.filter(m => m.up);
      bottoms.forEach((m, i) => drawWallMan(m, 60 - i * 12, 44));
      tops.forEach((m, i) => drawWallMan(m, 94 + i * 12, 44));
      if (S.climbing) {
        const k = 1 - S.climbMs / S.climbTotal;
        const ok = S.climbOk;
        const h = ok ? Math.min(1, k * 1.2) : Math.sin(Math.min(1, k) * Math.PI) * 0.6;
        const x = ok && k > 0.8 ? 77 + (k - 0.8) * 60 : 66 + h * 9;
        drawWallMan(S.climbing, x, 44 - h * 30);
      }
      // Roster
      const ry = 54;
      px(g, 0, ry, '#20202c', W, 26);
      S.men.forEach((m, i) => {
        const x = 2 + i * 39;
        const sel = S.pick === m;
        const fill = m.up ? '#3a6a3a' : sel ? ACCENT : '#4a4a5a';
        px(g, x, ry + 2, EYE, 37, 22);
        px(g, x + 1, ry + 3, fill, 35, 20);
        drawPixelText(g, `${i + 1} ${m.name}`, x + 3, ry + 5, sel ? EYE : '#ffffff');
        drawPixelText(g, `WT ${m.w}`, x + 3, ry + 11, sel ? EYE : '#e8e0c8');
        drawPixelText(g, `STR ${m.str}`, x + 3, ry + 17, sel ? EYE : m.str < m.s ? '#ffb0a0' : '#e8e0c8');
      });
      drawEnergy();
      const tt = `TIME ${Math.ceil(Math.max(0, S.clockMs) / 1000)}`;
      drawPixelText(g, tt, W - textWidth(tt) - 2, 2, S.clockMs < 20000 ? RED : EYE);
      if (S.pick && !S.climbing) {
        const r = liftFor(S.pick);
        const lt = `${r.last ? 'PULL' : 'LIFT'} ${r.lift} NEED ${r.need}`;
        drawPixelText(g, lt, W - textWidth(lt) - 2, 9, r.lift >= r.need ? '#2a7a3a' : RED);
      }
    }

    function drawWallMan(m, x, gy) {
      x = Math.round(x);
      gy = Math.round(gy);
      const big = m.w >= 8 ? 1 : 0;
      const small = m.w <= 4 ? 1 : 0;
      const top = gy - 12 - big + small;
      px(g, x - 2, gy - 1, BOOT, 2, 1);
      px(g, x + 1, gy - 1, BOOT, 2, 1);
      px(g, x - 1, top + 7, CAMO_D, 1, gy - top - 8);
      px(g, x + 1, top + 7, CAMO_D, 1, gy - top - 8);
      px(g, x - 2 - big, top + 3, CAMO, 4 + big * 2, 4);
      px(g, x - 1, top + 1, m.skin, 2, 2);
      px(g, x - 2, top, HELMET, 4, 1);
      if (m.ref === you) {
        px(g, x - 1, top - 4, ACCENT, 3, 1);
        px(g, x, top - 3, ACCENT, 1, 1);
      }
    }

    // ================================================================== shared

    function drawEnergy() {
      drawPixelText(g, 'ENERGY', 2, 2, EYE);
      px(g, 30, 2, EYE, 32, 5);
      px(g, 31, 3, E < 25 ? RED : E < 50 ? ACCENT : GO, Math.round(30 * E / 100), 3);
    }

    function afterStation(next) {
      S.afterMs = 2800;
      S.then = next;
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (done || !S) return;
      if (S.over) {
        if (S.afterMs > 0) {
          S.afterMs -= dt;
          if (S.afterMs <= 0) S.then();
        }
        return;
      }
      if (phase !== 'play') return;
      if (S.kind === 'ammo') updateAmmo(dt);
      else if (S.kind === 'evac') updateEvac(dt);
      else if (S.kind === 'wall') updateWall(dt);
      if (E <= 0 && !S.over) {
        S.over = true;
        results.push({ station: S.kind, ok: false, score: 0, exhausted: true });
        speak('YOU ARE DONE. CORPSMAN!', 2600, RED);
        S.afterMs = 2800;
        S.then = () => finish(true);
      }
    }

    function render() {
      if (phase === 'brief' || !S) {
        px(g, 0, 0, SKY, W, H);
        px(g, 0, 48, DIRT, W, 32);
        return;
      }
      if (S.kind === 'ammo') renderAmmo();
      else if (S.kind === 'evac') renderEvac();
      else if (S.kind === 'wall') renderWall();
      else if (S.kind === 'mre') renderMre();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(Math.round(say.x - bw / 2), 1, W - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 18, color: say.color === RED ? '#b01010' : EYE, tailX: clamp(Math.round(say.x), bx + 2, bx + bw - 3) });
      }
    }

    function updateHud() {
      if (done || phase !== 'play' || !S || S.kind === 'mre') return;
      const names = { ammo: 'Station 1: Ammo resupply', evac: 'Station 2: Casualty evacuation', wall: 'Station 3: The wall' };
      const adv = S.kind === 'ammo' ? adviceAmmo() : S.kind === 'evac' ? adviceEvac() : adviceWall();
      setStatus(`${names[S.kind]}<span class="mg-step-hint">${adv[1]}</span>`);
      if (ui.progress) ui.progress.textContent = `Energy ${Math.round(E)}`;
      setMeter(ui, E / 100);
    }

    // ------------------------------------------------------------------ input

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if (e.code in held) held[e.code] = true;
      if (e.repeat || !S || S.over) return;
      if (phase === 'mre') { actMre(e.code); return; }
      if (S.kind === 'ammo') actAmmo(e.code);
      else if (S.kind === 'evac') { if (e.code === 'KeyA' || e.code === 'KeyD') stepKey(e.code); }
      else if (S.kind === 'wall') actWall(e.code);
    };
    const onUp = (e) => {
      if (e.code in held) held[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefAmmo();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        update(dt);
        updateHud();
        render();
      }
    });

    function finish(exhausted = false) {
      if (done) return;
      done = true;
      const st = results.filter(r => r.station !== 'mre');
      const passed = !exhausted && st.length === 3 && st.every(r => r.ok);
      const avg = st.reduce((a, r) => a + r.score, 0) / 3;
      const score = passed ? clamp(avg * (0.85 + 0.15 * E / 100), 0.5, 1) : clamp(avg * 0.6, 0.1, 0.45);
      const line = st.map(r => `${r.station === 'ammo' ? 'Ammo' : r.station === 'evac' ? 'Casualty' : 'Wall'}: ${r.ok ? 'done' : 'FAILED'}`).join(' · ');
      setStatus(`${passed ? 'Day events complete' : '<span style="color:#ff6b6b">FAILED: the team did not complete every station</span>'}<span class="mg-step-hint">${line} · energy left ${Math.round(E)}</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'strength'], { passed, stations: results, energy: Math.round(E), score }));
      }, 2600);
    }
  });
}

/**
 * Field Day. Temple Run style squad-bay swipe before the white-glove pass. The camera sits behind
 * the recruit. He runs on his own down one of three lanes and turns at each end. A and D change
 * lanes. Messes, buckets, footlockers, rack ends and other recruits come at you. Run over a mess
 * to mop it. Each clean dirties the mop; a dirty mop smears. Blue buckets rinse the mop. A hit is
 * a gig. When the clock runs out the D.I. checks each lane. Dirt left is a gig. Three gigs fails.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp, recruitColors } from '../lib/pixelArt.js';
import { drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const KEYS = ['KeyA', 'KeyD', 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GREY = '#8a8a9a';
const FLOOR = '#c8b89a';
const FLOOR_D = '#b09a78';
const WALL = '#d8ccb4';
const RACK = '#6a5a40';
const BLANKET = '#6a3040';
const WATER = '#3a78b0';
const WATER_L = '#8ec4e8';

const LANE_NAMES = ['LEFT', 'CENTER', 'RIGHT'];
const GIGS_FAIL = 3;
const MOP_DIRTY = 0.3;
const COURSE = 150;
const VIEW = 78;
const HORIZON = 18;
const NEAR = 56;

const RUN_MESSES = [
  { lane: 1, dist: 16 },
  { lane: 2, dist: 20 },
  { lane: 1, dist: 40 },
  { lane: 0, dist: 48 },
  { lane: 0, dist: 70 },
  { lane: 2, dist: 76 },
  { lane: 1, dist: 80 },
  { lane: 0, dist: 102 },
  { lane: 2, dist: 108 },
  { lane: 1, dist: 112 },
  { lane: 1, dist: 132 },
  { lane: 1, dist: 146 }
];
const RUN_BUCKETS = [
  { lane: 1, dist: 24 },
  { lane: 0, dist: 52 },
  { lane: 2, dist: 84 },
  { lane: 1, dist: 114 },
  { lane: 0, dist: 136 }
];
const RUN_BLOCKS = [
  { kind: 'LOCKER', lane: 0, dist: 28 },
  { kind: 'RACK', lane: 1, dist: 88 },
  { kind: 'LOCKER', lane: 2, dist: 140 }
];
const RUN_MATES = [
  { lane: 2, dist: 58, dir: 1, min: 54, max: 62 },
  { lane: 0, dist: 116, dir: -1, min: 112, max: 118 }
];

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runFieldDay(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Field Day',
      hint: '<strong>A D</strong> lanes · you run on your own · mop messes · rinse in a bucket · avoid lockers, racks, recruits'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const endT = clamp((speedFor(character, ['endurance']) - 0.7) / 0.6, 0, 1);
    const runSpeed = 24 + 6 * endT;
    const mopCost = 0.28 - 0.08 * endT;
    const prepMs = 60000;
    const me = recruitColors(character);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let practice = true;
    let t = 0;
    let S = null;
    const held = { KeyA: false, KeyD: false, Space: false };
    const say = { text: '', ms: 0, color: EYE };
    const speak = (text, ms, color = EYE) => Object.assign(say, { text, ms, color });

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
      showBrief('Field Day: rinse, then mop', [
        'Field day is a squad bay run. You see the bay from behind the recruit. He runs on his own.',
        '<strong>A</strong> and <strong>D</strong> change lanes. Green <strong>MOP</strong> is a mess on the deck. Run over it. A clean mop takes the mess in one pass.',
        'The mop starts dirty. A dirty mop smears and the mess stays. Green <strong>RINSE</strong> is a blue bucket. Run into it. Red <strong>AVOID</strong> is a footlocker. Change lanes. Nothing counts.'
      ], () => start(true));
    }

    function briefRun() {
      showBrief('Field Day: white-glove pass', [
        'Twelve green MOP messes come at you, left, center and right. You run for 60 seconds and turn at each end of the bay.',
        `Each mess you clean dirties the mop. About <strong>${Math.max(1, Math.round(0.7 / mopCost))}</strong> messes and the mop smears. A used mop only gets part of the mess. Green RINSE buckets clean it.`,
        'Red AVOID is a footlocker, a rack end, or another recruit. A hit is a <strong>gig</strong>. When the clock runs out the D.I. checks each lane. Dirt still there is a gig. Three gigs fails.'
      ], () => start(false));
    }

    function start(isPractice) {
      practice = isPractice;
      phase = 'play';
      S = {
        lane: 1,
        x: 80,
        dist: 6,
        dir: 1,
        goMs: 900,
        mop: isPractice ? 0.12 : 1,
        messes: (isPractice ? [{ lane: 1, dist: 52 }] : RUN_MESSES).map(m => ({ ...m, dirt: 1, taken: false })),
        buckets: (isPractice ? [{ lane: 1, dist: 30 }] : RUN_BUCKETS).map(b => ({ ...b })),
        blocks: (isPractice ? [{ kind: 'LOCKER', lane: 2, dist: 42 }] : RUN_BLOCKS).map(b => ({ ...b, hit: false })),
        mates: (isPractice ? [] : RUN_MATES).map(m => ({ ...m, hit: false, min: m.min, max: m.max })),
        course: isPractice ? 70 : COURSE,
        prepMs: isPractice ? 0 : prepMs,
        inspecting: false,
        gigs: 0,
        checked: {},
        stunMs: 0,
        invulnMs: 0,
        over: false,
        afterMs: 0
      };
      speak(isPractice ? 'MOP IS DIRTY. BUCKET.' : 'FIELD DAY. RUN THE BAY.', 1600);
    }

    const dirtyLeft = () => S.messes.filter(m => m.dirt > 0.02).length;
    const laneDirty = lane => S.messes.some(m => m.lane === lane && m.dirt > 0.02);
    const mopDirty = () => S.mop < MOP_DIRTY;
    const aheadOf = dist => (dist - S.dist) * S.dir;

    function project(ahead, lane) {
      const u = clamp(ahead / VIEW, 0, 1);
      const y = NEAR - (NEAR - HORIZON) * u;
      const spread = 16 + 34 * (1 - u);
      return { x: 80 + (lane - 1) * spread, y, scale: 1.15 - 0.75 * u };
    }

    function laneX(lane) {
      return 80 + (lane - 1) * 36;
    }

    function threatAhead() {
      let best = null;
      let bestD = 28;
      const things = [
        ...S.blocks.map(b => ({ kind: b.kind, lane: b.lane, dist: b.dist })),
        ...S.mates.map(m => ({ kind: 'RECRUIT', lane: m.lane, dist: m.dist }))
      ];
      for (const thing of things) {
        if (thing.lane !== S.lane) continue;
        const ahead = aheadOf(thing.dist);
        if (ahead > 0 && ahead < bestD) { bestD = ahead; best = thing; }
      }
      return best;
    }

    function addGig(text) {
      if (practice) {
        speak(text, 900, RED);
        return;
      }
      S.gigs++;
      speak(text, 1000, RED);
      if (S.gigs >= GIGS_FAIL) finish(false);
    }

    function hitObstacle(label) {
      S.stunMs = 380;
      S.invulnMs = 900;
      addGig(label);
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase !== 'play' || !S) return;
      if (S.over) {
        if (S.afterMs > 0) {
          S.afterMs -= dt;
          if (S.afterMs <= 0) briefRun();
        }
        return;
      }
      const s = dt / 1000;
      S.stunMs = Math.max(0, S.stunMs - dt);
      S.invulnMs = Math.max(0, S.invulnMs - dt);
      S.x += (laneX(S.lane) - S.x) * Math.min(1, dt / 80);

      if (S.inspecting) {
        updateInspect(dt);
        return;
      }

      if (S.goMs > 0) S.goMs -= dt;
      else if (S.stunMs <= 0) {
        S.dist += S.dir * runSpeed * s;
        if (S.dist >= S.course) {
          S.dist = S.course;
          S.dir = -1;
          speak('TURN. RUN BACK.', 900);
        } else if (S.dist <= 0) {
          S.dist = 0;
          S.dir = 1;
          speak('TURN. RUN THE BAY.', 900);
        }
      }

      if (!S.inspecting) {
        for (const mate of S.mates) {
          mate.dist += mate.dir * 8 * s;
          if (mate.dist > mate.max) { mate.dist = mate.max; mate.dir = -1; }
          if (mate.dist < mate.min) { mate.dist = mate.min; mate.dir = 1; }
        }
      }

      for (const bucket of S.buckets) {
        const ahead = aheadOf(bucket.dist);
        if (bucket.lane === S.lane && ahead < 3 && ahead > -3 && S.mop < 0.98) {
          S.mop = 1;
          speak('RINSED.', 700, GO);
        }
      }

      for (const mess of S.messes) {
        if (mess.dirt <= 0.02) continue;
        const ahead = aheadOf(mess.dist);
        const onIt = mess.lane === S.lane && ahead < 3.2 && ahead > -2.4;
        if (onIt && !mess.taken) {
          mess.taken = true;
          if (mopDirty()) {
            mess.dirt = Math.max(mess.dirt, 0.7);
            speak('DIRTY MOP. BUCKET.', 800, RED);
          } else {
            mess.dirt = S.mop >= 0.55 ? 0 : Math.max(0, mess.dirt - 0.4);
            S.mop = Math.max(0, S.mop - mopCost);
          }
        }
        if (!onIt) mess.taken = false;
      }

      if (S.invulnMs <= 0 && S.goMs <= 0) {
        for (const block of S.blocks) {
          const ahead = aheadOf(block.dist);
          const onIt = block.lane === S.lane && ahead < 3 && ahead > -2;
          if (onIt && !block.hit) {
            block.hit = true;
            hitObstacle(`${block.kind}. GIG.`);
            if (done) return;
          }
          if (!onIt) block.hit = false;
        }
        for (const mate of S.mates) {
          const ahead = aheadOf(mate.dist);
          const onIt = mate.lane === S.lane && ahead < 3.2 && ahead > -2.2;
          if (onIt && !mate.hit) {
            mate.hit = true;
            hitObstacle('RECRUIT. GIG.');
            if (done) return;
          }
          if (!onIt) mate.hit = false;
        }
      }

      if (practice) {
        if (dirtyLeft() === 0) {
          S.over = true;
          S.afterMs = 1400;
          speak('GOOD. NOW THE BAY.', 1300);
        }
        return;
      }

      S.prepMs -= dt;
      if (dirtyLeft() === 0 && !S.calledClean) {
        S.calledClean = true;
        speak('BAY IS CLEAN. STAND BY.', 1200);
      }
      if (S.prepMs <= 0) {
        S.inspecting = true;
        S.inspect = { lane: 0, wait: 800 };
        speak('WHITE GLOVE. STAND BY.', 1400);
      }
    }

    function updateInspect(dt) {
      const ins = S.inspect;
      ins.wait -= dt;
      if (ins.wait > 0) return;
      if (ins.lane >= 3) {
        finish(S.gigs < GIGS_FAIL);
        return;
      }
      if (!S.checked[ins.lane]) {
        S.checked[ins.lane] = true;
        if (laneDirty(ins.lane)) {
          S.gigs++;
          speak(`${LANE_NAMES[ins.lane]} LANE DIRTY.`, 1100, RED);
          if (S.gigs >= GIGS_FAIL) { finish(false); return; }
        } else speak(`${LANE_NAMES[ins.lane]} LANE CLEAN.`, 800);
      }
      ins.lane++;
      ins.wait = 900;
    }

    function advice() {
      if (!S || S.over) return '';
      if (S.inspecting) return 'White glove. Stay clear.';
      if (S.goMs > 0) return 'You run on your own. <strong>A</strong> and <strong>D</strong> change lanes.';
      if (S.stunMs > 0) return 'You hit something. Change lanes if you need to.';
      const threat = threatAhead();
      if (threat) return `${threat.kind === 'RECRUIT' ? 'Recruit' : threat.kind === 'RACK' ? 'Rack' : 'Footlocker'} ahead. <strong>A</strong> or <strong>D</strong> to change lanes.`;
      if (mopDirty()) return 'Mop is dirty. It will smear. Run into a <strong>blue bucket</strong>.';
      const mess = S.messes.find(m => m.dirt > 0.02 && m.lane === S.lane && aheadOf(m.dist) > 0 && aheadOf(m.dist) < 24);
      if (mess) return 'Mess ahead in this lane. Stay on it.';
      const left = dirtyLeft();
      if (!left) return 'Bay is clean. Stand by for the white glove.';
      return `${left} mess${left === 1 ? '' : 'es'} left. Clock is running.`;
    }

    function drawTrack() {
      px(g, 0, 0, '#8aa0b4', W, H);
      px(g, 0, 0, WALL, W, HORIZON);
      px(g, 70, 8, '#6a5840', 20, 10);
      px(g, 72, 10, '#8a7048', 16, 8);
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const y = NEAR - (NEAR - HORIZON) * u;
        const half = 10 + 58 * (1 - u);
        px(g, 80 - half, y, FLOOR, half * 2, 2);
      }
      px(g, 8, NEAR, FLOOR, 144, H - NEAR);
      for (let i = 1; i < 8; i++) {
        const u = i / 8;
        const y = Math.round(NEAR - (NEAR - HORIZON) * u);
        const half = 10 + 58 * (1 - u);
        px(g, Math.round(80 - half), y, FLOOR_D, Math.round(half * 2), 1);
      }
      for (const edge of [-1.5, -0.5, 0.5, 1.5]) {
        for (let i = 0; i < 10; i++) {
          const u0 = i / 10;
          const u1 = (i + 1) / 10;
          const a = project(u0 * VIEW, 1 + edge);
          const b = project(u1 * VIEW, 1 + edge);
          const steps = 6;
          for (let s = 0; s <= steps; s++) {
            const x = a.x + (b.x - a.x) * (s / steps);
            const y = a.y + (b.y - a.y) * (s / steps);
            px(g, Math.round(x), Math.round(y), '#e8dcc0', 1, 1);
          }
        }
      }
      for (let i = 0; i < 5; i++) {
        const ahead = ((S.dist * S.dir + i * 16) % 80 + 80) % 80;
        if (ahead > VIEW) continue;
        const left = project(ahead, -0.85);
        const right = project(ahead, 2.85);
        const w = Math.max(6, Math.round(11 * left.scale));
        const h = Math.max(2, Math.round(3 * left.scale));
        const ly = Math.round(left.y);
        const ry = Math.round(right.y);
        px(g, Math.round(left.x) - w, ly - h, '#9a8a70', w, h);
        px(g, Math.round(left.x) - w + 1, ly - h, '#7a5060', w - 2, 1);
        px(g, Math.round(right.x), ry - h, '#9a8a70', w, h);
        px(g, Math.round(right.x) + 1, ry - h, '#7a5060', w - 2, 1);
      }
    }

    function drawTag(text, cx, y, color, maxY = 56) {
      const w = textWidth(text);
      const x = clamp(Math.round(cx - w / 2), 1, W - w - 1);
      const ty = clamp(Math.round(y), 8, maxY);
      px(g, x - 1, ty - 1, EYE, w + 2, 7);
      drawPixelText(g, text, x, ty, color);
    }

    function drawLegendItem(cx, y, kind, label, color) {
      drawSpriteAt(cx, y, 1.15, kind, 1);
      drawTag(label, cx, y + 3, color, 72);
    }

    function drawSpriteAt(x, y, sc, kind, dirt) {
      const s = Math.max(0.72, sc);
      if (kind === 'mess') {
        const w = Math.max(10, Math.round((dirt > 0.5 ? 18 : 12) * s));
        const h = Math.max(3, Math.round(4 * s));
        px(g, x - w / 2 - 1, y, GO, w + 2, 1);
        px(g, x - w / 2, y - h, '#1c1008', w, h);
        px(g, x - w / 2 + 2, y - h + 1, '#4a2c14', Math.max(3, w - 6), Math.max(1, h - 2));
        px(g, x - w / 2 - 2, y - 2, '#2a160c', 3, 2);
        px(g, x + w / 2 - 1, y - 1, '#2a160c', 3, 2);
      } else if (kind === 'bucket') {
        const w = Math.max(7, Math.round(10 * s));
        const h = Math.max(6, Math.round(8 * s));
        px(g, x - w / 2 - 1, y - 1, GO, w + 2, 1);
        px(g, x - 2, y - h - 2, '#d8e8f4', 5, 1);
        px(g, x - 3, y - h - 1, '#d8e8f4', 1, 2);
        px(g, x + 3, y - h - 1, '#d8e8f4', 1, 2);
        px(g, x - w / 2, y - h, '#1e4e78', w, h);
        px(g, x - w / 2, y - h, WATER_L, w, 2);
        px(g, x - w / 2 + 1, y - h + 2, WATER, w - 2, Math.max(2, h - 3));
      } else if (kind === 'LOCKER') {
        const w = Math.max(8, Math.round(12 * s));
        const h = Math.max(8, Math.round(11 * s));
        px(g, x - w / 2 - 1, y - 1, RED, w + 2, 1);
        px(g, x - w / 2, y - h, '#3a2818', w, h);
        px(g, x - w / 2 + 1, y - h + 1, '#6a4a2c', w - 2, 3);
        px(g, x - w / 2 + 1, y - h + 4, '#5a3c22', w - 2, h - 5);
        px(g, x - 1, y - h + 5, '#d0b060', 3, 2);
      } else if (kind === 'RACK') {
        const w = Math.max(10, Math.round(16 * s));
        const h = Math.max(9, Math.round(12 * s));
        px(g, x - w / 2 - 1, y - 1, RED, w + 2, 1);
        px(g, x - w / 2, y - h, '#4a4034', 2, h);
        px(g, x + w / 2 - 2, y - h, '#4a4034', 2, h);
        px(g, x - w / 2, y - 3, '#4a4034', w, 2);
        px(g, x - w / 2 + 2, y - h + 1, '#e8e0d0', w - 4, 3);
        px(g, x - w / 2 + 2, y - h + 4, BLANKET, w - 4, h - 7);
      } else if (kind === 'mate') {
        const h = Math.max(12, Math.round(16 * s));
        px(g, x - 5, y - 1, RED, 10, 1);
        px(g, x - 3, y - 4, '#2a2a22', 2, 4);
        px(g, x + 1, y - 4, '#2a2a22', 2, 4);
        px(g, x - 4, y - Math.round(h * 0.62), '#4e5840', 8, Math.round(h * 0.38));
        px(g, x - 2, y - h + 3, '#c49870', 4, 4);
        px(g, x - 3, y - h + 1, '#3a4030', 6, 2);
      }
    }

    function drawSprite(ahead, lane, kind, dirt) {
      if (ahead < -2 || ahead > VIEW) return;
      const p = project(Math.max(0, ahead), lane);
      drawSpriteAt(Math.round(p.x), Math.round(p.y), p.scale, kind, dirt);
    }

    function tagFor(kind) {
      if (kind === 'mess') return { text: 'MOP', color: GO, lift: 16 };
      if (kind === 'bucket') return { text: 'RINSE', color: GO, lift: 18 };
      return { text: 'AVOID', color: RED, lift: 18 };
    }

    function drawLaneTags(drawList) {
      const placed = [];
      for (let lane = 0; lane < 3; lane++) {
        let best = null;
        for (const item of drawList) {
          if (item.lane !== lane || item.ahead < 4 || item.ahead > 40) continue;
          if (!best || item.ahead < best.ahead) best = item;
        }
        if (!best) continue;
        const p = project(Math.max(0, best.ahead), best.lane);
        const tag = tagFor(best.kind);
        let y = Math.round(p.y) - Math.round(tag.lift * Math.max(0.72, p.scale));
        const x = Math.round(p.x);
        const w = textWidth(tag.text);
        for (const other of placed) {
          if (Math.abs(other.x - x) < (other.w + w) / 2 + 2 && Math.abs(other.y - y) < 8) y = other.y - 8;
        }
        y = clamp(y, 8, 52);
        placed.push({ x, y, w });
        drawTag(tag.text, x, y, tag.color);
      }
    }

    function drawRunner() {
      const x = Math.round(S.x);
      const y = 60;
      const bob = S.goMs > 0 || S.stunMs > 0 ? 0 : Math.floor(t / 90) % 2;
      px(g, x - 3, y - 2 + bob, '#2a2a22', 3, 3);
      px(g, x + 1, y - 1 - bob, '#2a2a22', 3, 3);
      px(g, x - 4, y - 10, '#4e5840', 8, 8);
      px(g, x - 2, y - 14, me.skin, 4, 4);
      px(g, x - 3, y - 16, '#3a4030', 6, 2);
      px(g, x - 1, y - 18, ACCENT, 3, 1);
      px(g, x + 5, y - 12, mopDirty() ? '#6a4a28' : '#d8c8a0', 1, 10);
      px(g, x + 4, y - 2, mopDirty() ? '#3a2414' : WATER, 4, 2);
    }

    function render() {
      if (phase === 'brief' || !S) {
        px(g, 0, 0, WALL, W, H);
        px(g, 4, 8, FLOOR, 152, 66);
        drawPixelText(g, 'COLLECT', 6, 10, '#1a5a28');
        drawLegendItem(28, 30, 'mess', 'MOP', GO);
        drawLegendItem(68, 30, 'bucket', 'RINSE', GO);
        drawPixelText(g, 'AVOID', 104, 10, '#8a2020');
        drawLegendItem(108, 30, 'LOCKER', 'LOCKER', RED);
        drawLegendItem(140, 30, 'RACK', 'RACK', RED);
        drawLegendItem(124, 58, 'mate', 'RECRUIT', RED);
        return;
      }
      drawTrack();
      const drawList = [];
      for (const mess of S.messes) if (mess.dirt > 0.02) drawList.push({ ahead: aheadOf(mess.dist), lane: mess.lane, kind: 'mess', dirt: mess.dirt });
      for (const bucket of S.buckets) drawList.push({ ahead: aheadOf(bucket.dist), lane: bucket.lane, kind: 'bucket' });
      for (const block of S.blocks) drawList.push({ ahead: aheadOf(block.dist), lane: block.lane, kind: block.kind });
      for (const mate of S.mates) drawList.push({ ahead: aheadOf(mate.dist), lane: mate.lane, kind: 'mate' });
      drawList.sort((a, b) => b.ahead - a.ahead);
      for (const item of drawList) drawSprite(item.ahead, item.lane, item.kind, item.dirt);
      drawLaneTags(drawList);
      drawRunner();
      const dirty = dirtyLeft();
      const clock = practice ? 'PRACTICE' : S.inspecting ? `GIGS ${S.gigs} OF ${GIGS_FAIL}` : `IN ${Math.ceil(Math.max(0, S.prepMs) / 1000)}`;
      drawPixelText(g, clock, W - textWidth(clock) - 2, 2, S.gigs ? RED : EYE);
      drawPixelText(g, `DIRT ${dirty}`, 2, 2, dirty ? RED : '#2a6a30');
      drawPixelText(g, 'MOP', 52, 2, EYE);
      px(g, 68, 2, EYE, 28, 4);
      px(g, 69, 3, mopDirty() ? '#8a5a28' : GO, Math.round(26 * S.mop), 2);
      const blink = Math.floor(t / 250) % 2 ? ACCENT : '#fff6c0';
      drawKeyBox(g, 22, 65, 'A', 'LEFT', held.KeyA ? GO : blink);
      drawKeyBox(g, 138, 65, 'D', 'RIGHT', held.KeyD ? GO : blink);
    }

    function updateHud() {
      if (done || phase !== 'play' || !S || S.over) return;
      const head = practice ? 'Practice' : S.inspecting ? 'White-glove pass' : 'Field day';
      const call = say.ms > 0 && say.text ? `${say.text} ` : '';
      setStatus(`${head}<span class="mg-step-hint">${call}${advice()}</span>`);
      if (ui.progress) ui.progress.textContent = practice ? 'Instruction period · nothing counts' : `${dirtyLeft()} messes left`;
      setMeter(ui, practice ? 1 - dirtyLeft() : 1 - S.gigs / GIGS_FAIL);
    }

    function shiftLane(dir) {
      if (!S || phase !== 'play' || S.over || S.inspecting) return;
      S.lane = clamp(S.lane + dir, 0, 2);
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (done) return;
      if (phase === 'brief') {
        if (e.code === 'Space' && !e.repeat) readyUp();
        return;
      }
      if ((e.code === 'KeyA' || e.code === 'KeyD') && !e.repeat) shiftLane(e.code === 'KeyA' ? -1 : 1);
      if (e.code in held) held[e.code] = true;
    };
    const onUp = (e) => {
      if (e.code in held) held[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefPractice();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        update(dt);
        updateHud();
        render();
      }
    });

    function finish(passed) {
      if (done) return;
      done = true;
      S.over = true;
      const clean = [0, 1, 2].filter(lane => !laneDirty(lane)).length;
      const score = passed
        ? clamp(0.55 + 0.12 * clean - 0.12 * S.gigs, 0.5, 1)
        : 0.28;
      setStatus(`${passed ? 'Field day complete' : '<span style="color:#ff6b6b">FAILED: three gigs</span>'}`
        + `<span class="mg-step-hint">${clean} of 3 lanes clean · ${S.gigs} gig${S.gigs === 1 ? '' : 's'}</span>`);
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setMeter(ui, score);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['endurance', 'leadership'], { passed, gigs: S.gigs, clean, score }));
      }, 2600);
    }
  });
}

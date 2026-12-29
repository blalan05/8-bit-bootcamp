/**
 * Land navigation course, top down, north up. A course card gives each leg as an azimuth and a distance.
 * A / D turn the compass heading 5 degrees a tap (hold to keep turning), W walks. You only see a small circle
 * of woods around you. Pace count is 64 paces per 100 m; a ranger bead slides every 100 m; only paces walked
 * on the leg azimuth count (box around ponds and thickets: side steps do not count). Each checkpoint has
 * decoy stakes nearby; walk up to a stake and press Space to record its code. The next leg starts wherever you
 * recorded. 3 of 4 correct codes before the course closes is a pass.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { px, clamp } from '../lib/pixelArt.js';
import { drawBubble, drawPixelText, textWidth } from '../lib/diVoice.js';
import { mountStage } from './processingStations.js';
import { drawKeyBox } from './fireTeamCourse.js';

const W = 160;
const H = 80;
const VW = 112;
const VCX = 56;
const VCY = 40;
const KEYS = ['KeyW', 'KeyA', 'KeyD', 'Space'];
const EYE = '#14141f';
const RED = '#ff6b6b';
const ACCENT = '#ffd94a';
const GO = '#6dff8a';
const GROUND = '#55663a';
const STAKE = '#ff8a2a';

const PACES_PER_100 = 64;
const WALK_MPS = 24;
const TURN_STEP = 5;
const TURN_REPEAT_MS = 110;
const VISION = 30;
const READ_M = 7;
const COURSE_MS = 120000;
const PASS_CODES = 3;

const PONDS = [{ x: 282, y: -142, rx: 26, ry: 16 }];
const THICKETS = [{ x: 214, y: -71, w: 34, h: 30 }];
const CREEK = [[-80, -150], [0, -170], [80, -140], [160, -175], [250, -200], [330, -190], [420, -230]];

const PRACTICE_LEGS = [{ az: 90, m: 100, decoys: 0 }];
const RUN_LEGS = [
  { az: 45, m: 300, decoys: 2 },
  { az: 135, m: 200, decoys: 1 },
  { az: 270, m: 250, decoys: 2 },
  { az: 0, m: 200, decoys: 2 }
];
const PRACTICE_START = { x: -40, y: 160 };
const RUN_START = { x: 0, y: 0 };

const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
const rad = d => (d * Math.PI) / 180;
const pad3 = n => String(Math.round(n) % 360).padStart(3, '0');
const hash = (a, b) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
};

function inPond(x, y) {
  return PONDS.some(p => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 <= 1);
}
function inThicket(x, y) {
  return THICKETS.some(t => x >= t.x - t.w / 2 && x <= t.x + t.w / 2 && y >= t.y - t.h / 2 && y <= t.y + t.h / 2);
}

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runLandNav(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Land Navigation',
      hint: '<strong>A</strong> / <strong>D</strong> turn the compass · <strong>W</strong> walk · <strong>Space</strong> record the stake code'
    });
    const { stage, status } = mountStage(ui);
    status.classList.add('mg-exam-q');
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const intT = clamp((speedFor(character, ['intelligence']) - 0.7) / 0.6, 0, 1);
    const courseMs = COURSE_MS * (1 + 0.2 * intT);

    let phase = 'brief';
    let brief = null;
    let done = false;
    let t = 0;
    let practice = true;
    let N = null;
    const held = { KeyW: false, KeyA: false, KeyD: false };
    let turnMs = 0;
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
      showBrief('Land navigation: one practice leg', [
        'Top down, <strong>north is up</strong>. Your course card gives each leg as an <strong>azimuth</strong> (compass degrees, clockwise from north) and a <strong>distance</strong>.',
        '<strong>A</strong> / <strong>D</strong> turn your compass 5 degrees (hold to keep turning). Match the big number to the azimuth, then <strong>hold W</strong> to walk.',
        `Your pace count: <strong>${PACES_PER_100} paces = 100 m</strong>. A ranger bead slides every 100 m. Only paces walked <strong>on the azimuth</strong> count.`,
        'At the end of the leg, walk up to the orange stake and press <strong>Space</strong> to record its code.',
        'Practice: 090 degrees, 100 m (one bead). No clock.'
      ], () => startCourse(PRACTICE_LEGS, PRACTICE_START));
    }

    function briefRun() {
      showBrief('Land navigation: the course', [
        `Four legs, <strong>${Math.round(courseMs / 1000)} seconds</strong> before the course closes. Each leg starts wherever you recorded the last stake.`,
        'Each checkpoint has <strong>decoy stakes</strong> nearby with other codes. The right one is where your azimuth and pace count put you: stop on your beads, then take the nearest stake.',
        '<strong>Pond or thicket in the way? Box around it:</strong> turn 90 degrees and walk clear (those paces do not count), turn back to the azimuth and walk past (these count), then turn 90 degrees back and walk the same distance to your line. While you box, your azimuth line shows dotted, the panel counts your <strong>side paces</strong>, and a yellow banner gives the next step.',
        `<strong>${PASS_CODES} of 4 correct codes</strong> to pass. You see the course on the map when you finish.`
      ], () => {
        practice = false;
        startCourse(RUN_LEGS, RUN_START);
      });
    }

    function makeCode(used) {
      let c;
      do c = LETTERS[Math.floor(Math.random() * LETTERS.length)] + String(10 + Math.floor(Math.random() * 90));
      while (used.has(c));
      used.add(c);
      return c;
    }

    function startCourse(legs, start) {
      phase = 'walk';
      const used = new Set();
      let px0 = start.x;
      let py0 = start.y;
      const stakes = [];
      const points = legs.map((leg, i) => {
        const x = px0 + Math.sin(rad(leg.az)) * leg.m;
        const y = py0 - Math.cos(rad(leg.az)) * leg.m;
        px0 = x;
        py0 = y;
        const real = { x, y, code: makeCode(used), leg: i, real: true };
        stakes.push(real);
        for (let k = 0; k < leg.decoys; k++) {
          for (let tries = 0; tries < 30; tries++) {
            const a = Math.random() * Math.PI * 2;
            const d = 34 + Math.random() * 22;
            const dx = x + Math.cos(a) * d;
            const dy = y + Math.sin(a) * d;
            if (inPond(dx, dy) || inThicket(dx, dy)) continue;
            if (stakes.some(s => Math.hypot(s.x - dx, s.y - dy) < 26)) continue;
            stakes.push({ x: dx, y: dy, code: makeCode(used), leg: i, real: false });
            break;
          }
        }
        return real;
      });
      N = {
        legs, points, stakes, start: { ...start }, x: start.x, y: start.y, heading: 0,
        leg: 0, paces: 0, legStart: { ...start }, box: false, boxLeft: false, recorded: [], path: [[start.x, start.y]], left: practice ? 0 : courseMs, ms: 0,
        blockedMs: 0, over: false, endMs: 0
      };
      held.KeyW = held.KeyA = held.KeyD = false;
      speak(practice ? 'SHOOT YOUR AZIMUTH.' : 'COURSE IS OPEN. MOVE.', 1800);
    }

    const legNow = () => N.legs[N.leg];
    const angleDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
    const nearestStake = () => {
      let best = null;
      for (const s of N.stakes) {
        const d = Math.hypot(s.x - N.x, s.y - N.y);
        if (d <= READ_M && (!best || d < best.d)) best = { s, d };
      }
      return best?.s ?? null;
    };
    const blocked = (x, y) => inPond(x, y) || inThicket(x, y);

    /** Signed paces off the leg line, positive = right of the azimuth */
    function sidePaces() {
      const leg = legNow();
      if (!leg) return 0;
      const dx = N.x - N.legStart.x;
      const dy = N.y - N.legStart.y;
      return (dx * Math.cos(rad(leg.az)) + dy * Math.sin(rad(leg.az))) * PACES_PER_100 / 100;
    }

    /** Meters walked along the leg line from the leg start */
    function alongLine() {
      const leg = legNow();
      return (N.x - N.legStart.x) * Math.sin(rad(leg.az)) - (N.y - N.legStart.y) * Math.cos(rad(leg.az));
    }

    /** Where the obstacle on the leg line ends (meters along the line), a few meters of margin past it */
    function obstacleEnd() {
      const leg = legNow();
      const ux = Math.sin(rad(leg.az));
      const uy = -Math.cos(rad(leg.az));
      let d = alongLine();
      let seen = false;
      for (let k = 0; k < 160; k++, d += 1) {
        const hit = blocked(N.legStart.x + ux * d, N.legStart.y + uy * d);
        if (hit) seen = true;
        else if (seen) return d + 4;
      }
      return alongLine() + 40;
    }

    function pathClear(heading, meters) {
      for (let d = 2; d <= meters; d += 2) {
        if (blocked(N.x + Math.sin(rad(heading)) * d, N.y - Math.cos(rad(heading)) * d)) return false;
      }
      return true;
    }

    /** Next box step as a short instruction, or null when not boxing */
    function boxStep() {
      const leg = legNow();
      if (!N.box || !leg) return null;
      const side = sidePaces();
      const n = Math.round(Math.abs(side));
      const left = (leg.az + 270) % 360;
      const right = (leg.az + 90) % 360;
      if (!N.boxLeft) return { text: `TURN ${pad3(left)} OR ${pad3(right)}`, hint: `Box: turn 90 degrees, left to <strong>${pad3(left)}</strong> or right to <strong>${pad3(right)}</strong>, and walk clear of it. Side paces do not count.` };
      const away = side > 0 ? right : left;
      const back = side > 0 ? left : right;
      const ahead = N.boxPast - alongLine();
      if (N.heading === away) {
        return pathClear(leg.az, Math.max(4, ahead))
          ? { text: `TURN ${pad3(leg.az)}`, hint: `Clear of it at <strong>${n}</strong> side paces. Turn back to your azimuth <strong>${pad3(leg.az)}</strong>.` }
          : { text: `WALK CLEAR  SIDE ${n}`, hint: `Walk clear of it. Side paces so far: <strong>${n}</strong> (they do not count).` };
      }
      if (N.heading === leg.az) {
        return ahead <= 0
          ? { text: `TURN ${pad3(back)}`, hint: `Past it. Turn to <strong>${pad3(back)}</strong> and walk your <strong>${n}</strong> side paces back to the line.` }
          : { text: 'WALK PAST IT', hint: `On azimuth, paces counting. Walk past it, then come back <strong>${n}</strong> side paces.` };
      }
      if (N.heading === back) return { text: `BACK ${n} TO LINE`, hint: `Walk <strong>${n}</strong> more side paces back to your line.` };
      return { text: `TURN ${pad3(leg.az)}`, hint: `Turn to your azimuth <strong>${pad3(leg.az)}</strong>.` };
    }

    function record() {
      if (phase !== 'walk' || N.over) return;
      const s = nearestStake();
      if (!s) { speak('NO STAKE HERE.', 1200, RED); return; }
      if (N.recorded.some(r => r.stake === s)) { speak('ALREADY ON YOUR CARD.', 1200, RED); return; }
      const leg = N.leg;
      N.recorded.push({ leg, stake: s, ok: s === N.points[leg] });
      if (practice) {
        speak(s.real ? `${s.code}. THAT IS YOUR POINT.` : `${s.code} IS WRONG.`, 2200, s.real ? EYE : RED);
      } else speak(`${s.code} ON THE CARD.`, 1500);
      N.leg++;
      N.paces = 0;
      N.legStart = { x: N.x, y: N.y };
      N.box = false;
      N.boxLeft = false;
      if (N.leg >= N.legs.length) endCourse(false);
    }

    function endCourse(timedOut) {
      N.over = true;
      N.timedOut = timedOut;
      N.endMs = practice ? 2400 : 6500;
      held.KeyW = held.KeyA = held.KeyD = false;
      if (timedOut) speak('TIME! COURSE CLOSED.', 2000, RED);
      if (!practice) phase = 'debrief';
    }

    // ------------------------------------------------------------------ update

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if ((phase !== 'walk' && phase !== 'debrief') || !N) return;
      if (N.over) {
        N.endMs -= dt;
        if (N.endMs <= 0 && !N.ended) {
          N.ended = true;
          if (practice) {
            if (N.recorded[0]?.ok) briefRun();
            else {
              speak('AGAIN.', 1200, RED);
              startCourse(PRACTICE_LEGS, PRACTICE_START);
            }
          } else finish();
        }
        return;
      }
      N.ms += dt;
      if (!practice) {
        N.left -= dt;
        if (N.left <= 0) { N.left = 0; endCourse(true); return; }
      }
      const turnDir = (held.KeyD ? 1 : 0) - (held.KeyA ? 1 : 0);
      if (turnDir) {
        turnMs += dt;
        while (turnMs >= TURN_REPEAT_MS) {
          turnMs -= TURN_REPEAT_MS;
          N.heading = (N.heading + turnDir * TURN_STEP + 360) % 360;
        }
      }
      if (held.KeyW && !turnDir) {
        const step = WALK_MPS * dt / 1000;
        const nx = N.x + Math.sin(rad(N.heading)) * step;
        const ny = N.y - Math.cos(rad(N.heading)) * step;
        if (blocked(nx, ny)) {
          N.blockedMs += dt;
          if (N.blockedMs > 150 && !N.box) {
            N.box = true;
            N.boxLeft = Math.abs(sidePaces()) >= 3;
            N.boxPast = obstacleEnd();
            speak(inPond(nx, ny) ? 'POND. BOX AROUND IT.' : 'THICKET. BOX AROUND IT.', 1600);
          }
        } else {
          N.blockedMs = 0;
          N.x = nx;
          N.y = ny;
          const leg = legNow();
          if (leg && angleDiff(N.heading, leg.az) === 0) N.paces += step * PACES_PER_100 / 100;
          const last = N.path[N.path.length - 1];
          if (Math.hypot(last[0] - N.x, last[1] - N.y) > 4) N.path.push([N.x, N.y]);
          if (N.box) {
            const off = Math.abs(sidePaces());
            if (off >= 3) N.boxLeft = true;
            else if (N.boxLeft && off < 1) {
              N.box = false;
              N.boxLeft = false;
              speak('BACK ON YOUR LINE.', 1400);
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------ drawing

    function line(x0, y0, x1, y1, color, w = 1, dash = 0) {
      const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) {
        if (dash && Math.floor(i / dash) % 2) continue;
        px(g, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, color, w, w);
      }
    }

    function drawField() {
      const ox = Math.round(N.x) - VCX;
      const oy = Math.round(N.y) - VCY;
      px(g, 0, 0, GROUND, VW, H);
      // Ground speckle and trees on a 6 m grid
      const c0x = Math.floor(ox / 6) - 1;
      const c0y = Math.floor(oy / 6) - 1;
      for (let cy = c0y; cy < c0y + H / 6 + 3; cy++) {
        for (let cx = c0x; cx < c0x + VW / 6 + 3; cx++) {
          const h = hash(cx, cy);
          const wx = cx * 6 + (h % 5);
          const wy = cy * 6 + ((h >>> 4) % 5);
          const sx = wx - ox;
          const sy = wy - oy;
          if ((h >>> 9) % 3 === 0) px(g, sx + 3, sy + 1, '#4c5c34', 1, 1);
          if ((h >>> 12) % 100 < 42 && !inPond(wx, wy) && !inThicket(wx, wy)) {
            px(g, sx - 1, sy - 1, '#2c4424', 3, 3);
            px(g, sx - 1, sy - 1, '#3e5c30', 2, 1);
            px(g, sx + 1, sy + 1, '#22361c', 1, 1);
          }
        }
      }
      for (let i = 0; i < CREEK.length - 1; i++) {
        line(CREEK[i][0] - ox, CREEK[i][1] - oy, CREEK[i + 1][0] - ox, CREEK[i + 1][1] - oy, '#4a7aa0', 2);
      }
      for (const p of PONDS) {
        for (let y = -p.ry; y <= p.ry; y++) {
          const half = Math.round(p.rx * Math.sqrt(Math.max(0, 1 - (y / p.ry) ** 2)));
          px(g, p.x - half - ox, p.y + y - oy, '#3a6a90', half * 2, 1);
        }
        px(g, p.x - 8 - ox, p.y - 6 - oy, '#5a8ab0', 6, 1);
      }
      for (const th of THICKETS) {
        px(g, th.x - th.w / 2 - ox, th.y - th.h / 2 - oy, '#22361a', th.w, th.h);
        for (let i = 0; i < 60; i++) {
          const h = hash(i, 7);
          px(g, th.x - th.w / 2 + (h % th.w) - ox, th.y - th.h / 2 + ((h >>> 8) % th.h) - oy, i % 2 ? '#3a5a26' : '#4a3a24', 1, 1);
        }
      }
      for (const s of N.stakes) {
        const sx = s.x - ox;
        const sy = s.y - oy;
        if (sx < -4 || sx > VW + 4 || sy < -4 || sy > H + 4) continue;
        const onCard = N.recorded.some(r => r.stake === s);
        px(g, sx - 1, sy - 1, onCard ? '#8a8a9a' : STAKE, 3, 3);
        px(g, sx, sy - 1, '#f8f8f0', 1, 1);
      }
      if (practice) {
        // Practice: the start point marker
        px(g, N.start.x - 2 - ox, N.start.y - 2 - oy, '#f8f8f0', 5, 1);
      }
      const leg = legNow();
      if (N.box && leg) {
        // Your azimuth line while boxing, so you can see where to come back to
        const ux = Math.sin(rad(leg.az));
        const uy = -Math.cos(rad(leg.az));
        const along = (N.x - N.legStart.x) * ux + (N.y - N.legStart.y) * uy;
        for (let d = along - 90; d <= along + 90; d += 3) {
          px(g, Math.round(N.legStart.x + ux * d - ox), Math.round(N.legStart.y + uy * d - oy), '#e8e0a0', 1, 1);
        }
      }
      // Darkness beyond what you can see in the woods
      g.fillStyle = 'rgba(10, 14, 10, 0.86)';
      g.beginPath();
      g.rect(0, 0, VW, H);
      g.arc(VCX + 0.5, VCY + 0.5, VISION, 0, Math.PI * 2);
      g.fill('evenodd');

      // You: helmet and pack, compass sight line
      const hx = Math.sin(rad(N.heading));
      const hy = -Math.cos(rad(N.heading));
      for (let d = 4; d <= 13; d += 2) px(g, VCX + Math.round(hx * d), VCY + Math.round(hy * d), ACCENT, 1, 1);
      px(g, VCX - 2, VCY - 2, '#0c100a', 5, 5);
      px(g, VCX - Math.round(hx * 2) - 1, VCY - Math.round(hy * 2) - 1, '#6a5a3a', 3, 3);
      px(g, VCX - 1, VCY - 1, '#a8b478', 3, 3);
      px(g, VCX, VCY - 1, '#d0d8a0', 1, 1);
      const walking = held.KeyW && Math.floor(t / 150) % 2;
      if (walking) px(g, VCX + Math.round(hx * 2), VCY + Math.round(hy * 2), '#3a3020', 1, 1);

      const s = nearestStake();
      if (s && !N.over) {
        const sx = s.x - ox;
        const sy = s.y - oy;
        const tw = textWidth(s.code) + 4;
        px(g, sx - tw / 2, sy - 11, '#f8f8f0', tw, 8);
        drawPixelText(g, s.code, sx - tw / 2 + 2, sy - 10, EYE);
        drawKeyBox(g, VCX, 63, 'SPACE', 'RECORD', GO);
      } else {
        const step = boxStep();
        if (step && !N.over) {
          const bw = textWidth(step.text) + 6;
          const bx = Math.round(VCX - bw / 2);
          px(g, bx, 68, EYE, bw, 11);
          px(g, bx + 1, 69, ACCENT, bw - 2, 9);
          drawPixelText(g, step.text, bx + 3, 71, EYE);
        }
      }
    }

    function drawPanel() {
      const x0 = VW;
      px(g, x0, 0, '#1c2018', W - VW, H);
      px(g, x0, 0, '#2c3424', 1, H);
      // Compass dial
      const cx = x0 + 24;
      const cy = 14;
      for (let a = 0; a < 360; a += 10) {
        const big = a % 90 === 0;
        const r = big ? 11 : 12;
        px(g, cx + Math.round(Math.sin(rad(a)) * r), cy - Math.round(Math.cos(rad(a)) * r), big ? '#f8f8f0' : '#6a7260', 1, 1);
      }
      drawPixelText(g, 'N', cx - 1, cy - 10, '#ff6b6b');
      const leg = N && !N.over ? legNow() : null;
      if (leg) {
        const tx = cx + Math.round(Math.sin(rad(leg.az)) * 12);
        const ty = cy - Math.round(Math.cos(rad(leg.az)) * 12);
        px(g, tx - 1, ty - 1, GO, 3, 3);
      }
      line(cx, cy, cx + Math.sin(rad(N.heading)) * 9, cy - Math.cos(rad(N.heading)) * 9, ACCENT, 1);
      px(g, cx, cy, '#f8f8f0', 1, 1);
      const onAz = leg && angleDiff(N.heading, leg.az) === 0;
      const hd = pad3(N.heading);
      drawPixelText(g, hd, cx - Math.round(textWidth(hd) / 2), 28, leg ? (onAz ? GO : ACCENT) : '#f8f8f0');
      if (leg) {
        const card = `AZ ${pad3(leg.az)}`;
        drawPixelText(g, card, x0 + 3, 37, '#c8c8c0');
        drawPixelText(g, `${leg.m}M`, x0 + 3, 44, '#c8c8c0');
        drawPixelText(g, `LEG ${N.leg + 1}`, x0 + 26, 44, '#8a8a80');
        // Ranger beads: one per 100 m walked on the azimuth
        const beads = Math.floor(N.paces / PACES_PER_100);
        const slots = Math.ceil(leg.m / 100) + 1;
        for (let i = 0; i < slots; i++) px(g, x0 + 4 + i * 7, 52, i < beads ? ACCENT : '#3a3e34', 5, 4);
        const rest = Math.floor(N.paces % PACES_PER_100);
        drawPixelText(g, `PACE ${rest}`, x0 + 3, 59, onAz ? '#f8f8f0' : '#6a7260');
        const side = sidePaces();
        if (N.box || Math.abs(side) >= 3) {
          const n = Math.round(Math.abs(side));
          drawPixelText(g, n ? `SIDE ${n}${side > 0 ? 'R' : 'L'}` : 'ON LINE', x0 + 3, 65, ACCENT);
        }
      }
      if (!practice && N) {
        const k = clamp(N.left / courseMs, 0, 1);
        px(g, x0 + 3, 70, EYE, 42, 4);
        px(g, x0 + 4, 71, k < 0.2 ? RED : ACCENT, Math.round(40 * k), 2);
      }
    }

    function drawDebrief() {
      px(g, 0, 0, '#d8ccaa', W, H);
      for (let x = 0; x < W; x += 10) px(g, x, 0, '#c8bc98', 1, H);
      for (let y = 0; y < H; y += 10) px(g, 0, y, '#c8bc98', W, 1);
      const pts = [N.start, ...N.points, ...N.stakes, ...N.path.map(([x, y]) => ({ x, y }))];
      const minX = Math.min(...pts.map(p => p.x)) - 20;
      const maxX = Math.max(...pts.map(p => p.x)) + 20;
      const minY = Math.min(...pts.map(p => p.y)) - 20;
      const maxY = Math.max(...pts.map(p => p.y)) + 20;
      const s = Math.min(W / (maxX - minX), (H - 10) / (maxY - minY));
      const mx = x => (x - minX) * s + (W - (maxX - minX) * s) / 2;
      const my = y => (y - minY) * s + 10;
      for (let i = 0; i < CREEK.length - 1; i++) {
        line(mx(CREEK[i][0]), my(CREEK[i][1]), mx(CREEK[i + 1][0]), my(CREEK[i + 1][1]), '#7aa0c0', 1);
      }
      for (const p of PONDS) px(g, mx(p.x - p.rx), my(p.y - p.ry), '#7aa0c0', p.rx * 2 * s, p.ry * 2 * s);
      for (const th of THICKETS) px(g, mx(th.x - th.w / 2), my(th.y - th.h / 2), '#6a8a5a', th.w * s, th.h * s);
      let prev = N.start;
      for (const p of N.points) {
        line(mx(prev.x), my(prev.y), mx(p.x), my(p.y), '#3a7a3a', 1, 2);
        prev = p;
      }
      for (let i = 1; i < N.path.length; i++) {
        line(mx(N.path[i - 1][0]), my(N.path[i - 1][1]), mx(N.path[i][0]), my(N.path[i][1]), '#b06a10', 1);
      }
      for (const st of N.stakes) px(g, mx(st.x) - 1, my(st.y) - 1, st.real ? '#2a6a2a' : '#8a7a6a', 3, 3);
      N.points.forEach((p, i) => drawPixelText(g, String(i + 1), mx(p.x) + 3, my(p.y) - 2, '#2a5a2a'));
      for (const r of N.recorded) {
        const x = mx(r.stake.x);
        const y = my(r.stake.y);
        const c = r.ok ? '#108a10' : '#c01010';
        line(x - 2, y - 2, x + 2, y + 2, c, 1);
        line(x - 2, y + 2, x + 2, y - 2, c, 1);
      }
      px(g, mx(N.start.x) - 2, my(N.start.y) - 2, EYE, 5, 5);
      const good = N.recorded.filter(r => r.ok).length;
      const head = `${good} OF ${N.legs.length} CORRECT`;
      px(g, 0, 0, '#f8f8f0', W, 9);
      drawPixelText(g, head, Math.round((W - textWidth(head)) / 2), 2, good >= PASS_CODES ? '#108a10' : '#c01010');
    }

    function render() {
      if (phase === 'brief' || !N) {
        px(g, 0, 0, '#1c2018', W, H);
        return;
      }
      if (phase === 'debrief') {
        drawDebrief();
        return;
      }
      drawField();
      drawPanel();
      if (say.ms > 0 && say.text) {
        const bw = textWidth(say.text) + 6;
        const bx = clamp(VCX - Math.round(bw / 2), 1, VW - bw - 1);
        drawBubble(g, say.text, { x: bx, y: 2, color: say.color === RED ? '#b01010' : EYE, tailX: VCX });
      }
    }

    // ------------------------------------------------------------------ HUD

    function updateHud() {
      if (done || !N || phase === 'brief') return;
      if (phase === 'debrief') {
        const good = N.recorded.filter(r => r.ok).length;
        setStatus(`${N.timedOut ? 'Course closed. ' : ''}${good} of ${N.legs.length} checkpoints correct`
          + '<span class="mg-step-hint">Map: green dashes are the true course, your path in orange, X marks where you recorded (green right, red wrong).</span>');
        if (ui.progress) ui.progress.textContent = `Card: ${N.recorded.map(r => r.stake.code).join(' ') || 'empty'}`;
        return;
      }
      const leg = legNow();
      const head = practice ? 'Practice leg' : `Leg ${Math.min(N.leg + 1, N.legs.length)} of ${N.legs.length}`;
      let hint = '';
      if (leg) {
        const onAz = angleDiff(N.heading, leg.az) === 0;
        const beadsNeed = leg.m / 100;
        hint = `Azimuth <strong>${pad3(leg.az)}</strong>, <strong>${leg.m} m</strong> (${beadsNeed} bead${beadsNeed === 1 ? '' : 's'}). `
          + (onAz ? 'On azimuth: <strong>hold W</strong>, paces counting.' : `Heading ${pad3(N.heading)}: <strong>A</strong> / <strong>D</strong> to turn. Paces only count on the azimuth.`);
        const step = boxStep();
        if (step) hint = `<strong>Boxing around.</strong> ${step.hint} The dotted line is your azimuth line.`;
        if (nearestStake()) hint = `Stake in reach: <strong>Space</strong> records its code. ${hint}`;
      }
      setStatus(`${head}<span class="mg-step-hint">${hint}</span>`);
      if (ui.progress) {
        const card = N.legs.map((_, i) => N.recorded[i]?.stake.code ?? '---').join(' ');
        ui.progress.textContent = practice
          ? 'Instruction period · no clock'
          : `Card: ${card} · ${Math.ceil(N.left / 1000)} s left`;
      }
      setMeter(ui, practice ? 1 : clamp(N.left / courseMs, 0, 1));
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
      if (phase !== 'walk' || !N || N.over || e.repeat) return;
      if (e.code === 'Space') { record(); return; }
      if ((e.code === 'KeyA' || e.code === 'KeyD') && !held[e.code]) {
        N.heading = (N.heading + (e.code === 'KeyD' ? TURN_STEP : -TURN_STEP) + 360) % 360;
        turnMs = -250;
      }
      held[e.code] = true;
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
        if (!done) update(dt);
        updateHud();
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const good = N.recorded.filter(r => r.ok).length;
      const passed = good >= PASS_CODES;
      const timeK = clamp(N.left / courseMs, 0, 1);
      const score = good === N.legs.length ? 0.9 + 0.1 * timeK : passed ? 0.6 + 0.1 * timeK : good * 0.12;
      if (ui.progress) ui.progress.textContent = passed ? 'PASSED' : 'FAILED';
      setMeter(ui, score);
      setStatus(`${passed ? `Passed: ${good} of ${N.legs.length}` : `<span style="color:#ff6b6b">FAILED: ${good} of ${N.legs.length}</span>`}`
        + `<span class="mg-step-hint">${N.timedOut ? 'The course closed before you finished. ' : ''}${Math.ceil(N.left / 1000)} s left on the clock.</span>`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['intelligence'], { correct: good, total: N.legs.length, passed, timedOut: !!N.timedOut, score }));
      }, 2600);
    }
  });
}

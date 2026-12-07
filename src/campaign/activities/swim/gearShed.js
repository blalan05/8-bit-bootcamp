/**
 * Gear Shed (water survival): go under at the deep end in helmet, pack, flak and rifle and shed
 * the gear on one breath, then kick to the surface with the rifle in hand.
 *  Helmet: I reaches for the chinstrap, hold Space works the buckle, I pushes it off.
 *  Pack: J / L pop the left / right strap releases. The straps sit over the flak: pack first.
 *  Flak: K reaches for the front Velcro, hold Space rips it open, K shrugs it off.
 *  Surface: hold Space to grip the rifle (and keep holding), W kicks up at a steady pace.
 * Moving before your hands get there, wrong moves and frantic kicks thrash and burn air. Gear
 * still on sinks you deeper (more kicks to get up). Out of air = you bolt for the surface.
 * Dexterity sets how fast your hands work, endurance how long your breath lasts.
 */
import { buildActivityResult } from '../../activityRegistry.js';
import { mountGame, setMeter, flashResult, createLoop, speedFor } from '../lib/minigameKit.js';
import { declarePadKeys } from '../lib/touchPad.js';
import { clamp } from '../lib/pixelArt.js';
import { drawBubble, textWidth } from '../lib/diVoice.js';
import { mountStage } from '../games/processingStations.js';
import { createGearShedRig } from '../scenes/poolScenes.js';

const W = 160;
const H = 80;
const KEYS = ['Space', 'KeyI', 'KeyJ', 'KeyL', 'KeyK', 'KeyW'];
const EYE = '#14141f';
const RED = '#c82020';
const FUMBLE_AIR = 0.06;
const KICK_PX = 6;
/** Kicks closer together than this are frantic: no lift, costs air */
const KICK_GAP = 300;
/** Sink speed (px/s) for each piece still worn */
const SINK = { base: 0.3, helmet: 0.4, pack: 1.0, flak: 0.7 };

/**
 * @param {HTMLElement} container
 * @param {object} character
 */
export function runGearShed(container, character) {
  return new Promise(resolve => {
    const ui = mountGame(container, {
      title: 'Gear Shed',
      hint: 'Helmet: <strong>I</strong>, hold <strong>Space</strong>, <strong>I</strong> · Pack: <strong>J</strong> + <strong>L</strong> · Flak: <strong>K</strong>, hold <strong>Space</strong>, <strong>K</strong> · Surface: hold <strong>Space</strong> (rifle) + <strong>W</strong> kicks. Calm is fast.'
    });
    const { stage, status } = mountStage(ui);
    const undeclare = declarePadKeys(KEYS);
    const g = stage.ctx;
    ui.main.insertAdjacentHTML('beforeend', '<div class="mg-reply-row"></div>');
    const replyRow = ui.main.querySelector('.mg-reply-row');

    const statT = keys => clamp((speedFor(character, keys) - 0.7) / 0.6, 0, 1);
    const dexT = statT(['dexterity']);
    const endT = statT(['endurance']);
    const reachMs = Math.round(430 - 120 * dexT);
    const buckleMs = 800 - 250 * dexT;
    const velcroMs = 1000 - 300 * dexT;
    const airMs = 15000 + 6000 * endT;

    const held = { Space: false };
    let rig = createGearShedRig(character);
    let t = 0;
    let phase = 'brief';
    let brief = null;
    let done = false;
    let fade = 0;
    const newRun = () => ({ air: 1, buckle: 0, velcro: 0, fumbles: 0, lastKick: -9999, t: 0, bolted: false, lost: false, endAt: 0 });
    let run = newRun();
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
      showBrief('Gear shed: deep end, 4 m', [
        'You go under in full gear: helmet, pack, flak and rifle. The weight sinks you. Shed it piece by piece, then surface with your rifle.',
        '<strong>Helmet:</strong> <strong>I</strong> reaches for the chinstrap, hold <strong>Space</strong> to work the buckle, <strong>I</strong> again pushes it off.',
        '<strong>Pack:</strong> <strong>J</strong> and <strong>L</strong> pop the left and right strap releases. The straps sit over your flak, so the pack comes off before the flak.',
        '<strong>Flak:</strong> <strong>K</strong> reaches for the front Velcro, hold <strong>Space</strong> to rip it open, <strong>K</strong> again shrugs it off.',
        '<strong>Surface:</strong> hold <strong>Space</strong> to grip your rifle and keep holding it. Kick up with <strong>W</strong>, steady, not mashing.',
        'Calm is fast. Let your hands get there before the next move: rushing and wrong moves thrash and burn air. First a walkthrough: watch the AIR pips at the top left drain, but here you cannot run out.'
      ], () => {
        phase = 'practice';
        speak('WALK IT THROUGH. NICE AND SLOW.', 1800);
      });
    }

    function briefRun() {
      showBrief('Gear shed: for the record', [
        'Same drill, for real. Your air starts full again.',
        'This time, if your air runs out you bolt for the surface with whatever gear is still on you.',
        'Helmet, pack, flak, rifle in hand, kick up. Deliberate moves.'
      ], () => {
        phase = 'run';
        speak('GO! SHED IT!', 1200);
      });
    }

    const gearLeft = () => rig.worn.helmet || rig.worn.pack || rig.worn.flak;
    const piecesOff = () => ['helmet', 'pack', 'flak'].filter(k => !rig.worn[k]).length;

    function fumble(text) {
      rig.struggle();
      run.fumbles++;
      run.air = Math.max(0, run.air - FUMBLE_AIR);
      flashResult(ui, 'miss', text);
    }

    function press(code) {
      if (rig.s.broke || run.bolted) return;
      if (code === 'KeyW') {
        if (gearLeft()) return fumble('SHED YOUR GEAR FIRST');
        if (rig.s.rifle === 'slung') return fumble('GRAB YOUR RIFLE: HOLD SPACE');
        if (t - run.lastKick < KICK_GAP) {
          run.lastKick = t;
          return fumble('STEADY KICKS');
        }
        run.lastKick = t;
        rig.kickUp(KICK_PX);
        return;
      }
      if (rig.busy()) return fumble('EASY. LET YOUR HANDS GET THERE');
      const w = rig.worn;
      const at = rig.s.at;
      if (code === 'KeyI') {
        if (!w.helmet) return fumble('HELMET IS ALREADY GONE');
        if (at !== 'chin') return rig.reach('chin', reachMs);
        if (w.buckled) return fumble('WORK THE BUCKLE: HOLD SPACE');
        rig.push('helmet', reachMs);
      } else if (code === 'KeyJ' || code === 'KeyL') {
        const strap = code === 'KeyJ' ? 'strapL' : 'strapR';
        if (!w.pack || !w[strap]) return fumble('THAT STRAP IS ALREADY OPEN');
        rig.releaseStrap(strap, reachMs, () => {
          if (!w.pack) flashResult(ui, 'hit', 'PACK OFF');
        });
      } else if (code === 'KeyK') {
        if (!w.flak) return fumble('FLAK IS ALREADY GONE');
        if (w.pack) return fumble('PACK STRAPS ARE IN THE WAY');
        if (at !== 'velcro') return rig.reach('velcro', reachMs);
        if (w.flakShut) return fumble('RIP THE VELCRO: HOLD SPACE');
        rig.push('flak', reachMs);
      }
    }

    /** What to do next, for the walkthrough: sparkle target + instruction */
    function nextStep() {
      const w = rig.worn;
      const at = rig.s.at;
      if (w.helmet) {
        if (at !== 'chin') return { hl: 'helmet', text: 'Helmet: press <strong>I</strong> to reach for the chinstrap.' };
        if (w.buckled) return { hl: 'helmet', text: 'Hold <strong>Space</strong> to work the buckle open.' };
        return { hl: 'helmet', text: 'Press <strong>I</strong> to push the helmet off.' };
      }
      if (w.pack) {
        return w.strapL
          ? { hl: 'strapL', text: 'Pack: press <strong>J</strong> to pop the left strap.' }
          : { hl: 'strapR', text: 'Pack: press <strong>L</strong> to pop the right strap.' };
      }
      if (w.flak) {
        if (at !== 'velcro') return { hl: 'flak', text: 'Flak: press <strong>K</strong> to reach for the Velcro.' };
        if (w.flakShut) return { hl: 'flak', text: 'Hold <strong>Space</strong> to rip the Velcro open.' };
        return { hl: 'flak', text: 'Press <strong>K</strong> to shrug the flak off.' };
      }
      if (rig.s.rifle === 'slung') return { hl: 'rifle', text: 'Rifle: hold <strong>Space</strong> to grip it, and keep holding.' };
      return { hl: 'surface', text: 'Keep holding <strong>Space</strong> and kick up with <strong>W</strong>. Steady kicks, not mashing.' };
    }

    function updatePlay(dt) {
      const w = rig.worn;
      const sink = SINK.base + ['helmet', 'pack', 'flak'].reduce((sum, k) => sum + (w[k] ? SINK[k] : 0), 0);
      rig.update(dt, sink);
      if (rig.s.broke) {
        if (!run.endAt) {
          run.endAt = t;
          if (run.bolted) speak('YOU BOLTED. GEAR STILL ON.', 1800, RED);
          else if (run.lost) speak('WHERE IS YOUR RIFLE?', 1800, RED);
          else {
            flashResult(ui, 'hit', 'SURFACED WITH RIFLE');
            speak(phase === 'practice' ? 'GOOD. NOW FOR REAL.' : 'GOOD TO GO. OUT OF THE POOL.', 1800);
          }
        }
        if (t - run.endAt >= 1800) {
          if (phase === 'practice') {
            phase = 'toRun';
            fade = 0;
          } else finish();
        }
        return;
      }
      if (run.bolted) return;
      run.t += dt;
      run.air = Math.max(0, run.air - dt / airMs);
      rig.s.air = run.air;
      if (phase === 'practice' && run.air <= 0 && !run.toldAir) {
        run.toldAir = true;
        speak('THAT IS YOUR AIR GONE. KEEP GOING.', 2000, RED);
      }

      let working = false;
      if (held.Space && !rig.busy()) {
        if (rig.s.at === 'chin' && w.helmet && w.buckled) {
          working = true;
          run.buckle += dt / buckleMs;
          if (run.buckle >= 1) {
            w.buckled = false;
            flashResult(ui, 'hit', 'CHINSTRAP OPEN');
          }
        } else if (rig.s.at === 'velcro' && w.flak && w.flakShut) {
          working = true;
          run.velcro += dt / velcroMs;
          if (run.velcro >= 1) {
            w.flakShut = false;
            flashResult(ui, 'hit', 'VELCRO OPEN');
          }
        } else if (!gearLeft() && rig.s.rifle === 'slung') {
          rig.gripRifle(reachMs);
        }
      }
      rig.s.working = working;
      if (rig.s.rifle === 'held' && !held.Space) {
        rig.drop('rifle');
        run.lost = true;
        flashResult(ui, 'miss', 'LOST YOUR RIFLE');
      }
      rig.s.hl = phase === 'practice' ? nextStep().hl : null;

      if (run.air <= 0 && phase === 'run') {
        run.bolted = true;
        rig.bolt();
        flashResult(ui, 'miss', 'OUT OF AIR');
      }
    }

    function updateHud() {
      if (done || phase === 'brief' || phase === 'toRun') return;
      const w = rig.worn;
      const items = [['Helmet', !w.helmet], ['Pack', !w.pack], ['Flak', !w.flak], ['Rifle in hand', rig.s.rifle === 'held'], ['Surface', rig.s.broke]];
      const list = items.map(([label, ok]) => (ok ? `<s>${label}</s>` : label)).join(' · ');
      if (phase === 'practice') {
        const hint = rig.s.broke ? 'Done.' : rig.busy() ? 'Wait for your hands...' : nextStep().text;
        setStatus(`Walkthrough: ${list}<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = 'Instruction period · you cannot run out here';
        setMeter(ui, run.air);
      } else {
        const hint = run.bolted ? 'Out of air.'
          : run.air < 0.3 ? 'Air low! Calm, deliberate moves.'
          : 'Wait for your hands before the next move. Pack before flak.';
        setStatus(`Gear shed: ${list}<span class="mg-step-hint">${hint}</span>`);
        if (ui.progress) ui.progress.textContent = `${(run.t / 1000).toFixed(1)} s · ${run.fumbles} fumbles`;
        setMeter(ui, run.air);
      }
    }

    function update(dt) {
      t += dt;
      say.ms -= dt;
      if (phase === 'practice' || phase === 'run') updatePlay(dt);
      else if (phase === 'toRun') {
        fade += dt;
        if (fade >= 500 && rig.s.broke) {
          rig = createGearShedRig(character);
          run = newRun();
        }
        rig.update(dt, 0);
        if (fade >= 1000) briefRun();
      } else rig.update(dt, 0);
      updateHud();
    }

    function render() {
      rig.render(g, { air: run.air, hud: true });
      if (phase === 'toRun') {
        g.fillStyle = `rgba(8, 10, 20, ${1 - Math.abs(fade - 500) / 500})`;
        g.fillRect(0, 0, W, H);
      }
      if (say.ms > 0 && say.text) {
        const w = textWidth(say.text) + 5;
        drawBubble(g, say.text, { x: Math.max(1, Math.min(W - w - 1, 100 - w / 2)), y: 12, tailX: 100, color: say.color });
      }
    }

    const onDown = (e) => {
      if (!KEYS.includes(e.code)) return;
      e.preventDefault();
      if (e.code === 'Space') held.Space = true;
      if (e.repeat || done) return;
      if (phase === 'brief') {
        if (e.code === 'Space') readyUp();
      } else if ((phase === 'practice' || phase === 'run') && e.code !== 'Space') {
        press(e.code);
      }
    };
    const onUp = (e) => {
      if (e.code === 'Space') held.Space = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    briefPractice();
    const loop = createLoop({
      onTick: (_, __, dt) => {
        dt = Math.min(dt, 50);
        if (!done) update(dt);
        render();
      }
    });

    function finish() {
      if (done) return;
      done = true;
      const shed = piecesOff() / 3;
      const surfaced = run.bolted ? 0 : 1;
      const rifle = run.bolted || run.lost ? 0 : 1;
      const calm = run.bolted ? 0 : Math.max(0, 1 - 0.2 * run.fumbles);
      const score = 0.6 * shed + 0.15 * surfaced + 0.15 * rifle + 0.1 * calm;
      setStatus(`Gear shed complete · ${piecesOff()} / 3 pieces shed · ${run.bolted ? 'bolted (out of air)' : rifle ? 'surfaced with rifle' : 'rifle lost'} · ${run.fumbles} fumbles · ${(run.t / 1000).toFixed(1)} s`);
      setTimeout(() => {
        loop.stop();
        window.removeEventListener('keydown', onDown);
        window.removeEventListener('keyup', onUp);
        undeclare();
        ui.dispose();
        resolve(buildActivityResult(score, ['dexterity', 'endurance'], {
          shed: piecesOff(), bolted: run.bolted, rifleLost: run.lost, fumbles: run.fumbles, ms: Math.round(run.t), score
        }));
      }, 1500);
    }
  });
}

/**
 * Core Values class: the classroom stage, a question card, and four answer buttons.
 */
import { createLoop, installChoiceScrollGuard } from '../lib/minigameKit.js';
import { createClassroomScene } from '../scenes/studyScenes.js';

export class CoreValuesScene {
  /**
   * @param {HTMLElement} container
   * @param {object} character
   */
  constructor(container, character) {
    this.container = container;
    container.innerHTML = `
      <div class="corevalues-scene">
        <div class="mg-stage"></div>
        <div class="corevalues-kicker" id="cv-kicker"></div>
        <div class="corevalues-trait" id="cv-trait"></div>
        <div class="corevalues-choices" id="cv-choices"></div>
        <div class="corevalues-progress" id="cv-progress"></div>
      </div>
    `;
    this.kickerEl = container.querySelector('#cv-kicker');
    this.traitEl = container.querySelector('#cv-trait');
    this.choicesEl = container.querySelector('#cv-choices');
    this.progressEl = container.querySelector('#cv-progress');
    this.classroom = createClassroomScene();
    installChoiceScrollGuard();
    this.classroom.mount(container.querySelector('.mg-stage'), character);
    this.loop = createLoop({ onTick: (_, __, dt) => this.classroom.onTick(dt) });
  }

  /**
   * @param {{ kicker: string, prompt: string, board: string, cue: string, long?: boolean }} round
   * @param {string[]} choices
   */
  showRound(round, choices, index, total) {
    this.kickerEl.textContent = round.kicker;
    this.traitEl.textContent = round.prompt;
    this.traitEl.classList.toggle('corevalues-trait--long', !!round.long);
    this.progressEl.textContent = `${index} / ${total}`;
    this.choicesEl.innerHTML = choices.map((text, i) => `
      <button type="button" class="btn btn-secondary cv-choice" data-choice="${i}">${text}</button>
    `).join('');
    this.classroom.ask(round);
  }

  reveal(picked, answer) {
    this.choicesEl.querySelectorAll('[data-choice]').forEach((btn, i) => {
      btn.disabled = true;
      if (i === answer) btn.classList.add('cv-choice--right');
      else if (i === picked) btn.classList.add('cv-choice--wrong');
    });
    this.classroom.answer(picked === answer);
  }

  dispose() {
    this.loop.stop();
    this.classroom.dispose();
    this.container.innerHTML = '';
  }
}

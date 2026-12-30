import { CAMPAIGN_ORDER, CAMPAIGNS } from './campaignRegistry.js';
import { escapeHtml } from '../ui/html.js';

const GROUPS = [
  { id: 'campaigns', label: 'Campaigns', subtitle: 'Choose your deployment', match: c => c.series !== 'moh' },
  { id: 'moh', label: 'Medal of Honor', subtitle: 'Serve alongside a Marine who received the Medal of Honor', match: c => c.series === 'moh' }
];

/** Reopen on the last group, so backing out of character creation returns to the same list. */
let lastGroup = 0;

/**
 * @returns {Promise<import('./campaignRegistry.js').CampaignDef | null>}
 */
export function showCampaignSelect() {
  return new Promise(resolve => {
    const all = CAMPAIGN_ORDER.map(id => CAMPAIGNS[id]);
    const groups = GROUPS
      .map(g => ({ ...g, campaigns: all.filter(g.match) }))
      .filter(g => g.campaigns.length);
    let groupIndex = Math.min(lastGroup, groups.length - 1);
    let focusedIndex = 0;
    let campaigns = groups[groupIndex].campaigns;

    const overlay = document.createElement('div');
    overlay.className = 'menu-overlay';
    overlay.innerHTML = `
      <div class="menu-panel slot-panel campaign-panel">
        <h1 class="menu-title">SELECT CAMPAIGN</h1>
        ${groups.length > 1 ? `
          <div class="campaign-tabs" role="tablist">
            ${groups.map((g, i) => `<button type="button" class="btn btn-secondary btn-compact campaign-tab" role="tab" data-group="${i}">${g.label} (${g.campaigns.length})</button>`).join('')}
          </div>` : ''}
        <p class="menu-subtitle"></p>
        <div class="campaign-list" role="listbox"></div>
        <div class="slot-footer-actions touch-only">
          <button type="button" class="btn btn-secondary" id="btn-campaign-back">Back</button>
        </div>
        <p class="menu-hint"><span class="kbd-only">Arrow keys to focus${groups.length > 1 ? ' · Left/Right to switch lists' : ''} · Enter to select · Esc to cancel</span><span class="touch-only">Tap a campaign to deploy</span></p>
      </div>
    `;

    const listEl = overlay.querySelector('.campaign-list');
    const subtitleEl = overlay.querySelector('.menu-subtitle');
    const tabsEl = overlay.querySelector('.campaign-tabs');

    function render() {
      listEl.innerHTML = campaigns.map((campaign, i) => {
        const selected = i === focusedIndex ? ' campaign-card--focused' : '';
        const locked = campaign.status === 'comingSoon';
        const badge = locked
          ? '<span class="slot-badge slot-badge--locked">COMING SOON</span>'
          : '<span class="slot-badge slot-badge--available">AVAILABLE</span>';
        return `
          <button type="button"
            class="campaign-card${selected}${locked ? ' campaign-card--locked' : ''}${campaign.series === 'moh' ? ' campaign-card--moh' : ''}"
            data-index="${i}"
            data-id="${campaign.id}"
            role="option"
            ${locked ? 'disabled' : ''}>
            <span class="campaign-card-title">${escapeHtml(campaign.title)} ${badge}</span>
            <span class="campaign-card-subtitle">${escapeHtml(campaign.subtitle)}</span>
          </button>`;
      }).join('');
    }

    function focusIndex(index) {
      focusedIndex = Math.max(0, Math.min(campaigns.length - 1, index));
      render();
      listEl.querySelector(`[data-index="${focusedIndex}"]`)?.focus();
    }

    function showGroup(index) {
      groupIndex = (index + groups.length) % groups.length;
      lastGroup = groupIndex;
      campaigns = groups[groupIndex].campaigns;
      subtitleEl.textContent = groups[groupIndex].subtitle;
      for (const tab of overlay.querySelectorAll('[data-group]')) {
        const active = Number(tab.dataset.group) === groupIndex;
        tab.classList.toggle('campaign-tab--active', active);
        tab.setAttribute('aria-selected', String(active));
      }
      listEl.scrollTop = 0;
      focusIndex(0);
    }

    function activate(index) {
      const campaign = campaigns[index];
      if (campaign.status !== 'available') return;
      cleanup();
      resolve(campaign);
    }

    function cleanup() {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        cleanup();
        resolve(null);
      }
      if (e.key === 'ArrowUp') focusIndex(focusedIndex - 1);
      if (e.key === 'ArrowDown') focusIndex(focusedIndex + 1);
      if (groups.length > 1 && e.key === 'ArrowLeft') showGroup(groupIndex - 1);
      if (groups.length > 1 && e.key === 'ArrowRight') showGroup(groupIndex + 1);
      // Enter on a focused tab belongs to that tab.
      if (e.key === 'Enter' && !e.target.closest?.('[data-group]')) activate(focusedIndex);
    }

    tabsEl?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-group]');
      if (tab) showGroup(Number(tab.dataset.group));
    });

    listEl.addEventListener('click', (e) => {
      const card = e.target.closest('.campaign-card');
      if (!card || card.disabled) return;
      const index = Number(card.dataset.index);
      focusIndex(index);
      activate(index);
    });

    overlay.querySelector('#btn-campaign-back').addEventListener('click', () => {
      cleanup();
      resolve(null);
    });

    listEl.addEventListener('focusin', (e) => {
      const card = e.target.closest('.campaign-card');
      if (card) focusedIndex = Number(card.dataset.index);
    });

    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    showGroup(groupIndex);
  });
}

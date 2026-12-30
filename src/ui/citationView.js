import { escapeHtml } from './html.js';

/** "Cpl. John F. Mackie" */
export function recipientLabel(recipient) {
  return `${recipient.rank} ${recipient.name}`;
}

/** The line that keeps the Medal with the Marine who received it. */
export function recipientCredit(recipient) {
  const award = recipient.posthumous ? 'awarded posthumously' : 'awarded';
  return `The Medal of Honor for ${recipient.action} belongs to ${recipientLabel(recipient)}, ${award} for his actions on ${recipient.date}.`;
}

/**
 * Official citation with the recipient's details and any surrounding history.
 * @param {{ name: string, rank: string, unit?: string, action: string, date: string, place: string, citation: string, history?: string, posthumous?: boolean }} recipient
 */
export function renderCitation(recipient) {
  const meta = [recipient.unit, `${recipient.date} · ${recipient.place}`].filter(Boolean);
  return `
    <article class="moh-citation">
      <p class="moh-citation-kicker">Medal of Honor${recipient.posthumous ? ' · Posthumous' : ''}</p>
      <h4 class="moh-citation-name">${escapeHtml(recipientLabel(recipient))}</h4>
      ${meta.map(line => `<p class="moh-citation-meta">${escapeHtml(line)}</p>`).join('')}
      <p class="moh-citation-label">Official citation</p>
      <blockquote class="moh-citation-text">${escapeHtml(recipient.citation)}</blockquote>
      ${recipient.history ? `
        <p class="moh-citation-label">History</p>
        <p class="moh-citation-history">${escapeHtml(recipient.history)}</p>
      ` : ''}
    </article>
  `;
}

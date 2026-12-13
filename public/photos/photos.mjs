import { printableJPEG } from './jpeg.mjs';
import { retryRateLimited } from './retry.mjs';
import { invitation, relayPattern } from './brand.mjs';

const el = id => document.getElementById(id);
const entries = [];
const invitationHash = location.hash;
// A second invitation opened in this tab is a new recipient and a new selection.
window.addEventListener('hashchange', () => location.reload());
let relay, token, owner, sending = false, closed = false, selectionExpanded = false;
let removedUnconfirmed = 0;
const collapsedSelectionCount = 6;
const nameSegments = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const nameLength = value => nameSegments ? Array.from(nameSegments.segment(value)).length : Array.from(value).length;

async function call(options, upload = false) {
  const url = new URL(relay);
  if (upload) {
    if (location.hash !== invitationHash) throw new DOMException('The invitation changed.', 'AbortError');
    url.searchParams.set('action', 'upload');
  }
  const response = await fetch(url, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', ...options });
  if (!response.ok) {
    const problem = [409, 413].includes(response.status) ? await response.json().catch(() => ({})) : {};
    const full = response.status === 413 && problem?.error === 'This photo request is full.';
    const expired = response.status === 409 && problem?.code === 'photo_expired';
    const messages = {
      404: 'This invitation is unavailable. Ask the organizer for a new link.',
      409: 'This photo could not be confirmed. Check with the organizer before sending another copy.',
      410: 'This request is closed. Ask the organizer for a new link.',
      413: 'This photo exceeds the upload limit. Choose a smaller copy.',
      415: 'This photo format could not be accepted.',
      429: 'The upload limit has been reached. Try again later.'
    };
    const error = new Error(expired ? 'Photo expired. Remove it and add it again to send a new copy.' :
      full ? 'This request is full. Ask the organizer to save their arrivals, then try again.' :
      messages[response.status] || 'The upload service is temporarily unavailable. Try again.');
    error.status = response.status;
    error.full = full;
    error.expired = expired;
    if (response.status === 429) error.retryAfter = response.headers.get('Retry-After');
    throw error;
  }
  return response.json();
}

function render() {
  const pending = entries.filter(entry => !entry.expires && !entry.expired);
  const delivered = entries.filter(entry => entry.expires).length;
  if (entries.length <= collapsedSelectionCount) selectionExpanded = false;
  // Keep the original numbering, IDs and send order. Only the review grid prioritizes unsent files.
  const ordered = entries.filter(entry => !entry.expires).concat(entries.filter(entry => entry.expires));
  const visibleEntries = selectionExpanded ? ordered : ordered.slice(0, collapsedSelectionCount);
  el('selection').replaceChildren(...visibleEntries.map((entry, position) => {
    const index = entries.indexOf(entry);
    const item = document.createElement('li');
    const image = document.createElement('img');
    image.src = entry.preview;
    image.alt = `Selected photo ${index + 1}, ${entry.file.name}`;
    item.append(image);
    if (entry.expires || entry.error) {
      const label = document.createElement('small');
      // Batch recovery is explained once above the gallery. Keep a specific file-preparation error by its image.
      label.textContent = entry.expires ? 'Sent' : entry.expired ? 'Expired' : entry.attempted ? 'Unconfirmed' : entry.error;
      item.append(label);
    }
    if (!sending && !entry.expires && !closed) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove photo ${index + 1}, ${entry.file.name}`);
      remove.onclick = () => {
        if (entry.uncertain) removedUnconfirmed++;
        URL.revokeObjectURL(entry.preview);
        entries.splice(index, 1);
        updateSelection();
        if (el('request').hidden) return;
        const remaining = el('selection').querySelectorAll('button');
        (remaining[Math.min(position, remaining.length - 1)] ?? el('choose')).focus();
      };
      item.append(remove);
    }
    return item;
  }));
  document.body.classList.toggle('has-selection', entries.length > 0);
  const senderLocked = entries.some(entry => entry.attempted);
  document.body.classList.toggle('awaiting-retry', senderLocked && !sending && entries.some(entry => entry.error));
  el('selection-count').hidden = !entries.length;
  el('selection-count').textContent = `${entries.length} photo${entries.length === 1 ? '' : 's'}${delivered ? ` · ${delivered} sent` : ' selected'}`;
  el('selection-toggle').hidden = entries.length <= collapsedSelectionCount;
  el('selection-toggle').textContent = selectionExpanded ? 'Show fewer' : 'Show all';
  el('selection-toggle').setAttribute('aria-expanded', String(selectionExpanded));
  el('selection-toggle').setAttribute('aria-label', selectionExpanded ? `Show only the first ${collapsedSelectionCount} of ${entries.length} selected photos` : `Show all ${entries.length} selected photos`);
  el('choose').textContent = entries.length ? 'Add photos' : 'Choose photos';
  el('choose').classList.toggle('secondary', entries.length > 0);
  el('choose').disabled = sending || closed;
  el('name').disabled = sending || senderLocked;
  el('review').hidden = !entries.length;
  el('send').disabled = sending || closed || !pending.length;
  el('send').textContent = sending ? 'Sending…' : !pending.length ? 'Send photos' :
    `${pending.some(entry => entry.attempted) ? 'Retry' : 'Send'} ${pending.length} photo${pending.length === 1 ? '' : 's'}`;
}

function clearSelection() {
  for (const entry of entries) URL.revokeObjectURL(entry.preview);
  entries.length = 0;
  selectionExpanded = false;
  render();
}

function updateSelection(notice = '') {
  render();
  el('message').textContent = '';
  if (removedUnconfirmed || entries.some(entry => entry.expires || entry.error)) showReceipt();
  if (notice) el('message').textContent = [el('message').textContent, notice].filter(Boolean).join('\n');
}

function showReceipt(reason) {
  const delivered = entries.filter(entry => entry.expires);
  const remaining = entries.length - delivered.length;
  const messages = [];
  const unconfirmedNote = removedUnconfirmed
    ? `${removedUnconfirmed} removed photo${removedUnconfirmed === 1 ? '' : 's'} may have arrived. Check with ${owner} before resending.`
    : '';
  if (delivered.length) {
    const firstExpiry = new Date(Math.min(...delivered.map(entry => entry.expires)));
    const date = firstExpiry.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).replaceAll(' ', '\u00a0');
    const time = firstExpiry.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).replaceAll(' ', '\u00a0');
    const title = `Sent ${delivered.length} photo${delivered.length === 1 ? '' : 's'} to ${owner}`;
    const recipient = owner === 'the organizer' ? 'The organizer' : owner;
    const detail = `${recipient} can save ${delivered.length === 1 ? 'it' : 'them'} until ${date} at ${time}.`;
    if (!remaining) {
      el('message').textContent = '';
      el('receipt-title').textContent = title;
      el('receipt-detail').textContent = [detail, unconfirmedNote].filter(Boolean).join('\n\n');
      el('receipt').hidden = false;
      el('intro').hidden = true;
      document.body.classList.add('sent');
      el('request').hidden = true;
      el('again').hidden = false;
      clearSelection();
      el('receipt-title').focus();
      return;
    }
    messages.push(`${title}. ${detail}`);
  }
  if (remaining) messages.push(`${remaining} photo${remaining === 1 ? ' hasn’t' : 's haven’t'} been confirmed.`);
  reason ??= entries.findLast(entry => entry.error)?.error;
  if (reason) messages.push(reason);
  if (unconfirmedNote) messages.push(unconfirmedNote);
  if (closed && entries.some(entry => entry.uncertain && !entry.expires)) {
    messages.push(`Some photos may have arrived. Check with ${owner} before resending.`);
  }
  el('message').textContent = messages.join('\n');
  if (closed) {
    el('request').hidden = true;
    el('intro').hidden = true;
    clearSelection();
  }
}

el('choose').onclick = () => el('files').click();
el('selection-toggle').onclick = () => { selectionExpanded = !selectionExpanded; render(); el('selection-toggle').focus(); };
el('files').onchange = () => {
  const files = Array.from(el('files').files);
  const available = 100 - entries.length;
  for (const file of files.slice(0, available)) {
    entries.push({ file, id: crypto.randomUUID(), preview: URL.createObjectURL(file) });
  }
  el('files').value = '';
  updateSelection(files.length > available ? 'Choose up to 100 photos per batch.' : '');
};
el('name').oninput = () => { el('name-error').textContent = ''; };

function progress(wait) {
  const sent = entries.filter(photo => photo.expires).length;
  el('progress').max = entries.length;
  el('progress').value = sent;
  const count = `${sent} of ${entries.length} photo${entries.length === 1 ? '' : 's'} sent`;
  const message = wait ? `${count}. Sending will resume at ${new Date(Date.now() + wait).toLocaleTimeString()}.` : count;
  // A retry and the next file can start at the same confirmed count.
  if (el('message').textContent === message) return;
  el('message').textContent = message;
  el('transfer').dispatchEvent(new CustomEvent('motion', { detail: !wait }));
}

function setSending(active) {
  sending = active;
  document.body.classList.toggle('sending', active);
  el('transfer').hidden = !active;
  el('keep-open').hidden = !active;
  el('request').hidden = active;
  if (active) {
    el('sending-title').textContent = `Sending to ${owner}`;
    el('sending-title').focus();
    progress();
  } else {
    el('transfer').dispatchEvent(new CustomEvent('motion', { detail: false }));
    render();
  }
}

// Return in the name field can precede the consent text on a small screen.
el('request').onsubmit = event => {
  event.preventDefault();
  el('send').focus();
};
el('send').onclick = async () => {
  if (sending || closed || location.hash !== invitationHash || !el('request').reportValidity()) return;
  const name = el('name').value.trim();
  if (!name || nameLength(name) > 60 || new TextEncoder().encode(name).length > 4096 || /[\u0000-\u001f\u007f]/.test(name)) {
    el('name-error').textContent = 'Use a name or nickname up to 60 characters.';
    el('name').focus();
    return;
  }
  setSending(true);
  let pauseReason;
  try {
    for (const entry of entries) {
      if (location.hash !== invitationHash) return;
      if (entry.expires || entry.expired) continue;
      try {
        // Retain the exact bytes for a lost-response retry on this page.
        entry.jpeg ??= await printableJPEG(entry.file);
        entry.attempted = true;
        const ack = await retryRateLimited(
          () => {
            progress();
            return call({ headers: { 'Content-Type': 'image/jpeg', 'X-Request-Token': token,
              'X-Photo-ID': entry.id, 'X-Sender-Name': encodeURIComponent(name) }, body: entry.jpeg }, true);
          },
          { onWait: progress }
        );
        const expires = Date.parse(ack.expiresAt);
        if (!Number.isFinite(expires)) throw new Error('Could not confirm this upload. Try again.');
        entry.expires = expires;
        entry.jpeg = null;
        entry.error = '';
        progress();
      } catch (error) {
        if (location.hash !== invitationHash) return;
        entry.error = error instanceof TypeError ? 'Connection interrupted. Try again.' : error.message;
        if (error.status === 404 || error.status === 410) closed = true;
        if (error.expired) { entry.expired = true; entry.jpeg = null; }
        // Pause on ambiguous delivery. Retry the same bytes and identity before preparing more large files.
        const ambiguous = entry.attempted && (!error.status || error.status >= 500);
        if (ambiguous) entry.uncertain = true;
        if (closed || error.full || error.status === 429 || ambiguous) {
          pauseReason = entry.error;
          break;
        }
      }
    }
  } finally {
    setSending(false);
  }
  showReceipt(pauseReason);
  if (!el('message').textContent) return;
  el('message').focus();
};

el('again').onclick = () => {
  removedUnconfirmed = 0;
  document.body.classList.remove('sent');
  el('receipt').hidden = true;
  el('intro').hidden = false;
  el('message').textContent = '';
  el('again').hidden = true;
  el('request').hidden = false;
  render();
  el('choose').focus();
};

async function openInvite() {
  el('reload').hidden = true;
  const match = /^#(staging|production)\/([a-zA-Z0-9_-]{43})$/.exec(invitationHash);
  if (!match) { el('intro').textContent = 'Open the full invitation from the person asking for photos.'; return; }
  try {
    const config = await fetch('/photos/relay.json', { cache: 'no-store', credentials: 'omit' }).then(response => response.json());
    relay = config[match[1]];
    if (typeof relay !== 'string' || !relayPattern.test(relay)) {
      el('occasion').textContent = 'Photo requests unavailable';
      el('intro').textContent = 'Ask the organizer to try again later.';
      return;
    }
    token = match[2];
    const info = await call({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'info', token }) });
    const details = invitation(info);
    owner = details.owner;
    el('occasion').textContent = details.title;
    if (details.dates) {
      el('dates').textContent = details.dates;
      el('dates').hidden = false;
    }
    el('intro').textContent = details.intro;
    el('consent').textContent = details.consent;
    el('request').hidden = false;
    document.body.classList.add('invited');
    render();
  } catch (error) {
    if (error.status === 404 || error.status === 410) {
      el('occasion').textContent = error.status === 404 ? 'Invitation unavailable' : 'This request is closed';
      el('intro').textContent = 'Ask the person who invited you for a new link.';
    } else {
      el('intro').textContent = 'The invitation couldn’t be opened. Check your connection and try again.';
      el('reload').hidden = false;
    }
  }
}
el('reload').onclick = openInvite;
openInvite();

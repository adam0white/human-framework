/** Static identity bridge. Only lab origins can read/change the random localStorage id. No network writes. */
import {
  localPlayer,
  OFF_KEY,
  PLAYER_KEY,
  readLocal,
  writeLocal,
} from '../../../../packages/lab-client/src/identity.ts';
import { claimLocalNotice } from '../../../../packages/lab-client/src/notice.ts';
import { identityParentAllowed } from './identity-origin.ts';

const parents = new Map<Window, string>();
const allowed = identityParentAllowed;
const REVISION_KEY = 'hf-lab-preference-revision';
function broadcast(requestId?: string) {
  const off = readLocal(OFF_KEY) === '1';
  const player = off ? null : localPlayer();
  for (const [parent, origin] of parents)
    parent.postMessage(
      {
        type: 'hf-lab-identity',
        player,
        off,
        revision: Number(readLocal(REVISION_KEY)) || 0,
        ...(requestId ? { requestId } : {}),
      },
      origin,
    );
}
window.addEventListener('message', (event: MessageEvent) => {
  if (
    !allowed(event.origin) ||
    !event.source ||
    event.source !== window.parent ||
    event.data?.type !== 'hf-lab-identity'
  )
    return;
  const action = event.data.action;
  if (!['get', 'off', 'on'].includes(action)) return;
  parents.set(window.parent, event.origin);
  if (action === 'off') {
    writeLocal(OFF_KEY, '1');
    writeLocal(PLAYER_KEY, null);
  }
  if (action === 'on') writeLocal(OFF_KEY, null);
  if (action !== 'get') writeLocal(REVISION_KEY, String((Number(readLocal(REVISION_KEY)) || 0) + 1));
  const requestId = event.data.requestId;
  broadcast(typeof requestId === 'string' && /^[a-f0-9]{32}$/.test(requestId) ? requestId : undefined);
});
window.addEventListener('storage', (event) => {
  if (event.key === OFF_KEY || event.key === PLAYER_KEY || event.key === REVISION_KEY || event.key === null)
    broadcast();
});

// Persona messages are deliberately independent of recording identity and its broader origin rule.
import {
  isPersonaConsentMessage,
  isPersonaMessage,
  PERSONA_CONSENT_KEY,
} from '../../../../packages/lab-client/src/persona.ts';
import { shelfRequest } from './persona-store.ts';

// Missing consent uses the established default; explicit off and unknown bytes stay off.
function continuityEnabled(): boolean {
  try {
    const value = localStorage.getItem(PERSONA_CONSENT_KEY);
    return value === null || value === '1';
  } catch {
    return false;
  }
}

function replyPersona(event: MessageEvent, data: unknown): void {
  const port = event.ports?.[0];
  if (port) {
    port.postMessage(data);
    port.close();
  } else window.parent.postMessage(data, event.origin);
}

window.addEventListener('message', (event: MessageEvent) => {
  if (
    window.parent === window ||
    !isPersonaConsentMessage(event.origin, event.source, window.parent, event.data)
  )
    return;
  const { id, action, enabled } = event.data;
  if (action === 'set') writeLocal(PERSONA_CONSENT_KEY, enabled ? '1' : '0');
  replyPersona(event, {
    type: 'hf-persona-consent-reply',
    id,
    value: continuityEnabled(),
  });
});
window.addEventListener('message', (event: MessageEvent) => {
  if (window.parent === window || !isPersonaMessage(event.origin, event.source, window.parent, event.data))
    return;
  if (!continuityEnabled()) {
    replyPersona(event, {
      type: 'hf-persona-reply',
      id: event.data.id,
      error: 'Enable fictional person continuity first.',
    });
    return;
  }
  const {
    id,
    action,
    castId,
    castIds,
    envelope,
    envelopes,
    expectedHeads,
    revision,
    fork,
    authored,
    allowRecording,
    recordingEpoch,
  } = event.data;
  void shelfRequest({
    action,
    castId,
    castIds,
    envelope,
    envelopes,
    expectedHeads,
    revision,
    fork: fork === true,
    authored: authored === true,
    allowRecording: typeof allowRecording === 'boolean' ? allowRecording : undefined,
    recordingEpoch: typeof recordingEpoch === 'string' ? recordingEpoch : undefined,
  }).then(
    (value) => replyPersona(event, { type: 'hf-persona-reply', id, value }),
    (error: unknown) =>
      replyPersona(event, {
        type: 'hf-persona-reply',
        id,
        error: error instanceof Error ? error.message : 'Shelf unavailable.',
      }),
  );
});

// Claim synchronously in this single central browsing context before answering.
window.addEventListener('message', (event: MessageEvent) => {
  if (
    !allowed(event.origin) ||
    event.source !== window.parent ||
    window.parent === window ||
    event.data?.type !== 'hf-lab-notice-claim' ||
    typeof event.data.id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(event.data.id)
  )
    return;
  window.parent.postMessage(
    { type: 'hf-lab-notice-reply', id: event.data.id, show: claimLocalNotice() },
    event.origin,
  );
});

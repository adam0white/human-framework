/** Cross-game iframe storage may be partitioned. Top-level navigation supplies a future-recording identity when available. */
import { randomId } from './linked.ts';
export const PLAYER_KEY = 'hf-lab-player';
export const OFF_KEY = 'hf-lab-recording-off';
export const IDENTITY_ORIGIN = 'https://human.adamwhite.work';
export function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}
export type PrivacyEnv = {
  navigator?: { globalPrivacyControl?: boolean; doNotTrack?: string | null };
  doNotTrack?: string;
};
/** True when the browser asks not to be tracked (Do Not Track or Global Privacy Control). */
export function privacySignal(env: PrivacyEnv = globalThis as PrivacyEnv): boolean {
  const nav = env.navigator;
  return nav?.globalPrivacyControl === true || nav?.doNotTrack === '1' || env.doNotTrack === '1';
}
/** Outside a game (no per-game override): recording is allowed unless switched off or a browser signal is on. */
export function recordingAllowed(env: PrivacyEnv = globalThis as PrivacyEnv): boolean {
  return readLocal(OFF_KEY) !== '1' && !privacySignal(env);
}
/** An existing valid id, never a new one. */
export function storedPlayer(): string | null {
  const old = readLocal(PLAYER_KEY);
  return old && /^[a-f0-9]{32}$/.test(old) ? old : null;
}
export function localPlayer(): string {
  const old = storedPlayer();
  if (old) return old;
  const id = randomId();
  writeLocal(PLAYER_KEY, id);
  return id;
}
export function identityBridge(change: (player: string | null, off: boolean) => void): {
  setOff: (off: boolean) => void;
  ready: Promise<void>;
} {
  let frame: HTMLIFrameElement | undefined;
  let desired: 'get' | 'on' | 'off' = readLocal(OFF_KEY) === '1' ? 'off' : 'get';
  let resolveReady: () => void = () => {};
  let ready: Promise<void>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let requestId = randomId();
  let revision = -1;
  let versioned = false;
  let awaiting = true;
  const finish = () => {
    clearTimeout(timer);
    awaiting = false;
    resolveReady();
  };
  const begin = () => {
    resolveReady();
    clearTimeout(timer);
    requestId = randomId();
    awaiting = true;
    ready = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });
    timer = setTimeout(finish, 2000);
  };
  begin();
  const post = () =>
    frame?.contentWindow?.postMessage(
      { type: 'hf-lab-identity', action: desired, requestId },
      IDENTITY_ORIGIN,
    );
  const setOff = (off: boolean) => {
    desired = off ? 'off' : 'on';
    writeLocal('hf-lab-top-level-player', null);
    writeLocal(OFF_KEY, off ? '1' : null);
    if (off) writeLocal(PLAYER_KEY, null);
    begin();
    if (!frame) finish();
    post();
  };
  const result = {
    setOff,
    get ready() {
      return ready;
    },
  };
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    location.origin === IDENTITY_ORIGIN ||
    !(location.hostname.endsWith('.adamwhite.work') || location.origin === 'https://pocketpicnic.party')
  ) {
    finish();
    return result;
  }
  const start = () => {
    try {
      frame = document.createElement('iframe');
      frame.src = `${IDENTITY_ORIGIN}/lab/identity/`;
      frame.hidden = true;
      frame.title = 'Lab recording preference';
      const receive = (event: MessageEvent) => {
        if (
          event.origin !== IDENTITY_ORIGIN ||
          event.source !== frame?.contentWindow ||
          event.data?.type !== 'hf-lab-identity'
        )
          return;
        const { player, off } = event.data as { player: unknown; off: unknown };
        if (
          typeof off !== 'boolean' ||
          (player !== null && (typeof player !== 'string' || !/^[a-f0-9]{32}$/.test(player)))
        )
          return;
        const reply = event.data as { requestId?: unknown; revision?: unknown };
        if (reply.requestId !== undefined && reply.requestId !== requestId) return;
        const nextRevision = reply.revision;
        if (typeof nextRevision === 'number' && Number.isSafeInteger(nextRevision) && nextRevision >= 0) {
          versioned = true;
          if (nextRevision < revision) return;
          // While waiting, only our current request may acknowledge a local choice.
          if (awaiting && reply.requestId !== requestId) return;
          revision = nextRevision;
        } else {
          if (versioned) return;
          // Older deployed bridges do not echo request IDs. Opposite-state echoes
          // must never undo the latest explicit local choice.
          if ((desired === 'off' && !off) || (desired === 'on' && off)) return;
        }
        const topLevel = readLocal('hf-lab-top-level-player');
        // A partitioned iframe must not replace an accepted top-level navigation identity.
        if (desired === 'get' && topLevel && !off) change(topLevel, false);
        else {
          if (off) writeLocal('hf-lab-top-level-player', null);
          change(player as string | null, off);
        }
        finish();
      };
      window.addEventListener('message', receive);
      frame.addEventListener('load', post);
      document.body.append(frame);
      // A blocked frame leaves an explicitly origin-scoped id; do not delay play.
    } catch {
      finish();
    }
  };
  if (document.body) start();
  else window.addEventListener('DOMContentLoaded', start, { once: true });
  return result;
}

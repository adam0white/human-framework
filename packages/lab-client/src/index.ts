export { FEEDBACK_LABELS, type FeedbackLabel, sendFeedbackLabel } from './feedback.ts';
export { claimLabNotice } from './notice.ts';

/** Default-on linked lab telemetry. Games own their replay exports; this client owns consent and delivery.
 * Pseudonymous identity is shared by the lab identity frame, with an origin-scoped fallback if blocked.
 * Off aborts active uploads; retained pending pieces require an exact stored receipt to retire. Browser privacy signals
 * suppress automatic linked data unless the player explicitly overrides them for this game.
 */

import { type RunSource, resolveRunSource } from './run-source.ts';

export type { RunSource } from './run-source.ts';

import { acceptGameNavigation } from './navigation.ts';

export { acceptGameNavigation, gameNavigation } from './navigation.ts';

import { openSendDialog, type SendDialogOptions } from './dialog.ts';
import {
  identityBridge,
  localPlayer,
  PLAYER_KEY,
  privacySignal,
  OFF_KEY as RECORDING_OFF,
  readLocal,
  writeLocal,
} from './identity.ts';
import { checkRun, compressedRefusal, RUN_LIMITS, runRefusal } from './limits.ts';
import { linkedTransport, randomId } from './linked.ts';
import { type Build, type CompactOptions, DEFAULT_ENDPOINT, gzip, prepareRun } from './util.ts';

export { checkRun, RUN_LIMITS } from './limits.ts';
export * from './persona.ts';

export { type Build, type CompactOptions, DEFAULT_ENDPOINT, gzip, PRIVACY_URL, runEnvelope } from './util.ts';
export { openSendDialog, type SendDialogOptions };

const SID_KEY = 'hf-lab-session';
const OFF_KEY = 'hf-lab-events-off';
const OVERRIDE_KEY = 'hf-lab-privacy-override';

function boundedLogMessage(message: string): string {
  let bytes = 0;
  let result = '';
  const encoder = new TextEncoder();
  for (const character of message) {
    const escaped = JSON.stringify(character).slice(1, -1);
    const size = encoder.encode(escaped).byteLength;
    if (bytes + size > 1000) break;
    result += character;
    bytes += size;
  }
  return result;
}

export type Viewport = 'phone' | 'tablet' | 'desktop';
type Event = ['start' | 'ms' | 'scr' | 'err' | 'end', number, string?];
type JournalEntry = {
  id: string;
  kind: 'events' | 'logs';
  data: unknown;
  count: number;
  link: { player: string; session: string; runId: string };
  build: Build;
  override: boolean;
  runSource?: RunSource;
  at: number;
};

export type LabOptions = {
  /** Self-declared agent source; absence is unattributed, never verified human. */
  runSource?: RunSource;
  /** Reuse existing local identity/session without replacing storage or contacting the identity frame. */
  preservation?: 'preserve';
  /** With preservation: preserve, keep recording and pending delivery inactive until explicit opt-in. */
  deferRecording?: boolean;
  /** game id, the subdomain: 'pass', 'glance', 'murmur' */
  game: string;
  /** build info. Default: read from this site's /release.json (commit, framework, app). */
  build?: Build;
  /** default DEFAULT_ENDPOINT */
  endpoint?: string;
  /** capture uncaught error messages (message text only, at most 5 per session). Default true. */
  captureErrors?: boolean;
  /** send events from localhost too (for testing the endpoint). Default false. */
  sendFromLocalhost?: boolean;
};

export type PreservationStatus =
  | 'standard'
  | 'existing-local'
  | 'missing-identity'
  | 'incompatible-session'
  | 'identity-mismatch';

export type Lab = {
  readonly preservationStatus: PreservationStatus;
  /** Stop this client and its retry timers without deleting pending recording. */
  dispose(): void;
  /** A milestone the game declares, e.g. 'service 3 done'. Each name counts once per session. */
  milestone(name: string): void;
  /** The screen the player is on now, e.g. 'night 2: service'. The last one before leaving is the quit point. */
  screen(name: string): void;
  /** Sends what is queued now. Called by itself every 20 s and when the page is hidden. */
  flush(): void;
  /** Whether regular events are being sent (false under DNT/GPC without explicit consent, when turned off, or on localhost). */
  readonly eventsOn: boolean;
  /** Turn regular events off or on for this game in this browser (remembered in localStorage). */
  setEventsOff(off: boolean): void;
  /** Whether the browser asks not to track. */
  readonly privacySignalOn: boolean;
  /** Explicit per-game consent to linked recording despite that signal. */
  readonly privacyOverride: boolean;
  setPrivacyOverride(allow: boolean): void;
  /** Queues a linked run and resolves to its upload reference; this is not a delivery receipt. */
  sendRun(
    run: unknown,
    extra?: { note?: string; who?: string; name?: string } & CompactOptions,
  ): Promise<string>;
  /** Queues the run and note from a serialized envelope, adding linkage metadata. */
  sendEnvelopeText(text: string): Promise<string>;
  /** Opens the "Send this run to the notebook" dialog. */
  openSendDialog(options: Omit<SendDialogOptions, 'lab'>): void;
  /** Recording and automatic cross-game linkage preference. */
  readonly telemetryOn: boolean;
  readonly personaRecordingRequired?: boolean;
  readonly playerId: string | null;
  setTelemetryOff(off: boolean): void;
  /** Poll a game's full seed/input/state export in the background; returns its teardown. */
  trackRun(
    getRun: () => unknown | Promise<unknown>,
    options?: { getLogs?: () => unknown[]; runKey?: () => string | number },
  ): () => void;
  captureSave(value: unknown): void;
  log(level: 'error' | 'warn' | 'game', message: string): void;
  /**
   * Explicit feedback always sends. When recording is off it sends an unlinked note. sharePlay explicitly enables
   * recording. noteOnly skips the fresh run snapshot that a note without `run` otherwise requests (the dialog sets it
   * when its preview promised only the note).
   */
  sendFeedback(
    note: string,
    options?: { name?: string; run?: unknown; sharePlay?: boolean; noteOnly?: boolean },
  ): Promise<string>;
  /** Call before attaching a persisted/imported persona run or any upload hook. */
  setPersonaRecording(personaKey: string | null): void;
  readonly personaRecordingAllowed: boolean;
  /** Deprecated compatibility hook. Linkage follows the recording switch. */
  allowPersonaRecording(allow: boolean): void;
  readonly game: string;
  readonly endpoint: string;
  /** The build info once known. */
  build(): Build;
};

type Env = {
  navigator?: Partial<Navigator> & { globalPrivacyControl?: boolean };
  location?: { hostname: string };
  innerWidth?: number;
  doNotTrack?: string;
};

export { privacySignal };

export function viewportClass(width: number): Viewport {
  return width < 600 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
}

/** The games site's hosts, where each game lives under /<slug>/ and its release.json beside it (exact names). */
export function isSiteHost(hostname: string | undefined): boolean {
  return hostname === 'play.adamwhite.work' || hostname === 'pocketpicnic.party';
}
export function isLocalhost(hostname: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname) || hostname.endsWith('.localhost');
}

/**
 * An error as its type and place only, never its message (a message can hold player text):
 * "TypeError at index-3f2a.js:12:345".
 */
export function errorLabel(error: unknown, file?: string, line?: number, col?: number): string {
  const raw = error && typeof error === 'object' ? (error as { name?: unknown }).name : undefined;
  const name = typeof raw === 'string' && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(raw) ? raw : 'Error';
  const base = file?.split(/[?#]/)[0]?.split('/').pop() ?? '';
  return /^[\w.-]{1,60}$/.test(base) && line ? `${name} at ${base}:${line}:${col ?? 0}` : name;
}

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';
/**
 * A random session id: 16 base-36 characters from crypto.getRandomValues. Not derived from the device.
 * Each character takes the low 6 bits of a byte and rejects values of 36 or more, so all 36 are equally likely.
 */
export function newSessionId(): string {
  let id = '';
  while (id.length < 16)
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      const index = b & 63;
      if (index < 36 && id.length < 16) id += BASE36[index];
    }
  return id;
}

function storage(kind: 'sessionStorage' | 'localStorage'): Storage | undefined {
  try {
    return (globalThis as unknown as Record<string, Storage | undefined>)[kind];
  } catch {
    return undefined;
  }
}
const getItem = (s: Storage | undefined, k: string) => {
  try {
    return s?.getItem(k) ?? null;
  } catch {
    return null;
  }
};
const setItem = (s: Storage | undefined, k: string, v: string | null) => {
  try {
    if (v === null) s?.removeItem(k);
    else s?.setItem(k, v);
  } catch {}
};

export function createLab(options: LabOptions): Lab {
  if (options.deferRecording === true && options.preservation !== 'preserve')
    throw new Error('deferRecording requires preservation: preserve.');
  const runSource = resolveRunSource(options.runSource);
  const preserve = options.preservation === 'preserve';
  let deferred = options.deferRecording === true;
  let preservationStatus: PreservationStatus = preserve ? 'existing-local' : 'standard';
  try {
    if (!deferred || preserve) acceptGameNavigation(Date.now(), { preserve });
  } catch {
    preservationStatus = 'identity-mismatch';
  }
  const game = options.game;
  const endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, '');
  const g = globalThis as unknown as Env & Window;
  const session = storage('sessionStorage');
  const local = storage('localStorage');
  const offKey = `${OFF_KEY}:${game}`;
  const overrideKey = `${OVERRIDE_KEY}:${game}`;
  const local_ = g.location ? isLocalhost(g.location.hostname) : true;
  let off = readLocal(RECORDING_OFF) === '1' || getItem(local, offKey) === '1';
  let override = getItem(local, overrideKey) === '1';
  let player: string | null = null;
  let identity: ReturnType<typeof identityBridge> | undefined;
  const queue: { event: Event; runId: string }[] = [];
  const logs: { level: 'error' | 'warn' | 'game'; message: string; at: number; runId: string }[] = [];
  const navigationKey = `hf-lab-navigation:${game}`;
  let disposed = false;
  const cleanup: (() => void)[] = [];
  const initialPlayer = readLocal(PLAYER_KEY);
  let acceptedSession: string | null = null;
  let acceptedRun: string | null = null;
  const recordingStopped = () => {
    if (preserve && preservationStatus === 'existing-local' && readLocal(PLAYER_KEY) !== initialPlayer)
      preservationStatus = 'identity-mismatch';
    if (
      preserve &&
      preservationStatus === 'existing-local' &&
      (getItem(session, `${SID_KEY}:${game}`) !== acceptedSession ||
        getItem(session, `hf-lab-run:${game}`) !== acceptedRun)
    )
      preservationStatus = 'incompatible-session';
    return (
      disposed ||
      deferred ||
      (preserve && preservationStatus !== 'existing-local') ||
      off ||
      getItem(local, offKey) === '1' ||
      readLocal(RECORDING_OFF) === '1' ||
      (privacySignal(g) && !override) ||
      (local_ && !options.sendFromLocalhost)
    );
  };
  const stopped = recordingStopped;
  const sessionKey = `${SID_KEY}:${game}`;
  const storedSession = getItem(session, sessionKey);
  const stored = storedSession?.split(':');
  let sid = stored?.[0] ?? '';
  let started = Number(stored?.[1]);
  const fresh = !/^[a-f0-9]{32}$/.test(sid) || !Number.isFinite(started);
  if (preserve && preservationStatus !== 'identity-mismatch') {
    const existingPlayer = readLocal(PLAYER_KEY);
    if (!existingPlayer || !/^[a-f0-9]{32}$/.test(existingPlayer)) preservationStatus = 'missing-identity';
    else if (
      (storedSession !== null && fresh) ||
      (getItem(session, `hf-lab-run:${game}`) !== null &&
        !/^[a-f0-9]{32}$/.test(getItem(session, `hf-lab-run:${game}`) ?? ''))
    )
      preservationStatus = 'incompatible-session';
    else {
      const central = readLocal('hf-lab-top-level-player');
      if (central && central !== existingPlayer) preservationStatus = 'identity-mismatch';
    }
  }
  if (!deferred && fresh && (!preserve || preservationStatus === 'existing-local')) {
    sid = randomId();
    started = Date.now();
    setItem(session, sessionKey, `${sid}:${started}`);
  }
  const runStorageKey = `hf-lab-run:${game}`;
  let runId = getItem(session, runStorageKey) ?? randomId();
  if (!/^[a-f0-9]{32}$/.test(runId)) runId = randomId();
  const storedRun = getItem(session, runStorageKey);
  if (
    preserve &&
    storedRun !== null &&
    !/^[a-f0-9]{32}$/.test(storedRun) &&
    preservationStatus === 'existing-local'
  )
    preservationStatus = 'incompatible-session';
  if (!deferred && (!preserve || (storedRun === null && preservationStatus === 'existing-local')))
    setItem(session, runStorageKey, runId);
  acceptedSession = getItem(session, sessionKey);
  acceptedRun = getItem(session, runStorageKey);
  if (
    !deferred &&
    preserve &&
    preservationStatus === 'existing-local' &&
    (acceptedSession !== `${sid}:${started}` || acceptedRun !== runId)
  )
    preservationStatus = 'incompatible-session';
  let build: Build = options.build ?? {};
  let buildKnown = Boolean(options.build);
  let transport: ReturnType<typeof linkedTransport> | undefined;
  const explicitUploads = new Set<AbortController>();
  let generation = 0;
  const reset = () => {
    generation++;
    for (const upload of explicitUploads) upload.abort();
    explicitUploads.clear();
    queue.length = 0;
    logs.length = 0;
    transport?.clear();
  };
  const onIdentity = (id: string | null, value: boolean) => {
    if (player !== id) reset();
    player = id;
    off = value;
    writeLocal(RECORDING_OFF, value ? '1' : null);
    writeLocal(PLAYER_KEY, id);
    if (value && preserve) {
      reset();
    } else if (value) {
      sid = randomId();
      started = Date.now();
      runId = randomId();
      setItem(session, sessionKey, `${sid}:${started}`);
      if (!preserve) setItem(session, runStorageKey, runId);
      reset();
    }
    g.dispatchEvent?.(new Event('hf-lab-preference'));
  };
  const activate = () => {
    if (
      disposed ||
      deferred ||
      off ||
      readLocal(RECORDING_OFF) === '1' ||
      (privacySignal(g) && !override) ||
      (local_ && !options.sendFromLocalhost)
    )
      return;
    if (preserve) {
      if (preservationStatus === 'existing-local') player = readLocal(PLAYER_KEY);
      return;
    }
    player = localPlayer();
    identity ??= identityBridge(onIdentity);
  };
  const startTransport = () => {
    if (transport || deferred || disposed) return;
    transport = linkedTransport({
      game,
      endpoint,
      runSource,
      preserve,
      build: () => build,
      override: () => override,
      enabled: () => !stopped(),
      link: () => (player ? { player, session: sid, runId } : null),
      ready: identity?.ready,
    });
  };
  activate();
  startTransport();
  // Each immutable chunk has its own key, so another tab cannot overwrite it
  // while appending or retiring a different chunk. Limits are checked after
  // writing; on contention only this append's new keys are rolled back.
  let journalBlocked = false;
  const journalPrefix = `${navigationKey}:`;
  const journalKeys = () => {
    const keys: string[] = [];
    try {
      if (local)
        for (let i = 0; i < local.length; i++) {
          const key = local.key(i);
          if (key?.startsWith(journalPrefix)) keys.push(key);
        }
    } catch {
      journalBlocked = true;
    }
    return keys;
  };
  const validEntry = (entry: JournalEntry): boolean =>
    !!entry &&
    /^[a-f0-9]{32}$/.test(entry.id) &&
    (entry.kind === 'events' || entry.kind === 'logs') &&
    !!entry.link &&
    entry.link.player === player &&
    /^[a-f0-9]{32}$/.test(entry.link.session) &&
    /^[a-f0-9]{32}$/.test(entry.link.runId) &&
    typeof entry.at === 'number' &&
    Number.isFinite(entry.at) &&
    entry.at <= Date.now() + 10000 &&
    typeof entry.override === 'boolean' &&
    (entry.runSource === undefined || entry.runSource === 'agent') &&
    !!entry.build &&
    typeof entry.build === 'object' &&
    !Array.isArray(entry.build) &&
    Number.isInteger(entry.count) &&
    entry.count >= 1 &&
    entry.count <= 60 &&
    (entry.kind === 'events'
      ? !!entry.data &&
        typeof entry.data === 'object' &&
        !Array.isArray(entry.data) &&
        ['phone', 'tablet', 'desktop'].includes((entry.data as { vp?: string }).vp ?? '') &&
        Number.isFinite((entry.data as { started?: number }).started) &&
        Array.isArray((entry.data as { e?: unknown[] }).e) &&
        (entry.data as { e: unknown[] }).e.length === entry.count
      : Array.isArray(entry.data) && entry.data.length === entry.count);
  const readJournal = (): JournalEntry[] => {
    const entries: JournalEntry[] = [];
    journalBlocked = getItem(local, navigationKey) !== null;
    for (const key of journalKeys()) {
      const raw = getItem(local, key);
      try {
        if (!raw || new TextEncoder().encode(raw).byteLength > 128 * 1024) throw new Error('invalid chunk');
        const entry = JSON.parse(raw) as JournalEntry;
        if (
          `${journalPrefix}${entry.id}` !== key ||
          !validEntry(entry) ||
          Date.now() - entry.at > 7 * 86400000
        )
          throw new Error('invalid chunk');
        entries.push(entry);
      } catch {
        journalBlocked = true;
      }
    }
    return entries;
  };
  const overJournalLimit = (entries: JournalEntry[]) =>
    entries.length > 256 ||
    entries.reduce((sum, entry) => sum + (entry.kind === 'events' ? entry.count : 0), 0) > 256 ||
    entries.reduce((sum, entry) => sum + (entry.kind === 'logs' ? entry.count : 0), 0) > 60 ||
    new TextEncoder().encode(JSON.stringify(entries)).byteLength > 128 * 1024;
  const appendJournal = (entries: JournalEntry[]): 'saved' | 'full' | 'unavailable' => {
    if (!local) return 'unavailable';
    if (overJournalLimit([...readJournal(), ...entries]) || journalBlocked) return 'full';
    const written: string[] = [];
    try {
      for (const entry of entries) {
        const key = `${journalPrefix}${entry.id}`;
        local.setItem(key, JSON.stringify(entry));
        written.push(key);
      }
      if (overJournalLimit(readJournal())) {
        for (const key of written) setItem(local, key, null);
        return 'full';
      }
      return 'saved';
    } catch {
      for (const key of written) setItem(local, key, null);
      return 'unavailable';
    }
  };
  const removeJournal = (id: string) => {
    setItem(local, `${journalPrefix}${id}`, null);
    if (queue.length || logs.length) flush(true);
  };
  const sending = new Set<string>();
  const sendEntry = async (entry: JournalEntry, epoch: number) => {
    if (sending.has(entry.id)) return;
    sending.add(entry.id);
    try {
      await (identity?.ready ?? Promise.resolve());
      if (epoch !== generation || stopped() || player !== entry.link.player) return;
      await transport!.send(entry.kind, entry.data, entry.link, undefined, 'due', true, {
        build: entry.build,
        privacyOverride: entry.override,
        runSource: entry.runSource,
        at: entry.at,
      });
      if (epoch === generation && !stopped() && player === entry.link.player) removeJournal(entry.id);
    } catch {
      // The immutable copy remains for the next retry or visit.
    } finally {
      sending.delete(entry.id);
    }
  };
  const replayJournal = () => {
    if (stopped()) return;
    const epoch = generation;
    for (const entry of readJournal()) void sendEntry(entry, epoch);
  };
  replayJournal();
  const at = () => Math.max(0, Date.now() - started);
  let runKey: (() => string | number) | undefined;
  let observedKey: string | number | undefined;
  const syncRun = () => {
    if (deferred) return;
    const next = runKey?.();
    if (observedKey !== undefined && next !== observedKey) {
      runId = randomId();
      if (!preserve) setItem(session, runStorageKey, runId);
    }
    observedKey = next;
  };
  const milestones = new Set<string>();
  let lastScreen = '';
  let snapshot: (() => Promise<void>) | undefined;
  function flush(allowUnknownBuild = false) {
    if (stopped()) {
      reset();
      return;
    }
    void transport?.drain();
    if (!buildKnown && !allowUnknownBuild) return;
    if (!queue.length && !logs.length) {
      replayJournal();
      return;
    }
    if (!player) return;
    const base = { player, session: sid };
    const capturedBuild = { ...build };
    const capturedOverride = override;
    const capturedAt = Date.now();
    const vp = viewportClass(g.innerWidth ?? 1280);
    const entries: JournalEntry[] = [];
    for (const id of new Set(queue.map((e) => e.runId))) {
      const group = queue.filter((e) => e.runId === id).map((e) => e.event);
      for (let i = 0; i < group.length; i += 30)
        entries.push({
          id: randomId(),
          kind: 'events',
          data: { vp, started, e: group.slice(i, i + 30) },
          count: group.slice(i, i + 30).length,
          link: { ...base, runId: id },
          build: capturedBuild,
          override: capturedOverride,
          ...(runSource ? { runSource } : {}),
          at: capturedAt,
        });
    }
    for (const id of new Set(logs.map((e) => e.runId))) {
      const group = logs.filter((e) => e.runId === id);
      entries.push({
        id: randomId(),
        kind: 'logs',
        data: group,
        count: group.length,
        link: { ...base, runId: id },
        build: capturedBuild,
        override: capturedOverride,
        ...(runSource ? { runSource } : {}),
        at: capturedAt,
      });
    }
    const result = appendJournal(entries);
    if (result === 'full' || (preserve && result === 'unavailable')) {
      replayJournal();
      return;
    }
    queue.length = 0;
    logs.length = 0;
    if (result === 'saved') for (const entry of entries) void sendEntry(entry, generation);
    else {
      // Storage denied: retain the former best-effort async path without a local copy.
      const epoch = generation;
      void (identity?.ready ?? Promise.resolve())
        .then(async () => {
          if (epoch !== generation || stopped() || player !== base.player) return;
          for (const entry of entries) {
            if (epoch !== generation || stopped() || player !== base.player) return;
            await transport!.send(entry.kind, entry.data, entry.link, undefined, false, false, {
              build: entry.build,
              privacyOverride: entry.override,
              runSource: entry.runSource,
              at: entry.at,
            });
          }
        })
        .catch(() => {});
    }
  }
  const push = (event: Event): boolean => {
    if (stopped()) return false;
    syncRun();
    if (queue.length >= 40) return false;
    queue.push({ event, runId });
    if (queue.length >= 40) flush(true);
    return true;
  };
  if (!buildKnown && typeof fetch === 'function') {
    fetch(
      isSiteHost(globalThis.location?.hostname)
        ? `/${globalThis.location.pathname.split('/').filter(Boolean)[0]}/release.json?lab-client=0.4.8`
        : '/release.json?lab-client=0.4.8',
      { cache: 'no-store', credentials: 'omit' },
    )
      .then((r) => (r.ok ? r.json() : {}))
      .then((r: Record<string, unknown>) => {
        build = {
          ...(typeof r.commit === 'string' ? { c: r.commit.slice(0, 12) } : {}),
          ...(typeof r.framework === 'string' ? { hf: r.framework } : {}),
          ...(typeof r.app === 'string' ? { a: r.app } : {}),
        };
      })
      .catch(() => {})
      .finally(() => {
        buildKnown = true;
        flush();
      });
  }
  if (fresh) push(['start', 0]);
  const log = (level: 'error' | 'warn' | 'game', message: string) => {
    if (stopped() || logs.length >= 60) return;
    // Never read arbitrary console objects, browser headers, URLs with queries, or stacks.
    const cleaned = message
      .replace(/https?:\/\/[^\s]+/g, (url) => url.split(/[?#]/)[0] ?? '')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email removed]');
    syncRun();
    logs.push({ level, message: boundedLogMessage(cleaned), at: Date.now(), runId });
  };
  if (typeof g.addEventListener === 'function') {
    g.addEventListener('hf-lab-preference', () => {
      if (off || readLocal(RECORDING_OFF) === '1') {
        player = null;
        reset();
      } else activate();
    });
    g.addEventListener('storage', (event: StorageEvent) => {
      if (![offKey, overrideKey, RECORDING_OFF, PLAYER_KEY, null].includes(event.key)) return;
      off = readLocal(RECORDING_OFF) === '1' || getItem(local, offKey) === '1';
      override = getItem(local, overrideKey) === '1';
      if (off || readLocal(RECORDING_OFF) === '1') {
        player = null;
        reset();
      } else activate();
    });
    if (options.captureErrors !== false) {
      g.addEventListener('error', (e: ErrorEvent) => {
        push(['err', at(), errorLabel(e.error, e.filename, e.lineno, e.colno)]);
        log('error', e.message || errorLabel(e.error));
      });
      g.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
        push(['err', at(), errorLabel(e.reason)]);
        log(
          'error',
          e.reason instanceof Error
            ? e.reason.message
            : typeof e.reason === 'string'
              ? e.reason
              : errorLabel(e.reason),
        );
      });
      // One dispatcher per page prevents multiple game clients wrapping each other.
      const key = Symbol.for('hf-lab-console');
      const global = g as unknown as Record<symbol, Set<typeof log> | undefined>;
      let sinks = global[key];
      if (!sinks) {
        sinks = new Set();
        global[key] = sinks;
        for (const level of ['warn', 'error'] as const) {
          const original = console[level].bind(console);
          console[level] = (...args: unknown[]) => {
            original(...args);
            const message = args.filter((x): x is string => typeof x === 'string').join(' ');
            if (message) for (const sink of global[key] ?? []) sink(level, message);
          };
        }
      }
      sinks.add(log);
      const registeredSinks = sinks;
      cleanup.push(() => registeredSinks.delete(log));
    }
    let ended = false;
    g.addEventListener('pagehide', () => {
      if (!ended) ended = push(['end', at()]);
      void snapshot?.();
      flush(true);
    });
    g.document?.addEventListener('visibilitychange', () => {
      if (g.document.visibilityState === 'hidden') {
        void snapshot?.();
        flush(true);
      } else ended = false;
    });
    const flushTimer = setInterval(() => flush(), 20000);
    cleanup.push(() => clearInterval(flushTimer));
  }
  const setOff = (value: boolean) => {
    if (disposed) return;
    const wasDeferred = deferred;
    if (!value && deferred) {
      // Recheck the preserved identity and original session before writing anything.
      recordingStopped();
      if (preserve && preservationStatus !== 'existing-local') return;
      if (fresh) {
        sid = randomId();
        started = Date.now();
        setItem(session, sessionKey, `${sid}:${started}`);
      }
      if (storedRun === null || !preserve) setItem(session, runStorageKey, runId);
      acceptedSession = getItem(session, sessionKey);
      acceptedRun = getItem(session, runStorageKey);
      if (preserve && (acceptedSession !== `${sid}:${started}` || acceptedRun !== runId)) {
        preservationStatus = 'incompatible-session';
        return;
      }
      deferred = false;
    }
    // The menu switch and feedback checkbox are explicit opt-in, including DNT/GPC.
    if (!value) {
      override = true;
      setItem(local, overrideKey, '1');
    }
    off = value;
    setItem(local, offKey, value ? '1' : null);
    writeLocal(RECORDING_OFF, value ? '1' : null);
    if (value && preserve) {
      reset();
    } else if (value) {
      sid = randomId();
      started = Date.now();
      runId = randomId();
      setItem(session, sessionKey, `${sid}:${started}`);
      if (!preserve) setItem(session, runStorageKey, runId);
      player = null;
      writeLocal(PLAYER_KEY, null);
      reset();
      identity ??= identityBridge(onIdentity);
      identity.setOff(true);
    } else {
      activate();
      startTransport();
      identity?.setOff(false);
      if (wasDeferred) {
        if (fresh) push(['start', 0]);
        replayJournal();
        void snapshot?.();
      }
    }
    g.dispatchEvent?.(new Event('hf-lab-preference'));
  };
  const sendUnlinked = async (
    text: string,
    fallback?: string,
    capturedGeneration = generation,
  ): Promise<string> => {
    if (!checkRun(text)) throw new Error(runRefusal(text));
    const body = await gzip(text);
    if (body.size > RUN_LIMITS.compressedBytes) throw new Error(compressedRefusal(body.size));
    if (fallback && fallback !== text && (recordingStopped() || generation !== capturedGeneration))
      return sendUnlinked(fallback, fallback);
    // Explicit note-only feedback is independent of recording identity and its resets.
    // Legacy exports and optional full runs remain cancellable when recording closes.
    const upload = fallback === text ? undefined : new AbortController();
    if (upload) explicitUploads.add(upload);
    try {
      const res = await fetch(`${endpoint}/run`, {
        ...(upload ? { signal: upload.signal } : {}),
        method: 'POST',
        body,
        headers: { 'Content-Type': 'application/gzip' },
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      const reply = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (res.status !== 200 || !reply.id)
        throw new Error(reply.error ?? `The notebook answered ${res.status}.`);
      return reply.id;
    } catch (error) {
      if (fallback && upload?.signal.aborted) return sendUnlinked(fallback, fallback);
      throw error;
    } finally {
      if (upload) explicitUploads.delete(upload);
    }
  };

  const lab: Lab = {
    game,
    endpoint,
    get preservationStatus() {
      if (preserve) recordingStopped();
      return preservationStatus;
    },
    dispose() {
      disposed = true;
      reset();
      transport?.dispose();
      for (const stop of cleanup) stop();
    },
    build: () => build,
    setPersonaRecording(key) {
      if (disposed) return;
      if (key !== null && !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(key))
        throw new Error('Invalid persona recording key.');
      // Compatibility with older hosts: first-visit disclosure now covers linkage.
      // Discard obsolete per-person decisions silently; recording is the only gate.
      if (key && !preserve && !deferred) writeLocal(`hf-persona-recording:${key}`, null);
    },
    get personaRecordingAllowed() {
      return true;
    },
    allowPersonaRecording(_allow) {
      // Deprecated compatibility hook. Linkage follows the recording switch.
    },
    get eventsOn() {
      return !stopped();
    },
    get telemetryOn() {
      return !recordingStopped();
    },
    get personaRecordingRequired() {
      return false;
    },
    get playerId() {
      return stopped() ? null : player;
    },
    get privacySignalOn() {
      return privacySignal(g);
    },
    get privacyOverride() {
      return override;
    },
    setPrivacyOverride(value) {
      if (disposed) return;
      override = value;
      setItem(local, overrideKey, value ? '1' : null);
      if (off || readLocal(RECORDING_OFF) === '1') {
        player = null;
        reset();
      } else activate();
    },
    setEventsOff: setOff,
    setTelemetryOff: setOff,
    milestone(name) {
      if (milestones.has(name)) return;
      if (push(['ms', at(), name.slice(0, 80)])) milestones.add(name);
    },
    screen(name) {
      if (name === lastScreen) return;
      if (push(['scr', at(), name.slice(0, 80)])) lastScreen = name;
    },
    flush,
    log,
    trackRun(getRun, opts = {}) {
      let busy = false;
      let disposed = false;
      runKey = opts.runKey;
      syncRun();
      const take = async () => {
        if (busy || disposed || stopped()) return;
        busy = true;
        try {
          syncRun();
          const captured = player ? { player, session: sid, runId } : undefined;
          const generation = opts.runKey?.();
          const run = await getRun();
          if (run !== undefined && run !== null && !disposed && !stopped() && generation === opts.runKey?.())
            await transport!.send('run', run, captured);
          for (const line of opts.getLogs?.() ?? []) if (typeof line === 'string') log('game', line);
        } catch {
        } finally {
          busy = false;
        }
      };
      snapshot = take;
      const timer = setInterval(() => void take(), 60000);
      cleanup.push(() => {
        disposed = true;
        clearInterval(timer);
      });
      void (identity?.ready ?? Promise.resolve()).then(take);
      return () => {
        disposed = true;
        clearInterval(timer);
        if (snapshot === take) snapshot = undefined;
      };
    },
    captureSave(value) {
      if (stopped()) return;
      syncRun();
      const captured = player ? { player, session: sid, runId } : undefined;
      if (!stopped())
        void (identity?.ready ?? Promise.resolve())
          .then(() => transport!.send('save', value, captured))
          .catch(() => {});
    },
    async sendFeedback(note, options = {}) {
      if (options.sharePlay === true) setOff(false);
      await (identity?.ready ?? Promise.resolve());
      if (!deferred) syncRun();
      const text = note.trim().slice(0, 4000);
      const feedbackGeneration = generation;
      if (stopped()) {
        const extra = { note: text, name: options.name };
        const capturedGeneration = generation;
        const fallback = prepareRun(game, build, { feedbackOnly: true }, extra);
        let envelope = fallback;
        if (!recordingStopped() && options.run) {
          try {
            const candidate = prepareRun(game, build, options.run, extra);
            if ((await gzip(candidate)).size <= RUN_LIMITS.compressedBytes) envelope = candidate;
          } catch {
            /* A run export must never block the note. */
          }
        }
        return sendUnlinked(envelope, fallback, capturedGeneration);
      }
      try {
        if (options.run) await transport!.send('run', options.run);
        else if (snapshot && !options.noteOnly) {
          let timeout: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([
              snapshot(),
              new Promise<void>((resolve) => {
                timeout = setTimeout(resolve, 4000);
              }),
            ]);
          } finally {
            clearTimeout(timeout);
          }
        }
      } catch {
        /* A run export must never block the note. */
      }
      const fallback = prepareRun(game, build, { feedbackOnly: true }, { note: text, name: options.name });
      if (stopped() || generation !== feedbackGeneration) return sendUnlinked(fallback, fallback);
      try {
        return await transport!.send('note', { note: text }, undefined, options.name, true);
      } catch (error) {
        if (stopped() || generation !== feedbackGeneration) return sendUnlinked(fallback, fallback);
        throw error;
      }
    },
    async sendRun(run, extra = {}) {
      if (deferred) throw new Error('Lab recording is not enabled for this instance.');
      if (preserve && preservationStatus !== 'existing-local')
        throw new Error(`Lab preservation blocked: ${preservationStatus}.`);
      if (preserve && stopped()) throw new Error('Lab recording is off.');
      syncRun();
      if (!stopped()) {
        await (identity?.ready ?? Promise.resolve());
        const id = await transport!.send('run', run);
        if (extra.note || extra.name?.trim())
          await transport!.send(
            'note',
            { note: extra.note?.trim().slice(0, 4000) ?? '' },
            undefined,
            extra.name,
          );
        return id;
      }
      if (off || readLocal(RECORDING_OFF) === '1') throw new Error('Lab recording is off.');
      // Explicit legacy Send under a privacy signal remains a separate consented unlinked export.
      return lab.sendEnvelopeText(prepareRun(game, build, run, extra));
    },
    async sendEnvelopeText(text) {
      if (deferred) throw new Error('Lab recording is not enabled for this instance.');
      if (preserve && preservationStatus !== 'existing-local')
        throw new Error(`Lab preservation blocked: ${preservationStatus}.`);
      if (preserve && stopped()) throw new Error('Lab recording is off.');
      if (off || readLocal(RECORDING_OFF) === '1') throw new Error('Lab recording is off.');
      if (!stopped()) {
        const envelope = JSON.parse(text) as { run: unknown; note?: string; name?: string };
        return lab.sendRun(envelope.run, { note: envelope.note, name: envelope.name });
      }
      return sendUnlinked(text);
    },
    openSendDialog(opts) {
      openSendDialog({ ...opts, lab });
    },
  };
  return lab;
}

export * from './cast.ts';
export * from './life.ts';
export { claimCastChapterBatch, type LifeBatchPreparation } from './life.ts';
export { acceptPersonaBatch, closePersonaBranch } from './persona.ts';

export * from './persona-portable.ts';

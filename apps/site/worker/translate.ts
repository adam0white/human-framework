/** Opt-in host prototype. One atomic R2 object reserves spend BEFORE inference; failures are never refunded. */
import {
  CLAIRIC,
  CLEF,
  candidate,
  clairicInput,
  clefInput,
  type ListedAct,
  unsupportedText,
} from '../src/free-text/core.ts';
import type { Env } from './lab.ts';
import { admitDaily } from './wai-budget.ts';

export type TranslationEnv = Pick<Env, 'LAB' | 'AI'>;

const CAP = 25; // $1 lifetime allocation from the owner's $5 experiments budget.
const KEY = 'ai-budget/free-text-v1.json'; // Keep forever: deleting this counter resets the spend ceiling.
type Counter = {
  blocked?: boolean;
  count: number;
  day: string;
  daily: number;
  browsers: Record<string, number>;
  /** Random per-day salt; replaced with `addresses` when the UTC day changes. */
  salt?: string;
  /** Calls per 12-bit bucket of SHA-256(salt + address group). A bucket holds about a million IPv4 addresses. */
  addresses?: Record<string, number>;
};
/** The browser id is client-chosen; the address group (IPv4, IPv6 /48) bounds one sender below the daily total. */
const PER_ADDRESS = 3;
const PER_BROWSER = 10;
const DAILY = 10;
async function addressBucket(salt: string, address: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${address}`)),
  );
  return (((digest[0] ?? 0) << 4) | ((digest[1] ?? 0) >> 4)).toString(16).padStart(3, '0');
}
export async function reserveTranslation(
  bucket: Env['LAB'],
  browser: string,
  day: string,
  address: string,
): Promise<boolean> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const old = await bucket.get(KEY);
    let state: Counter = { count: 0, day, daily: 0, browsers: {} };
    if (old) {
      state = await old.json<Counter>();
      if (
        !Number.isInteger(state.count) ||
        state.count < 0 ||
        !Number.isInteger(state.daily) ||
        state.daily < 0 ||
        typeof state.day !== 'string' ||
        !state.browsers ||
        typeof state.browsers !== 'object'
      )
        return false;
    }
    if (state.blocked || state.count >= CAP) {
      // A finished counter keeps only its lifetime fields: the old day's salt, address buckets and browser ids go
      // on the first later-day call, as the privacy page promises. A lost race leaves it to the next call.
      if (old && state.day !== day)
        await bucket.put(
          KEY,
          JSON.stringify({
            count: state.count,
            ...(state.blocked ? { blocked: true } : {}),
            day,
            daily: 0,
            browsers: {},
          }),
          { onlyIf: { etagMatches: old.etag } },
        );
      return false;
    }
    // A counter from before per-address limits, or from an earlier day, starts a fresh salt for today.
    if (state.day !== day || typeof state.salt !== 'string' || !state.addresses)
      state = {
        ...state,
        ...(state.day !== day ? { daily: 0, browsers: {} } : {}),
        day,
        salt: [...crypto.getRandomValues(new Uint8Array(16))]
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(''),
        addresses: {},
      };
    const salt = state.salt as string;
    const addresses = state.addresses as Record<string, number>;
    const group = await addressBucket(salt, address);
    const used = state.browsers[browser] ?? 0;
    const fromAddress = addresses[group] ?? 0;
    if (
      !Number.isInteger(used) ||
      used < 0 ||
      used >= PER_BROWSER ||
      !Number.isInteger(fromAddress) ||
      fromAddress < 0 ||
      fromAddress >= PER_ADDRESS ||
      state.daily >= DAILY
    )
      return false;
    const next: Counter = {
      count: state.count + 1,
      day,
      daily: state.daily + 1,
      browsers: { ...state.browsers, [browser]: used + 1 },
      salt,
      addresses: { ...addresses, [group]: fromAddress + 1 },
    };
    const saved = await bucket.put(KEY, JSON.stringify(next), {
      onlyIf: old ? { etagMatches: old.etag } : { etagDoesNotMatch: '*' },
    });
    if (saved) return true;
  }
  return false;
}
async function stopTranslation(bucket: Env['LAB']): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const old = await bucket.get(KEY);
    if (!old) throw Error('Budget missing');
    const state = await old.json<Counter>();
    const saved = await bucket.put(KEY, JSON.stringify({ ...state, blocked: true }), {
      onlyIf: { etagMatches: old.etag },
    });
    if (saved) return;
  }
  throw Error('Budget busy');
}
export function translationRequest(
  value: unknown,
): { text: string; browser: string; acts: ListedAct[] } | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.text !== 'string' ||
    !v.text.trim() ||
    v.text.length > 400 ||
    typeof v.browser !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(v.browser) ||
    !Array.isArray(v.acts) ||
    v.acts.length < 1 ||
    v.acts.length > 32
  )
    return null;
  const acts: ListedAct[] = [];
  for (const item of v.acts) {
    if (!item || typeof item !== 'object') return null;
    const a = item as Record<string, unknown>;
    if (
      typeof a.id !== 'string' ||
      !/^[a-z0-9][a-z0-9:-]{0,59}$/.test(a.id) ||
      a.id === 'none' ||
      typeof a.label !== 'string' ||
      !a.label ||
      a.label.length > 120 ||
      acts.some((old) => old.id === a.id)
    )
      return null;
    acts.push({ id: a.id, label: a.label });
  }
  return { text: v.text.trim(), browser: v.browser, acts };
}
/** `address` is the caller's address group (IPv4 address or IPv6 /48); it is hashed with a daily salt, never stored. */
export async function translate(value: unknown, env: TranslationEnv, address: string) {
  const input = translationRequest(value);
  if (!input) return { status: 400, body: { error: 'Choose from the menu or shorten this request.' } };
  if (!env.AI) return { status: 503, body: { error: 'Translation is unavailable. The menu still works.' } };
  // candidate() refuses this text whatever the models answer, so do not spend a reservation on it.
  if (unsupportedText(input.text)) return { status: 200, body: { candidate: null } };
  if (!(await reserveTranslation(env.LAB, input.browser, new Date().toISOString().slice(0, 10), address)))
    return { status: 429, body: { error: 'Translation limit reached. Choose from the menu.' } };
  try {
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length + 1024;
    const admit = async (neurons: number) => {
      const day = new Date().toISOString().slice(0, 10);
      return (
        (await admitDaily(env.LAB, day, 'translator', neurons)) &&
        day === new Date().toISOString().slice(0, 10)
      );
    };
    const clefBody = clefInput(input.text, input.acts);
    const clairicBody = clairicInput(input.text);
    // Each call reserves on its own UTC day; failed and ambiguous calls retain reservations.
    if (!(await admit(Math.ceil((bytes(clefBody) * 21818) / 1e6))))
      return { status: 429, body: { error: 'Translation limit reached. Choose from the menu.' } };
    const clef = await env.AI.run(CLEF, clefBody);
    if (!(await admit(Math.ceil((bytes(clairicBody) * 9091 * 2) / 1e6))))
      return { status: 429, body: { error: 'Translation limit reached. Choose from the menu.' } };
    const clairic = await env.AI.run(CLAIRIC, clairicBody);
    return { status: 200, body: { candidate: candidate(input.text, input.acts, clef, clairic) } };
  } catch {
    // Circuit-break on every provider error, including actual usage limits. Manual review is required.
    await stopTranslation(env.LAB);
    return { status: 503, body: { error: 'Translation failed. Choose from the menu.' } };
  }
}

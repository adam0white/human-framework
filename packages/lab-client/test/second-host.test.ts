import { afterEach, expect, it, vi } from 'vitest';
import { identityBridge } from '../src/identity.ts';
import { isSiteHost, PERSONA_ORIGINS } from '../src/index.ts';

// The games site is served on play.adamwhite.work and on pocketpicnic.party (exact origin, no subdomains).
const LOOKALIKES = [
  'http://pocketpicnic.party',
  'https://pocketpicnic.party:8443',
  'https://pocketpicnic.party.evil.com',
  'https://evilpocketpicnic.party',
  'https://www.pocketpicnic.party',
  'https://pocketpicnic.partyy',
];
afterEach(() => vi.unstubAllGlobals());

it('counts the second host as a lab origin for the notice, navigation and persona handoff, exactly', () => {
  expect(PERSONA_ORIGINS.has('https://pocketpicnic.party')).toBe(true);
  for (const origin of LOOKALIKES) expect(PERSONA_ORIGINS.has(origin), origin).toBe(false);
});

it('looks up the per-game release.json on both hosts only', () => {
  expect(isSiteHost('play.adamwhite.work')).toBe(true);
  expect(isSiteHost('pocketpicnic.party')).toBe(true);
  for (const host of [
    'www.pocketpicnic.party',
    'pocketpicnic.party.evil.com',
    'evilpocketpicnic.party',
    'pocketpicnic.partyy',
    undefined,
  ])
    expect(isSiteHost(host), String(host)).toBe(false);
});

const bridgeOn = (origin: string): boolean => {
  const created = vi.fn(() => ({ contentWindow: { postMessage: vi.fn() }, addEventListener: vi.fn() }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
  vi.stubGlobal('location', { hostname: new URL(origin).hostname, origin });
  vi.stubGlobal('document', {
    readyState: 'complete',
    body: { append: vi.fn() },
    createElement: created,
    addEventListener: vi.fn(),
  });
  vi.stubGlobal('window', { addEventListener: vi.fn() });
  identityBridge(vi.fn());
  vi.unstubAllGlobals();
  return created.mock.calls.length > 0;
};

it('joins cross-game continuity on the second host and not on a lookalike', () => {
  expect(bridgeOn('https://pocketpicnic.party')).toBe(true);
  expect(bridgeOn('https://pass.adamwhite.work')).toBe(true);
  for (const origin of LOOKALIKES.filter((o) => o.startsWith('https://')))
    expect(bridgeOn(origin), origin).toBe(false);
});

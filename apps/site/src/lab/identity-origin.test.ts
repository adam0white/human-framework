import { expect, it } from 'vitest';
import { identityParentAllowed } from './identity-origin.ts';

it('admits the games site on both hosts and refuses lookalikes of the second host', () => {
  for (const origin of [
    'https://play.adamwhite.work',
    'https://pass.adamwhite.work',
    'https://pocketpicnic.party',
  ])
    expect(identityParentAllowed(origin), origin).toBe(true);
  for (const origin of [
    'http://pocketpicnic.party',
    'https://pocketpicnic.party:8443',
    'https://pocketpicnic.party.evil.com',
    'https://evilpocketpicnic.party',
    'https://www.pocketpicnic.party',
    'https://pocketpicnic.partyy',
    'https://pocketpicnic.party/',
    'https://POCKETPICNIC.PARTY',
    'null',
  ])
    expect(identityParentAllowed(origin), origin).toBe(false);
});

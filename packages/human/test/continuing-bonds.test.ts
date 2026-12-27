/** Thirty-two bereavements followed by eighty living acquaintances.
 * A repeated loss report and its correction should not erase a family. */
import { expect, test } from 'vitest';
import { deceasedIds, markDeceased, seedTie, socialOwner } from '../src/social/social.ts';
import { percept, person, socialContext } from './w2-fixture.ts';

function community(lost = 32) {
  const p = person(),
    a = p.actor;
  for (let i = 0; i < lost; i++) {
    seedTie(a, { otherId: `lost${i}`, familiarity: i === 0 ? 1 : 0.2, roles: i === 0 ? ['parent'] : [] });
    markDeceased(a, `lost${i}`, i);
  }
  for (let i = 0; i < 80; i++) seedTie(a, { otherId: `known${i}`, familiarity: i / 100 });
  return p;
}
test('thirty-two continuing bonds leave all eighty live slots available', () => {
  const p = community(),
    a = p.actor;
  const living = () => a.social.relationships.filter((r) => r.deceasedAt === undefined).length;
  expect([living(), deceasedIds(a).length]).toEqual([80, 32]);
  expect(socialOwner.validate(a.social)).toEqual([]);
  seedTie(a, { otherId: 'new', familiarity: 1 });
  expect(living()).toBe(80);
  expect(a.social.relationships.some((r) => r.otherId === 'known0')).toBe(false);
  expect(deceasedIds(a)).toHaveLength(32);
  expect(a.social.relationships.find((r) => r.otherId === 'lost0')).toMatchObject({
    roles: ['parent', 'deceased'],
    deceasedAt: 0,
  });
});
test('overflow makes room for a live tie, preserving kin and the newest evidence', () => {
  const { actor } = community(42);
  expect(actor.social.relationships).toHaveLength(112);
  const lost = deceasedIds(actor);
  expect(lost).toHaveLength(32);
  expect(lost).toContain('lost0');
  expect(lost).toContain('lost41');
});
test('a confirmed sighting reclaims an active place and preserves the corrected tie', () => {
  const p = community();
  const news = p.actor.social.relationships.find((r) => r.otherId === 'lost1');
  if (!news) throw Error('lost report');
  news.deathReport = { reporter: 'letter', evidenceId: 'note' };
  const { state } = socialOwner.receive(
    p.actor.social,
    {
      kind: 'attended',
      percept: percept('gate', { actorId: 'lost1', occurredAt: 501, channel: 'saw', witnessedAlive: true }),
    },
    { ...socialContext(p), at: 501 },
  );
  expect(state.relationships.find((r) => r.otherId === 'lost1')).toMatchObject({
    roles: [],
    lastInteraction: 501,
  });
  expect(state.relationships.filter((r) => r.deceasedAt === undefined)).toHaveLength(80);
  expect(state.relationships.filter((r) => r.deceasedAt !== undefined)).toHaveLength(31);
  expect(socialOwner.validate(state)).toEqual([]);
});

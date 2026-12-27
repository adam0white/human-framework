/** A death inside a run ends the spouse's marriage at once; knowing of it, and grief, need received news. */
import { expect, test } from 'vitest';
import { exportRun, inspect, replay, step } from '../src/index.ts';
import type { Input } from '../src/run-schema.ts';
import { actor, authoredPerson, MINUTE, need, START, setup } from './support.ts';

test('an actual death widows the living spouse without inventing death knowledge', () => {
  const ada = authoredPerson('ada', 'Ada'),
    bora = authoredPerson('bora', 'Bora', 'male');
  ada.state.bonds = {
    courtships: [],
    marriages: [{ spouseId: 'bora', since: START - 1, mourningDays: 130 }],
  };
  bora.state.bonds = { courtships: [], marriages: [{ spouseId: 'ada', since: START - 1, mourningDays: 4 }] };
  bora.state.relationships = [
    {
      otherId: 'ada',
      affection: 0.9,
      trust: 0.8,
      respect: 0.7,
      familiarity: 1,
      roles: ['spouse'],
      ledger: 0,
      lastInteraction: START,
    },
  ];
  const run = setup([ada, bora, authoredPerson('cem', 'Cem', 'male')]);
  const at = START + 10 * MINUTE;
  need(step(run, { until: at - 1, inputs: [] }));
  const cem = actor(run, 'cem').bonds;
  const priorMarriages = actor(run, bora.id).bonds.marriages;
  const death: Input<'lifecycle.received'> = {
    id: 'host:ada-died',
    at,
    source: { type: 'host', id: 'world' },
    kind: 'lifecycle.received',
    payload: {
      type: 'death',
      person: { kind: 'actor', id: 'ada' },
      basis: { evidence: { kind: 'evidence', id: 'ada-death' }, worldRevision: 0 },
    },
  };
  need(step(run, { until: at, inputs: [death] }));
  expect(actor(run).body.alive).toBe(false);
  const widowed = actor(run, 'bora').bonds;
  expect(widowed.marriages[0]).toMatchObject({ spouseId: 'ada', endedAt: at, end: 'widowed' });
  expect(widowed.mourning).toEqual({ forId: 'ada', since: at, until: at + 4 * 86_400_000 });
  expect(actor(run, 'cem').bonds).toStrictEqual(cem);
  // Widowhood is a fact about the bond. Knowing of the death needs news.
  expect(actor(run, 'bora').social.relationships[0]?.deceasedAt).toBeUndefined();
  const news: Input<'death.heard'> = {
    id: 'host:bora-told',
    at: at + MINUTE,
    source: { type: 'host', id: 'world' },
    kind: 'death.heard',
    payload: { person: 'bora', deceased: 'ada', reporter: 'world', evidenceId: 'heard:ada-death' },
  };
  const held = () =>
    need(
      inspect(run, {
        perspective: { kind: 'person', observer: news.payload.person },
        people: [news.payload.person],
        select: [],
        lifecycle: { kind: 'person', query: { kind: 'held-family', person: news.payload.person } },
      }),
    ).lifecycle;
  const beforeNews = held();
  expect(beforeNews?.basis === 'held-evidence' && beforeNews.marriages).toStrictEqual(priorMarriages);
  need(step(run, { until: at + MINUTE, inputs: [news] }));
  expect(held()).toMatchObject({ marriages: [{ end: 'widowed', endedAt: news.at }] });
  const heard = actor(run, 'bora');
  expect(heard.social.relationships[0]?.deceasedAt).toBe(at + MINUTE);
  expect(heard.affect.emotions.some((emotion) => emotion.id === 'grief' && emotion.targetId === 'ada')).toBe(
    true,
  );
  expect(heard.memory.episodes.some((episode) => episode.targetId === 'ada' && episode.valence < 0)).toBe(
    true,
  );
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

test('death ends further daily reviews and chronicle closes, including a report on the day boundary', () => {
  for (const at of [START + MINUTE, 86400000]) {
    const run = setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora')]);
    const death: Input<'lifecycle.received'> = {
      id: 'news',
      at,
      kind: 'lifecycle.received',
      source: { type: 'host', id: 'world' },
      payload: {
        type: 'death',
        person: { kind: 'actor', id: 'ada' },
        basis: { worldRevision: 0, evidence: { kind: 'evidence', id: 'died' } },
      },
    };
    const result = need(step(run, { until: 2 * 86400000 + 1, inputs: [death] }));
    const later = result.events.filter(
      (e) => e.at >= at && (e.data.kind === 'day-closed' || e.data.kind === 'review'),
    );
    expect(later.filter((e) => e.person === 'ada').map((e) => e.data.kind)).toEqual([]);
    expect(later.some((e) => e.person === 'bora' && e.data.kind === 'day-closed')).toBe(true);
    const archive = exportRun(run);
    expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
  }
});

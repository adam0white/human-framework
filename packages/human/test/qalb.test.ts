import { expect, it } from 'vitest';
import { exportRun, inspect } from '../src/index.ts';
import { qalbReading } from '../src/qalb.ts';
import type { ActorState, Lexicon } from '../src/run-schema.ts';
import { need, setup } from './support.ts';

it('attributes retained evidence and keeps the three trust stores separate without mutation', () => {
  const actor = {
    id: 'a',
    rng: { a: 1, b: 2, c: 3, d: 4 },
    memory: { episodes: [{ id: 'e0', kind: 'told' }], gists: [], sourceTrust: { teller: 0.8 } },
    conscience: { norms: [{ normId: 'honesty', standing: 'forbidden', conviction: 0.9 }] },
    affect: { mood: { valence: -0.7, arousal: 0.2 } },
    social: { relationships: [{ otherId: 'neighbor', trust: 0.5 }] },
    will: { voices: [{ voiceId: 'advisor', trust: 0.1 }] },
  } as unknown as ActorState;
  const lex: Lexicon = {
      names: { neighbor: 'Sam', advisor: 'Mum', teller: 'Lee' },
      roles: {},
      actions: {},
      prefer: 'name',
    },
    before = JSON.stringify(actor);
  const rows = qalbReading(actor, [], lex);
  expect(rows.find((r) => r.facet === 'attention')?.evidence).toContain('memory:e0:told');
  expect(rows.find((r) => r.facet === 'held-norm')?.evidence).toContain('norm:honesty');
  expect(rows.filter((r) => r.facet === 'trust').map((r) => r.evidence[0])).toEqual([
    'social.relationships:neighbor',
    'will.voices:advisor',
    'memory.sourceTrust:teller',
  ]);
  expect(
    rows
      .filter((r) => r.facet === 'trust')
      .map((r) => r.text)
      .join(' '),
  ).toContain('advising voice Mum');
  const row = rows[0];
  if (!row) throw new Error('Missing row');
  row.evidence.push('changed');
  expect(JSON.stringify(actor)).toBe(before);
});

it('admits attributed descriptions only for the host and leaves the archive unchanged', () => {
  const run = setup();
  const before = exportRun(run);
  const request = { people: ['ada'], select: ['qalb'] as const };
  const report = need(inspect(run, { ...request, perspective: { kind: 'host' } }));
  const part = report.people[0]?.parts[0];
  if (part?.select !== 'qalb') throw new Error('Missing reading');
  expect(new Set(part.value.map((row) => row.facet))).toEqual(
    new Set(['attention', 'held-norm', 'mood', 'trust']),
  );
  expect(part.value.find((r) => r.facet === 'attention')).toMatchObject({
    category: 'no-retained-evidence',
    evidence: ['memory.episodes', 'memory.gists'],
  });
  expect(part.value.every((row) => row.evidence.length > 0 && row.sources.length > 0)).toBe(true);
  expect(inspect(run, { ...request, perspective: { kind: 'person', observer: 'ada' } })).toMatchObject({
    ok: false,
    error: { path: '$.select' },
  });
  expect(exportRun(run)).toEqual(before);
});

import { expect, it } from 'vitest';
import { bodyOwner } from '../src/body/body.ts';
import { createRng } from '../src/core/random.ts';
import { exportRun, replay, step } from '../src/index.ts';
import { canMarry, kinship, partneringOwner, widowhoodMortality } from '../src/partnering/partnering.ts';
import type { Input, KinSnapshot, PartneringContext, Run } from '../src/run-schema.ts';
import { actor, authoredPerson, exampleSpec, need, START, setup } from './support.ts';
import { effective, frame, initial } from './w1-fixture.ts';
import { person } from './w2-fixture.ts';

const snapshot: KinSnapshot = {
  at: 0,
  kinRevision: 0,
  hash: '0'.repeat(64),
  roles: [],
  marriages: [],
  scope: {
    id: 's',
    people: [
      { kind: 'entity', id: 'a' },
      { kind: 'entity', id: 'b' },
    ],
    at: 0,
    kinRevision: 0,
    premiseIds: [],
    degrees: 'source-two-step',
    completeness: 'partial',
    basis: { kind: 'evidence', id: 'e' },
  },
  unresolved: [{ kind: 'entity', id: 'missing' }],
};
it('preserves direct kin precedence and does not certify an incomplete negative', () => {
  expect(kinship(snapshot, 'a', 'b').kind).toBe('unknown');
  const direct = {
    ...snapshot,
    roles: [
      {
        id: 'gp',
        from: { kind: 'entity' as const, id: 'a' },
        to: { kind: 'entity' as const, id: 'b' },
        role: 'grandparent' as const,
        basis: { kind: 'evidence' as const, id: 'e' },
      },
    ],
  };
  expect(kinship(direct, 'a', 'b')).toEqual({ kind: 'known', value: 'grandparent' });
});
it('applies factual widowhood once and does not infer death knowledge', () => {
  const state = { courtships: [], marriages: [{ spouseId: 'b', since: -1, mourningDays: 130 }] };
  const ctx: PartneringContext = {
    ...frame(),
    life: { bornAt: -30 * 365.25 * 86400000, sex: 'female' },
    body: bodyOwner.initialize(initial(), frame()).state,
    custom: {
      id: 'c',
      minAgeYears: 18,
      forbiddenKin: [],
      guardianForBride: false,
      mourningDays: { widow: 130, widower: 0 },
      maxSpouses: 1,
      pairing: 'any',
      provenance: { kind: 'authored-world', author: 'test', ruleId: 'c', edition: '1' },
      engineeringPremises: [],
    },
    rng: {
      words: createRng(1),
      identity: {
        id: 'a',
        seed: 1,
        uniformDraws: 12,
        initializationDraws: 12,
        origin: { runSeed: 1, person: 'a' },
      },
    },
    actors: [],
  };
  const input = {
    type: 'death' as const,
    person: { kind: 'actor' as const, id: 'b' },
    basis: { evidence: { kind: 'evidence' as const, id: 'death' }, worldRevision: 0 },
  };
  delete ctx.custom;
  const a = partneringOwner.receive(state, input, ctx),
    b = partneringOwner.receive(a.state, input, { ...ctx, at: 100 });
  expect(b.state).toEqual(a.state);
  expect(a.state.mourning?.until).toBe(130 * 86400000);
  expect(widowhoodMortality(a.state, 'female', 0, effective.builtins.PARTNERING_DEFAULTS)).toBe(1.41);
  expect(a.effects.appraisals).toEqual([]);
});

it('normalizes only received family approval with the original sign and bounded strength law', () => {
  const approval = {
    kind: 'family-approval' as const,
    voiceId: 'received-relative',
    approval: 0.8,
    acceptOfferId: 'accept',
    declineOfferId: 'decline',
    evidenceId: 'received-evidence',
    adviceId: 'received-advice',
  };
  const context = frame();
  const before = structuredClone({ approval, context });
  expect(partneringOwner.familyVoice(approval, context)).toEqual({
    voiceId: 'received-relative',
    affordanceId: 'accept',
    strength: 0.4,
    adviceId: 'received-advice',
  });
  expect(partneringOwner.familyVoice({ ...approval, approval: -0.6 }, context)).toEqual({
    voiceId: 'received-relative',
    affordanceId: 'decline',
    strength: 0.3,
    adviceId: 'received-advice',
  });
  expect(partneringOwner.familyVoice({ ...approval, approval: 3 }, context)?.strength).toBe(1);
  expect(partneringOwner.familyVoice({ ...approval, approval: 0 }, context)).toBeNull();
  expect(partneringOwner.familyVoice({ ...approval, approval: Number.NaN }, context)).toBeNull();
  expect({ approval, context }).toEqual(before);
});

it('requires custom only for marriage and preserves missing kin as unknown', () => {
  const a = person().actor,
    b = structuredClone(a);
  b.id = 'other';
  const context: PartneringContext = {
    ...frame(),
    life: a.life,
    body: a.body,
    actors: [a, b],
    rng: person().cursor,
  };
  const basis = { evidence: { kind: 'evidence' as const, id: 'received' }, worldRevision: 0 };
  const partners = [
    { kind: 'actor' as const, id: a.id },
    { kind: 'actor' as const, id: b.id },
  ] as const;
  context.person = a.id;
  expect(
    partneringOwner.receive(
      a.bonds,
      { type: 'courtship-meeting', partners, quality: 1, actionReceipt: 'meeting', basis },
      context,
    ).state.courtships,
  ).toHaveLength(1);
  expect(() =>
    partneringOwner.receive(
      a.bonds,
      {
        type: 'marriage',
        customId: 'custom',
        kinScopeId: 'scope',
        consents: [
          { person: partners[0], stance: 'consented', basis: { kind: 'evidence', id: 'a-consents' } },
          { person: partners[1], stance: 'consented', basis: { kind: 'evidence', id: 'b-consents' } },
        ],
        partners,
        guardian: { kind: 'known', stance: 'consented', basis: { kind: 'evidence', id: 'guardian' } },
        basis,
      },
      context,
    ),
  ).toThrow('missing admitted marriage custom');
  const custom = {
    id: 'custom',
    minAgeYears: 18,
    forbiddenKin: [],
    guardianForBride: false,
    mourningDays: { widow: 130, widower: 0 },
    maxSpouses: 1,
    pairing: 'any' as const,
    provenance: { kind: 'authored-world' as const, author: 'test', ruleId: 'custom', edition: '1' },
    engineeringPremises: [],
  };
  expect(
    canMarry(a, b, 0, custom, {
      kind: 'known',
      stance: 'consented',
      basis: { kind: 'evidence', id: 'guardian' },
    }),
  ).toEqual({
    kind: 'unknown',
    missing: [
      { kind: 'person', id: a.id },
      { kind: 'person', id: b.id },
    ],
  });
});

it('marries only on the attested consent of both spouses, which a guardian cannot supply', () => {
  const evidence = (id: string) => ({ kind: 'evidence' as const, id });
  const ref = (id: string) => ({ kind: 'actor' as const, id });
  const couple = () => {
    const spec = exampleSpec();
    spec.definitions.marriageCustoms = [
      {
        id: 'custom',
        minAgeYears: 18,
        forbiddenKin: [],
        guardianForBride: true,
        mourningDays: { widow: 130, widower: 0 },
        maxSpouses: 1,
        pairing: 'opposite-sex',
        provenance: { kind: 'authored-world', author: 'test', ruleId: 'custom', edition: '1' },
        engineeringPremises: [],
      },
    ];
    spec.lifecycle.kinScopes = [
      {
        id: 'scope',
        people: [
          { kind: 'entity', id: 'ada' },
          { kind: 'entity', id: 'bora' },
        ],
        at: START,
        kinRevision: 0,
        premiseIds: [],
        degrees: 'source-two-step',
        completeness: 'complete-for-source-degrees',
        basis: evidence('kin'),
      },
    ];
    return setup([authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora', 'male')], spec);
  };
  type Marriage = Extract<Input<'lifecycle.received'>['payload'], { type: 'marriage' }>;
  const says = (id: string, stance: 'consented' | 'refused' = 'consented') => ({
    person: ref(id),
    stance,
    basis: evidence(`${id}:${stance}`),
  });
  const ordinary: Marriage['guardian'] = { kind: 'known', stance: 'consented', basis: evidence('guardian') };
  const marry = (run: Run, consents: Marriage['consents'], guardian: Marriage['guardian'] = ordinary) =>
    step(run, {
      until: START,
      inputs: [
        {
          id: 'host:marriage',
          at: START,
          source: { type: 'host', id: 'world' },
          kind: 'lifecycle.received',
          payload: {
            type: 'marriage',
            partners: [ref('ada'), ref('bora')],
            customId: 'custom',
            kinScopeId: 'scope',
            guardian,
            consents,
            basis: { evidence: evidence('wedding'), worldRevision: 0 },
          },
        },
      ],
    });
  const refused: Marriage['consents'][] = [
    [says('ada', 'refused'), says('bora')],
    [says('ada'), says('bora', 'refused')],
    [says('bora'), says('bora')],
    [says('ada'), says('cem')],
  ];
  for (const consents of refused) {
    const run = couple();
    const before = exportRun(run).hashes.current;
    expect(marry(run, consents)).toMatchObject({
      ok: false,
      error: { message: "marriage requires both spouses' own consent" },
    });
    expect(exportRun(run).hashes.current).toBe(before);
  }
  const retry = couple();
  const both: Marriage['consents'] = [says('ada'), says('bora')];
  const checkpoint = exportRun(retry).hashes.full;
  const substitute = {
    kind: 'substitute',
    id: 'delegate',
    recognition: evidence('appointment'),
    basis: evidence('decision'),
    stance: 'consented',
  } as const;
  const noGuardian = { kind: 'known', stance: 'none', basis: evidence('absence') } as const;
  expect(marry(retry, both, noGuardian)).toMatchObject({
    ok: false,
    error: { message: 'marriage pending recognized-substitute' },
  });
  expect(marry(retry, both, { kind: 'unknown' })).toMatchObject({
    ok: false,
    error: { message: 'marriage pending guardian-evidence' },
  });
  expect(marry(retry, both, { ...substitute, id: 'ada' }).ok).toBe(false);
  expect(marry(retry, both, { ...substitute, stance: 'refused' }).ok).toBe(false);
  expect(marry(retry, [says('ada', 'refused'), says('bora')], substitute).ok).toBe(false);
  expect(exportRun(retry).hashes.full).toBe(checkpoint);
  need(marry(retry, both, substitute));
  const recognized = exportRun(retry);
  expect(need(replay(recognized)).fullHash).toBe(recognized.hashes.full);
  need(marry(couple(), both, { ...noGuardian, stance: 'refused-unjustly' }));
  const run = couple();
  need(marry(run, [says('bora'), says('ada')]));
  expect(actor(run, 'ada').bonds.marriages).toMatchObject([{ spouseId: 'bora' }]);
  expect(actor(run, 'bora').bonds.marriages).toMatchObject([{ spouseId: 'ada' }]);
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
});

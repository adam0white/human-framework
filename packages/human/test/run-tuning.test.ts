/** SCOPE: authored run coefficients change scoring without switching off faculties; defaults retain their own provenance. */
import { expect, test } from 'vitest';
import { createPerson, createRun, exportRun, replay, restoreRun, step } from '../src/index.ts';
import { accepted, numericalPerson, numericalSpec, PERSON } from './run-numerical-fixture.ts';
import {
  actor,
  authoredPerson,
  exampleOffers,
  exampleSpec,
  freshHost,
  MINUTE,
  need,
  openingInputs,
  START,
  serve,
  setup,
} from './support.ts';

test('run tuning records effective leaves and preserves deterministic assent and replay', () => {
  const spec = numericalSpec(2);
  spec.tuning = {
    will: { temperature: 0 },
    planning: { depth: 3 },
    cognition: { needScale: 2, effortScale: 2 },
  };
  const run = accepted(createRun(spec));
  accepted(createPerson(run, numericalPerson(2)));
  accepted(step(run, { until: 1000, inputs: [] }));
  const archive = exportRun(run);
  expect(archive.initial.effective.builtins.COGNITION_DEFAULTS.needScale).toBe(2);
  expect(archive.initial.effective.builtins.COGNITION_DEFAULTS.effortScale).toBe(2);
  expect(archive.current.people[PERSON]?.will.temperature).toBe(0);
  expect(
    archive.initial.parameterProvenance.find(
      (p) => p.path.kind === 'tuning' && p.path.field === 'cognition' && p.path.coefficient === 'needScale',
    )?.status,
  ).toBe('authored-tuning');
  expect(
    archive.initial.parameterProvenance.find(
      (p) => p.path.kind === 'tuning' && p.path.field === 'planning' && p.path.coefficient === 'presentBias',
    )?.status,
  ).toBe('provisional-unfitted');
  expect(exportRun(accepted(restoreRun(archive)))).toEqual(archive);
  expect(accepted(replay(archive)).fullHash).toBe(archive.hashes.full);
  const control = accepted(createRun(numericalSpec(2)));
  accepted(createPerson(control, numericalPerson(2)));
  accepted(step(control, { until: 1000, inputs: [] }));
  expect(exportRun(control).initial.effective.builtins.COGNITION_DEFAULTS.needScale).toBe(4);
  expect(createRun({ ...spec, tuning: { cognition: { needScale: 0 } } }).ok).toBe(false);
  const stochastic = accepted(createRun({ ...numericalSpec(2), tuning: { will: { temperature: 0.4 } } }));
  accepted(createPerson(stochastic, numericalPerson(2)));
  expect(exportRun(stochastic).current.people[PERSON]?.will.temperature).toBe(0.4);
  function effort(tuned: boolean) {
    const spec = exampleSpec();
    if (tuned) spec.tuning = { will: { temperature: 0 }, cognition: { effortScale: 2 } };
    const run = setup([authoredPerson('ada', 'Ada')], spec);
    const result = need(
      step(run, {
        until: START,
        inputs: openingInputs([{ id: 'ada', offers: exampleOffers('ada', ['work', 'wait']) }]),
      }),
    );
    const event = result.events.find((e) => e.data.kind === 'decision');
    if (event?.data.kind !== 'decision') throw new Error('missing actual assent');
    const term = event.data.decision.considered
      .find((c) => c.action === 'work')
      ?.terms.find((t) => t.source === 'effort');
    if (!term) throw new Error('missing effort term');
    return term.value;
  }
  expect(effort(true)).toBeCloseTo(2 * effort(false), 12);
});

test('prompt recurrence is off by default and returns only at an authored rate', () => {
  const refused = (echoRate: number) =>
    createRun({ ...exampleSpec(), tuning: { promptings: { echoRate } } }).ok === false;
  expect([0, 0.05, 0.1, 0.15].some(refused)).toBe(false);
  expect([-0.01, 0.01, 0.2].every(refused)).toBe(true);

  function live(reading: 'none' | 'fault', echoRate?: number) {
    const spec = exampleSpec();
    spec.definitions.norms = [
      {
        id: 'no-idling',
        label: 'no idling',
        standing: 'forbidden',
        sources: [{ kind: 'assumption', ref: 'authored test rule' }],
        provenance: { kind: 'authored-world', author: 'test', ruleId: 'no-idling', edition: '1' },
        exemptions: [],
      },
    ];
    if (echoRate !== undefined) spec.tuning = { promptings: { echoRate } };
    const ada = authoredPerson('ada', 'Ada');
    ada.state.needs = { ...ada.state.needs, leisure: 0.3 };
    ada.state.promptings = { reading, responses: [] };
    ada.state.heldNorms = [
      {
        normId: 'no-idling',
        standing: 'forbidden',
        conviction: 0.8,
        provenance: { kind: 'authored-world', author: 'test', ruleId: 'no-idling', edition: '1' },
      },
    ];
    const run = setup([ada], spec);
    const offers = exampleOffers('ada', ['wait', 'rest']).map((offer) =>
      offer.id === 'rest'
        ? {
            ...offer,
            norms: [{ normId: 'no-idling', relation: 'violates' as const }],
            expected: { ...offer.expected, needs: { leisure: 0.6 } },
          }
        : offer,
    );
    serve(
      run,
      freshHost(),
      new Map([['ada', offers]]),
      START + 4 * 60 * MINUTE,
      openingInputs([{ id: 'ada', offers }]),
    );
    const archive = exportRun(run);
    expect(need(replay(archive)).fullHash).toBe(archive.hashes.full);
    const lived = actor(run);
    return {
      choices: lived.trace.map((decision) => decision.chosenAction),
      echoed: lived.trace.some((decision) =>
        decision.considered.some((option) => option.terms.some((term) => term.source === 'promptings:echo')),
      ),
      guilty: lived.affect.emotions.some((emotion) => emotion.id === 'guilt'),
      noticed: lived.promptings.recent.length,
      rate: archive.initial.effective.promptings.echoRate,
    };
  }
  const plain = live('none');
  expect(plain).toMatchObject({ rate: 0, echoed: false, guilty: false });
  expect(plain.noticed).toBeGreaterThan(0);
  // By default the `fault` reading differs only in appraisal: guilt at the thought, the same choices.
  expect(live('fault')).toEqual({ ...plain, guilty: true });
  expect(live('fault', 0)).toEqual({ ...plain, guilty: true });
  const recurring = live('fault', 0.1);
  expect(recurring).toMatchObject({ rate: 0.1, echoed: true, guilty: true });
  expect(recurring.noticed).toBeGreaterThan(plain.noticed);
});

/** SCOPE: resolving one actor's real pending action must not repeat another
 * actor's unchanged reached-hazard probes. The changed activity still invalidates
 * its own physical conditions, and the complete export replays exactly.
 */
import { expect, it, vi } from 'vitest';
import { advanceHazard, evaluateCell, newHazard, rebaseHazard } from '../src/body/span.ts';
import { exportRun, replay, step } from '../src/index.ts';
import { probePhysiology, reachedHazardsQuiet } from '../src/run-advance.ts';
import { readKernel } from '../src/run-kernel.ts';
import { OWNERS } from '../src/run-owners.ts';
import { benchRun } from './run-bench-fixture.ts';
import { accepted, sleepOffer } from './run-numerical-fixture.ts';

it('reuses quiet actors when a pending action changes another actor at the same clock', () => {
  // Both actors sit quietly with low sleep pressure. Their unarmed doze
  // channels require an owner probe, so the cheap rate check alone cannot
  // pass this control if the per-actor cache is missing.
  const run = benchRun(2, ({ state }) => {
    state.body.sleepPressure = 0.1;
    state.body.sleepDebtHours = 0;
  });
  const waiting = accepted(
    step(run, {
      until: 1,
      inputs: [
        {
          id: 'sleep-offers',
          at: 1,
          source: { type: 'host', id: 'numerical-host' },
          kind: 'offers.received',
          payload: { person: 'numerical-person', revision: 1, offers: [sleepOffer()] },
        },
        {
          id: 'choose-sleep',
          at: 1,
          source: { type: 'host', id: 'numerical-host' },
          kind: 'decision.requested',
          payload: { person: 'numerical-person', reason: 'sleep', treatment: 'ordinary', offerRevision: 1 },
        },
      ],
    }),
  );
  if (waiting.boundary.type !== 'world-required') throw new Error('Expected actual sleep request');
  const request = waiting.boundary.requests[0];
  if (request?.kind !== 'action' || request.stage !== 'start') throw new Error('Expected sleep start');
  const before = exportRun(run);
  const { current: paused, parameters } = readKernel(run);
  for (const c of paused.continuations) {
    const actor = paused.people[c.person];
    if (!actor) throw new Error('Expected a paused actor');
    expect(reachedHazardsQuiet(actor, c, paused.at, parameters.effective)).toBe(false);
  }
  const probe = vi.spyOn(OWNERS.body, 'advance');
  try {
    accepted(
      step(run, {
        until: 1,
        inputs: [
          {
            id: 'sleep-accepted',
            at: 1,
            source: { type: 'host', id: 'numerical-host' },
            kind: 'action.resolved',
            payload: {
              requestId: request.id,
              requestHash: request.requestHash,
              person: request.person,
              activityId: request.activityId,
              stage: 'start',
              worldRevision: request.worldRevision,
              disposition: 'accepted',
              observations: [],
            },
          },
        ],
      }),
    );
    expect(probe).toHaveBeenCalled();
    expect(probe.mock.calls.every(([, context]) => context.person === 'numerical-person')).toBe(true);
    const current = exportRun(run).current;
    expect(current.people.p1?.body).toEqual(before.current.people.p1?.body);
    expect(current.people['numerical-person']?.activity?.id).toBe(request.activityId);
  } finally {
    probe.mockRestore();
  }
  const archive = exportRun(run);
  expect(accepted(replay(archive)).fullHash).toBe(archive.hashes.full);
});

it('reports a reached threshold at the current clock without integrating a future interval', () => {
  const hazard = {
    ...newHazard({ kind: 'mortality', channelId: 'death' }, 0, 'condition', 'a'.repeat(64)),
    acceptedIntegral: 1,
    threshold: { exponentialBudget: 1, drawOrdinal: 12, allocatedAtMs: 0 },
  };
  let evaluations = 0;
  const reached = advanceHazard(hazard, 0, 0, () => {
    evaluations++;
    return 1;
  });
  expect(reached.boundary).toEqual({ key: hazard.key, at: 0, operation: 'fire' });
  expect(evaluations).toBe(0);
});

it('keeps an elapsed onset through zero-time revalidation with zero instantaneous rate', () => {
  const unarmed = newHazard({ kind: 'crisis', channelId: 'onset' }, 0, 'open', 'a'.repeat(64));
  const cell = {
    originMs: 0,
    leftOffsetMinutes: 0,
    rightOffsetMinutes: 8192 / 60000,
    coefficients: [0, 0, 1e-9, 0, 0] as [number, number, number, number, number],
    estimatedError: 0,
  };
  const hazard = { ...unarmed, activeIntegralCell: cell, acceptedIntegral: 1e-9, acceptedThroughMs: 8192 };
  // At 0 the trial cell extends into the future. At 1 the integral is
  // already positive even if a point sample no longer sees pressure.
  expect(advanceHazard(hazard, 0, 0, () => 0).boundary).toBeNull();
  const event = advanceHazard(hazard, 0, 8192, () => 0);
  expect(event.boundary).toMatchObject({ at: 1, operation: 'allocate' });
  expect(advanceHazard(event.hazard, 1, 1, () => 0).boundary).toEqual(event.boundary);
  const closed = rebaseHazard(event.hazard, 1, 'closed', 'a'.repeat(64));
  expect(advanceHazard(closed, 1, 1, () => 0).boundary).toBeNull();
});

it('checks the current integral and same-clock eligibility against the full owner probe', () => {
  const run = benchRun(1);
  accepted(step(run, { until: 1, inputs: [] }));
  const { current, parameters } = readKernel(run);
  const c = current.continuations[0],
    actor = current.people['numerical-person'];
  const h = c?.life.hazards[0];
  if (!c || !actor || !h?.activeIntegralCell || !h.threshold) throw new Error('Expected an armed life cell');
  const at = current.at;
  const inspect = (state = actor, continuation = c) => {
    const before = structuredClone([state, continuation]);
    const quiet = reachedHazardsQuiet(state, continuation, at, parameters.effective);
    const full = probePhysiology(
      { ...current, people: { [state.id]: state }, continuations: [continuation] },
      at,
      current.cursor.fidelity,
      parameters.effective,
      parameters.hash,
      { [state.id]: [] },
      { [state.id]: [] },
      OWNERS,
    );
    expect([state, continuation]).toStrictEqual(before);
    return { quiet, hazard: full.boundaries.find((b) => b.kind === 'hazard')?.boundary };
  };
  const prefix = evaluateCell(h.activeIntegralCell, at),
    threshold = h.threshold;
  expect(prefix).toBeLessThan(h.acceptedIntegral);
  const withThreshold = (exponentialBudget: number) => ({
    ...c,
    life: {
      ...c.life,
      hazards: [{ ...h, threshold: { ...threshold, exponentialBudget } }, ...c.life.hazards.slice(1)],
    },
  });
  expect(inspect(actor, withThreshold((prefix + h.acceptedIntegral) / 2))).toEqual({
    quiet: true,
    hazard: undefined,
  });
  expect(inspect(actor, withThreshold(prefix))).toMatchObject({
    quiet: false,
    hazard: { at, operation: 'fire', key: h.key },
  });
  const elapsed = {
    ...c.crisis.hazard,
    activeIntegralCell: h.activeIntegralCell,
    acceptedIntegral: h.acceptedIntegral,
    acceptedThroughMs: h.acceptedThroughMs,
  };
  expect(inspect(actor, { ...c, crisis: { ...c.crisis, hazard: elapsed } })).toMatchObject({
    quiet: false,
    hazard: { at, operation: 'allocate', key: { kind: 'crisis' } },
  });
  const upset = { ...actor, affect: { ...actor.affect, mood: { ...actor.affect.mood, valence: -0.9 } } };
  expect(inspect(upset)).toMatchObject({
    quiet: false,
    hazard: { at, operation: 'allocate', key: { kind: 'crisis' } },
  });
  // A mood that is quiet in isolation can still face onset from retained distress.
  // Compare both sides to the full owner with an authored, naturally decaying emotion.
  const named = benchRun(1, ({ state }) => {
    state.affect.emotions = [
      { id: 'distress', intensity: 0.5, cause: 'loss', since: 0, halfLifeMs: 3600000 },
    ];
  });
  accepted(step(named, { until: at, inputs: [] }));
  const other = readKernel(named).current;
  const person = other.people[actor.id],
    prior = other.continuations[0];
  if (!person || !prior) throw new Error('Expected the actor with retained distress');
  expect(inspect(person, prior)).toEqual({ quiet: true, hazard: undefined });
  const low = { ...person, affect: { ...person.affect, mood: { ...person.affect.mood, valence: -0.2 } } };
  expect(inspect(low, prior)).toMatchObject({
    quiet: false,
    hazard: { at, operation: 'allocate', key: { kind: 'crisis' } },
  });
  const unarmed = { ...c, doze: { ...c.doze, hazard: { ...c.doze.hazard, threshold: null } } };
  expect(inspect(actor, unarmed)).toMatchObject({
    quiet: false,
    hazard: { at, operation: 'allocate', key: { kind: 'doze' } },
  });
});

it('refuses repeated shortening before commit and can retry the same batch', () => {
  const run = benchRun(1);
  accepted(step(run, { until: 1, inputs: [] }));
  const before = exportRun(run);
  const original = OWNERS.body.advance;
  const probe = vi.spyOn(OWNERS.body, 'advance').mockImplementation((state, ctx) => {
    const output = original(state, ctx);
    return ctx.to - ctx.from > 1 ? { ...output, nextBoundary: ctx.to - 1 } : output;
  });
  const batch = { until: 1000, inputs: [] };
  try {
    expect(step(run, batch)).toMatchObject({ ok: false, error: { code: 'limit-exceeded' } });
    expect(exportRun(run)).toStrictEqual(before);
  } finally {
    probe.mockRestore();
  }
  expect(accepted(step(run, batch)).at).toBe(batch.until);
  const archive = exportRun(run);
  expect(accepted(replay(archive)).fullHash).toBe(archive.hashes.full);
});

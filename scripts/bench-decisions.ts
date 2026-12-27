/** Control for docs/decision-evidence.md. One boundary per branch, no sampled population claims. */

import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import {
  authoredPerson,
  exampleOffers,
  exampleSpec,
  MINUTE,
  need,
  openingInputs,
  START,
} from '../packages/human/examples/minimal.ts';
import {
  type ChoiceBoundary,
  compareChoices,
  createPerson,
  createRun,
  type DeepReadonly,
  exportRun,
  forkRun,
  type Input,
  probeChoice,
  restoreRun,
  step,
} from '../packages/human/src/index.ts';
import { RUN_ENGINE } from '../packages/human/src/run-engine.ts';

const pairs = [
  ['delivery', 'repair'],
  ['flour', 'oil'],
  ['for-ada', 'for-jon'],
] as const;
function pair(seed: number) {
  const person = authoredPerson('ada', 'Ada');
  person.state.retention.trace = 0;
  const live = need(createRun(exampleSpec(seed)));
  need(createPerson(live, person));
  const other = forkRun(live);
  const resumed = need(restoreRun(JSON.parse(JSON.stringify(exportRun(live)))));
  const at = START + (seed % 4) * 15 * MINUTE;
  const base = exampleOffers('ada', ['work'])[0];
  const pair = pairs[seed % 3];
  assert(base && pair);
  const errands = [
    ...pair,
    'salt',
    'butter',
    'parcels',
    'rope',
    'ticket',
    'coal',
    'lamp',
    'water',
    'fish',
    'linen',
  ];
  const offers = errands.map((id) => ({ ...base, id, label: id }));
  const silent = forkRun(live);
  function start(run: typeof live, to?: string) {
    const inputs: Input[] = [
      ...openingInputs([{ id: 'ada', offers }]).map((input) => ({ ...input, at })),
      {
        kind: 'suggestion.received',
        at,
        id: 'advise',
        source: { type: 'voice', id: 'player' },
        payload: {
          person: 'ada',
          received: {
            kind: 'ordinary',
            suggestion: { adviceId: 'advice', voiceId: 'player', affordanceId: to, strength: 0.6 },
          },
        },
      },
    ];
    if (!to) inputs.pop();
    const reached = need(step(run, { until: at, inputs }));
    assert.equal(reached.boundary.type, 'world-required');
    return exportRun(run);
  }
  const left = start(live, pair[0]),
    right = start(other, pair[1]),
    control = start(resumed, pair[0]);
  const quiet = need(probeChoice(start(silent), 0));
  const removed = [left, right].map((archive) =>
    need(probeChoice(archive, 0, { sources: ['suggestion:player'] })),
  );
  const agrees = removed.filter(
    (p) => p.removedTerms > 0 && isDeepStrictEqual(p.without, quiet.boundary.selection),
  ).length;
  const switched = removed.filter((p) => p.changedProposal).length;
  assert.equal(control.hashes.full, left.hashes.full);
  assert.deepEqual(need(compareChoices(left, control)), { matched: 1, difference: null });
  for (const archive of [left, right]) {
    const events = archive.current.events.filter((e) => e.data.kind === 'decision');
    assert.equal(events.length, 1);
    const choice = events[0]?.data;
    assert(choice?.kind === 'decision');
    assert.equal(choice.decision.considered.length, 12);
    assert.deepEqual(choice.decision.considered.map((o) => o.affordanceId).sort(), [...errands].sort());
  }
  const d = need(compareChoices(left, right)).difference;
  if (!d) return { seed, at, agrees, switched, changed: false, attributed: false };
  const { left: a, right: b } = d;
  if (!a || !b || a.at !== at || b.at !== at || d.kind !== 'choice')
    return { seed, at, agrees, switched, changed: true, attributed: false };
  type Row = DeepReadonly<ChoiceBoundary>;
  const nonsuggestion = (c: Row) =>
    c.decision.considered.map((q) => ({
      id: q.affordanceId,
      veto: q.vetoed,
      terms: q.terms.filter((t) => !t.source.startsWith('suggestion:')),
    }));
  const outranks = (one: Row, two: Row) => {
    const id = one.decision.chosenAffordanceId;
    const other = two.decision.chosenAffordanceId;
    const chosen = one.decision.considered.find((c) => c.affordanceId === id);
    const second = one.decision.considered.find((c) => c.affordanceId === other);
    return !!(
      chosen &&
      second &&
      chosen.terms.some((t) => t.source === 'suggestion:player' && t.value > 0) &&
      chosen.utility > second.utility &&
      one.selection.proposed === id
    );
  };
  return {
    seed,
    at,
    agrees,
    switched,
    changed: true,
    attributed:
      isDeepStrictEqual(nonsuggestion(a), nonsuggestion(b)) &&
      isDeepStrictEqual(a.before, b.before) &&
      a.selection.draw === b.selection.draw &&
      outranks(a, b) &&
      outranks(b, a),
  };
}
const outcomes = Array.from({ length: 20 }, (_, n) => pair(n + 1));
const changed = outcomes.filter((r) => r.changed);
const unresolved = changed.filter((r) => !r.attributed);
const times = new Set(changed.map((r) => r.at / MINUTE));
const silentMatches = outcomes.reduce((n, r) => n + r.agrees, 0);
const flips = outcomes.reduce((n, r) => n + r.switched, 0);
const go = silentMatches === 40 && changed.length >= 10 && times.size >= 3 && !unresolved.length;
console.log(
  JSON.stringify(
    {
      engine: RUN_ENGINE,
      unchangedControls: 20,
      silentMatches,
      flips,
      changes: changed.length,
      times: [...times],
      unresolved,
      go,
    },
    null,
    2,
  ),
);
if (!go) process.exitCode = 1;

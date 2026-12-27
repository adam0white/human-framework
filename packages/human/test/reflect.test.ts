import { expect, test } from 'vitest';
import { exportRun, replay, step } from '../src/index.ts';
import { promptingTerms, rehearsePrompts } from '../src/promptings/promptings.ts';
import {
  actionRequest,
  actor,
  authoredPerson,
  exampleOffers,
  MINUTE,
  need,
  openingInputs,
  resolutionInput,
  START,
  setup,
} from './support.ts';
import { frame } from './w2-fixture.ts';

function evening(style: 'accounting' | 'ruminating' | 'none') {
  const p = authoredPerson('ada', 'Ada');
  p.state.review = { style, atMsOfDay: START + MINUTE };
  p.state.promptings = {
    reading: 'intrusion',
    responses: [{ id: 'r', kind: 'redirect', practice: 0.1, lastUsedAt: START }],
  };
  p.state.agenda.commitments = [
    {
      id: 'evening',
      kind: 'abstain',
      actions: [],
      violatedBy: ['work'],
      from: START,
      until: START + 30 * MINUTE,
      importance: 0.05,
    },
  ];
  const [work] = exampleOffers('ada', ['work']);
  if (!work) throw Error('work');
  work.tags = ['temptation'];
  work.expected.material = 100;
  const run = setup([p]);
  const request = actionRequest(
    need(step(run, { until: START, inputs: openingInputs([{ id: 'ada', offers: [work] }]) })),
    'start',
  );
  need(
    step(run, {
      until: START,
      inputs: [resolutionInput(request, 0, { disposition: 'accepted', observations: [] })],
    }),
  );
  const before = actor(run).promptings;
  need(step(run, { until: START + 2 * MINUTE, inputs: [] }));
  const after = actor(run).promptings;
  const archive = exportRun(run);
  expect(need(replay(archive)).fullHash).toEqual(archive.hashes.full);
  return { before, after };
}
test('a reviewed response changes the next matching conflict without fabricating another use', () => {
  const { before, after } = evening('accounting');
  expect(before.recent.at(-1)).toMatchObject({
    action: 'work',
    opposedBy: 'abstain:evening',
    reading: 'intrusion',
    outcome: 'assented',
    responseId: 'r',
  });
  expect(after.recent.at(-1)?.reviewedAt).toBe(START + MINUTE);
  expect(after.responses).toEqual(before.responses);
  expect(rehearsePrompts(after, START + 3 * MINUTE)).toBeUndefined();
  const value = (s: typeof after, action: string) =>
    promptingTerms(
      s,
      {
        action,
        desperation: 0,
        tags: [],
        terms: [
          { source: 'habit', value: 0.65 },
          { source: 'abstain:evening', value: -0.1 },
        ],
      },
      frame(START + 2 * MINUTE),
    ).find((t) => t.source === 'promptings:turn')?.value ?? 0;
  expect(value(after, 'work')).toBeLessThan(value(before, 'work'));
  expect(value(after, 'stay')).toBe(value(before, 'stay'));
  for (const style of ['ruminating', 'none'] as const)
    expect(evening(style).after.recent.at(-1)?.reviewedAt).toBeUndefined();
});

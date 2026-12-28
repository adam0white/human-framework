import { expect, test } from 'vitest';
import { bodyForecastFor, bodyForecastTerm } from '../src/prospection/forecast.ts';
import { offer, person } from './w2-fixture.ts';

test('forecast is a pure conditional projection and requires an authored follow-on', () => {
  const p = person();
  const plain = offer('climb', {
    durationMs: 7200000,
    demands: { effort: 0.8, focus: 0, mode: 'awake', requires: {} },
  });
  const ctx = { ...p.frame, ...p.bodyProjection };
  expect(bodyForecastFor(p.actor.body, plain, ctx)).toEqual([]);
  expect(bodyForecastTerm(p.actor.body, plain, ctx)).toBeUndefined();
  const route = {
    ...plain,
    expected: { ...plain.expected, followedBy: [{ label: 'return', durationMs: 7200000, effort: 0.7 }] },
  };
  const before = structuredClone([p.actor.body, route, ctx]);
  const first = bodyForecastFor(p.actor.body, route, ctx);
  expect(first).toEqual(bodyForecastFor(p.actor.body, route, ctx));
  expect(first).toHaveLength(2);
  expect([p.actor.body, route, ctx]).toStrictEqual(before);
});

test('the owner span cap counts the current action before follow-ons', () => {
  const p = person(),
    activity = offer('long-day');
  const followedBy = Array.from({ length: 5 }, (_, i) => ({
    label: `leg-${i}`,
    durationMs: 60000,
    effort: 0.4,
  }));
  const spans = bodyForecastFor(
    p.actor.body,
    { ...activity, expected: { ...activity.expected, followedBy } },
    { ...p.frame, ...p.bodyProjection },
  );
  expect(spans.map((s) => s.label)).toEqual([activity.label, 'leg-0', 'leg-1', 'leg-2']);
});

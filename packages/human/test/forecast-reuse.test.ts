import { expect, test } from 'vitest';
import { bodyOwner, forecastsAt } from '../src/body/body.ts';
import type { BodyForecastLoad } from '../src/run-schema.ts';
import { person } from './w2-fixture.ts';

const hour = 3_600_000;
function leg(durationMs: number, effort = 0.56, focus = 0.38, label = 'Walk'): BodyForecastLoad {
  return { label, durationMs, load: { mode: 'awake', effort, focus } };
}

test('every alternative keeps its own extrema, labels and exact endpoint', () => {
  const p = person();
  const frame = { ...p.frame, ...p.bodyProjection };
  const body = { ...p.actor.body, hydration: 0.09, satiety: 0.18 };
  const before = structuredClone([body, frame]);
  const project = forecastsAt(body, frame);
  const load = leg(hour / 4, 0.42, 0.52, 'Load');
  const walk = leg(7 * hour);
  const route = [load, walk];
  function check() {
    const original = structuredClone(route);
    expect(project(route)).toStrictEqual(bodyOwner.forecast(body, route, frame));
    expect(route).toStrictEqual(original);
  }
  // Reuse a route array. Shorten and lengthen it across a store floor.
  for (const end of [7 * hour, 9 * hour, hour, 9 * hour - 1, 9 * hour + 1, 0]) {
    walk.label = `Return by ${end}`;
    walk.durationMs = end;
    check();
  }
  walk.durationMs = 3 * hour;
  load.load.effort = 0.02;
  check();
  load.durationMs++;
  check();
  walk.load.focus = 0.83;
  check();
  walk.load.mode = 'sleep';
  check();
  expect([body, frame]).toStrictEqual(before);
});

test('a reused prefix counts towards the same numerical limit', () => {
  const p = person();
  const frame = { ...p.frame, ...p.bodyProjection, at: 8 * hour };
  const body = {
    ...p.actor.body,
    fitness: 0.35,
    hydration: 0.72,
    satiety: 0.5,
    exertion: 0.04,
    bladder: { fill: 0.16, pending: 0 },
  };
  const project = forecastsAt(body, frame);
  const route = (hours: number) => [
    leg(4 * hour, 0.42, 0.52),
    leg(4 * hour, 0.04, 0.02),
    leg(3 * hour, 0.8, 0.9),
    leg(hours * hour),
  ];
  const shorter = bodyOwner.forecast(body, route(9), frame);
  const longer = bodyOwner.forecast(body, route(10), frame);
  expect(shorter.ok).toBe(true);
  expect(longer).toMatchObject({
    ok: false,
    error: { code: 'limit-exceeded', message: expect.stringContaining('numerical work') },
  });
  expect(project(route(9))).toStrictEqual(shorter);
  expect(project(route(10))).toStrictEqual(longer);
  expect(project(route(9))).toStrictEqual(shorter);
});

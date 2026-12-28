import { expect, test } from 'vitest';
import {
  considerWork,
  newExperience,
  readExperience,
  rememberExperience,
  type WorkOffer,
  workWindow,
} from '../src/index.ts';

const hour = 3_600_000;
const request: WorkOffer = {
  actionId: 'repair',
  requester: 'bora',
  effort: 1,
  focus: 0.8,
  benefit: 0.3,
  cost: 0.1,
  outsideOption: 0.1,
  durationMs: hour,
  availableMs: hour,
};

test('a willing worker protects time even at the highest benefit. A review spends nothing', () => {
  const worker = newExperience(0);
  const before = structuredClone(worker);
  const offer = { ...request, benefit: 1 };
  const first = considerWork(worker, offer);
  expect(first.decision).toBe('accept');
  for (const priority of ['care', 'commitment', 'rest'] as const) {
    expect(considerWork(worker, { ...offer, priority })).toMatchObject({
      decision: 'defer',
      reason: priority,
    });
  }
  expect(considerWork(worker, { ...offer, availableMs: hour - 1 })).toMatchObject({
    decision: 'defer',
    reason: 'time',
  });
  expect(considerWork(worker, offer)).toEqual(first);
  expect(worker).toStrictEqual(before);
});

test('work and exposure delay the same request. Changing the hazard alone need not be enough', () => {
  const rested = {
    thermal: 0,
    protein: 1,
    variety: 1,
    sleepQuality: 1,
    workload: 0,
    noise: 0,
    danger: 0,
    autonomy: 1,
    companionship: 1,
  };
  const week = 7 * 24 * hour;
  const start = rememberExperience(newExperience(0), 0, 'shifts', {
    kind: 'conditions',
    conditions: { ...rested, sleepQuality: 0.2, workload: 1, noise: 1, danger: 1 },
  });
  expect(considerWork(start, request).decision).toBe('accept');
  const tired = readExperience(start, week);
  const dangerous = { ...request, risk: 1 };
  const light = { ...dangerous, effort: 0, focus: 0 };
  expect(considerWork(tired, request)).toMatchObject({ decision: 'defer', reason: 'strain' });
  expect(considerWork(tired, light)).toMatchObject({ decision: 'defer', reason: 'risk' });
  expect(considerWork(tired, dangerous)).toMatchObject({ decision: 'defer', reason: 'combined' });
  const relief = rememberExperience(tired, week, 'relief', { kind: 'conditions', conditions: rested });
  expect(considerWork(relief, dangerous).decision).toBe('defer');
  expect(considerWork(readExperience(relief, week * 2), dangerous).decision).toBe('accept');
});

test('pressure changes the answer for this requester alone. Repair can restore willingness', () => {
  const pressure = { kind: 'encounter', other: 'bora', help: 0, control: 1, repaired: 0 } as const;
  const wary = rememberExperience(newExperience(0), 0, 'pressure', pressure);
  expect(considerWork(wary, request)).toMatchObject({ decision: 'decline', reason: 'relationship' });
  expect(considerWork(wary, { ...request, requester: 'eve' }).decision).toBe('accept');
  const repaired = rememberExperience(wary, hour, 'returned-tools', {
    ...pressure,
    help: 1,
    control: 0,
    repaired: 1,
  });
  expect(considerWork(repaired, request).decision).toBe('accept');
});

test('two objections that jointly tip the answer have no single decisive cause', () => {
  const purpose = {
    kind: 'purpose',
    purpose: 'retire-engine',
    actions: ['replace'],
    conflicts: ['repair'],
    importance: 0.5,
  } as const;
  const harm = { kind: 'encounter', other: 'bora', help: -0.3, control: 0, repaired: 0 } as const;
  const held = rememberExperience(newExperience(0), 0, 'goal', purpose);
  const hurt = rememberExperience(newExperience(0), 0, 'breach', harm);
  const both = rememberExperience(held, 0, 'breach', harm);
  expect(considerWork(held, request)).toMatchObject({ decision: 'decline', reason: 'preference' });
  const better = { ...request, benefit: 0.38 };
  expect(considerWork(held, better).decision).toBe('accept');
  expect(considerWork(hurt, better).decision).toBe('accept');
  expect(considerWork(both, better)).toMatchObject({ decision: 'decline', reason: 'combined' });
  expect(considerWork(both, request)).toMatchObject({ decision: 'decline', reason: 'preference' });
});

test('a utility tie cannot buy assent. An actual success changes only the practised task', () => {
  const tied = { ...request, benefit: 0.4, cost: 0.3 };
  const worker = newExperience(0);
  expect(considerWork(worker, tied)).toMatchObject({ decision: 'decline', reason: 'alternative', margin: 0 });
  const trained = rememberExperience(worker, hour, 'job', {
    kind: 'practice',
    action: 'repair',
    outcome: 1,
    difficulty: 0.9,
    danger: 0,
  });
  expect(considerWork(trained, tied).decision).toBe('accept');
  expect(considerWork(trained, { ...tied, actionId: 'carry' }).decision).toBe('decline');
});

test('invalid requests fail before a reply, even if care would have ruled out work', () => {
  const worker = newExperience(1);
  for (const bad of [
    { durationMs: 0 },
    { availableMs: -1 },
    { durationMs: 0.5 },
    { availableMs: Number.MAX_SAFE_INTEGER },
    { effort: 1.1 },
    { risk: -0.1 },
    { focus: NaN },
    { cost: Infinity },
    { outsideOption: -1 },
    { benefit: 2 },
    { requester: 'self' },
    { tags: [''] },
    { priority: 'unknown' },
  ]) {
    expect(() => considerWork(worker, { ...request, priority: 'care', ...bad } as WorkOffer)).toThrow(
      RangeError,
    );
  }
  expect(considerWork(worker, request).decision).toBe('accept');
});

test('a protected interval allows a shorter errand. Overlaps cannot create a second free hour', () => {
  const days = {
    now: 0,
    until: 9 * hour,
    durationMs: 2 * hour,
    protectedTime: [
      { from: 2 * hour, until: 4 * hour, priority: 'care' },
      { from: hour, until: 3 * hour, priority: 'commitment' },
      { from: 5 * hour, until: 7 * hour, priority: 'rest' },
    ],
  } as const;
  const window = workWindow(days);
  expect(window).toEqual({ availableMs: hour, priority: 'commitment', nextAt: 7 * hour });
  expect(considerWork(newExperience(0), { ...request, durationMs: days.durationMs, ...window }).reason).toBe(
    'commitment',
  );
  expect(workWindow({ ...days, durationMs: hour })).toEqual({ availableMs: hour, nextAt: 0 });
  expect(workWindow({ ...days, until: 9 * hour - 1 }).nextAt).toBeNull();
  expect(workWindow({ ...days, now: 7 * hour }).nextAt).toBe(7 * hour);
  expect(workWindow({ ...days, now: 7 * hour, until: 7 * hour })).toEqual({ availableMs: 0, nextAt: null });
  expect(() => workWindow({ ...days, protectedTime: [{ from: 99, until: 99, priority: 'care' }] })).toThrow(
    RangeError,
  );
  expect(() => workWindow({ ...days, now: -98, until: Number.MAX_SAFE_INTEGER })).toThrow(RangeError);
});

test('work windows agree with a minute-by-minute search that never joins fragments of free time', () => {
  const protectedTime = [
    { from: 15, until: 20, priority: 'rest' },
    { from: 9, until: 11, priority: 'commitment' },
    { from: 9, until: 11, priority: 'care' },
    { from: -3, until: 2, priority: 'commitment' },
    { from: 11, until: 14, priority: 'rest' },
    { from: 5, until: 6, priority: 'care' },
    { from: 4, until: 8, priority: 'commitment' },
  ] as const;
  const minute = 60_000;
  const until = 24;
  for (let now = 0; now < until; now++) {
    const free = Array.from({ length: until - now }, (_, i) =>
      protectedTime.some((p) => now + i >= p.from && now + i < p.until) ? 'X' : '.',
    ).join('');
    for (const length of [1, 2, 3, 5]) {
      const periods = protectedTime.map((p) => ({ ...p, from: p.from * minute, until: p.until * minute }));
      const search = {
        now: now * minute,
        until: until * minute,
        durationMs: length * minute,
        protectedTime: periods,
      };
      const offset = free.indexOf('.'.repeat(length));
      const actual = workWindow(search);
      expect(actual.nextAt).toBe(offset < 0 ? null : (now + offset) * minute);
      expect(actual.availableMs).toBe(`${free}X`.indexOf('X') * minute);
      expect(workWindow({ ...search, protectedTime: periods.reverse() })).toEqual(actual);
    }
  }
});

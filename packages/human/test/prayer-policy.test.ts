import { expect, test } from 'vitest';
import { inMakruhTime, prayerWindows } from '../src/agenda/prayer.ts';

// Unequal day-to-day dawn times and a nonzero epoch reveal a projection that
// accidentally reuses today's dawn or treats wall times as absolute instants.
const minute = 60_000;
const start = 7 * 86_400_000;
const day = {
  dayIndex: 7,
  start,
  windows: [],
  prayers: {
    fajrMs: 283 * minute,
    sunriseMs: 371 * minute,
    dhuhrMs: 759 * minute,
    asrMs: 961 * minute,
    maghribMs: 1157 * minute,
    ishaMs: 1231 * minute,
  },
  nextFajrMs: 281 * minute,
};
test('all five windows follow the supplied table through tomorrow’s dawn', () => {
  const minutes = (ms: number) => (ms - start) / minute;
  expect(prayerWindows(day).map((c) => [c.label, minutes(c.from), minutes(c.until)])).toEqual([
    ['Fajr', 283, 371],
    ['Dhuhr', 759, 961],
    ['Asr', 961, 1157],
    ['Maghrib', 1157, 1231],
    ['Isha', 1231, 1721],
  ]);
  expect(() => prayerWindows({ ...day, nextFajrMs: undefined })).toThrow(/next supplied dawn/);
});
test('the three approximate intervals include their start and exclude their end', () => {
  for (const [from, until] of [
    [371, 391],
    [749, 759],
    [1137, 1157],
  ] as const) {
    const at = (n: number, d = 0) => inMakruhTime(start + n * minute + d, day);
    expect([at(from, -1), at(from), at(until, -1), at(until)]).toEqual([false, true, true, false]);
  }
});

import { expect, it } from 'vitest';
import { crossing, pottery } from './questions.ts';

it('can wait, walk around, wade or turn the delivery down as the opportunities change', () => {
  const wet = crossing(true, true, false);
  expect(wet.decision).toBe('wait');
  expect(wet.selected?.steps[0]?.id).toBe('boat');
  expect(wet.selected?.expectedUtility).toBe(4);
  expect(crossing(true, false, false).selected?.steps[0]?.id).toBe('bridge');
  expect(crossing(false, false, true).selected?.steps[0]?.id).toBe('ford');
  const declined = crossing(true, true, true);
  expect(declined.decision).toBe('decline');
  expect(declined.selected).toBeNull();
  expect(declined.alternatives.every((p) => p.expectedUtility < 0)).toBe(true);
});
it('one contradictory firing takes away the confident suggestion', () => {
  expect(pottery('blue', false).reading.support).toBeGreaterThan(0);
  expect(pottery('white', false).reading.support).toBeLessThan(0);
  expect(pottery('blue', true).reading.support).toBe(0);
  expect(pottery('white', true).reading.support).toBe(0);
});

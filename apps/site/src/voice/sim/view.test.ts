import { expect, it } from 'vitest';
import { toldLine } from './view.ts';

it('hides a bare proposition and stays fast on a long run of colons', () => {
  expect(toldLine('hacer says halil:should:see-doctor is so', {})).toBeUndefined();
  expect(toldLine('hacer says riza is lazy', { hacer: 'Hacer', riza: 'Rıza' })).toBe(
    'Hacer says Rıza is lazy.',
  );
  const start = performance.now();
  expect(toldLine(`says :${':'.repeat(100_000)}`, {})).toBeDefined();
  expect(performance.now() - start).toBeLessThan(500);
});

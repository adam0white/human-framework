import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { hashCanonical } from '../src/run-canonical.ts';

const reference = (domain: string, part: unknown) =>
  createHash('sha256')
    .update(JSON.stringify([domain, part]), 'utf8')
    .digest('hex');

it('matches Node’s own SHA-256 at every padding length and on long text', () => {
  for (let length = 0; length < 200; length += 1) {
    const text = 'x'.repeat(length);
    expect(hashCanonical('length', text)).toBe(reference('length', text));
  }
  let seed = 7;
  let long = '';
  for (let i = 0; i < 60_000; i += 1) {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    long += String.fromCodePoint(32 + (seed % 0x7a0));
  }
  expect(hashCanonical('long', long)).toBe(reference('long', long));
});

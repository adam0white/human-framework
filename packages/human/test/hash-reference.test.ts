import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { digestForRuntime, hashCanonical } from '../src/run-canonical.ts';

const reference = (domain: string, part: unknown) =>
  createHash('sha256')
    .update(JSON.stringify([domain, part]), 'utf8')
    .digest('hex');

it('matches Node’s own SHA-256 at every padding length and on long text', () => {
  const portable = digestForRuntime({});
  const compare = (domain: string, text: string) => {
    const expected = reference(domain, text);
    expect(hashCanonical(domain, text)).toBe(expected);
    expect(portable(JSON.stringify([domain, text]))).toBe(expected);
  };
  for (let length = 0; length < 200; length += 1) {
    compare('length', 'x'.repeat(length));
  }
  let seed = 7;
  let long = '';
  for (let i = 0; i < 60_000; i += 1) {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    long += String.fromCodePoint(32 + (seed % 0x7a0));
  }
  compare('long', long);
  compare('astral', '🫖\n\udfff');
});

it('keeps the same bytes when a host shim cannot supply the synchronous digest', () => {
  const text = 'hello 🌙';
  const expected = createHash('sha256').update(text).digest('hex');
  const unavailable = () => {
    throw new Error('unavailable');
  };
  for (const getBuiltinModule of [unavailable, () => undefined, () => ({ hash: () => 'not supported' })]) {
    expect(digestForRuntime({ process: { getBuiltinModule } })(text)).toBe(expected);
  }
});

/** SCOPE: an incremental dictionary must reproduce the bytes of a fresh one.
 * Validate structure identity by the decoded entries as well as the IDs. */
import { expect, test } from 'vitest';
import { ListPacker, unpackList } from '../src/run-copy-pack.ts';

test('different reference vectors can occupy one bucket, before and after restore', () => {
  // The scalars have the same IDs as their values. Multiplication by 8191
  // sends [0, 1, 0] and [0, 0, 8191] to the same lookup bucket.
  const sequence: unknown[] = Array.from({ length: 8192 }, (_, i) => i);
  sequence.push([1, 0], [0, 8191]);
  const packer = new ListPacker();
  const before = packer.pack(sequence);
  const [a, b] = before.items.slice(-2);
  expect(a).not.toBe(b);
  const resumed = ListPacker.from(JSON.parse(JSON.stringify(before)));
  sequence.push([0, 8191], [1, 0], [0, 8191], [1, 0]);
  const packed = resumed.pack(sequence);
  expect(packed.items.slice(-4)).toEqual([b, a, b, a]);
  expect(unpackList(packed).slice(-6)).toEqual(sequence.slice(-6));
  const text = JSON.stringify(packed);
  expect(JSON.stringify(packer.pack(sequence))).toBe(text);
  expect(JSON.stringify(new ListPacker().pack(sequence))).toBe(text);
});

test('a repeated shape with a missing value or forward reference is refused', () => {
  const pool = ['name', [0, 0], 'Ada', [1, 1, 2]];
  for (const broken of [
    [1, 1],
    [1, 1, 4],
    [2, 1, 2],
  ])
    expect(() => unpackList({ pool: [...pool, broken], items: [3, 4] })).toThrow(TypeError);
});

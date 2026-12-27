/** SCOPE: stack allocation changes preserve canonical bytes for mutable archives,
 * including repeated references, escaped scalar text and invalid scalar admission.
 */
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { canonicalCopy, canonicalJson, equalData, hashCanonical } from '../src/run-canonical.ts';

it('writes exactly the same scalar carrier as the strict canonical writer', () => {
  const domain = 'hf-run4/span';
  for (const parts of [
    [],
    ['person', 53],
    [null, true, 'é🔭', '\n', 1e-8, Number.MAX_SAFE_INTEGER],
    [{ a: 3 }],
  ]) {
    const bytes = canonicalJson([domain, ...parts]);
    expect(hashCanonical(domain, ...parts)).toBe(createHash('sha256').update(bytes).digest('hex'));
  }
  for (const value of [undefined, -0, NaN, Infinity, 1n])
    expect(() => hashCanonical(domain, value)).toThrow();
});

it('observes mutable repeated fragments while preserving scalar bytes and strict admission', () => {
  const child = { n: 1, text: '"\\\n', absent: null, present: true };
  const input = { z: [child, false, 0, 1.25], a: child };
  expect(canonicalJson(input)).toBe(
    '{"a":{"absent":null,"n":1,"present":true,"text":"\\"\\\\\\n"},"z":[{"absent":null,"n":1,"present":true,"text":"\\"\\\\\\n"},false,0,1.25]}',
  );
  child.n = 2;
  expect(canonicalJson(input)).toContain('"n":2');
  expect(canonicalJson(input)).not.toContain('"n":1');
  for (const value of [undefined, -0, NaN, Infinity, 1n]) expect(() => canonicalJson({ value })).toThrow();
  const cycle: unknown[] = [];
  cycle.push(cycle);
  expect(() => canonicalJson(cycle)).toThrow('cyclic JSON');
});

it('keeps escaped keys, deep data and a mutable grandchild exact after a cached sibling', () => {
  const names = ['', 'plain-123.abc:_', 'line\n', '"quoted"', 'a\\b', '\ud800', '🌙'];
  for (const key of names) {
    const entry = { [key]: [Number.MIN_VALUE, Number.MAX_VALUE, 1e-7, key] };
    expect(canonicalJson(entry)).toBe(JSON.stringify(entry));
  }
  const mutable = { n: 1 };
  const cached = Object.freeze([1, 2]);
  const middle = Object.freeze({ a: cached, b: mutable, c: cached });
  const root = Object.freeze([middle]);
  expect(canonicalJson(root)).toBe(JSON.stringify(root));
  mutable.n++;
  expect(canonicalJson(root)).toBe(JSON.stringify(root));
  let deep: unknown = 1;
  for (let i = 0; i < 16_384; i++) deep = [deep];
  expect(canonicalJson(deep)).toBe(`${'['.repeat(16_384)}1${']'.repeat(16_384)}`);
});

it('rejects array holes, decoration and accessors without invoking getters', () => {
  let reads = 0;
  const accessor = Object.defineProperty([], 0, {
    enumerable: true,
    get() {
      reads++;
      return 0;
    },
  });
  for (const bad of [
    new Array(2),
    Object.assign([1], { extra: 1 }),
    Object.assign(new Array(1), { extra: 1 }),
    Object.assign([1], { [Symbol()]: 1 }),
    Object.defineProperty([1], 0, { enumerable: false }),
    accessor,
    Object.defineProperty({}, 'hidden', { value: 'hidden' }),
  ]) {
    expect(() => canonicalJson({ bad })).toThrow(TypeError);
    expect(() => canonicalCopy({ bad })).toThrow(TypeError);
  }
  expect(reads).toBe(0);
});

it('admits the same detached, ordered data as a canonical text round trip', () => {
  const child = { z: 'late', a: 1 };
  const source = {
    z: [child, child, Object.freeze({ ...child })],
    a: Object.assign(Object.create(null), { '2': 'two', '10': 'ten', 𐀀: 'a', '\uE000': 'b' }),
    'escaped\n': { text: '\udfff' },
  };
  const expected = JSON.parse(canonicalJson(source));
  const copy = canonicalCopy(source) as typeof source;
  expect(JSON.stringify(copy)).toBe(JSON.stringify(expected));
  expect(copy.z[0]).not.toBe(child);
  expect(copy.z[0]).not.toBe(copy.z[1]);
  expect(copy.z[2]).not.toBe(source.z[2]);
  expect(Object.isFrozen(copy)).toBe(true);
  expect(Object.isFrozen(copy.z)).toBe(true);
  expect(Object.isFrozen(copy.z[0])).toBe(true);
  child.a++;
  expect(copy).toStrictEqual(expected);
  let deep: unknown = { leaf: 7 };
  for (let i = 0; i < 16_384; i++) deep = [deep];
  expect(canonicalJson(canonicalCopy(deep))).toBe(canonicalJson(deep));
});

it('reads array length from its own descriptor and never invokes a host get trap', () => {
  const source = new Proxy([1, 2], {
    get() {
      throw new Error('host get trap invoked');
    },
  });
  expect(canonicalJson(source)).toBe('[1,2]');
  expect(canonicalCopy(source)).toEqual([1, 2]);
});

it('captures keys after a target freezes itself during inspection', () => {
  const target: Record<string, number> = { original: 1 };
  const source = new Proxy(target, {
    isExtensible(object) {
      if (Reflect.isExtensible(object)) {
        object.added = 2;
        Object.freeze(object);
      }
      return false;
    },
  });
  expect(canonicalJson(source)).toBe('{"added":2,"original":1}');
  expect(canonicalJson(source)).toBe(canonicalJson(target));
});

it('compares admitted trees by exact keys, array positions and scalar identity', () => {
  const x = { one: [true, 2, { toString: 5 }], two: null };
  const y = { two: null, one: [true, 2, { toString: 5 }] };
  for (const other of [
    x,
    y,
    { ...x, two: 'null' },
    { ...x, one: [true, '2', { toString: 5 }] },
    { ...x, one: [2, true, { toString: 5 }] },
    { ...x, one: [true, 2, { valueOf: 5 }] },
    { ...x, one: [true, 2] },
    { ...x, one: { 0: true, 1: 2, 2: { toString: 5 } } },
    { one: x.one },
  ]) {
    const exact = canonicalJson(x) === canonicalJson(other);
    expect(equalData(x, other)).toBe(exact);
    expect(equalData(other, x)).toBe(exact);
  }
  expect(equalData(0, -0)).toBe(false);
  expect(equalData({ a: null }, { b: null })).toBe(false);
});

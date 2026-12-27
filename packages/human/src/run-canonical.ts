/** SCOPE: exact HF4 canonical JSON and SHA-256. Used at archive/replay or explicit
 * diagnostics, never a compulsory per-step full-history clone/hash. No actor writes,
 * global RNG, Node-only import, locale sorting or object-key enumeration shortcut.
 */
export function compareCodePoints(a: string, b: string): number {
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const x = a.codePointAt(i);
    const y = b.codePointAt(j);
    if (x === undefined || y === undefined) throw new TypeError('invalid string cursor');
    if (x !== y) return x < y ? -1 : 1;
    i += x > 0xffff ? 2 : 1;
    j += y > 0xffff ? 2 : 1;
  }
  return i < a.length ? 1 : j < b.length ? -1 : 0;
}

// Keep one cursor per open container. Consume values directly in canonical
// order instead of allocating a descriptor map and instructions per property.
type Container = {
  value: object;
  keys: string[] | undefined;
  length: number;
  index: number;
  start: number;
  frozen: boolean;
  result: unknown[] | Record<string, unknown> | undefined;
};
// Cache small, deeply frozen fragments by weak identity. The token cap
// bounds first-pass copying even for very deep host JSON.
const immutableJson = new WeakMap<object, string>();
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);

/** Validates JSON representation without invoking getters or accepting silent loss.
 * Iterative traversal avoids a JavaScript call-stack bound on inert host JSON.
 * Semantic owner/size/reference admission limits are enforced by run validation.
 */
export function canonicalJson(value: unknown): string {
  return canonical(value, false);
}
/** Deeply frozen result equivalent to JSON.parse(canonicalJson(input)).
 * Build it in the validation walk. No text buffer or second freeze walk.
 * Never return objects from the input, including deeply frozen proxies. */
export function canonicalCopy(value: unknown): unknown {
  return canonical(value, true);
}
function canonical(value: unknown, copy: false): string;
function canonical(value: unknown, copy: true): unknown;
function canonical(value: unknown, copy: boolean): unknown {
  const output: string[] = [];
  const ancestors = new Set<object>();
  const work: Container[] = [];
  let current = value;
  for (;;) {
    if (typeof current === 'string') {
      if (!copy) output.push(JSON.stringify(current));
    } else if (current === null || typeof current === 'boolean') {
      if (!copy) output.push(String(current));
    } else if (typeof current === 'number') {
      if (!Number.isFinite(current) || Object.is(current, -0)) throw new TypeError('invalid JSON number');
      if (!copy) output.push(String(current));
    } else if (typeof current === 'object') {
      if (ancestors.has(current)) throw new TypeError('cyclic JSON');
      const cached = copy ? undefined : immutableJson.get(current);
      if (cached !== undefined) {
        output.push(cached);
      } else {
        const array = Array.isArray(current) ? current : undefined;
        const prototype = Object.getPrototypeOf(current);
        if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null)
          throw new TypeError('nonplain JSON object');
        // A proxy can freeze its target during this check. Inspect the keys afterwards.
        const frozen = Object.isFrozen(current);
        const ownKeys = Reflect.ownKeys(current);
        if (!ownKeys.every((key) => typeof key === 'string')) throw new TypeError('symbol JSON key');
        const length = array ? ownKeys.length - 1 : ownKeys.length;
        if (array && Object.getOwnPropertyDescriptor(array, 'length')?.value !== length)
          throw new TypeError('sparse or decorated JSON array');
        ancestors.add(current);
        work.push({
          value: current,
          keys: array ? undefined : ownKeys.sort(compareCodePoints),
          length,
          index: 0,
          start: output.length,
          frozen,
          result: copy ? (array ? [] : {}) : undefined,
        });
        if (!copy) output.push(array ? '[' : '{');
      }
    } else throw new TypeError('non-JSON value');
    for (;;) {
      const head = work[work.length - 1];
      if (!head) return copy ? current : output.join('');
      if (head.result && head.index > 0) {
        const index = head.index - 1;
        if (Array.isArray(head.result)) head.result[index] = current;
        else {
          const key = head.keys?.[index];
          if (key === undefined) throw new TypeError('missing JSON key');
          head.result[key] = current;
        }
      }
      if (head.index < head.length) {
        if (!copy && head.index > 0) output.push(',');
        let key: number | string = head.index;
        if (head.keys) {
          const name = head.keys[head.index];
          if (name === undefined || forbiddenKeys.has(name))
            throw new TypeError('unsafe or accessor JSON key');
          if (!copy) {
            // Ordinary schema keys contain no JSON escapes. Arbitrary host keys
            // still use the native string encoder, including lone surrogates.
            if (/[^a-zA-Z0-9_.:-]/.test(name)) output.push(JSON.stringify(name), ':');
            else output.push('"', name, '":');
          }
          key = name;
        }
        const descriptor = Object.getOwnPropertyDescriptor(head.value, key);
        if (!descriptor || !('value' in descriptor) || !descriptor.enumerable)
          throw new TypeError(head.keys ? 'unsafe or accessor JSON key' : 'sparse or accessor JSON array');
        head.index++;
        current = descriptor.value;
        break;
      }
      work.pop();
      ancestors.delete(head.value);
      if (head.result) {
        current = Object.freeze(head.result);
        continue;
      }
      output.push(head.keys ? '}' : ']');
      // A mutable descendant disqualifies every ancestor. A cache hit
      // is already known to be deeply frozen, so needs no propagation.
      if (!head.frozen) {
        const parent = work[work.length - 1];
        if (parent) parent.frozen = false;
      } else if (output.length - head.start <= 256) {
        let length = 0;
        for (let i = head.start; i < output.length && length <= 16384; i++) length += output[i]?.length ?? 0;
        if (length <= 16384) immutableJson.set(head.value, output.slice(head.start).join(''));
      }
    }
  }
}

/** Compare two already-admitted data trees without constructing two canonical
 * strings. Only use after structural checks or on executed JSON. This does
 * no input admission and must never read a raw host object. */
export function equalData(left: unknown, right: unknown): boolean {
  const work = [left, right];
  while (work.length) {
    const b = work.pop();
    const a = work.pop();
    if (Object.is(a, b)) continue;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a)) {
      if (!Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) work.push(a[i], b[i]);
    } else {
      if (Array.isArray(b)) return false;
      const keys = Object.keys(a);
      if (keys.length !== Object.keys(b).length) return false;
      const first = a as Record<string, unknown>,
        second = b as Record<string, unknown>;
      for (const key of keys) {
        if (!Object.hasOwn(b, key)) return false;
        if (!Object.is(first[key], second[key])) work.push(first[key], second[key]);
      }
    }
  }
  return true;
}

/** Keys a JavaScript object lists first, in numeric order, whatever order it was built in. */
const INDEX_KEY = /^(?:0|[1-9][0-9]*)$/;
function listsIndexKeys(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(listsIndexKeys);
  for (const key of Object.keys(value))
    if (INDEX_KEY.test(key) || listsIndexKeys((value as Record<string, unknown>)[key])) return true;
  return false;
}
/** Canonical JSON of an unchanged value that `JSON.parse(canonicalJson(x))` made. Its keys are already in
 * canonical order, and its content already passed, so the native writer gives the same text. */
export function canonicalParsed(value: unknown): string {
  return listsIndexKeys(value) ? canonicalJson(value) : JSON.stringify(value);
}

// FIPS 180-4 SHA-256 constants; integer bit operations have the same meaning in
// browser and Node. The digest is consistency evidence, never authentication.
const K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);
// One schedule buffer, reused: sha256 is synchronous and never re-entered.
// Signed words on purpose: WebKit keeps these sums in fast integers, and the digest is the same.
const schedule = new Int32Array(64);
// The wire format uses eight lowercase hexadecimal characters per 32-bit
// word, including leading zeroes. Render directly into one short string.
const HEX = '0123456789abcdef';
const hex = (word: number): string =>
  String.fromCharCode(
    HEX.charCodeAt(word >>> 28),
    HEX.charCodeAt((word >>> 24) & 15),
    HEX.charCodeAt((word >>> 20) & 15),
    HEX.charCodeAt((word >>> 16) & 15),
    HEX.charCodeAt((word >>> 12) & 15),
    HEX.charCodeAt((word >>> 8) & 15),
    HEX.charCodeAt((word >>> 4) & 15),
    HEX.charCodeAt(word & 15),
  );

function sha256(input: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil((input.length + 9) / 64) * 64);
  bytes.set(input);
  bytes[input.length] = 0x80;
  const view = new DataView(bytes.buffer);
  const bits = input.length * 8;
  view.setUint32(bytes.length - 8, Math.floor(bits / 0x100000000));
  view.setUint32(bytes.length - 4, bits >>> 0);
  let h0 = 0x6a09e667 | 0,
    h1 = 0xbb67ae85 | 0,
    h2 = 0x3c6ef372 | 0,
    h3 = 0xa54ff53a | 0,
    h4 = 0x510e527f | 0,
    h5 = 0x9b05688c | 0,
    h6 = 0x1f83d9ab | 0,
    h7 = 0x5be0cd19 | 0;
  const w = schedule;
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getInt32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const a = w[i - 15] as number;
      const b = w[i - 2] as number;
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = ((w[i - 16] as number) + s0 + (w[i - 7] as number) + s1) | 0;
    }
    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;
    for (let i = 0; i < 64; i += 1) {
      const sum1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const choose = (e & f) ^ (~e & g);
      const t1 = (h + sum1 + choose + (K[i] as number) + (w[i] as number)) | 0;
      const sum0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (sum0 + majority) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }
  return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4) + hex(h5) + hex(h6) + hex(h7);
}

// Node 24+ and the supported browsers provide the same standard UTF-8 encoder.
// Supported runtimes provide the standard UTF-8 encoder; the core TS lib excludes DOM types.
declare const TextEncoder: { new (): { encode(input: string): Uint8Array } };
const encoder = new TextEncoder();
/** UTF-8 bytes; the standard encoder replaces lone surrogates with U+FFFD. */
export function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

type NativeHash = (algorithm: 'sha256', text: string, encoding: 'hex') => string;
type HashRuntime = {
  process?: { getBuiltinModule?: (id: string) => { hash?: NativeHash } | undefined };
};
/** @internal Node supplies synchronous SHA-256 in its built-in crypto module.
 * Keep one UTF-8 wire format with no Node import for browsers and Workers.
 * Check the standard "abc" vector once before trusting a runtime's API. */
export function digestForRuntime(host: HashRuntime): (text: string) => string {
  try {
    const hash = host.process?.getBuiltinModule?.('node:crypto')?.hash;
    if (
      hash &&
      hash('sha256', 'abc', 'hex') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    )
      return (text) => hash('sha256', text, 'hex');
  } catch {
    // Some hosts expose a partial process shim without synchronous hashing.
  }
  return (text) => sha256(utf8(text));
}
const digestText = digestForRuntime(globalThis as HashRuntime);

/** One wire contract: SHA256(UTF8(canonical JSON [domain,...parts])). */
export function hashCanonical(domain: string, ...parts: readonly unknown[]): string {
  if (!domain) throw new TypeError('empty hash domain');
  // The carrier array is fresh. Finite scalar IDs and clocks need no object
  // traversal or key sorting. Preserve all rejection paths for other values.
  const values = [domain, ...parts];
  const flat =
    !('toJSON' in Array.prototype) &&
    values.every(
      (x) =>
        x === null ||
        typeof x === 'string' ||
        typeof x === 'boolean' ||
        (typeof x === 'number' && Number.isFinite(x) && !Object.is(x, -0)),
    );
  return digestText(flat ? JSON.stringify(values) : canonicalJson(values));
}

/** `hashCanonical(domain, value)` for a value whose canonical text is already at hand. */
export function hashCanonicalText(domain: string, text: string): string {
  if (!domain) throw new TypeError('empty hash domain');
  return digestText(`[${JSON.stringify(domain)},${text}]`);
}

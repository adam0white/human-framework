/** SCOPE: a dictionary for each append-only list in a run copy: accepted history and the journals.
 * They repeat the same structures many thousand times; equal structures are written once. A list
 * packs only what was appended since the last time, so a copy stays cheap as a run grows old. The
 * result depends on the list alone, not on when it was packed before. Property order is kept, so a
 * decoded value prints as the original. Equal structures come back as one shared, frozen object.
 * The input is trusted (`run-copy.ts` checks it first), so there is no admission budget here;
 * archives use `run-history.ts`.
 */

/** A scalar; `[0, ...items]`; or `[1, keys, ...values]`, where `keys` refers to an array of names.
 * Every reference points backward. */
type Node = null | boolean | number | string | readonly number[];
/** `items` refers to the node of each entry of the list. */
export type PackedList = { pool: readonly Node[]; items: readonly number[] };

/** A compact bucket selector for integer references. Equality still compares
 * every reference. A collision never makes two distinct nodes share an ID. */
function bucket(refs: readonly number[]): number {
  let value = refs.length;
  for (const ref of refs) value = (Math.imul(value, 8191) + ref) | 0;
  return value;
}
function sameReferences(a: readonly number[], b: readonly number[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Packs one list whose entries are never changed or removed. */
export class ListPacker {
  #pool: Node[] = [];
  #items: number[] = [];
  #indexed = true;
  readonly #scalars = new Map<unknown, number>();
  // Each numeric bucket points at its newest node. Only collisions need
  // links to older nodes. Keep the packed reference arrays as the sole keys.
  readonly #structures = new Map<number, number>();
  readonly #previous = new Map<number, number>();
  readonly #shapes = new Map<string, number>();

  /** Keep the original node numbers. A restore or unmodified copy needs no
   * reverse lookup table. Build it once when the list actually grows. */
  static from(packed: PackedList): ListPacker {
    const packer = new ListPacker();
    packer.#pool = packed.pool.slice();
    packer.#items = packed.items.slice();
    packer.#indexed = false;
    return packer;
  }

  /** The whole list, after adding its new entries. Read the result before the next call. */
  pack(list: readonly unknown[]): PackedList {
    if (!this.#indexed && this.#items.length < list.length) {
      this.#pool.forEach((node, i) => {
        if (Array.isArray(node)) this.#remember(bucket(node), i);
        else this.#scalars.set(node, i);
      });
      this.#indexed = true;
    }
    for (let index = this.#items.length; index < list.length; index++)
      this.#items.push(this.#add(list[index]));
    return { pool: this.#pool, items: this.#items };
  }

  #scalar(node: unknown): number {
    let index = this.#scalars.get(node);
    if (index === undefined) {
      index = this.#pool.push(node as Node) - 1;
      this.#scalars.set(node, index);
    }
    return index;
  }
  #remember(key: number, index: number) {
    const previous = this.#structures.get(key);
    if (previous !== undefined) this.#previous.set(index, previous);
    this.#structures.set(key, index);
  }
  #structure(node: readonly number[]): number {
    const key = bucket(node);
    for (let i = this.#structures.get(key); i !== undefined; i = this.#previous.get(i)) {
      const entry = this.#pool[i];
      if (Array.isArray(entry) && sameReferences(entry, node)) return i;
    }
    const index = this.#pool.push(node) - 1;
    this.#remember(key, index);
    return index;
  }
  #add(item: unknown): number {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return this.#scalar(item);
    if (typeof item === 'number' && Number.isFinite(item)) return this.#scalar(item);
    if (Array.isArray(item)) {
      const refs = [0];
      for (const entry of item) refs.push(this.#add(entry));
      return this.#structure(refs);
    }
    if (typeof item !== 'object') throw new TypeError('a run copy holds JSON values only');
    // An absent optional property and an undefined one are the same in JSON.
    const record = item as Record<string, unknown>;
    const names = Object.keys(record).filter((key) => record[key] !== undefined);
    const signature = JSON.stringify(names);
    let shape = this.#shapes.get(signature);
    if (shape === undefined) {
      const keys = [0];
      for (const name of names) keys.push(this.#scalar(name));
      shape = this.#structure(keys);
      this.#shapes.set(signature, shape);
    }
    const refs = [1, shape];
    for (const name of names) refs.push(this.#add(record[name]));
    return this.#structure(refs);
  }
}

export function unpackList(packed: PackedList): unknown[] {
  if (!Array.isArray(packed.pool) || !Array.isArray(packed.items))
    throw new TypeError('a run copy list requires a pool and items');
  const values: unknown[] = [];
  const shapes = new Set<number>();
  const read = (reference: number): unknown => {
    if (!Number.isInteger(reference) || reference < 0 || reference >= values.length)
      throw new TypeError('a run copy reference must point backward');
    return values[reference];
  };
  for (const node of packed.pool) {
    if (!Array.isArray(node)) {
      if (node !== null && typeof node !== 'boolean' && typeof node !== 'string' && !Number.isFinite(node))
        throw new TypeError('invalid run copy scalar');
      values.push(node);
    } else if (node[0] === 0) {
      const entries = new Array(node.length - 1);
      for (let i = 1; i < node.length; i++) entries[i - 1] = read(node[i]);
      values.push(Object.freeze(entries));
    } else if (node[0] === 1) {
      const shape = node[1];
      const names = read(shape);
      if (!Array.isArray(names) || node.length !== names.length + 2)
        throw new TypeError('a run copy object requires one name per value');
      // A shape is a frozen, backward-referenced array. Check its keys once,
      // but validate the length and every value reference on each use.
      if (!shapes.has(shape)) {
        const seen = new Set<string>();
        for (const name of names) {
          if (
            typeof name !== 'string' ||
            name === '__proto__' ||
            name === 'constructor' ||
            name === 'prototype' ||
            seen.has(name)
          )
            throw new TypeError('invalid run copy property');
          seen.add(name);
        }
        shapes.add(shape);
      }
      const object: Record<string, unknown> = {};
      for (let index = 0; index < names.length; index++) object[names[index]] = read(node[index + 2]);
      values.push(Object.freeze(object));
    } else throw new TypeError('invalid run copy tag');
  }
  return packed.items.map(read);
}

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

/** Packs one list whose entries are never changed or removed. */
export class ListPacker {
  readonly #pool: Node[] = [];
  readonly #items: number[] = [];
  readonly #scalars = new Map<unknown, number>();
  readonly #structures = new Map<string, number>();
  readonly #shapes = new Map<string, number>();

  /** Goes on from a list packed earlier. */
  static from(packed: PackedList): ListPacker {
    const packer = new ListPacker();
    for (const node of packed.pool) Array.isArray(node) ? packer.#structure(node) : packer.#scalar(node);
    for (const item of packed.items) packer.#items.push(item);
    return packer;
  }

  /** The whole list, after adding its new entries. Read the result before the next call. */
  pack(list: readonly unknown[]): PackedList {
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
  #structure(node: readonly number[]): number {
    const key = node.join();
    let index = this.#structures.get(key);
    if (index === undefined) {
      index = this.#pool.push(node) - 1;
      this.#structures.set(key, index);
    }
    return index;
  }
  #add(item: unknown): number {
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return this.#scalar(item);
    if (typeof item === 'number' && Number.isFinite(item)) return this.#scalar(item);
    if (Array.isArray(item)) return this.#structure([0, ...item.map((entry) => this.#add(entry))]);
    if (typeof item !== 'object') throw new TypeError('a run copy holds JSON values only');
    // An absent optional property and an undefined one are the same in JSON.
    const entries = Object.entries(item).filter((entry) => entry[1] !== undefined);
    const names = JSON.stringify(entries.map((entry) => entry[0]));
    let shape = this.#shapes.get(names);
    if (shape === undefined) {
      shape = this.#structure([0, ...entries.map((entry) => this.#scalar(entry[0]))]);
      this.#shapes.set(names, shape);
    }
    return this.#structure([1, shape, ...entries.map((entry) => this.#add(entry[1]))]);
  }
}

export function unpackList(packed: PackedList): unknown[] {
  const values: unknown[] = [];
  const read = (reference: number): unknown => {
    if (!(reference < values.length)) throw new TypeError('a run copy reference must point backward');
    return values[reference];
  };
  for (const node of packed.pool) {
    if (!Array.isArray(node)) values.push(node);
    else if (node[0] === 0) values.push(Object.freeze(node.slice(1).map(read)));
    else {
      const names = read(node[1]);
      if (!Array.isArray(names)) throw new TypeError('a run copy object has no names');
      const object: Record<string, unknown> = {};
      names.forEach((name: string, index) => {
        object[name] = read(node[index + 2]);
      });
      values.push(Object.freeze(object));
    }
  }
  return packed.items.map(read);
}

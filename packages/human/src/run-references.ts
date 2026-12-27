/** SCOPE: the private memory index certifies that neither counter has moved
 * behind an allocated identity. Only its greatest ordinal of each kind can
 * change that answer. The complete allocation journal remains authoritative
 * for export and replay. An invalid identity always fails, even after eviction.
 */
import type { Reference } from './run-schema.ts';

const patterns = { e: /^e(0|[1-9][0-9]*)$/, g: /^g(0|[1-9][0-9]*)$/ };
export function memoryOrdinal(id: string, prefix: 'e' | 'g'): number | null {
  if (typeof id !== 'string' || !patterns[prefix].test(id)) return null;
  const n = Number(id.slice(1));
  return Number.isSafeInteger(n) ? n : null;
}

export function indexMemoryReference(index: Reference[], ref: Reference): void {
  if (ref.kind !== 'episode' && ref.kind !== 'gist') return;
  const i = index.findIndex((prior) => prior.kind === ref.kind);
  const prior = index[i];
  if (!prior) {
    index.push(ref);
    return;
  }
  const prefix = ref.kind === 'episode' ? 'e' : 'g';
  const old = memoryOrdinal(prior.id, prefix);
  if (old === null) return;
  const next = memoryOrdinal(ref.id, prefix);
  if (next === null || next > old) index[i] = ref;
}

/** A bounded, readonly snapshot for a single synchronous owner call. */
export function joinedReferences(
  base: readonly Reference[] = [],
  added: readonly Reference[] = [],
): readonly Reference[] {
  return Object.freeze([...base, ...added]);
}

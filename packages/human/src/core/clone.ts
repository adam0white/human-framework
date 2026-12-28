import type { DeepReadonly } from '../run-schema.ts';

/** SCOPE: detached, mutable copy of plain engine data, including undefined.
 * Nonplain values fall back to structuredClone. */
export function cloneData<T>(value: T): T {
  return copyData(value, false);
}

/** Freeze detached containers as the copy completes. This saves a second
 * walk of the full snapshot. The source and its children remain untouched. */
export function frozenCopy<T>(value: T): DeepReadonly<T> {
  return copyData(value, true) as DeepReadonly<T>;
}

function copyData<T>(value: T, freeze: boolean): T {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      const child = value[i];
      out[i] = child !== null && typeof child === 'object' ? copyData(child, freeze) : child;
    }
    return (freeze ? Object.freeze(out) : out) as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    const copy = structuredClone(value);
    if (freeze) freezeData(copy);
    return copy;
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    const child = (value as Record<string, unknown>)[key];
    out[key] = child !== null && typeof child === 'object' ? copyData(child, freeze) : child;
  }
  return (freeze ? Object.freeze(out) : out) as T;
}

/** Freeze an existing graph in place, including shared and cyclic references. */
export function freezeData<T>(value: T): DeepReadonly<T> {
  const pending: unknown[] = [value];
  const visited = new Set<object>();
  while (pending.length) {
    const item = pending.pop();
    if (item !== null && typeof item === 'object' && !visited.has(item)) {
      visited.add(item);
      // One push per value: spreading a long array (history, events) overflows the call stack.
      for (const child of Object.values(item)) pending.push(child);
      Object.freeze(item);
    }
  }
  return value as DeepReadonly<T>;
}

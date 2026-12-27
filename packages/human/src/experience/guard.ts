import type { Id } from '../run-schema.ts';
export function id(value: Id) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.normalize('NFC') !== value ||
    ['__proto__', 'prototype', 'constructor'].includes(value)
  )
    throw new RangeError('Expected a valid identifier');
}
export function unit(value: number, min = 0) {
  if (!Number.isFinite(value) || value < min || value > 1)
    throw new RangeError('Experience value out of range');
}

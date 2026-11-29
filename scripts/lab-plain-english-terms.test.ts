import { describe, expect, it } from 'vitest';
import { escapeRegExp, undefinedTerm } from './lab-plain-english-terms.ts';

describe('lab:plain-english term checks', () => {
  it('flags a used term and passes a defined one', () => {
    expect(undefinedTerm('Pick a seed to start.', 'seed')).toBe(true);
    expect(undefinedTerm('A seed is the number that starts a town.', 'seed')).toBe(false);
    expect(undefinedTerm('Nothing here.', 'seed')).toBe(false);
  });

  it('reads a --terms value with regex metacharacters literally', () => {
    expect(() => undefinedTerm('anything', '(a+)+[')).not.toThrow();
    expect(undefinedTerm('x(a+)+[y', '(a+)+[')).toBe(true);
    expect(undefinedTerm('aaa', '(a+)+[')).toBe(false);
    expect(undefinedTerm('aaaa', 'a.')).toBe(false);
    expect(undefinedTerm('see a.b now', 'a.')).toBe(true);
    expect(new RegExp(escapeRegExp('.*+?^${}()|[]\\/-')).test('.*+?^${}()|[]\\/-')).toBe(true);
  });
});

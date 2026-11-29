import { describe, expect, it } from 'vitest';
import { leadThenTail } from '../adapters/text-match.ts';

describe('leadThenTail', () => {
  it('reads like lead.*tail on one line', () => {
    expect(leadThenTail('Carry it to the door and it goes dark.', /[Cc]arry it /, ' goes dark')).toBe(true);
    expect(leadThenTail('carry it  goes dark', /[Cc]arry it /, ' goes dark')).toBe(true);
    expect(leadThenTail('It goes dark. Carry it home.', /[Cc]arry it /, ' goes dark')).toBe(false);
    expect(leadThenTail('Carry it home.\nThen it goes dark.', /[Cc]arry it /, ' goes dark')).toBe(false);
    expect(leadThenTail('Your promise to Ada stood.', /promise to /, ' stood')).toBe(true);
  });

  it('stays fast on a long line that repeats the lead', () => {
    const start = performance.now();
    expect(leadThenTail(`Carry it ${'carry it '.repeat(200_000)}`, /[Cc]arry it /, ' goes dark')).toBe(false);
    expect(leadThenTail(`promise to ${'promise to '.repeat(200_000)}`, /promise to /, ' stood')).toBe(false);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

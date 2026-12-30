import { expect, test } from 'vitest';
import {
  appraiseExchange,
  type ExchangeQuery,
  type ExchangeReceipt,
  experienceTerms,
  newExperience,
  readExperience,
  rememberExperience,
} from '../src/index.ts';

const day = 86_400_000;
const now = 28 * day;
const notes = [10, 10, 11].map((buy, i) => ({ site: String(i), at: now, buy, sell: buy - 4 }));
const work: ExchangeReceipt = { receipt: 'w', kind: 'work', at: now, units: 8, cash: 0, workMs: 20 * 60_000 };
function read(edit: Partial<ExchangeQuery> = {}) {
  return appraiseExchange({
    now,
    site: 'here',
    side: 'buy',
    total: 8,
    held: 10,
    reserve: 2,
    hourValue: 24,
    notes,
    ...edit,
  });
}

test('ordinary and unknown prices stay quiet, and only a strict new low earns Best', () => {
  expect(read({ notes: [] }).comparison).toEqual({ grade: null, usual: null, sites: 0 });
  expect(read({ total: 10 }).comparison).toEqual({ grade: null, usual: 10.33, sites: 3 });
  expect(read({ total: 12 }).label).toBe('Bad');
  expect(read().label).toBe('Good');
  expect(read({ total: 7 }).label).toBe('Best');
  expect(read({ total: 6, notes: [...notes, { site: 'low', at: now, buy: 6 }] }).label).toBe('Good');
  expect(read({ side: 'sell', total: 5 }).label).toBe('Bad');
  expect(read({ side: 'sell', available: false }).label).toBeNull();
});

test('independent direct observations matter more when recent', () => {
  const a = { site: 'a', at: now, buy: 8 };
  const b = { site: 'b', at: now, buy: 12 };
  expect(read({ total: 10, notes: [a, { ...b, at: now - 7 * day }] }).label).toBe('Bad');
  expect(read({ total: 10, notes: [{ ...a, at: now - 7 * day }, b] }).label).toBe('Good');
  expect(
    read({
      notes: [
        a,
        a,
        { ...a, at: now - 1 },
        { ...b, at: now - 8 * day },
        { ...b, at: now + 1 },
        { ...b, via: 'report' },
        { ...b, via: 'rumor' },
        { ...b, site: 'here' },
      ],
    }).comparison.sites,
  ).toBe(0);
  expect(read({ notes: [a, { ...b, buy: 1000 }] }).comparison.sites).toBe(0);
  expect(read({ notes: [...notes, { ...b, buy: 1000 }] })).toEqual(read());
});

test('a conflicting bid or a sold-out ask retires only its own side', () => {
  const a = { site: 'a', at: now, buy: 10, sell: 6 };
  const b = { ...a, site: 'b' };
  const conflict = [a, b, { ...b, sell: 7 }, b];
  expect(read({ notes: conflict }).label).toBe('Good');
  expect(read({ side: 'sell', notes: conflict }).label).toBeNull();
  const closed = [...conflict, { site: 'b', at: now + 1, buy: 0, sell: 6 }];
  expect(read({ now: now + 1, notes: closed }).label).toBeNull();
  expect(read({ now: now + 1, side: 'sell', notes: closed.reverse() }).label).toBe('Best');
});

test('only the latest exact lot can support a comparison, even with simultaneous unit quotes', () => {
  const units = ['a', 'b'].map((site) => ({ site, at: now, sell: 6 }));
  const lots = units.map((row) => ({ ...row, units: 3, sell: 15 }));
  const offer: ExchangeQuery = { now, side: 'sell', units: 3, total: 20 };
  expect(read({ ...offer, notes: units }).label).toBeNull();
  expect(read({ ...offer, notes: [...units, ...lots] }).comparison).toEqual({
    grade: 'Best',
    usual: 5,
    sites: 2,
  });
  expect(read({ ...offer, notes: [...lots, { site: 'a', at: now, sell: 0 }] }).label).toBeNull();
  expect(
    read({ ...offer, now: now + 1, notes: [{ site: 'a', at: now + 1, sell: 6 }, ...lots] }).label,
  ).toBeNull();
  const asks = units.flatMap(({ site, at }) => [
    { site, at, buy: 10 },
    { site, at, units: 3, buy: 60 },
  ]);
  const lot = { units: 3, total: 42, notes: asks };
  expect(read(lot).label).toBe('Best');
  const costly: ExchangeReceipt = { ...work, kind: 'buy', cash: 120, workMs: 0 };
  expect(read({ ...lot, receipts: [costly] }).label).toBe('Best');
});

test('easy supply can mute a bargain but preserves a compelling ask or a shortfall', () => {
  const receipts = [work];
  const easy = read({ receipts });
  expect(easy.comparison).toEqual(read().comparison);
  expect(easy.personal).toEqual({ value: 3.54, reason: 'easy' });
  expect(easy.label).toBeNull();
  expect(read({ receipts, total: 3 }).label).toBe('Best');
  expect(read({ receipts, held: 1 }).label).toBe('Good');
  expect(read({ receipts, hourValue: undefined })).toEqual(read());
  expect(read({ receipts: [work, work] })).toEqual(easy);
  expect(read({ receipts: [work, { ...work, units: 2 }] })).toEqual(read());
  expect(read({ receipts: [{ ...work, at: now - 29 * day }] })).toEqual(read());
});

test('a costly purchase or a promise can mute a high bid without improving a bad price', () => {
  const receipts: ExchangeReceipt[] = [{ ...work, kind: 'buy', cash: 100 }];
  const sale = read({ side: 'sell', receipts });
  expect(sale.comparison.grade).toBe('Best');
  expect(sale.personal.reason).toBe('costly');
  expect(sale.label).toBeNull();
  expect(read({ total: 12, receipts }).label).toBe('Bad');
  expect(read({ side: 'sell', held: 2 }).label).toBeNull();
  expect(read({ side: 'sell', held: 3 }).label).toBe('Best');
  expect(read({ side: 'give', held: 2 }).personal.reason).toBe('reserved');
  expect(read({ side: 'receive', receipts }).personal).toEqual(sale.personal);
  expect(read({ side: 'receive', receipts }).label).toBeNull();
  expect(read({ notes: [], receipts: [{ ...work, kind: 'gift' }] }).personal.value).toBeNull();
});

test('a remembered purpose changes attention without changing prices or consuming evidence', () => {
  const base = newExperience(now - 7 * day);
  const intent = rememberExperience(base, base.at, 'resolution', {
    kind: 'purpose',
    purpose: 'furnish',
    actions: ['hold'],
    conflicts: ['sell'],
    importance: 1,
  });
  const useTerms = experienceTerms(readExperience(intent, now), { actionId: 'hold', effort: 0, focus: 0 });
  const receipts = [{ ...work, units: 3 }];
  const before = JSON.stringify({ intent, useTerms, receipts, notes });
  const ordinary = read({ receipts });
  const needed = read({ receipts, useTerms });
  expect(ordinary.label).toBeNull();
  expect(needed.comparison).toEqual(ordinary.comparison);
  expect(needed.label).toBe('Good');
  expect(needed.personal.reason).toBe('purpose');
  expect(JSON.stringify({ intent, useTerms, receipts, notes })).toBe(before);
});

test('bounds reject invalid queries and histories without admitting malformed evidence', () => {
  expect(() => read({ now: now + 0.5 })).toThrow(RangeError);
  expect(() => read({ units: 0 })).toThrow(RangeError);
  expect(() => read({ receipts: Array(129).fill(work) })).toThrow(RangeError);
  expect(read({ receipts: [{ ...work, workMs: NaN }] })).toEqual(read());
});

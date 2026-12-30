/**
 * Scope: one person's private impression of an exchange in one comparable good.
 * The host supplies only that person's observations and settled acquisitions.
 * A comparison never creates a quote, reserves stock or decides acceptance.
 */
import { clamp } from '../core/math.ts';
import type { Id, Time } from '../run-schema.ts';
import type { ExperienceTerms } from './experience.ts';
import { id, unit } from './guard.ts';

type Side = 'buy' | 'sell';
export type ExchangeGrade = 'Bad' | 'Good' | 'Best';

export interface ExchangeObservation {
  site: Id;
  at: Time;
  /** Quantities seen together at a site share a timestamp. Defaults to one. */
  units?: number;
  /** Total paid to buy this quantity. Zero means unavailable. */
  buy?: number;
  /** Total received for selling this quantity. Zero means no funded bid. */
  sell?: number;
  /** Omit for direct observations. Reports cannot establish a price. */
  via?: 'seen' | 'report' | 'rumor';
}

export interface ExchangeReceipt {
  /** A stable identifier for a single completed acquisition. */
  receipt: Id;
  kind: 'buy' | 'work' | 'gift';
  at: Time;
  units: number;
  /** Actual expenditure and time attributable to the acquired quantity. */
  cash: number;
  workMs: number;
}

export interface ExchangeQuery {
  now: Time;
  side: Side | 'give' | 'receive';
  /** The current source is excluded from comparisons. Required for a grade. */
  site?: Id;
  units?: number;
  /** Total for this lot, in the same whole currency units as the observations. */
  total?: number;
  available?: boolean;
  /** Inventory and intended reserve before the proposed exchange. */
  held?: number;
  reserve?: number;
  /** At most 128 rows in each history. */
  notes?: readonly ExchangeObservation[];
  receipts?: readonly ExchangeReceipt[];
  /** The observer's own alternative earnings per hour, when known. */
  hourValue?: number;
  /** Terms for the work of obtaining more, distinct from the purpose of keeping it. */
  workTerms?: Pick<ExperienceTerms, 'load' | 'caution' | 'skill'>;
  useTerms?: Pick<ExperienceTerms, 'purpose'>;
}

export interface ExchangeAppraisal {
  /** A grade considers only direct observations on this side for this quantity. */
  comparison: { grade: ExchangeGrade | null; usual: number | null; sites: number };
  /** Both usual and value are per unit. Neither is an executable offer. */
  personal: {
    value: number | null;
    reason: 'reserved' | 'short' | 'purpose' | 'easy' | 'costly' | null;
  };
  /** Attention can suppress a favorable impression, never improve a price. */
  label: ExchangeGrade | null;
}

const hour = 3_600_000;
const week = 7 * 24 * hour;
const count = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 1_000_000;
const observed = (at: Time, now: Time, span: number) =>
  Number.isSafeInteger(at) && at <= now && now - at <= span;
// Retain the memory model's week scale. Prices can change faster than a
// learned expectation, so use the square of the recency weight.
function weight(age: number) {
  const factor = 1 + age / week;
  return 1 / (factor * factor);
}
// Keep genuinely small per-unit costs distinct from free supply.
const rounded = (n: number) => Math.round(n * 100) / 100 || n;
function known(s: Id) {
  if (typeof s !== 'string' || s.length > 128) return false;
  try {
    id(s);
    return true;
  } catch {
    return false;
  }
}

type Board = { at: Time; unit?: number; lot?: number };
// A conflicting same-time quote remains unusable even if one version repeats.
const merge = (old: number | undefined, n: number) => ((old === undefined || old === n) && count(n) ? n : 0);

function boards(q: ExchangeQuery, side: Side, units: number) {
  const sites = new Map<Id, Board>();
  for (const row of q.notes ?? []) {
    if (!known(row?.site) || row.site === q.site || (row.via !== undefined && row.via !== 'seen')) continue;
    const n = row[side];
    const { units: size = 1 } = row;
    if (n === undefined || !count(size) || !observed(row.at, q.now, week)) continue;
    let board = sites.get(row.site);
    if (board && row.at < board.at) continue;
    // A newer reading replaces this whole side. A missing large lot must
    // not revive yesterday's bid when today's buyer can pay for only one.
    if (!board || row.at > board.at) {
      board = { at: row.at };
      sites.set(row.site, board);
    }
    if (size === 1) board.unit = merge(board.unit, n);
    if (size === units) board.lot = merge(board.lot, n);
  }
  return sites;
}

function reference(sites: Map<Id, Board>, now: Time, size: 'unit' | 'lot') {
  const prices: { total: number; at: Time }[] = [];
  for (const b of sites.values()) {
    const total = b[size];
    if (total && b.unit !== 0) prices.push({ total, at: b.at });
  }
  prices.sort((a, b) => a.total - b.total || a.at - b.at);
  const low = prices[0],
    high = prices.at(-1);
  const lower = prices[(prices.length - 1) >> 1],
    upper = prices[prices.length >> 1];
  if (!low || !high || !lower || !upper) return null;
  const median = (lower.total + upper.total) / 2;
  let sum = 0,
    support = 0,
    n = 0;
  // Engineering priors for a fictional market. An extreme observation
  // can disprove a new best without setting the usual price.
  for (const price of prices) {
    if (Math.abs(price.total - median) > 0.35 * median) continue;
    const w = weight(now - price.at);
    sum += price.total * w;
    support += w;
    n++;
  }
  if (n < 2 || support < 1) return null;
  return { typical: rounded(sum / support), low: low.total, high: high.total, sites: n };
}

function grade(q: ExchangeQuery, market: ReturnType<typeof reference>): ExchangeGrade | null {
  const total = q.total;
  if (
    !market ||
    !q.site ||
    (q.available !== undefined && q.available !== true) ||
    total === undefined ||
    !count(total)
  )
    return null;
  // Compare exact lot totals before reporting per-unit amounts.
  const reference = Math.round(100 * market.typical);
  const gain = (q.side === 'buy' ? -1 : 1) * (total * 100 - reference);
  if (10 * gain <= -reference) return 'Bad';
  if (10 * gain < reference) return null;
  const record = q.side === 'buy' ? total < market.low : total > market.high;
  return record && 4 * gain >= reference ? 'Best' : 'Good';
}

function replacement(q: ExchangeQuery) {
  if (!q.receipts?.length) return null;
  const settled = new Map<Id, ExchangeReceipt | null>();
  for (const row of q.receipts) {
    if (!known(row?.receipt) || !observed(row.at, q.now, 4 * week)) continue;
    const prior = settled.get(row.receipt);
    if (prior === undefined) settled.set(row.receipt, row);
    else if (
      prior &&
      (prior.at !== row.at ||
        prior.kind !== row.kind ||
        prior.units !== row.units ||
        prior.cash !== row.cash ||
        prior.workMs !== row.workMs)
    )
      settled.set(row.receipt, null);
  }

  const { load = 0, caution = 0, skill = 0 } = q.workTerms ?? {};
  const effort = clamp(1 - load - caution - skill, 0.8, 1.7);
  const rate = q.hourValue;
  let units = 0,
    total = 0;
  for (const key of [...settled.keys()].sort()) {
    const r = settled.get(key);
    if (
      !r ||
      !count(r.units) ||
      (r.cash !== 0 && !count(r.cash)) ||
      !Number.isSafeInteger(r.workMs) ||
      r.workMs < 0 ||
      r.workMs > week
    )
      continue;
    if (r.kind === 'buy' ? !r.cash : r.kind !== 'work' || !r.workMs) continue;
    let cost = r.cash;
    if (r.workMs) {
      if (rate === undefined || !Number.isFinite(rate) || rate <= 0 || rate > 1_000_000) continue;
      cost += rate * (r.workMs / hour) * effort;
    }
    // A large delivery is still only one occasion. Bound its influence.
    const w = Math.min(r.units, 8) * weight(q.now - r.at);
    units += w;
    total += (cost / r.units) * w;
  }
  return units < 0.25 ? null : { average: total / units, confidence: Math.min(0.75, units / (units + 3)) };
}

export function appraiseExchange(q: ExchangeQuery): ExchangeAppraisal {
  const { now, side, units = 1, held = 0, reserve = 0 } = q;
  if (
    !Number.isSafeInteger(now) ||
    !count(units) ||
    !['buy', 'sell', 'give', 'receive'].includes(side) ||
    ![held, reserve].every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw new RangeError('Invalid exchange');
  if (q.site !== undefined) id(q.site);
  for (const term of [q.workTerms?.load, q.workTerms?.skill, q.workTerms?.caution, q.useTerms?.purpose]) {
    if (term !== undefined) unit(term, -1);
  }
  for (const rows of [q.notes, q.receipts]) {
    if (rows !== undefined && (!Array.isArray(rows) || rows.length > 128))
      throw new RangeError('Expected up to 128 observations or receipts');
  }

  const asks = boards(q, 'buy', units);
  const bids = boards(q, 'sell', units);
  const ask = reference(asks, now, 'unit');
  const bid = reference(bids, now, 'unit');
  let market = null;
  if (side === 'buy') market = units === 1 ? ask : reference(asks, now, 'lot');
  if (side === 'sell') market = units === 1 ? bid : reference(bids, now, 'lot');
  const judgement = grade(q, market);
  const comparison = {
    grade: judgement,
    usual: market ? rounded(market.typical / units) : null,
    sites: market?.sites ?? 0,
  };

  const cost = replacement(q);
  const basis = ask?.typical ?? bid?.typical ?? comparison.usual;
  const anchor = basis ?? cost?.average;
  const purpose = clamp(q.useTerms?.purpose ?? 0, -0.28, 0.28);
  const short = held < reserve;
  let value = null;
  if (anchor !== undefined) {
    const prior = cost ? Math.min(cost.average, 1.5 * anchor) : anchor;
    const estimate = anchor + (prior - anchor) * (cost?.confidence ?? 0);
    value = rounded(Math.max(0, estimate + anchor * (purpose + (short ? 0.5 : 0))));
  }
  const protectedUnit = (side === 'sell' || side === 'give') && reserve > 0 && held - units < reserve;
  let reason: ExchangeAppraisal['personal']['reason'] = null;
  if (protectedUnit) reason = 'reserved';
  else if (short) reason = 'short';
  else if (purpose > 0) reason = 'purpose';
  else if (cost && basis !== null && value !== null) {
    if (value < 0.9 * basis) reason = 'easy';
    if (value > 1.1 * basis) reason = 'costly';
  }
  const favorable = judgement === 'Best' || judgement === 'Good';
  const price = (q.total ?? 0) / units;
  // A lower observed single-unit ask alone says nothing about access
  // to another full lot. Only personal evidence can suppress a bargain.
  const muted =
    protectedUnit ||
    (value !== null &&
      (side === 'buy'
        ? (reason === 'easy' || purpose < 0) && price > value
        : (reason === 'costly' || reason === 'purpose') && price < value));
  return { comparison, personal: { value, reason }, label: favorable && muted ? null : judgement };
}

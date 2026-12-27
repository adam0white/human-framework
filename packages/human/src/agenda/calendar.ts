/** SCOPE: convert supplied, sourced times to the same commitments used by
 * ordinary actions. The host owns dates and local windows. A calendar never
 * supplies a personal standing, completes an act, or creates meal receipts. */
import { DEFAULT_NORMS } from '../conscience/catalog.ts';
import { canonicalJson } from '../run-canonical.ts';
import type { CalendarDay, CommitmentData, DeepReadonly, Definitions } from '../run-schema.ts';
import { eidPrayer, prayerWindows, RAMADAN_DEFAULTS, ramadanFast } from './prayer.ts';

export function usesSources(definitions: DeepReadonly<Definitions>, id: string) {
  const original = DEFAULT_NORMS.find((n) => n.id === id);
  const held = definitions.norms.find((n) => n.id === id);
  return (
    !!original &&
    !!held &&
    canonicalJson(held.provenance) === canonicalJson(original.provenance) &&
    original.sources.every((s) => held.sources.some((h) => canonicalJson(h) === canonicalJson(s)))
  );
}

export function observanceIssue(
  d: DeepReadonly<CalendarDay>,
  defs: DeepReadonly<Definitions>,
): string | undefined {
  if (!d.fasting && !d.eid) return;
  if (d.fasting && d.eid) return 'Supply the fast and the Eid gathering on separate days';
  const entry = d.fasting ?? d.eid;
  if (!entry) return;
  const expected = d.fasting ? 'sawm-ramadan' : 'eid-prayer';
  const declaration = defs.norms.find((n) => n.id === expected);
  if (
    entry.normId !== expected ||
    !declaration ||
    !usesSources(defs, expected) ||
    canonicalJson(declaration.provenance) !== canonicalJson(entry.provenance)
  )
    return 'Observance must match the sourced definition and provenance';
  if (entry.from < d.start || entry.from >= entry.until || BigInt(entry.until) - BigInt(d.start) > 86400000n)
    return 'Expected a nonempty observance within its calendar day';
  const ids = d.fasting?.violatingActions ?? ['pray-eid'];
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !defs.actions.some((a) => a.id === id))
  )
    return 'Observance needs distinct declared actions';
  return undefined;
}

export function worshipWindows(day: DeepReadonly<CalendarDay>): CommitmentData[] {
  const list = prayerWindows(day);
  if (day.fasting) list.push(...ramadanFast([day], RAMADAN_DEFAULTS));
  const eid = eidPrayer(day);
  if (eid) list.push(eid);
  return list;
}

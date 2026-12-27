/** SCOPE: pure host-side projections from authored days and held norms.
 * No actor mutation, implicit eligibility, astronomy, or automatic scheduling.
 * Submit commitments through the normal authoring or input boundary.
 */
export {
  readZakatAlFitr,
  ZAKAT_AL_FITR_NORM,
  type ZakatAlFitrOptions,
  type ZakatAlFitrPlan,
  zakatAlFitr,
} from './agenda/fitr.ts';
export {
  calendarRetimer,
  eidPrayer,
  eidWindow,
  fastWindow,
  iftarWindow,
  inMakruhTime,
  makruhWindows,
  prayerWindows,
  RAMADAN_DEFAULTS,
  ramadanFast,
  ramadanMeals,
  suhoorWindow,
} from './agenda/prayer.ts';
export { MARRIAGE_NORMS } from './conscience/catalog.ts';
export type {
  CalendarDay,
  CalendarDefinition,
  CommitmentData,
  HeldNorm,
  Knowledge,
  NormDefinition,
  NormProvenance,
} from './run-schema.ts';
export { canonicalTickInputs, type TickInput, type TickInputKey } from './tick-input.ts';

/** Public check for offline wording proposals. The run validates the whole
 * surrounding specification separately. This check assigns no source truth. */
import type { ContractError } from '../run-schema.ts';
import { validateData } from '../run-validation.ts';
import { wordingIssue as issueInLexicon } from './variants.ts';

/** Return the first invalid shape, voice, key or slot, or undefined for a
 * usable complete lexicon. No rendering, simulation, mutation or RNG. */
export function wordingIssue(lexicon: unknown): ContractError | undefined {
  const data = validateData('Lexicon', lexicon);
  if (!data.ok) return data.error;
  const issue = issueInLexicon(data.value);
  return issue ? { ...issue, path: '$' + issue.path } : undefined;
}

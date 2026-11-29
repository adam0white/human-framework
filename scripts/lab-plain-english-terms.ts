/** Term checks for scripts/lab-plain-english.ts, kept apart so they can be tested without running the audit. */

/** A string with every regular-expression metacharacter escaped, so it matches only itself. */
export const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

/**
 * Whether `text` uses `term` as a word without defining it in the same string. `term` comes from the command
 * line (`--terms`), so it is escaped and matched literally (CodeQL js/regex-injection).
 */
export function undefinedTerm(text: string, term: string): boolean {
  const word = escapeRegExp(term);
  return (
    new RegExp(`\\b${word}\\b`, 'i').test(text) &&
    !new RegExp(`\\b${word} (?:is|means|lets|keeps|records)\\b`, 'i').test(text)
  );
}

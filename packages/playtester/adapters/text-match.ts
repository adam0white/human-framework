/**
 * Whether one line of `text` holds `lead`, then later on the same line `tail`: the reading of `/lead.*tail/`
 * in linear time. The regex form backtracks quadratically on long lines that repeat `lead` (CodeQL
 * js/polynomial-redos), and adapters read game text they do not control.
 */
export function leadThenTail(text: string, lead: RegExp, tail: string): boolean {
  for (const line of text.split('\n')) {
    const match = lead.exec(line);
    if (match && line.indexOf(tail, match.index + match[0].length) >= 0) return true;
  }
  return false;
}

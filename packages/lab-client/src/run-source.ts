/** Self-declared linked metadata. Never inferred identity or consent. */
export type RunSource = 'agent';

export function resolveRunSource(
  declared?: RunSource,
  search = typeof location === 'undefined' ? '' : location.search,
): RunSource | undefined {
  if (declared !== undefined && declared !== 'agent') throw new Error('Invalid lab run source.');
  const params = new URLSearchParams(search);
  // A browser driven by automation (Playwright, WebDriver) says so in navigator.webdriver; its runs are agent runs even
  // when the script forgot ?labRunSource=agent (games lab-vy3: untagged test matrices in the people data).
  const driven = typeof navigator !== 'undefined' && navigator.webdriver === true;
  const source = declared ?? (params.get('labRunSource') === 'agent' || driven ? 'agent' : undefined);
  if (params.has('labRunSource') && typeof location !== 'undefined' && typeof history !== 'undefined') {
    const url = new URL(location.href);
    url.searchParams.delete('labRunSource');
    history.replaceState(history.state, '', url.href);
  }
  return source;
}

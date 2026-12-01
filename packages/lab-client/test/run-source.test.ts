import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveRunSource } from '../src/run-source.ts';

// games lab-vy3: a browser driven by automation tags its runs as agent runs even without ?labRunSource=agent.
describe('resolveRunSource', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('a person: no tag', () => {
    vi.stubGlobal('navigator', { webdriver: false });
    expect(resolveRunSource(undefined, '')).toBeUndefined();
  });
  it('the query tag still counts', () => {
    vi.stubGlobal('navigator', { webdriver: false });
    expect(resolveRunSource(undefined, '?labRunSource=agent')).toBe('agent');
  });
  it('navigator.webdriver true: agent, with no query', () => {
    vi.stubGlobal('navigator', { webdriver: true });
    expect(resolveRunSource(undefined, '')).toBe('agent');
  });
});

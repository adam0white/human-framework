import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { smokeSite } from './site-smoke.ts';

let dist: string;
beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'hf-smoke-test-'));
  writeFileSync(
    join(dist, 'index.html'),
    '<script type="module" src="/assets/main.js"></script><link rel="stylesheet" href="/assets/main.css">',
  );
  mkdirSync(join(dist, 'assets'));
  writeFileSync(join(dist, 'assets/main.js'), '');
  writeFileSync(join(dist, 'assets/main.css'), '');
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  rmSync(dist, { recursive: true, force: true });
  vi.restoreAllMocks();
});
it('checks the home page and its bundled assets', () => {
  expect(() => smokeSite(dist)).not.toThrow();
});
it('does not require alternate or canonical links to be static files', () => {
  writeFileSync(
    join(dist, 'index.html'),
    '<script src="/assets/main.js"></script><link rel="canonical" href="/elsewhere/">',
  );
  expect(() => smokeSite(dist)).not.toThrow();
});
it('rejects missing stylesheets', () => {
  rmSync(join(dist, 'assets/main.css'));
  expect(() => smokeSite(dist)).toThrow('missing or escaping asset /assets/main.css');
});
it('rejects an unbundled page', () => {
  writeFileSync(join(dist, 'index.html'), '<main>Empty</main>');
  expect(() => smokeSite(dist)).toThrow('missing bundled script');
});
it('rejects paths outside dist', () => {
  writeFileSync(join(dist, 'index.html'), '<script src="/../external.js"></script>');
  expect(() => smokeSite(dist)).toThrow('escaping asset');
});
it('rejects a build without the home page', () => {
  rmSync(join(dist, 'index.html'));
  expect(() => smokeSite(dist)).toThrow(/ENOENT/);
});

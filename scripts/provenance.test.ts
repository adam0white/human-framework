import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../research/${file}`, import.meta.url), 'utf8');
const rows = read('provenance.md')
  .split('\n')
  .filter((row) => row.startsWith('| ['));
function verify(fetch: (file: string) => string) {
  const used = new Set<string>();
  for (const row of rows) {
    const links = [...row.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
    if (links.length !== 4) throw new Error(`Incomplete evidence row: ${row}`);
    for (const [i, match] of links.entries()) {
      const name = match[1] ?? '',
        link = match[2] ?? '';
      const [file = '', anchor] = link.split('#');
      const doc = fetch(file);
      if (i < 2) {
        if (!anchor || doc.split(`<a id="${anchor}"></a>`).length !== 2)
          throw new Error(`Missing or duplicate anchor ${link}`);
        if (i === 0) used.add(anchor);
      } else if (i === 2) {
        if (!file.includes('/src/') || !new RegExp(`export (const|function) ${name}\\b`).test(doc))
          throw new Error(`Missing engine symbol ${name}`);
      } else if (!file.endsWith('.test.ts') || !doc.includes(`test('${name}',`))
        throw new Error(`Missing control ${name}`);
    }
  }
  const policies = [...fetch('decisions.md').matchAll(/<a id="(schedule-[^"]+|GDI-162)">/g)].map((m) => m[1]);
  expect(used).toEqual(new Set(policies));
  expect(used.size).toBeGreaterThanOrEqual(9);
}
test('calendar index resolves each decision, source, engine symbol and named control', () => verify(read));
test('a missing source anchor breaks the index even when the file still exists', () => {
  expect(() => verify((f) => read(f).replace('<a id="five-windows"></a>', ''))).toThrow(
    /anchor prayer-times-sources.md#five-windows/,
  );
});

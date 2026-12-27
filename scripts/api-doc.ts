/**
 * Regenerates docs/api.md from the built declarations of @adam0white/human-framework (packages/human/dist).
 * Run: `npm run api-doc` (builds the package first), or add `-- --check` to check without writing docs/api.md.
 *
 * It follows public package entry points and their re-exports (`export *`, `export { a as b }`, `export type { ... }`) to
 * the declaring file, takes the first sentence of each export's doc comment, and groups exports by the
 * module (directory) that declares them. Full signatures are printed for the composite (person.ts) and the
 * community driver (sim/). The parser relies on the shape tsc emits for .d.ts files (top-level statements
 * start at column 0); it is not a general TypeScript parser.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'packages/human/dist');
const out = join(root, 'docs/api.md');

type Kind = 'function' | 'const' | 'interface' | 'type' | 'class';
interface Entry {
  name: string;
  kind: Kind;
  doc: string;
  signatures: string[];
  file: string;
  renamedFrom?: string;
}
interface Statement {
  doc: string;
  text: string;
}

/** Split an emitted .d.ts into top-level statements with their leading doc comment. */
function statements(src: string): Statement[] {
  const out: Statement[] = [];
  let pendingDoc = '';
  let inDoc = false;
  let docBuf: string[] = [];
  let cur: { doc: string; lines: string[] } | null = null;
  const flush = () => {
    if (cur) out.push({ doc: cur.doc, text: cur.lines.join('\n') });
    cur = null;
  };
  for (const line of src.split('\n')) {
    if (inDoc) {
      docBuf.push(line);
      if (line.includes('*/')) {
        inDoc = false;
        pendingDoc = docBuf.join('\n');
      }
      continue;
    }
    const top = line.length > 0 && !/^[\s})\]]/.test(line);
    if (top && line.startsWith('/**')) {
      flush();
      docBuf = [line];
      if (line.includes('*/')) pendingDoc = line;
      else inDoc = true;
      continue;
    }
    if (top && line.startsWith('//')) continue;
    if (top) {
      flush();
      // A file's SCOPE paragraph is module documentation, not the doc of the statement that follows it.
      const doc = /^\/\*\*\s*\n?\s*\*?\s*SCOPE/.test(pendingDoc) ? '' : pendingDoc;
      cur = { doc, lines: [line] };
      pendingDoc = '';
      continue;
    }
    if (cur) cur.lines.push(line);
  }
  flush();
  return out;
}

function firstSentence(doc: string): string {
  const text = doc
    .replace(/^\s*\/\*\*/, '')
    .replace(/\*\/\s*$/, '')
    .split('\n')
    .map((l) => l.replace(/^\s*\* ?/, '').trim())
    .filter((l) => !l.startsWith('@'))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /^(.+?[.!?])(\s|$)/.exec(text);
  const s = m?.[1] ?? text;
  return s.length > 200 ? `${s.slice(0, 197)}...` : s;
}

const cache = new Map<string, Map<string, Entry>>();

function collect(file: string): Map<string, Entry> {
  const hit = cache.get(file);
  if (hit) return hit;
  const map = new Map<string, Entry>();
  cache.set(file, map);
  const target = (spec: string) => resolve(dirname(file), spec.replace(/\.(ts|js)$/, '.d.ts'));
  for (const st of statements(readFileSync(file, 'utf8'))) {
    const t = st.text;
    let m = /^export \* from '([^']+)';/.exec(t);
    if (m?.[1]) {
      for (const [k, v] of collect(target(m[1]))) if (!map.has(k)) map.set(k, v);
      continue;
    }
    m = /^export (?:type )?\{([^}]*)\} from '([^']+)';/s.exec(t);
    if (m?.[1] && m[2]) {
      const sub = collect(target(m[2]));
      for (const raw of m[1].split(',')) {
        const spec = raw.trim().replace(/^type /, '');
        if (!spec) continue;
        const [from, as] = spec.split(/\s+as\s+/);
        const e = from ? sub.get(from) : undefined;
        if (!e || !from) throw new Error(`api-doc: ${from} not found for ${file}`);
        const name = as ?? from;
        map.set(name, name === from ? e : { ...e, name, renamedFrom: from });
      }
      continue;
    }
    m =
      /^export (?:declare )?(function|const|let|interface|type|class|abstract class|enum) ([A-Za-z0-9_$]+)/.exec(
        t,
      );
    if (m?.[1] && m[2]) {
      const kind: Kind =
        m[1] === 'let'
          ? 'const'
          : m[1] === 'abstract class'
            ? 'class'
            : m[1] === 'enum'
              ? 'type'
              : (m[1] as Kind);
      const prev = map.get(m[2]);
      const sig = t.replace(/^export (declare )?/, '').trim();
      if (prev && prev.kind === 'function' && kind === 'function') {
        prev.signatures.push(sig);
        continue;
      }
      map.set(m[2], { name: m[2], kind, doc: firstSentence(st.doc), signatures: [sig], file });
    }
  }
  return map;
}

const groupOf = (file: string): string => {
  const rel = relative(dist, file);
  const dir = dirname(rel);
  return dir === '.' ? rel.replace(/\.d\.ts$/, '.ts') : `${dir}/`;
};

const SIGNATURE_GROUPS = new Set(['person.ts', 'sim/']);
const ORDER: Kind[] = ['function', 'class', 'const', 'interface', 'type'];
const HEADINGS: Record<Kind, string> = {
  function: 'Functions',
  class: 'Classes',
  const: 'Constants',
  interface: 'Interfaces',
  type: 'Types',
};

const pkg = JSON.parse(readFileSync(join(root, 'packages/human/package.json'), 'utf8')) as {
  name: string;
  version: string;
  exports: Record<string, string | { types: string }>;
};
const entryPoints = Object.entries(pkg.exports).flatMap(([key, entry]) => {
  if (key === './package.json') return [];
  if (typeof entry === 'string' || !entry.types) throw new Error(`No public declaration for ${key}`);
  const exports = collect(join(root, 'packages/human', entry.types));
  if (!exports.size) throw new Error(`Empty public declaration for ${key}`);
  return [{ key, exports, name: pkg.name + key.slice(1) }];
});
const exportsMap = entryPoints.find((e) => e.key === '.')?.exports;
if (!exportsMap) throw new Error('Missing root package declarations');
const subpaths = entryPoints.filter((e) => e.key !== '.');
// The index's file header sits directly above its first export; describe that export explicitly.
const version = exportsMap.get('FRAMEWORK_VERSION');
if (version) version.doc = 'Framework version string compiled into the build.';
const groups = new Map<string, Entry[]>();
for (const e of exportsMap.values()) {
  const g = groupOf(e.file);
  const list = groups.get(g) ?? [];
  list.push(e);
  groups.set(g, list);
}
const groupNames = [...groups.keys()].sort((a, b) => {
  const rank = (g: string) =>
    g === 'index.ts' ? 0 : g === 'person.ts' ? 1 : g === 'sim/' ? 2 : g === 'types.ts' ? 9 : 5;
  return rank(a) - rank(b) || a.localeCompare(b);
});

const lines: string[] = [
  '# @adam0white/human-framework API reference',
  '',
  `Generated by \`scripts/api-doc.ts\` from the built declarations of \`@adam0white/human-framework\` ${pkg.version}`,
  `(${exportsMap.size} root exports and ${subpaths.length} subpaths). Run \`npm run api-doc\` to regenerate.`,
  '[Architecture](framework.md) · [Package overview](../packages/human/README.md) · [Host loop](host-starter.md)',
  '',
  '## Imports',
  '',
  'The module headings below group root imports by source. Import from the public paths in this table.',
  'The subpath index at the end lists each export available there, including those shared with the root.',
  '',
  '| Package import | Exports |',
  '| --- | --- |',
  ...entryPoints.map(
    ({ name, exports, key }) =>
      `| \`${name}\` | ${key === '.' ? exports.size : `[${exports.size}](#${key.slice(2)})`} |`,
  ),
  '',
  '## Modules',
  '',
  groupNames.map((g) => `[\`${g}\`](#${g.toLowerCase().replace(/[^a-z0-9_-]/g, '')})`).join(' · '),
  '',
];
const code = (s: string) => `\`${s.replace(/`/g, "'")}\``;
const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 3)}...` : s);
/** The right-hand side of `type Name<...> = body`. A generic default (`<K = X>`) holds an `=` of its own. */
function typeBody(sig: string): string {
  const rest = sig.replace(/^type [A-Za-z0-9_$]+\s*/, '');
  let i = 0;
  if (rest.startsWith('<'))
    for (let depth = 0; i < rest.length; i++) {
      depth += rest[i] === '<' ? 1 : rest[i] === '>' && rest[i - 1] !== '=' ? -1 : 0;
      if (depth === 0) {
        i++;
        break;
      }
    }
  return rest.slice(i).replace(/^\s*=\s*/, '');
}
/** For an export without a doc comment: a compact shape read from its declaration. */
function shape(e: Entry): string {
  const sig = (e.signatures[0] ?? '').replace(/\s+/g, ' ');
  if (e.kind === 'function') return code(clip(sig.replace(/^function [A-Za-z0-9_$]+/, '').replace(/;$/, '')));
  if (e.kind === 'type') return code(clip(typeBody(sig).replace(/;$/, '')));
  const body = (e.signatures[0] ?? '').replace(/\/\*\*[\s\S]*?\*\//g, '');
  const keys: string[] = [];
  let depth = 0;
  for (const line of body.split('\n')) {
    const m = /^\s*(readonly\s+)?([A-Za-z0-9_$]+)\??\s*[:(]/.exec(line);
    if (m?.[2] && depth === 1) keys.push(m[2]);
    for (const ch of line) depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
  }
  if (keys.length > 0) return `fields: ${clip(keys.join(', '))}`;
  return e.kind === 'const'
    ? code(clip(sig.replace(/^(const|let) [A-Za-z0-9_$]+:\s*/, '').replace(/;$/, '')))
    : '';
}
for (const g of groupNames) {
  const list = (groups.get(g) ?? []).sort((a, b) => a.name.localeCompare(b.name));
  lines.push(`## ${g}`, '');
  for (const kind of ORDER) {
    const ofKind = list.filter((e) => e.kind === kind);
    if (ofKind.length === 0) continue;
    lines.push(`### ${HEADINGS[kind]}`, '');
    if ((kind === 'function' || kind === 'interface') && SIGNATURE_GROUPS.has(g)) {
      for (const e of ofKind) {
        lines.push(`#### ${e.name}`, '');
        if (e.doc) lines.push(e.doc, '');
        lines.push('```ts', ...e.signatures, '```', '');
      }
      continue;
    }
    for (const e of ofKind) {
      const alias = e.renamedFrom ? ` (re-export of \`${e.renamedFrom}\`)` : '';
      const text = e.doc || shape(e);
      lines.push(`- ${code(e.name)}${alias}${text ? ` — ${text}` : ''}`);
    }
    lines.push('');
  }
}
lines.push('## Subpath index', '');
for (const { key, name, exports } of subpaths) {
  lines.push(`### ${key.slice(2)}`, '', code(name), '');
  const sorted = [...exports.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of sorted) {
    const text = e.doc || shape(e);
    lines.push(`- ${code(e.name)}${text ? ` — ${text}` : ''}`);
  }
  lines.push('');
}
// Match the checked-in formatter so --check and repository lint have one output.
const generated = execFileSync(
  process.execPath,
  [join(root, 'node_modules/@biomejs/biome/bin/biome'), 'format', '--stdin-file-path=docs/api.md'],
  { input: `${lines.join('\n').trimEnd()}\n`, encoding: 'utf8', cwd: root },
);
if (process.argv.includes('--check')) {
  const current = existsSync(out) ? readFileSync(out, 'utf8') : undefined;
  if (current !== generated) {
    console.error(`api-doc: ${relative(root, out)} is stale; run npm run api-doc`);
    if (current === undefined) {
      console.error('  Reference file is missing.');
    } else {
      const before = current.split('\n');
      const after = generated.split('\n');
      const first = after.findIndex((line, i) => line !== before[i]);
      const index = first < 0 ? after.length : first;
      console.error(`  First difference at line ${index + 1}:`);
      console.error(`- ${clip(before[index] ?? '(end of file)', 160)}`);
      console.error(`+ ${clip(after[index] ?? '(end of file)', 160)}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`api-doc: ${relative(root, out)} is current (${exportsMap.size} exports)`);
  }
} else {
  writeFileSync(out, generated);
  console.log(
    `api-doc: ${exportsMap.size} root exports and ${subpaths.length} subpaths in ${groupNames.length} modules -> ${relative(root, out)}`,
  );
}

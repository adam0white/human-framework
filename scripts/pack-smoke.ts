/** Pack the built HF package and run its minimal host example outside workspace resolution. */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { packedFilename } from './npm-pack.ts';

const root = resolve(import.meta.dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'hf-pack-smoke-'));
try {
  // CI builds first. Skip lifecycle scripts so packing consumes that exact build.
  const filename = packedFilename(
    execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', temp], {
      cwd: join(root, 'packages/human'),
      encoding: 'utf8',
    }),
  );
  const consumer = join(temp, 'consumer');
  mkdirSync(consumer);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  execFileSync(
    'npm',
    ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false', join(temp, filename)],
    { cwd: consumer, stdio: 'inherit' },
  );
  const installed = join(consumer, 'node_modules/@adam0white/human-framework');
  const pkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')) as { name: string };
  if (pkg.name !== '@adam0white/human-framework') throw new Error('pack-smoke: wrong installed package');
  // npm readers need a packaged file or a full repository URL for each example.
  const readme = readFileSync(join(installed, 'README.md'), 'utf8');
  for (const [, file] of readme.matchAll(/\]\((?:\.\/)?(examples\/[^#)\s]+)(?:#[^)]+)?\)/g)) {
    if (file && !existsSync(join(installed, file)))
      throw new Error(`pack-smoke: missing README target ${file}`);
  }
  const examples = [
    'minimal.ts',
    'host-projections.ts',
    'host-loop.ts',
    'traditions.ts',
    'joinery.ts',
    'watching.ts',
    'exchange.ts',
    'verify-copy-worker.ts',
    'verify-copy-browser.ts',
  ];
  for (const file of examples)
    copyFileSync(join(root, 'packages/human/examples', file), join(consumer, file));
  // Resolve the compiler and Node types from the lockfile. All HF imports
  // must resolve from the extracted tarball, including transitive declarations.
  const compiler = join(root, 'node_modules/.bin/tsc');
  const args = [
    '--ignoreConfig',
    '--noEmit',
    '--strict',
    '--skipLibCheck',
    'false',
    '--allowImportingTsExtensions',
    '--noUncheckedIndexedAccess',
    '--target',
    'ES2024',
    '--module',
    'NodeNext',
    '--types',
    'node',
    '--typeRoots',
    join(root, 'node_modules/@types'),
    ...examples,
  ];
  execFileSync(compiler, args, { cwd: consumer, stdio: 'inherit' });
  for (const file of examples) execFileSync(process.execPath, [file], { cwd: consumer, stdio: 'inherit' });
  // Fault injection is confined to this disposable installed package. A
  // working JS import alone does not establish that TypeScript hosts can use it.
  rmSync(join(installed, 'dist/portable-person.d.ts'));
  const broken = spawnSync(compiler, args, { cwd: consumer, encoding: 'utf8' });
  if (
    (broken.status !== 2 && broken.status !== 1) ||
    !/TS(?:7016|2307).*portable/.test(broken.stdout + broken.stderr)
  )
    throw new Error('pack-smoke: missing portable declarations escaped the consumer check');
  console.log('pack-smoke: compiled and ran the packed host. Missing declarations were rejected.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}

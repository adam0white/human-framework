#!/usr/bin/env node
// Run after the frozen install: node scripts/lab-linked-capacity.mjs
// An absolute path to an already installed Wrangler bin can be supplied as WRANGLER_BIN.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const wrangler = process.env.WRANGLER_BIN
  ? await realpath(process.env.WRANGLER_BIN)
  : await realpath(resolve(root, 'node_modules/wrangler/bin/wrangler.js'));
const requireFromWrangler = createRequire(wrangler);
const { build } = requireFromWrangler('esbuild');
const workerd = requireFromWrangler.resolve('workerd/bin/workerd');
const compatibilityDate = process.env.WORKER_COMPATIBILITY_DATE ?? '2026-11-05';
assert.match(compatibilityDate, /^\d{4}-\d{2}-\d{2}$/);
const expectOverflow = process.argv.includes('--expect-overflow');
const cases = [
  { name: 'many_addresses', global: 3 },
  { name: 'one_hot_address', address: 2 },
  { name: 'ledger_day_cap', objects: 3 },
  { name: 'byte_cap', bytes: 10_000, payloadBytes: 5800 },
  { name: 'slow_r2' },
  { name: 'object_restart' },
];
const deadlineMs = 40;

function substitute(contents, pattern, value) {
  assert.match(contents, pattern, 'test cap no longer matches the Worker source');
  return contents.replace(pattern, (_, prefix) => `${prefix}${value}`);
}

async function bundle(scenario) {
  const result = await build({
    entryPoints: [resolve(root, 'scripts/lab-linked-capacity-worker.mjs')],
    bundle: true,
    format: 'esm',
    target: 'es2024',
    write: false,
    plugins: [
      {
        name: 'local-linked-capacity-limits',
        setup(plugin) {
          plugin.onLoad({ filter: /\/(src\/lab\/linked|worker\/lab)\.ts$/ }, async ({ path }) => {
            let contents = await readFile(path, 'utf8');
            if (path.endsWith('/worker/lab.ts')) {
              contents = substitute(contents, /(const CAS_BUDGET_MS = )[\d_]+/, deadlineMs);
            } else {
              contents = substitute(contents, /(dailyObjects: )[\d_]+/, scenario.objects ?? 64);
              contents = substitute(
                contents,
                /(dailyBytes: )[\d_]+(?:\s*\*\s*[\d_]+)*/,
                scenario.bytes ?? 1_000_000,
              );
            }
            return { contents, loader: 'ts', resolveDir: dirname(path) };
          });
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

const working = await mkdtemp(resolve(root, '.lab-linked-capacity-'));
try {
  const services = [];
  for (const scenario of cases) {
    const script = `${scenario.name}.js`;
    await writeFile(resolve(working, script), await bundle(scenario));
    services.push(`(
      name = "${scenario.name}",
      worker = (
        modules = [(name = "test", esModule = embed "${script}")],
        compatibilityDate = "${compatibilityDate}",
        bindings = [
          (name = "LEDGER", durableObjectNamespace = (className = "LinkedLedger")),
          (name = "SCENARIO", json = ${JSON.stringify(JSON.stringify({ ...scenario, expectOverflow }))})
        ],
        durableObjectNamespaces = [
          (className = "LinkedLedger", uniqueKey = "${scenario.name}", enableSql = true)
        ],
        durableObjectStorage = (localDisk = "sqlite"),
        globalOutbound = "blocked"
      )
    )`);
  }
  const config = resolve(working, 'test.capnp');
  await writeFile(
    config,
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "sqlite", disk = (path = ".", writable = true)),
    (name = "blocked", worker = (
      modules = [(name = "blocked", esModule = "export default { fetch() { throw new Error('Outbound disabled'); } }")],
      compatibilityDate = "${compatibilityDate}", globalOutbound = "blocked"
    )),
    ${services.join(',\n')}
  ]
);`,
  );
  // With no sockets or network service, even a future code path cannot reach a live binding.
  execFileSync(workerd, ['test', '--experimental', config], { stdio: 'inherit', cwd: working });
} finally {
  await rm(working, { recursive: true, force: true });
}

/** Opt-in parity check. Uses disposable local browsers and local workerd only. */
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { build } from 'vite';
import type { RunCopy, RunCopyVerification } from '../packages/human/src/index.ts';
import { probe } from './runtime-probe.ts';

const entry = fileURLToPath(new URL('./runtime-probe.ts', import.meta.url));
const expected = probe();
console.log('Node', process.version, expected.hashes.full);
const compiled = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry, formats: ['es'] },
    target: 'es2022',
    minify: false,
  },
});
const chunks = [compiled].flat().flatMap((bundle) => {
  assert('output' in bundle);
  return bundle.output.filter((out) => out.type === 'chunk');
});
const [chunk] = chunks;
assert(chunk && chunks.length === 1, 'expected one browser and Worker bundle');
assert.deepEqual([...chunk.imports, ...chunk.dynamicImports], [], 'unexpected external module dependency');

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage();
    // about:blank and its blob worker have distinct opaque origins. Use an
    // intercepted document to give the module and worker one shared origin.
    await page.route('https://hf.test/', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    );
    await page.goto('https://hf.test/');
    const actual: { result: typeof expected; report: RunCopyVerification } = await page.evaluate(
      async (code) => {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        const source = `import { verifyRunCopy } from ${JSON.stringify(url)};
        self.onmessage = (event) => self.postMessage(verifyRunCopy(event.data));`;
        const workerURL = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        const start = () => new Worker(workerURL, { type: 'module' });
        const session = new AbortController();
        const timer = setTimeout(() => session.abort(new Error('Replay timed out')), 15_000);
        try {
          const loaded: typeof import('./runtime-probe.ts') = await import(url);
          const pending: { copy?: RunCopy; check?: ReturnType<typeof loaded.verifyInBrowser> } = {};
          // The callback starts a real structured-clone round trip. The page
          // advances its live branch before it can receive the reply.
          const result = loaded.probe((copy) => {
            pending.copy = copy;
            pending.check = loaded.verifyInBrowser(copy, start, session.signal);
          });
          const { check, copy } = pending;
          if (!copy || !check) throw new Error('Missing whole checkpoint');
          const report = await check;
          if (!report.ok) throw new Error(report.error.message);
          const bad = await loaded.verifyInBrowser({ ...copy, body: `${copy.body} ` }, start, session.signal);
          if (bad.ok || bad.error.code !== 'hash-mismatch') throw new Error('Damaged copy was not refused');
          const abandoned = loaded.verifyInBrowser(copy, start, session.signal);
          const reason = new Error('Different save opened');
          session.abort(reason);
          const cancelled = await abandoned.then(
            () => false,
            (error) => error === reason,
          );
          if (!cancelled) throw new Error('Abandoned audit was not cancelled');
          return { result, report: report.value };
        } finally {
          clearTimeout(timer);
          session.abort();
          URL.revokeObjectURL(workerURL);
          URL.revokeObjectURL(url);
        }
      },
      chunk.code,
    );
    assert.deepEqual(actual.result, expected);
    assert.equal(actual.report.copyDigest, expected.copy);
    assert.notEqual(actual.report.copyDigest, expected.resumed);
    assert.equal(actual.report.transactions, 2);
    assert.equal(actual.report.fullHash, expected.hashes.full);
    assert.equal(actual.report.verified, true);
    console.log(
      engine.name(),
      browser.version(),
      'matched Node and verified, refused and cancelled worker jobs',
    );
  } finally {
    await browser.close();
  }
}

process.env.WRANGLER_SEND_METRICS = 'false';
const { unstable_dev } = await import('wrangler');
const directory = mkdtempSync(join(tmpdir(), 'hf-runtime-'));
try {
  const script = join(directory, 'probe.mjs');
  const config = join(directory, 'wrangler.json');
  writeFileSync(script, chunk.code);
  for (const flags of [[], ['nodejs_compat']]) {
    writeFileSync(
      config,
      JSON.stringify({
        name: 'hf-runtime-probe',
        main: 'probe.mjs',
        compatibility_date: '2026-11-05',
        compatibility_flags: flags,
      }),
    );
    const worker = await unstable_dev(script, {
      config,
      local: true,
      ip: '127.0.0.1',
      port: 0,
      inspect: false,
      persist: false,
      bundle: false,
      logLevel: 'error',
      experimental: {
        forceLocal: true,
        watch: false,
        disableExperimentalWarning: true,
        disableDevRegistry: true,
      },
    });
    try {
      const response = await worker.fetch();
      assert(response.ok, `local Worker returned ${response.status}`);
      assert.deepEqual(await response.json(), expected);
      console.log('workerd', JSON.stringify(flags), 'matched Node');
    } finally {
      await worker.stop();
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

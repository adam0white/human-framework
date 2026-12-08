// Entry point for the socket-free workerd test. The request, gzip and SQLite ledger are
// real; the R2 and edge rate limit bindings model their relevant operations locally.
import worker, { LinkedLedger as DayLedger } from '../apps/site/worker/lab.ts';

const attempts = 8;
const slowMs = 100;
const directory = 'private/linked-index.json';
const restartId = '3'.padStart(32, '0');

function check(ok, error) {
  if (!ok) throw new Error(error);
}

function rateLimit(limit) {
  const counters = new Map();
  return {
    async limit({ key }) {
      const used = counters.get(key) ?? 0;
      counters.set(key, used + 1);
      return { success: used < limit };
    },
  };
}

let injectSlowR2 = false;

function testBucket() {
  const objects = new Map();
  let sequence = 0;
  return {
    async get(key) {
      return objects.get(key) ?? null;
    },
    async head(key) {
      return this.get(key);
    },
    async put(key, value, options) {
      const onlyIf = options?.onlyIf;
      if (injectSlowR2 && key === directory && onlyIf) {
        await scheduler.wait(slowMs);
        // A second writer wins the directory CAS before the tested write returns.
        await this.put(key, JSON.stringify({ v: 2, days: [] }));
      }
      const etag = objects.get(key)?.etag;
      const conditionHolds = (current) =>
        (!onlyIf?.etagMatches || onlyIf.etagMatches === current) &&
        (onlyIf?.etagDoesNotMatch !== '*' || !current);
      if (!conditionHolds(etag)) return null;
      const bytes = await new Response(value).arrayBuffer();
      // Recheck after streaming the body so concurrent creation stays first-write-wins.
      if (!conditionHolds(objects.get(key)?.etag)) return null;
      const object = {
        key,
        etag: String(++sequence),
        uploaded: new Date(),
        size: bytes.byteLength,
        customMetadata: options?.customMetadata ?? {},
        arrayBuffer: async () => bytes,
        text: async () => new TextDecoder().decode(bytes),
        json: async () => JSON.parse(new TextDecoder().decode(bytes)),
      };
      objects.set(key, object);
      return object;
    },
    async list({ prefix = '' } = {}) {
      return { objects: [...objects.values()].filter(({ key }) => key.startsWith(prefix)), truncated: false };
    },
  };
}

const LAB = testBucket();

export class LinkedLedger extends DayLedger {
  constructor(state, env) {
    super(state, { ...env, LAB });
    this.testState = state;
    this.scenario = env.SCENARIO;
  }

  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/drain-now') {
      await this.alarm();
      return Response.json(true);
    }
    if (this.scenario.name !== 'object_restart') return super.fetch(req);
    const restarted = await this.testState.storage.get('injected-restart');
    if (path === '/restart-check') {
      return Response.json(restarted && !this.aborted);
    }
    if (!restarted) {
      const call = await req.clone().json();
      if (call.op === 'index' && call.key.endsWith(`/${restartId}.json.gz`)) {
        await this.testState.storage.put('injected-restart', true);
        await this.testState.storage.sync();
        this.aborted = true;
        this.testState.abort('injected restart during linked index');
      }
    }
    return super.fetch(req);
  }
}

function post(env, ctx, number, scenario) {
  const id = number.toString(16).padStart(32, '0');
  const payload = crypto.getRandomValues(new Uint8Array(scenario.payloadBytes ?? 0)).toBase64();
  const record = {
    v: 2,
    id,
    player: 'a'.repeat(32),
    session: 'b'.repeat(32),
    runId: 'c'.repeat(32),
    game: 'lantern',
    kind: 'run',
    at: Date.now(),
    build: {},
    data: { payload },
  };
  return async () => {
    const gzip = new Blob([JSON.stringify(record)]).stream().pipeThrough(new CompressionStream('gzip'));
    const req = new Request('http://localhost/lab/api/linked', {
      method: 'POST',
      headers: {
        Origin: 'http://localhost',
        'CF-Connecting-IP': `192.0.2.${scenario.address ? 1 : number}`,
      },
      body: await new Response(gzip).arrayBuffer(),
    });
    const response = await worker.fetch(req, env, ctx);
    const text = await response.text();
    const body = text ? JSON.parse(text) : {};
    const receipt = response.status === 200 && body.ok === true && body.id === id;
    const queued = receipt && body.queued === true && Object.keys(body).length === 3;
    const accepted = receipt && Object.keys(body).length === 2;
    const isolatedLimit = scenario.address ? 'address_rate' : scenario.global ? 'global_rate' : undefined;
    const reason =
      body.code ?? (response.status === 429 ? isolatedLimit : undefined) ?? body.error ?? 'unknown';
    return { id, payload, queued, accepted, refusal: `${response.status} ${reason}` };
  };
}

async function copies(bucket) {
  const [main, overflow] = await Promise.all([
    bucket.list({ prefix: 'linked/' }),
    bucket.list({ prefix: 'private/linked-overflow/' }),
  ]);
  const raw = [];
  for (const object of [...main.objects, ...overflow.objects]) {
    const bytes = await object.arrayBuffer();
    const signature = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    const stream = new Blob([bytes]).stream();
    const body =
      signature[0] === 0x1f && signature[1] === 0x8b
        ? stream.pipeThrough(new DecompressionStream('gzip'))
        : stream;
    const parsed = await new Response(body).json();
    raw.push(parsed.record ?? parsed);
  }
  return raw;
}

const expected = {
  many_addresses: { accepted: 3, queued: 5 },
  one_hot_address: { accepted: 2, queued: 0, refusal: '429 address_rate' },
  ledger_day_cap: { accepted: 3, queued: 5 },
  byte_cap: { accepted: 1, queued: 0, refusal: '429 daily_capacity' },
  slow_r2: { accepted: 0, queued: 8 },
  object_restart: { accepted: 7, queued: 1 },
};

export default {
  async test(_ctrl, bindings, ctx) {
    const scenario = bindings.SCENARIO;
    injectSlowR2 = scenario.name === 'slow_r2';
    const env = {
      ...bindings,
      LAB,
      LEDGER_FROM: '2000-01-01',
      EVENTS_LIMIT: rateLimit(scenario.address ?? 64),
      EVENTS_ALL: rateLimit(scenario.global ?? 64),
    };
    const day = new Date().toISOString().slice(0, 10);
    await LAB.put(directory, JSON.stringify({ v: 2, days: scenario.name === 'slow_r2' ? [] : [day] }));
    const send = Array.from({ length: attempts }, (_, index) => post(env, ctx, index + 1, scenario));
    let results;
    if (scenario.name === 'object_restart') {
      const beforeRestart = await Promise.all(send.slice(0, 2).map((sendOne) => sendOne()));
      check(
        beforeRestart.every((result) => result.accepted),
        'control failed before restart',
      );
      const interrupted = await send[2]();
      const afterRestart = await Promise.all(send.slice(3).map((sendOne) => sendOne()));
      results = [...beforeRestart, interrupted, ...afterRestart];
    } else {
      results = await Promise.all(send.map((sendOne) => sendOne()));
    }
    const bodies = await copies(LAB);
    const stored = ({ id, payload }) =>
      bodies.some((body) => body.id === id && body.data?.payload === payload);
    const refused = {};
    for (const { accepted, queued, refusal } of results) {
      if (!accepted && !queued) refused[refusal] = (refused[refusal] ?? 0) + 1;
    }
    const report = {
      scenario: scenario.name,
      attempts,
      accepted: results.filter((result) => result.accepted).length,
      queued: results.filter((result) => result.queued).length,
      refused,
      missingBeforeRetry: results.filter((result) => !stored(result)).length,
      lost: results.filter((result) => (result.accepted || result.queued) && !stored(result)).length,
    };
    const stub = env.LEDGER.get(env.LEDGER.idFromName(day));
    if (scenario.expectOverflow && report.queued) {
      injectSlowR2 = false;
      check((await stub.fetch('https://ledger/drain-now')).ok, 'alarm call failed');
      const indexed = (await (await LAB.get(`private/linked-index/${day}.json`))?.json())?.records ?? [];
      const acknowledged = results.filter((result) => result.accepted || result.queued);
      report.indexedAfterDrain = acknowledged.filter(
        ({ id }) => indexed.filter((entry) => entry.id === id).length === 1,
      ).length;
      check(report.indexedAfterDrain === acknowledged.length, 'alarm must index each receipt exactly once');
    }
    if (scenario.name === 'object_restart') {
      const retried = await send[2]();
      const afterRetry = await copies(LAB);
      report.retried = retried.accepted ? 'accepted' : retried.queued ? 'queued' : retried.refusal;
      report.interruptedRecordCopies = afterRetry.filter((record) => record.id === retried.id).length;
      const restart = await stub.fetch('https://ledger/restart-check');
      check(await restart.json(), 'the interrupted request should restart its Durable Object');
      check(report.interruptedRecordCopies === 1, 'restart retry should leave one raw record');
    }
    console.log(JSON.stringify(report));
    check(report.lost === 0, 'every acknowledged record should have a stored copy');
    if (scenario.expectOverflow) {
      const { accepted, queued, refusal } = expected[scenario.name];
      check(report.accepted === accepted && report.queued === queued, 'unexpected capacity result');
      if (refusal) check(refused[refusal] === attempts - accepted - queued, 'unexpected refusal reason');
    }
  },
};

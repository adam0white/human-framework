/** Wall time includes scheduler delays. Thread CPU includes only this Node thread. */
import { cpus, loadavg } from 'node:os';

export type Timing = { wall: number; cpu: number };
export type Timings = Map<string, Timing[]>;

export function measure<T>(times: Timings, name: string, f: () => T): T {
  const cpu = process.threadCpuUsage();
  const begin = performance.now();
  const result = f();
  const elapsed = performance.now() - begin;
  const used = process.threadCpuUsage(cpu);
  const list = times.get(name) ?? [];
  list.push({ wall: elapsed, cpu: (used.user + used.system) / 1000 });
  times.set(name, list);
  return result;
}

export function stats(samples: Timing[]) {
  const values = samples.map((s) => s.wall).sort((a, b) => a - b);
  const cpu = samples.map((s) => s.cpu).sort((a, b) => a - b);
  const percentile = (series: number[], p: number) => {
    const value = series[Math.ceil(series.length * p) - 1];
    if (value === undefined) throw new RangeError('missing benchmark sample');
    return value;
  };
  return {
    n: values.length,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    total: values.reduce((a, b) => a + b, 0),
    cpuP50: percentile(cpu, 0.5),
    cpuP95: percentile(cpu, 0.95),
    cpuMs: cpu.reduce((a, b) => a + b, 0),
    ...(process.env.HF_BENCH_SAMPLES ? { samples } : {}),
  };
}

export function report(mode: string, times: Timings, result: unknown) {
  const ms = Object.fromEntries([...times].map(([name, values]) => [name, stats(values)]));
  console.log(
    JSON.stringify({
      mode,
      ms,
      result,
      node: process.version,
      cpu: cpus()[0]?.model,
      load: loadavg(),
      maxRSSKiB: process.resourceUsage().maxRSS,
    }),
  );
}

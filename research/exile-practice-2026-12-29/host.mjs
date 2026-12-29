import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve, relative } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

export const hash = value => createHash('sha256').update(value).digest('hex');

export async function load(version, games, dist) {
  assert(['5.1.3', '5.2.0'].includes(version));
  games = resolve(games);
  const game = resolve(games, 'experiments/exile');
  dist = resolve(dist);
  const url = path => pathToFileURL(path).href;
  const vendor = url(join(game, 'hf/engine.js'));
  const clock = url(join(game, 'hf/traveller-clock.js'));
  const observer = new URL('./observer.mjs', import.meta.url).href;
  const selected = version === '5.1.3' ? vendor : url(join(dist, 'index.js'));
  const sources = {game: {}, engine: {}};
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'bridge:engine') return {url: selected, shortCircuit: true};
      const resolved = next(specifier, context);
      if (resolved.url !== vendor) return resolved;
      return {url: context.parentURL === clock ? observer : selected, shortCircuit: true};
    },
    load(name, context, next) {
      const result = next(name, context);
      if (!name.startsWith('file:') || name === observer) return result;
      const path = fileURLToPath(name);
      const digest = hash(result.source ?? readFileSync(path));
      if (name === vendor) {
        assert.equal(version, '5.1.3');
        sources.engine['engine.js'] = digest;
      } else if (path.startsWith(dist + '/')) {
        assert.equal(version, '5.2.0');
        sources.engine[relative(dist, path)] = digest;
      } else if (path.startsWith(games + '/')) sources.game[relative(games, path)] = digest;
      else assert.fail('Unexpected dependency ' + name);
      return result;
    },
  });
  const fromGame = file => import(url(join(game, file)));
  const host = await fromGame('hf/host.js');
  const play = await fromGame('frontier/simulation.js');
  const {prime} = await fromGame('hf/kernel.js');
  const {lotQuote} = await fromGame('frontier/economy.js');
  const {interval, unit, at} = await fromGame('hf/ensemble-cast.js');
  const {practiceLock} = await fromGame('frontier/training.js');
  const {take, inspect, restoreRunCopy} = await import(observer);
  const pin = () => Object.fromEntries(Object.entries(sources).map(([key, rows]) => {
    const files = Object.keys(rows).sort();
    return [key, {files: files.length, sha256: hash(files.map(f => f + ' ' + rows[f] + '\n').join(''))}];
  }));
  return {...host, ...play, prime, lotQuote, interval, unit, at, practiceLock, take, inspect, restoreRunCopy, pin, sources};
}

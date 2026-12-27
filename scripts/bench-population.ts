/** One-thread, fixed adult population, no physiology. See docs/population-5.md.
 * Run under the Lab suite lock after the package build. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { authoredPerson, exampleOffers } from '../packages/human/examples/minimal.ts';
import { createRng, random } from '../packages/human/src/core/random.ts';
import { matchAppointments } from '../packages/human/src/experience/index.ts';
import { RUN_ENGINE } from '../packages/human/src/run-engine.ts';
import {
  ageSocialTies,
  SOCIAL_DEFAULTS,
  type SocialActor,
  socialEvent,
  socialTerms,
} from '../packages/human/src/social/social.ts';
import { networkAt, persistent } from './population-metrics.ts';

const hour = 3600000,
  day = 24 * hour;
function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Incomplete daily schedule');
  return value;
}
function run(seed: number, learning: boolean) {
  const begin = performance.now();
  const rng = createRng(seed),
    uniform = () => random(rng);
  const calendar = createHash('sha256'),
    outcomes = createHash('sha256');
  const people = Array.from({ length: 200 }, (_, i) => {
    const id = `person-${i}`;
    const { traits, values } = authoredPerson(id, id).state;
    const view: SocialActor = {
      id,
      now: 0,
      traits,
      values,
      social: { relationships: [], groups: { memberOf: [] }, reserve: {}, impressions: [] },
      conscience: { norms: [] },
      memory: { sourceTrust: {} },
    };
    return { id, age: 20 + Math.floor(60 * uniform()), view };
  });
  const index = new Map(people.map((p) => [p.id, p.view]));
  const census = () =>
    networkAt(
      people.map((person) => ({ id: person.id, age: person.age, ties: person.view.social.relationships })),
    );
  const shift = defined(exampleOffers('shift', ['work'])[0]);
  const ctx = { belongingUrgency: 0.5, tendencies: {} };
  let month: ReturnType<typeof census> | undefined;
  let appointments = 0,
    conflicts = 0;
  calendar.update(JSON.stringify(people.map((p) => [p.id, p.age])));
  for (let n = 1; n <= 365; n++) {
    const from = (n - 1) * day + 6 * hour,
      until = from + hour;
    const shuffled = [...people];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(uniform() * (i + 1));
      const a = defined(shuffled[i]);
      shuffled[i] = defined(shuffled[j]);
      shuffled[j] = a;
    }
    const supplied = new Map<string, boolean>();
    for (const p of people) {
      supplied.set(p.id, uniform() < 0.9);
      ageSocialTies(p.view.social.relationships, 1440, SOCIAL_DEFAULTS);
      p.view.now = from;
    }
    const a = shuffled.slice(0, 100),
      b = shuffled.slice(100);
    const noise = people.map(() => [uniform(), uniform(), uniform(), uniform()]);
    calendar.update(JSON.stringify([shuffled.map((p) => p.id), [...supplied.values()], noise]));
    function options(active: typeof people, other: typeof people, help: boolean) {
      return active.map((person, i) => {
        const preference = defined(noise[i + (help ? 100 : 0)]);
        const ranked = [-2, -1, 1, 2]
          .map((offset, j) => {
            const target = defined(other[(i + offset + 100) % 100]).id;
            const offer = {
              ...shift,
              person: person.id,
              target,
              participants: [target],
              tags: [help ? 'help' : 'social'],
            };
            const terms = socialTerms(person.view, offer, ctx);
            const utility = terms.reduce((s, t) => s + t.value, 0);
            return { target, rank: defined(preference[j]) * 0.12 + (learning ? utility : 0) };
          })
          .filter((q) => q.rank >= 0)
          .sort((x, y) => y.rank - x.rank)
          .map((q) => q.target);
        return { person: person.id, ranked, from, until };
      });
    }
    const { pairs } = matchAppointments({
      durationMs: hour,
      proposers: options(a, b, false),
      hosts: options(b, a, true),
    });
    appointments += pairs.length;
    outcomes.update(JSON.stringify(pairs));
    for (const { proposer, host } of pairs) {
      const success = defined(supplied.get(proposer));
      if (!success) conflicts++;
      for (const [me, you] of [
        [proposer, host],
        [host, proposer],
      ] as const) {
        const view = defined(index.get(me));
        view.now = until;
        const ev = { at: until, otherId: you, magnitude: 1 };
        socialEvent(view, { ...ev, kind: 'shared-work', byMe: true });
        if (success) {
          socialEvent(view, { ...ev, kind: 'help', byMe: true });
          socialEvent(view, { ...ev, kind: 'help', byMe: false });
        } else socialEvent(view, { ...ev, kind: 'conflict', byMe: false });
      }
    }
    if (n === 335) month = census();
    if (performance.now() - begin > 60_000) throw new Error(`Budget failed after day ${n}`);
  }
  const result = persistent(defined(month), census());
  const json = JSON.stringify(people.map((p) => p.view.social));
  outcomes.update(json);
  const ms = Math.round(performance.now() - begin);
  assert(ms <= 60000);
  return {
    seed,
    learning,
    appointments,
    conflicts,
    ms,
    bytes: Buffer.byteLength(json),
    calendar: calendar.digest('hex'),
    outcome: outcomes.digest('hex'),
    ...result,
  };
}
console.log(JSON.stringify(RUN_ENGINE));
let triangles = 0,
  elders = 0,
  feuds = 0;
for (const seed of [7, 19, 43]) {
  const first = run(seed, seed !== 19),
    second = run(seed, seed === 19);
  const [learned, control] = first.learning ? [first, second] : [second, first];
  assert.equal(learned.calendar, control.calendar);
  console.log(JSON.stringify({ learned, control }));
  triangles += Number(learned.disjoint && learned.triangles >= control.triangles + 2);
  elders += Number(learned.elders > control.elders);
  feuds += Number(learned.feuds > control.feuds);
}
console.log(JSON.stringify({ triangles, elders, feuds, criterion: Math.max(triangles, elders, feuds) >= 2 }));

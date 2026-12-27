/** A small headless application using the supported host driver. Run after the package build. */
import { strict as assert } from 'node:assert';
import { exportRun, type Input, replay } from '@adam0white/human-framework';
import { type HostRules, openHost, restoreHost } from '@adam0white/human-framework/host';
import {
  authoredPerson,
  type ExampleHost,
  exampleOffers,
  exampleSpec,
  freshHost,
  isMain,
  MINUTE,
  need,
  openingInputs,
  resolveRequest,
  START,
  serve,
} from './minimal.ts';

const people = ['ada', 'bora'].map((id) => ({ id, offers: exampleOffers(id, ['rest', 'work']) }));
const offers = new Map(people.map((p) => [p.id, p.offers]));
type Command = 'open' | 'continue' | 'close-for-rain';
type Workshop = ExampleHost & { interruptions: number };
export const workshop: HostRules<Workshop, Command> = {
  open(seed) {
    const spec = exampleSpec(seed);
    spec.host.edition = 'workshop-1';
    return {
      spec,
      people: [authoredPerson('ada', 'Ada'), authoredPerson('bora', 'Bora', 'male')],
      world: { ...freshHost(), interruptions: 0 },
    };
  },
  accepts: (v): v is Command => v === 'open' || v === 'close-for-rain' || v === 'continue',
  begin(world, action, turn) {
    if (turn.ordinal === 1 && action === 'open') return openingInputs(people);
    if (turn.ordinal === 1 || action === 'open') throw new Error('Open the workshop once at the start.');
    if (action === 'continue') return [];
    if (!world.active.length) throw new Error('Nobody at the workshop.');
    return world.active.map(
      (act): Input => ({
        id: `rain-${turn.ordinal}-${act.person}`,
        at: turn.until,
        source: { type: 'host', id: 'world' },
        kind: 'activity.interrupted',
        payload: { activityId: act.id, person: act.person, reason: 'rain' },
      }),
    );
  },
  settle(world, requests) {
    const seen = new Set<string>();
    return requests.map((request) => {
      if (request.kind === 'action' && request.stage === 'interrupt') world.interruptions++;
      return resolveRequest(world, request, offers, seen);
    });
  },
};
export function main() {
  const session = openHost(workshop, 19);
  const events = session.play(START + MINUTE, 'open');
  assert.equal(session.world.active.length, 2);
  assert.equal(
    events.filter((e) => e.data.kind === 'decision' && e.data.decision.considered.length === 2).length,
    2,
  );
  const first = session.save();
  const resumed = restoreHost(workshop, first);
  assert.equal(resumed.save(), first);
  for (const version of [session, resumed]) version.play(START + 4 * MINUTE, 'close-for-rain');
  assert.equal(session.world.interruptions, 2);
  assert.equal(session.world.completed, 0);
  assert.equal(resumed.save(), session.save());
  const detached = session.snapshot();
  // Continue a separate branch through the bare step API. Neither branch shares world writes.
  const to = START + 40 * MINUTE;
  serve(detached.run, detached.world, offers, to);
  assert.equal(session.world.completed, 0);
  session.play(to, 'continue');
  const final = exportRun(session.snapshot().run);
  assert.equal(exportRun(detached.run).hashes.full, final.hashes.full);
  assert.deepEqual(detached.world, session.world);
  assert.equal(need(replay(final)).fullHash, final.hashes.full);
  assert.equal(restoreHost(workshop, session.save()).save(), session.save());
  const before = session.save();
  assert.throws(() => session.play(to, 'open'));
  assert.equal(session.save(), before);
  return {
    turns: session.turns,
    interruptions: session.world.interruptions,
    completed: session.world.completed,
    bytes: Buffer.byteLength(session.save()),
  };
}
if (isMain(import.meta.url)) console.log(main());

import { expect, it } from 'vitest';
import { main, workshop } from '../examples/host-loop.ts';
import { MINUTE, START } from '../examples/minimal.ts';
import { openHost, restoreHost } from '../src/host.ts';
import { exportRun, type Input } from '../src/index.ts';
import { hashCanonical } from '../src/run-canonical.ts';

it('publishes and restores two interrupted tasks and continues with or without the driver', () => {
  expect(main()).toMatchObject({ turns: 3, interruptions: 2 });
});
it('discards changed inventory and trial choices if even the last host receipt fails, then retries cleanly', () => {
  let drop = true;
  const host = openHost(
    {
      ...workshop,
      settle(world, requests, turn) {
        const delivered = workshop.settle(world, requests, turn);
        if (drop) {
          world.completed = 100;
          const q = delivered.at(-1);
          if (q?.kind === 'action.resolved') q.payload.requestHash = '0'.repeat(64);
        }
        return delivered;
      },
    },
    19,
  );
  const clean = openHost(workshop, 19);
  const before = host.save();
  expect(() => host.play(START + MINUTE, 'open')).toThrow();
  expect(host.save()).toBe(before);
  expect(host.world.completed).toBe(0);
  expect(host.turns).toBe(0);
  expect(Object.isFrozen(host.world.active)).toBe(true);
  drop = false;
  host.play(START + MINUTE, 'open');
  clean.play(START + MINUTE, 'open');
  expect(host.save()).toBe(clean.save());
  expect(exportRun(host.snapshot().run)).toEqual(exportRun(clean.snapshot().run));
});
it('refuses duplicate keys, a checksum failure, a rechecked foreign world, a future edition and an invalid command', () => {
  const host = openHost(workshop, 19);
  host.play(START + MINUTE, 'open');
  const original = host.save();
  const fake = JSON.parse(original);
  expect(() => restoreHost(workshop, original.replace('"world":', '"w\\u006frld":{},"world":'))).toThrow(
    /envelope/,
  );
  fake.body.world.completed = 3;
  expect(() => restoreHost(workshop, JSON.stringify(fake))).toThrow(/checksum/);
  const replay = () =>
    restoreHost(
      workshop,
      JSON.stringify({ body: fake.body, checksum: hashCanonical('hf-host/v1', fake.body) }),
    );
  expect(replay).toThrow(/mismatch/);
  fake.body.world.completed = 0;
  fake.body.edition = 'future';
  expect(replay).toThrow(/mismatch/);
  fake.body.edition = 'workshop-1';
  fake.body.commands[0].command = 'charge';
  expect(replay).toThrow(/command/);
  expect(host.save()).toEqual(original);
});

it('publishes only the last committed turn’s private learning across host boundaries', () => {
  let drop = false;
  let settlements = 0;
  const watched: typeof workshop = {
    ...workshop,
    open(seed) {
      const start = workshop.open(seed);
      start.spec.definitions.skills = [{ id: 'joinery', domain: 'motor', label: 'Joinery' }];
      const ada = start.people.find((p) => p.id === 'ada');
      if (!ada) throw Error('missing observer');
      ada.state.skills = [{ id: 'joinery', level: 0.2, practicedMs: 0, lastPracticed: START }];
      return start;
    },
    begin(world, action, turn) {
      const inputs = workshop.begin(world, action, turn);
      const see = (id: string, at: number): Input => ({
        id,
        at,
        kind: 'skill.witnessed',
        source: { type: 'host', id: 'world' },
        payload: {
          person: 'ada',
          teacher: 'bora',
          skill: 'joinery',
          durationMs: MINUTE,
          modelLevel: 0.9,
          domain: 'motor',
          evidenceId: id,
        },
      });
      if (action === 'open') return [...inputs, see('first', turn.from), see('second', turn.until)];
      if (action === 'close-for-rain') return [...inputs, see('third', turn.from + 1)];
      return inputs;
    },
    settle(world, requests, turn) {
      settlements++;
      const answers = workshop.settle(world, requests, turn);
      return drop ? [] : answers;
    },
  };
  const session = openHost(watched, 19);
  const log = () => session.lastLearning();
  expect(log()).toEqual([]);
  session.play(START + MINUTE, 'open');
  expect(settlements).toBeGreaterThan(0);
  expect(log()).toMatchObject([
    { evidenceId: 'first', at: START, person: 'ada' },
    { evidenceId: 'second', at: START + MINUTE, person: 'ada' },
  ]);
  const committed = log();
  expect(Object.isFrozen(committed)).toBe(true);
  expect(Object.isFrozen(committed[0])).toBe(true);
  const saved = session.save();
  expect(saved).not.toContain('practicedMsDelta');
  expect(restoreHost(watched, saved).lastLearning()).toEqual(committed);
  drop = true;
  expect(() => session.play(START + 2 * MINUTE, 'close-for-rain')).toThrow(/receipt/);
  expect(log()).toEqual(committed);
  expect(session.save()).toEqual(saved);
  drop = false;
  session.play(START + 2 * MINUTE, 'close-for-rain');
  expect(log()).toMatchObject([{ evidenceId: 'third' }]);
  expect(committed).toHaveLength(2);
  session.play(START + 3 * MINUTE, 'continue');
  expect(log()).toEqual([]);
});

import { expect, test } from 'vitest';
import { agendaOwner } from '../src/agenda/agenda.ts';
import { agendaContext, commitment, held, person, span } from './w2-fixture.ts';

test('an unkept held worship window creates debt; released make-up reopens the original debt', () => {
  const p = person();
  p.actor.conscience.norms = [held('fixture-worship')];
  p.actor.agenda.commitments = [
    commitment('duty', { kind: 'worship', normId: 'fixture-worship', until: 60000 }),
  ];
  const missed = agendaOwner.advance(p.actor.agenda, {
    ...span(0, 60001, p.frame.effective),
    body: p.actor.body,
    activity: null,
    norms: p.actor.conscience.norms,
    catalog: [],
  }).state;
  expect(missed.commitments[0]?.status).toBe('broken');
  expect(missed.owed[0]?.ofId).toBe('duty');
  const scheduled = agendaOwner.receive(
    missed,
    { type: 'make-up', commitmentId: 'duty', window: { start: 120000, end: 180000 } },
    agendaContext(p),
  ).state;
  expect(scheduled.owed[0]?.scheduledAs).toBeDefined();
  const reopened = agendaOwner.advance(scheduled, {
    ...span(60001, 180001, p.frame.effective),
    body: p.actor.body,
    activity: null,
    norms: p.actor.conscience.norms,
    catalog: [],
  }).state;
  expect(reopened.owed[0]?.scheduledAs).toBeUndefined();
  expect(reopened.owed).toHaveLength(1);
});
test('only distinct daily prayers count towards, and are dropped by, the unconsciousness waiver', () => {
  const HOUR = 3600000;
  const p = person();
  p.actor.conscience.norms = [held('salah'), held('fixture-worship')];
  const duty = (id: string, normId: string, from: number, until: number) =>
    commitment(id, { kind: 'worship', normId, actions: ['pray'], from: from * HOUR, until: until * HOUR });
  const downedSince = (agenda: typeof p.actor.agenda, since: number, from: number, to: number) => {
    let state = agenda,
      at = from * HOUR;
    for (const end = to * HOUR + 1; at < end; ) {
      const context = {
        body: { ...p.actor.body, downed: { since: since * HOUR, reason: 'injury' } },
        activity: null,
        norms: p.actor.conscience.norms,
        catalog: [],
      };
      const probe = agendaOwner.advance(state, { ...span(at, end, p.frame.effective), ...context });
      const next = probe.nextBoundary;
      const stop = next !== null && next < end ? next : end;
      state =
        stop === end
          ? probe.state
          : agendaOwner.advance(state, { ...span(at, stop, p.frame.effective), ...context }).state;
      at = stop;
    }
    return state;
  };
  const owed = (agenda: typeof p.actor.agenda) => agenda.owed.map((debt) => debt.ofId);
  const prayers = [
    duty('dhuhr', 'salah', 12, 15),
    duty('asr', 'salah', 15, 18),
    duty('maghrib', 'salah', 18, 20),
    duty('isha', 'salah', 20, 29),
    duty('fajr', 'salah', 29, 30),
    duty('next-dhuhr', 'salah', 36, 39),
  ];
  // One missed prayer, authored twice for the same time, beside five unrelated duties: nothing lapses.
  p.actor.agenda.commitments = [
    duty('dhuhr', 'salah', 12, 15),
    duty('dhuhr-again', 'salah', 12, 15),
    ...[16, 17, 18, 19, 20].map((until) => duty(`other-${until}`, 'fixture-worship', 15, until)),
  ];
  const mixed = downedSince(p.actor.agenda, 11, 11, 21);
  expect(owed(mixed)).toHaveLength(7);
  expect(mixed.lapse?.missed).toBe(1);

  // Five prayers stay owed; the stretch lapses only when the time of the sixth has fully passed.
  p.actor.agenda.commitments = [...prayers, duty('other', 'fixture-worship', 12, 16)];
  p.actor.agenda.owed = [
    { ofId: 'before', kind: 'worship', actions: ['pray'], reason: 'missed', at: 0, normId: 'salah' },
  ];
  const five = downedSince(p.actor.agenda, 11, 11, 38);
  expect(owed(five)).toEqual(['before', 'dhuhr', 'other', 'asr', 'maghrib', 'isha', 'fajr']);
  const scheduled = agendaOwner.receive(
    five,
    { type: 'make-up', commitmentId: 'asr', window: { start: 50 * HOUR, end: 51 * HOUR } },
    { ...agendaContext(p), at: 38 * HOUR },
  ).state;
  const six = downedSince(scheduled, 11, 38, 39);
  expect(owed(six)).toEqual(['before', 'other']);
  expect(six.commitments.find((c) => c.makeUpOf === 'asr')?.status).toBe('released');

  // Different prayers whose authored windows overlap, or even coincide, are still different prayers.
  p.actor.agenda.owed = [];
  p.actor.agenda.commitments = [
    { ...duty('dhuhr', 'salah', 12, 18), chain: 'dhuhr' },
    { ...duty('asr', 'salah', 12, 18), chain: 'asr' },
    duty('maghrib', 'salah', 18, 28),
    duty('isha', 'salah', 20, 29),
    duty('fajr', 'salah', 29, 30),
    duty('next-dhuhr', 'salah', 36, 39),
  ];
  const overlapping = downedSince(p.actor.agenda, 11, 11, 39);
  expect(overlapping.lapse?.missed).toBe(6);
  expect(owed(overlapping)).toEqual([]);

  // One chain authored twice with overlapping windows is one prayer; its next day's window is another.
  p.actor.agenda.commitments = [
    { ...duty('fajr', 'salah', 5, 6), chain: 'fajr' },
    { ...duty('fajr-late', 'salah', 5, 7), chain: 'fajr' },
    { ...duty('next-fajr', 'salah', 29, 30), chain: 'fajr' },
  ];
  expect(downedSince(p.actor.agenda, 4, 4, 30).lapse?.missed).toBe(2);
});
test('unknown exemption evidence neither grants travel nor erases an obligation', () => {
  const p = person();
  p.actor.agenda.commitments = [
    commitment('fast', {
      kind: 'abstain',
      normId: 'fixture-fast',
      violatedBy: ['eat'],
      exemptWhen: ['travel'],
    }),
  ];
  const state = agendaOwner.receive(
    p.actor.agenda,
    { kind: 'exemption', traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
    agendaContext(p),
  ).state;
  expect(state.exemptions.traveling.kind).toBe('unobserved');
  expect(state.commitments[0]?.exempt).toBeUndefined();
});

test('paid debt retirement emits detached evidence and preserves unpaid debt', () => {
  const p = person();
  p.actor.agenda.commitments = [
    commitment('paid', { makeUpOf: 'original', status: 'kept', from: -60000, until: 0 }),
    commitment('pending', { makeUpOf: 'other' }),
  ];
  p.actor.agenda.owed = [
    { ofId: 'original', kind: 'duty', actions: ['work'], reason: 'missed', at: 0, scheduledAs: 'paid' },
    { ofId: 'other', kind: 'duty', actions: ['work'], reason: 'missed', at: 0, scheduledAs: 'pending' },
  ];
  const result = agendaOwner.receive(p.actor.agenda, { type: 'retire-paid-make-ups' }, agendaContext(p));
  expect(result.state.owed.map((o) => o.ofId)).toEqual(['other']);
  const event = result.events.find((e) => e.kind === 'make-ups-retired');
  expect(event?.kind).toBe('make-ups-retired');
  if (event?.kind !== 'make-ups-retired') throw new Error('Missing retirement receipt');
  expect(event.receipts[0]?.owed.ofId).toBe('original');
  expect(event.receipts[0]?.commitment.status).toBe('kept');
  expect(p.actor.agenda.owed).toHaveLength(2);
});

test('a missed Eid prayer has no individual make-up even when held as obligatory', () => {
  const p = person();
  const agenda = {
    ...p.actor.agenda,
    commitments: ['eid-prayer', 'salah'].map((normId) =>
      commitment(normId, { kind: 'worship', normId, actions: ['pray'], until: 60_000 }),
    ),
  };
  const close = (asleep: boolean) =>
    agendaOwner.advance(agenda, {
      ...span(0, 60_001, p.frame.effective),
      body: { ...p.actor.body, asleep, since: 0 },
      activity: null,
      norms: [held('eid-prayer'), held('salah')],
      catalog: [],
    }).state;
  for (const asleep of [false, true]) {
    const result = close(asleep);
    expect(result.commitments[0]?.status).toBe(asleep ? 'released' : 'broken');
    expect(result.owed.map((debt) => debt.ofId)).toEqual(['salah']);
  }
});

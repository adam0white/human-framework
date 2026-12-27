import { expect, test } from 'vitest';
import { heardSpeech, type Negotiation, negotiationAt, speak } from '../src/experience/index.ts';

const start: Negotiation = { participants: ['ada', 'bora', 'cem'], until: 90, messages: [] };
const offer = speak(start, 'ada', 1, 'first', { kind: 'offer', terms: 'early' });
const receipt = speak(offer, 'bora', 2, 'read', { kind: 'heard', message: 'first' });
const two = speak(receipt, 'bora', 3, 'yes', { kind: 'promise', offer: 'first' });

test('three people must hear the same live proposal and sign it individually', () => {
  const listen = speak(two, 'cem', 4, 'listen', { kind: 'heard', message: 'first' });
  const final = speak(listen, 'cem', 5, 'last', { kind: 'promise', offer: 'first' });
  expect(negotiationAt(final, 99)).toMatchObject({
    state: 'agreed',
    proposal: { terms: 'early', signatures: ['ada', 'bora', 'cem'] },
  });
  expect(negotiationAt(JSON.parse(JSON.stringify(final)), 99)).toEqual(negotiationAt(final, 99));
  expect(negotiationAt(two, 3).proposal?.signatures).toEqual(['ada', 'bora']);
  expect(() =>
    speak(final, 'ada', 6, 'repeat', { kind: 'offer', terms: 'late', replaces: 'first' }),
  ).toThrow();
  const report = speak(final, 'ada', 7, 'confirmation', { kind: 'heard', message: 'last' });
  expect(heardSpeech(report, 'ada', 7).at(-1)?.act).toEqual({ kind: 'promise', offer: 'first' });
});
test('counteroffers drop all earlier signatures, expire at the declared boundary and can be refused', () => {
  const next = speak(two, 'bora', 3, 'second', { kind: 'offer', terms: 'late', replaces: 'first' });
  expect(negotiationAt(next, 3)).toMatchObject({ state: 'open', proposal: { signatures: ['bora'] } });
  const read = speak(next, 'ada', 4, 'read-next', { kind: 'heard', message: 'second' });
  expect(() => speak(read, 'ada', 5, 'yes-new', { kind: 'promise', offer: 'first' })).toThrow();
  expect(negotiationAt(read, 90).state).toBe('expired');
  expect(() => speak(read, 'ada', 90, 'no', { kind: 'refuse', offer: 'second' })).toThrow();
  const closed = speak(read, 'ada', 89, 'no', { kind: 'refuse', offer: 'second' });
  expect(negotiationAt(closed, 90).state).toBe('refused');
  expect(() => speak(closed, 'ada', 89, 'new', { kind: 'promise', offer: 'second' })).toThrow();
});
test('unattended, repeated, backdated and invented speech cannot mint a signature', () => {
  const before = JSON.stringify(two);
  for (const actor of ['ada', 'bora', 'cem', 'outsider']) {
    expect(() => speak(two, actor, 3, 'another', { kind: 'promise', offer: 'first' })).toThrow();
  }
  expect(() => speak(two, 'cem', 3, 'read', { kind: 'heard', message: 'first' })).toThrow();
  expect(() => speak(two, 'cem', 2, 'too-early', { kind: 'heard', message: 'first' })).toThrow();
  expect(() => speak(two, 'bora', 4, 'bad', { kind: 'offer', terms: 'early', replaces: 'first' })).toThrow();
  expect(() => negotiationAt({ ...two, participants: ['ada', 'bora', 'bora'] }, 4)).toThrow();
  expect(() => speak(two, 'cem', 4, 'bad', { kind: 'heard', message: 'read' })).toThrow();
  expect(JSON.stringify(two)).toBe(before);
});
test('private claims reach one listener after attendance and never reveal the speaker’s intent', () => {
  for (const kind of ['confide', 'lie'] as const) {
    const secret = speak(start, 'ada', 1, 'one', { kind, subject: 'sluice-open', listener: 'bora' });
    expect(heardSpeech(secret, 'bora', 1)).toEqual([]);
    expect(() => speak(secret, 'cem', 1, 'steal', { kind: 'heard', message: 'one' })).toThrow();
    const seen = speak(secret, 'bora', 2, 'listen', { kind: 'heard', message: 'one' });
    expect(heardSpeech(seen, 'bora', 3)).toEqual([
      { at: 1, id: 'one', speaker: 'ada', act: { kind: 'claim', subject: 'sluice-open' } },
    ]);
    expect(heardSpeech(seen, 'cem', 3)).toEqual([]);
  }
});
test('warnings, praise, blame and requests are speech only. Repetition exhausts a bounded turn budget.', () => {
  let log = start;
  const words = ['ask', 'warn', 'praise', 'blame'] as const;
  for (let i = 0; i < 64; i++) {
    const kind = words[i % 4];
    if (!kind) throw Error('Missing utterance');
    log = speak(log, 'ada', i, String(i), { kind, subject: 'bridge' });
  }
  expect(negotiationAt(log, 65)).toMatchObject({ state: 'exhausted', proposal: null });
  expect(() => speak(log, 'bora', 65, 'last', { kind: 'offer', terms: 'late' })).toThrow();
});

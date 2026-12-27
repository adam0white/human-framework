/**
 * Scope: bounded host-side conversation. A host supplies the actual speaker
 * after their action completes, records receipt only after attention and owns
 * the meaning of each immutable terms ID. Signing does not transfer inventory,
 * create work, compel the next act or prove a claim. Each transcript belongs
 * to one negotiation. Hand only heardSpeech() to a participant.
 */
import type { DeepReadonly, Id, Time } from '../run-schema.ts';
import { id } from './guard.ts';

export type SpeechAct =
  | { kind: 'ask' | 'warn' | 'praise' | 'blame'; subject: Id }
  | { kind: 'confide' | 'lie'; subject: Id; listener: Id }
  | { kind: 'offer'; terms: Id; replaces?: Id }
  | { kind: 'promise' | 'refuse'; offer: Id }
  | { kind: 'heard'; message: Id };
export interface Utterance {
  id: Id;
  speaker: Id;
  at: Time;
  act: SpeechAct;
}
export interface Negotiation {
  participants: readonly Id[];
  until: Time;
  messages: readonly Utterance[];
}
export interface Proposal {
  id: Id;
  terms: Id;
  by: Id;
  signatures: readonly Id[];
}
export interface Bargaining {
  state: 'open' | 'agreed' | 'refused' | 'expired' | 'exhausted';
  proposal: Proposal | null;
  at: Time;
}
export type HeardSpeech = {
  id: Id;
  at: Time;
  speaker: Id;
  act: Exclude<SpeechAct, { kind: 'heard' } | { kind: 'confide' | 'lie' }> | { kind: 'claim'; subject: Id };
};

const bound = 64;
function check(value: unknown, message: string): asserts value {
  if (!value) throw new RangeError(message);
}
function identifier(value: Id) {
  id(value);
  check(value.length <= 256, 'Oversize speech identifier');
}
function exact(row: unknown, keys: readonly string[]) {
  check(
    row !== null &&
      typeof row === 'object' &&
      !Array.isArray(row) &&
      Object.keys(row).length === keys.length &&
      keys.every((k) => Object.hasOwn(row, k)),
    'Unexpected speech fields',
  );
}
function validAct(a: DeepReadonly<SpeechAct>) {
  switch (a.kind) {
    case 'ask':
    case 'warn':
    case 'praise':
    case 'blame':
      exact(a, ['kind', 'subject']);
      identifier(a.subject);
      break;
    case 'lie':
    case 'confide':
      exact(a, ['kind', 'subject', 'listener']);
      identifier(a.subject);
      identifier(a.listener);
      break;
    case 'offer':
      exact(a, a.replaces === undefined ? ['kind', 'terms'] : ['kind', 'terms', 'replaces']);
      identifier(a.terms);
      if (a.replaces !== undefined) identifier(a.replaces);
      break;
    case 'promise':
    case 'refuse':
      exact(a, ['kind', 'offer']);
      identifier(a.offer);
      break;
    case 'heard':
      exact(a, ['kind', 'message']);
      identifier(a.message);
      break;
    default:
      throw new RangeError('Unknown speech act');
  }
}
function heardKey(person: Id, message: Id) {
  return JSON.stringify([person, message]);
}
function sign(current: Proposal, signer: Id): Proposal {
  check(!current.signatures.includes(signer), 'Already agreed');
  return { ...current, signatures: [...current.signatures, signer] };
}
function checkLog(log: DeepReadonly<Negotiation>, now: Time) {
  exact(log, ['participants', 'until', 'messages']);
  check(Number.isSafeInteger(log.until) && Number.isSafeInteger(now), 'Invalid conversation clock');
  const { participants, messages } = log;
  check(
    Array.isArray(participants) &&
      participants.length >= 2 &&
      participants.length <= 8 &&
      new Set(participants).size === participants.length,
    'Choose two to eight distinct participants',
  );
  for (const member of participants) identifier(member);
  check(Array.isArray(messages) && messages.length <= bound, 'Conversation limit reached');
  const heard = new Set<string>(),
    utterances = new Map<Id, DeepReadonly<Utterance>>();
  let proposal: Proposal | null = null;
  let state: Bargaining['state'] = 'open';
  let at = Number.MIN_SAFE_INTEGER;
  for (const m of messages) {
    check(state === 'open' || m.act.kind === 'heard', 'Conversation closed');
    exact(m, ['id', 'at', 'speaker', 'act']);
    identifier(m.id);
    check(!utterances.has(m.id), 'Repeated message');
    check(participants.includes(m.speaker), 'Speaker outside conversation');
    check(
      Number.isSafeInteger(m.at) && at <= m.at && m.at <= now && m.at < log.until,
      'Invalid or late message',
    );
    at = m.at;
    const a: DeepReadonly<SpeechAct> = m.act;
    validAct(a);
    if (a.kind === 'heard') {
      const row = utterances.get(a.message);
      check(row && row.act.kind !== 'heard' && row.speaker !== m.speaker, 'Missing prior speech');
      if ('listener' in row.act) check(row.act.listener === m.speaker, 'Private message');
      const key = heardKey(m.speaker, a.message);
      check(!heard.has(key), 'Repeated receipt');
      heard.add(key);
    } else if (a.kind === 'offer') {
      check(a.replaces === proposal?.id, 'Counteroffer needs the current proposal');
      if (proposal)
        check(
          heard.has(heardKey(m.speaker, proposal.id)) && proposal.terms !== a.terms,
          'Counteroffer needs new terms and an attended proposal',
        );
      // A single public proposal replaces every signature including the prior
      // proposer's. Assent is never copied through a change of terms.
      proposal = { id: m.id, terms: a.terms, by: m.speaker, signatures: [m.speaker] };
    } else if (a.kind === 'promise' || a.kind === 'refuse') {
      check(proposal && proposal.id === a.offer, 'Proposal has changed');
      check(
        m.speaker === proposal.by || heard.has(heardKey(m.speaker, a.offer)),
        'Proposal has not been heard',
      );
      if (a.kind === 'refuse') state = 'refused';
      else {
        proposal = sign(proposal, m.speaker);
        if (proposal.signatures.length === participants.length) state = 'agreed';
      }
    } else if ('listener' in a) {
      check(participants.includes(a.listener) && a.listener !== m.speaker, 'Missing private audience');
    }
    utterances.set(m.id, m);
  }
  const result: Bargaining = { at: messages.length ? at : now, proposal, state };
  if (result.state === 'open') {
    if (now >= log.until) result.state = 'expired';
    else if (messages.length === bound) result.state = 'exhausted';
  }
  return { heard, result };
}
/** Restore a host transcript or read the outcome. Deadline is exclusive.
 * A signed agreement remains a record after the conversation deadline. */
export function negotiationAt(log: DeepReadonly<Negotiation>, at: Time): Bargaining {
  return checkLog(log, at).result;
}
/** The host binds the authenticated actor separately from the spoken data.
 * Use the authoritative clock, including at a retry. Only retain an accepted
 * result. A repeated message or a stale signature throws before any mutation. */
export function speak(
  log: DeepReadonly<Negotiation>,
  speaker: Id,
  at: Time,
  message: Id,
  act: DeepReadonly<SpeechAct>,
): Negotiation {
  check(
    Array.isArray(log.messages) &&
      log.messages.length < bound &&
      Array.isArray(log.participants) &&
      log.participants.length <= 8,
    'Conversation limit reached',
  );
  validAct(act);
  const copy = structuredClone(log) as Negotiation;
  const next = {
    ...copy,
    messages: [...copy.messages, { id: message, speaker, at, act: structuredClone(act) }],
  };
  checkLog(next, at);
  return next;
}
/** Listener perspective includes own and attended speech only. Intent to
 * deceive is private. Neither a claim nor an accusation proves its subject. */
export function heardSpeech(log: DeepReadonly<Negotiation>, listener: Id, at: Time): HeardSpeech[] {
  const { heard } = checkLog(log, at);
  check(log.participants.includes(listener), 'Unknown listener');
  const rows: HeardSpeech[] = [];
  for (const m of log.messages) {
    const a = m.act;
    if (a.kind === 'heard' || (m.speaker !== listener && !heard.has(heardKey(listener, m.id)))) continue;
    const act: HeardSpeech['act'] = 'listener' in a ? { kind: 'claim', subject: a.subject } : { ...a };
    rows.push({ id: m.id, speaker: m.speaker, at: m.at, act });
  }
  return rows;
}

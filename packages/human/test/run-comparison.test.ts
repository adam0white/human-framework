import { expect, test } from 'vitest';
import { compareRuns, createRun, exportRun, exportRunJournal, step } from '../src/index.ts';
import { emptyRunSpec } from './run-fixture.ts';
import { accepted } from './run-numerical-fixture.ts';

function story(price: number, length = 3, seed = 7) {
  const run = accepted(createRun({ ...emptyRunSpec(), seed }));
  const opening = accepted(exportRunJournal(run));
  let cursor = opening.cursor;
  const chunks = [];
  let head = opening.head;
  for (let i = 1; i <= length; i++) {
    accepted(
      step(run, {
        until: i,
        inputs: [
          {
            kind: 'world.changed',
            id: `m${i}`,
            at: i,
            source: { type: 'host', id: 'world' },
            payload: {
              expectedRevision: i - 1,
              revision: i,
              put: [],
              remove: [],
              hostState: { 'market.A': [3, i === 2 ? price : 10] },
            },
          },
        ],
      }),
    );
    const next = accepted(exportRunJournal(run, cursor));
    chunks.push(next.chunk);
    cursor = next.cursor;
    head = next.head;
  }
  return { archive: exportRun(run), journal: { opening: opening.opening, chunks, head } };
}

test('a price changes only in the middle. The decoded input and the reached field point to the same transaction', () => {
  const a = story(12),
    b = story(17);
  expect(a.archive.current.world).toEqual(b.archive.current.world);
  const diff = accepted(compareRuns(a.archive, b.journal));
  expect(diff.opening).toBeNull();
  expect(diff.input).toMatchObject({
    ordinal: 2,
    path: '$.history[1]["inputs"][0]["payload"]["hostState"]["market.A"][1]',
    left: { value: 12 },
    right: { value: 17 },
  });
  expect(diff.state).toMatchObject({
    ordinal: 2,
    path: '$.current.world["hostState"]["market.A"][1]',
    left: { value: 12 },
    right: { value: 17 },
  });
  expect(Object.isFrozen(diff.input)).toBe(true);
  expect(accepted(compareRuns(a.archive, a.journal))).toEqual({
    transactions: { left: 3, right: 3 },
    opening: null,
    input: null,
    state: null,
  });
});

test('a stopped run, changed seed and rejected journal give three distinct answers', () => {
  const a = story(12);
  const short = accepted(compareRuns(story(12, 2).journal, a.archive));
  expect(short.input).toMatchObject({ ordinal: 3, left: { kind: 'missing' } });
  expect(short.state?.ordinal).toBe(3);
  const seeded = accepted(compareRuns(a.archive, story(12, 3, 42).journal));
  expect(seeded.opening).toMatchObject({ ordinal: 0, path: '$.initial["spec"]["seed"]' });
  expect(seeded.input).toBeNull();
  const broken = story(17).journal;
  const rejected = compareRuns(a.archive, { ...broken, chunks: broken.chunks.slice(0, 2) });
  expect(rejected).toMatchObject({ ok: false, error: { path: '$.right.head' } });
});

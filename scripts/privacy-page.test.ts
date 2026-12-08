import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// The public privacy page and its text source must send removal requests to the private report form, never to a
// public issue, and must carry the same date.
const page = readFileSync('apps/site/lab/privacy/index.html', 'utf8');
const source = readFileSync('docs/lab/privacy.md', 'utf8');
const form = 'https://github.com/adam0white/human-framework/security/advisories/new';

it.each([
  ['page', page],
  ['text source', source],
])('the %s sends removal requests to the private report form only', (_name, text) => {
  const removal = text.split(/(?<=\.)\s/).find((sentence) => sentence.startsWith('To request removal'));
  expect(removal).toContain(form);
  expect(text).not.toMatch(/github\.com\/adam0white\/human-framework\/issues/);
});

it('the page and its text source carry the same date', () => {
  expect(page.match(/Updated (\d{4}-\d{2}-\d{2})/)?.[1]).toBe(
    source.match(/Updated (\d{4}-\d{2}-\d{2})/)?.[1],
  );
});

it.each([
  ['page', page],
  ['text source', source],
])('the %s discloses how automated runs receive a label', (_name, text) => {
  const disclosure = text.split('\n').find((line) => line.includes('agent label')) ?? '';
  expect(disclosure).toContain('when the browser reports that it is under automated control');
  expect(disclosure).toContain('Missing labels mean unattributed activity');
  expect(disclosure).toContain('does not identify a person, enable recording or submit feedback');
});

import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import * as api from '../src/index.ts';
import { exampleSpec, need } from './support.ts';

test('the public run contract has nine operations and archive identity matches the actual package', () => {
  const operations = {
    createRun: api.createRun,
    createPerson: api.createPerson,
    step: api.step,
    inspect: api.inspect,
    preview: api.preview,
    exportRun: api.exportRun,
    forkRun: api.forkRun,
    restoreRun: api.restoreRun,
    replay: api.replay,
  };
  for (const [name, operation] of Object.entries(operations)) expect(typeof operation, name).toBe('function');
  // Nine run operations, one wire transport, a host's own run copy, pure projections and sourced authoring catalogues.
  expect(Object.keys(api).sort()).toEqual(
    [
      ...Object.keys(operations),
      'runWire',
      'readRunHistory',
      'exportRunJournal',
      'restoreRunJournal',
      'exportRunCopy',
      'restoreRunCopy',
      'verifyRunCopy',
      'compareChoices',
      'comparePlans',
      'considerWork',
      'workWindow',
      'matchAppointments',
      'compareRuns',
      'dutyOutlook',
      'probeChoice',
      'traceRequest',
      'inferBeliefs',
      'inferProcedure',
      'practiceConsensus',
      'recollect',
      'lifeStory',
      'imagineScenes',
      'speak',
      'heardSpeech',
      'negotiationAt',
      'newExperience',
      'readExperience',
      'rememberExperience',
      'experienceTerms',
      'appraiseExchange',
      'trimRun',
      'hasFullHistory',
      'RUN_WIRE_VERSION',
      'projectChapterClock',
      'projectPortablePerson',
      'admitPortablePerson',
      'validatePortablePerson',
      'NARRATION_TEMPLATES',
      'NARRATION_FRAGMENTS',
      'wordingIssue',
      'DEFAULT_NORMS',
    ].sort(),
  );
  expect(Object.isFrozen(api.NARRATION_TEMPLATES)).toBe(true);
  expect(Object.values(api.NARRATION_TEMPLATES).every(Object.isFrozen)).toBe(true);
  expect(Object.hasOwn(api, 'FRAMEWORK_VERSION')).toBe(false);
  expect(Object.hasOwn(api, 'ENGINE_VERSION')).toBe(false);
  expect(Object.keys(api).some((name) => name.startsWith('enable'))).toBe(false);
  const run = need(api.createRun(exampleSpec()));
  const archive = api.exportRun(run);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  expect(pkg.version).toMatch(/^5\./);
  expect(archive.version).toBe(7);
  expect(archive.engine.package).toBe(`${pkg.name}@${pkg.version}`);
  expect(archive.engine.build).toMatch(/^[a-f0-9]{64}$/);
  expect(archive.engine.schema).toMatch(/^[a-f0-9]{64}$/);
});

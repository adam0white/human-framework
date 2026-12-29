import assert from 'node:assert/strict';

// These expectations come from the fixed commands and Exile's elapsed-work
// contract. No receipt, rounded UI minute or end-of-run value sets a target.
// Within a window, bench is reflected before trade. The first span reserves
// 1 ms for close, each subsequent one reserves another 1 ms for open.
const ms = 14_400;
const expected = (seats, tick) => {
  const rows = Object.fromEntries(Array.from({length:seats}, (_,i) => ['p'+(i+1),{}]));
  if (tick >= 125) {
    rows.p1 = {bench: 89 * ms - 1, trade: 36 * ms - 2};
    if (seats === 6) {
      rows.p2 = {care: 65 * ms - 1};
      rows.p3 = {trail: 45 * ms - 1};
    }
  }
  if (tick >= 250) rows.p1.bench += 91 * ms - 2;
  return rows;
};

function positive(skills) {
  return Object.fromEntries(skills.filter(s => s.practicedMs > 0).map(s => [s.id, s.practicedMs]));
}

export function inspectAll(api, w, save, engine) {
  const people = {};
  const seats = Object.keys(w.players).length;
  const target = expected(seats, w.tick);
  for (const row of [save.post, save.extra.civilians, save.extra.road, save.extra.raid,
    ...Object.values(save.travellers)].filter(Boolean)) assert.deepEqual(row.copy.engine, engine);
  for (const [id, {copy, h}] of Object.entries(save.travellers)) {
    const run = api.restoreRunCopy(copy);
    assert.ok(run.ok);
    const result = api.inspect(run.value, {perspective:{kind:'host'}, people:[id], select:['skills']});
    assert.ok(result.ok);
    const {at, people:[person]} = result.value;
    assert.equal(person.id, id);
    assert.equal(at, h.at);
    const active = w.tick - (id === 'p2' && w.tick >= 169 ? 44 : 0);
    assert.equal(h.at + h.pending * ms, api.at(active), 'settled + pending = online time');
    const skills = person.parts[0].value;
    assert.equal(skills.length, 9);
    for (const s of skills) assert(Number.isSafeInteger(s.practicedMs) && s.practicedMs >= 0);
    const elapsed = positive(skills);
    assert.deepEqual(elapsed, target[id], id+' retained ms at tick '+w.tick);
    const view = api.forSeat(w, id);
    assert.doesNotMatch(JSON.stringify(view), /"(?:practicedMs(?:Delta)?|learning|travellers)"\s*:/);
    for (const [other, seat] of Object.entries(view.players)) if (other !== id) {
      for (const field of ['training', 'pendingPractice', 'practiceWaiting']) assert(!Object.hasOwn(seat, field));
    }
    assert.deepEqual(view.players[id].training.skills, Object.fromEntries(skills
      .filter(s => s.practicedMs > 0)
      .map(s => [s.id, {minutes: Math.max(1, Math.round(s.practicedMs/60_000)),
        ability: Math.round(s.competence*1_000)}])));
    people[id] = {at, pending: h.pending, elapsed, displayed: view.players[id].training.skills};
  }
  assert.deepEqual(Object.keys(people).sort(), Object.keys(target).sort());
  const artisan = !api.practiceLock(w.players.p1, 'artisan');
  assert.equal(artisan, w.tick >= 250);
  return {tick: w.tick, people, artisan};
}

// Audit the receipt on the exact accepted call that supplied its work.
// A later receipt for the same skill must not settle an earlier call.
export function audit(version, before, after, calls) {
  const projected = structuredClone(before.people);
  const seen = new Set();
  const details = [];
  for (const {work, learning} of calls) {
    assert.equal(work.length, 1, 'one settled work outcome per call');
    const [{person, skill, evidenceId, start, end, status}] = work;
    assert.equal(status, 'completed');
    const key = person + '/' + evidenceId;
    assert(!seen.has(key), 'duplicate settlement');
    seen.add(key);
    assert(start >= projected[person].at && start < end && end <= after.people[person].at);
    const duration = end - start;
    let credited = duration;
    if (version === '5.2.0') {
      assert.equal(learning?.length, 1, 'one receipt on the matching step');
      const [entry] = learning;
      const {before: level, after: gain, ...receipt} = entry;
      assert.deepEqual(receipt, {person, skill, at:end, kind:'practice', evidenceId, guided:false,
        status, practicedMsDelta:duration}, 'receipt must match its actual work');
      assert(level >= 0 && gain > level && gain <= 1);
      credited = entry.practicedMsDelta;
      details.push({person, skill, at:entry.at, before:level, after:gain, practicedMsDelta:credited});
    } else assert.equal(learning, undefined);
    const state = projected[person];
    state.elapsed[skill] = (state.elapsed[skill] ?? 0) + credited;
    state.at = end;
  }
  for (const [person, state] of Object.entries(projected))
    assert.deepEqual(state.elapsed, after.people[person].elapsed, 'retained delta disagrees with accepted work');
  return details;
}

export function controls(before, after, calls) {
  const check = example => audit('5.2.0', before, after, example);
  const labels = [];
  function reject(label, mutate) {
    const changed = structuredClone(calls);
    mutate(changed);
    assert.throws(() => check(changed), assert.AssertionError);
    labels.push(label);
  }
  check(calls);
  reject('missing receipt', c => delete c[0].learning);
  reject('duplicate settlement', c => c.push(c[0]));
  reject('wrong seat', c => c[0].learning[0].person = 'p6');
  reject('one extra ms', c => c[0].learning[0].practicedMsDelta++);
  reject('wrong evidence', c => c[0].learning[0].evidenceId = 'wrong');
  reject('missing whole step', c => c.shift());
  return labels;
}

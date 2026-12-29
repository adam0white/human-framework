import assert from 'node:assert/strict';

function play(api, w, person, action) {
  const result = api.command(w, person, action);
  assert.ok(result.ok, person + ' ' + action.kind + ' ' + result.message);
}

export function bake(api, w) {
  play(api, w, 'p1', {kind: 'craft', id: 'bread'});
}

export function open(api, seats) {
  const w = api.openValley({seed: 1, difficulty: 'hearth', lived: true});
  for (let i = 1; i <= seats; ++i) api.addPlayer(w, 'p' + i);
  api.prime(w);
  assert.equal(w.tick, 0);
  return w;
}

export function order(api, w) {
  const p = w.players.p1;
  play(api, w, 'p1', {kind: 'choice', npc: 'mara', choice: '0.mara.rope.grain'});
  let purchases = 0;
  while (p.bag.grain < 10) {
    assert(++purchases <= 10);
    play(api, w, 'p1', api.lotQuote(w, p, 'camp', 'grain', 'buy', 1));
  }
  for (let n = 0; n < 4; ++n) bake(api, w);
  if (w.players.p2) play(api, w, 'p2', {kind: 'feed', grain: 3});
  assert.equal(w.tick, 0);
  return purchases;
}

export function advance(api, w, target) {
  for (; w.tick < target;) {
    const inputs = w.players.p3 && w.tick < 45 ? {p3: {x: -1}} : {};
    api.tick(w, inputs);
  }
  assert.equal(w.tick, target);
}

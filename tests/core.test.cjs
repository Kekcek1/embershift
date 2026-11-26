'use strict';
const assert = require('node:assert');
const C = require('../src/core.js');

let checks = 0;
function ok(cond, name) {
  assert.ok(cond, name);
  checks++;
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }

// 1. Same seed/stage/rules -> identical room.
for (const id of C.MODULE_IDS) {
  const a = C.generateRoom(123456, 1, C.RULES_VERSION, id);
  const b = C.generateRoom(123456, 1, C.RULES_VERSION, id);
  assert.strictEqual(C.roomHash(a), C.roomHash(b), `determinism ${id}`);
  assert.deepStrictEqual(a, b, `deep determinism ${id}`);
  checks++;
}

// 2. Two seed-variation checks per module (brief requires at least two).
for (const id of C.MODULE_IDS) {
  const hashes = new Set();
  for (const seed of [1, 2, 3]) hashes.add(C.roomHash(C.generateRoom(seed, 0, C.RULES_VERSION, id)));
  ok(hashes.size >= 2, `variation ${id} (${hashes.size} distinct layouts)`);
}

// 3. Determinism is stage-sensitive and rules-version-sensitive.
const s0 = C.generateRoom(777, 0, 1, 'cavein');
const s1 = C.generateRoom(777, 1, 1, 'cavein');
const v2 = C.generateRoom(777, 0, 2, 'cavein');
ok(C.roomHash(s0) !== C.roomHash(s1), 'stage changes room');
ok(C.roomHash(s0) !== C.roomHash(v2), 'rules version changes room');

// 4. Connectivity, placement, budgets across many seeds.
let repaired = 0;
let maxRepairs = 0;
for (const id of C.MODULE_IDS) {
  for (let seed = 0; seed < 200; seed++) {
    const room = C.generateRoom(seed * 2654435761 + 17, seed % 3, C.RULES_VERSION, id);
    const v = C.validateRoom(room);
    assert.ok(v.ok, `${id} seed ${seed}: ${v.errors.join(',')}`);
    assert.ok(v.routeLen > 0, `${id} seed ${seed}: no route`);
    assert.ok(room.objects.length <= C.MAX_OBJECTS, 'object budget');
    // entrance/exit clear of blocking hazard
    assert.notStrictEqual(room.tiles[room.exit.y][room.exit.x], C.T.WATER, 'exit water');
    // no duplicate object cells
    const cells = new Set();
    for (const o of room.objects) {
      const k = o.x + ',' + o.y;
      assert.ok(!cells.has(k), `${id}: overlap ${k}`);
      cells.add(k);
    }
    if (room.repairs) { repaired++; maxRepairs = Math.max(maxRepairs, room.repairs); }
  }
}
ok(true, `validated 1000 generated rooms (${repaired} repaired, max ${maxRepairs})`);

// 5. Authored opening sector is fixed and varied sectors differ.
const sec0 = C.generateSector(42, 0);
assert.deepStrictEqual(sec0.stageIds, ['cavein', 'flood', 'spores'], 'authored sector');
const sec1 = C.generateSector(42, 1);
const sec2 = C.generateSector(42, 2);
ok(sec1.stageIds.join() !== sec2.stageIds.join(), 'sectors 1/2 differ');
ok(sec1.stageIds.length === 3 && sec2.stageIds.length === 3, 'three stages each');

// 6. Scripted complete run: entry -> three rooms -> evacuation.
const runResult = C.scriptedRun(20261126, 0);
assert.strictEqual(runResult.outcome, 'won', JSON.stringify(runResult.errors || []));
ok(runResult.route.length === 3, 'scripted run visits 3 rooms');
ok(runResult.route.every(r => r.routeLen > 0), 'scripted run has routes');
ok(runResult.run.rescued >= 2, 'scripted run rescued residents');
ok(runResult.run.blueprints >= 1, 'scripted run recovered blueprints');
ok(runResult.run.relays >= 1, 'scripted run repaired relays');

// 7. Checkpoint round-trip keeps run and regenerates identical room.
const run = C.makeRun(998877, 1, { team: 'menders', modifier: 'calm' });
run.stage = 1; run.hp = 3; run.o2 = 41; run.heat = 22; run.tools = 4; run.heatOn = false;
run.rescued = 2; run.blueprints = 1; run.relays = 1; run.risk = 57; run.time = 123.5;
const cp = C.makeCheckpoint(run, { px: 10, py: 10 }, 111);
const restored = C.restoreCheckpoint(JSON.parse(JSON.stringify(cp)));
assert.ok(restored, 'checkpoint restores');
assert.deepStrictEqual(restored.run, run, 'checkpoint run identical');
const roomA = C.currentRoom(run);
const roomB = C.currentRoom(restored.run);
assert.strictEqual(C.roomHash(roomA), C.roomHash(roomB), 'checkpoint room identical');
ok(true, 'checkpoint round-trip');

// 8. Corrupt/incompatible checkpoint is rejected without throwing.
ok(C.restoreCheckpoint(null) === null, 'null checkpoint rejected');
ok(C.restoreCheckpoint({ v: 99, run }) === null, 'version checkpoint rejected');
const badRules = clone(cp); badRules.run.rulesVersion = 99;
ok(C.restoreCheckpoint(badRules) === null, 'rules checkpoint rejected');

// 9. Relay cost and heat graph tradeoff.
const h = C.makeRun(1, 0, {});
const cost = C.relayCost(h);
const beforeHeat = h.heat;
const t = C.toggleRelay(h);
ok(t.ok && h.heatOn === false && h.heat === beforeHeat - cost, 'relay toggles heat off');
h.heat = 1;
ok(C.toggleRelay(h).ok === false, 'relay refuses without heat');

// 10. Contracts are mutually exclusive and change play.
const c1 = C.makeRun(1, 0, {});
C.applyContract(c1, 'shelter');
ok(c1.risk < 10 && c1.contracts.length === 1, 'shelter lowers risk');
const c2 = C.makeRun(1, 0, {});
C.applyContract(c2, 'salvage');
ok(c2.tools === 4 && c2.blueprints === 1 && c2.risk > 10 && c2.dangerBoost === 1, 'salvage adds risk/tools');

// 11. Victory and loss both persist meta and clear run cleanly.
const meta0 = C.defaultMeta();
const win = C.finishRun(meta0, runResult.run, 'won', '', 1);
ok(win.meta.runs === 1 && win.meta.wins === 1 && win.meta.losses === 0, 'win meta saved');
ok(win.rewards.survivors === runResult.run.rescued, 'win keeps all survivors');
ok(win.meta.best.length === 1, 'win best saved');
ok(meta0.runs === 0, 'meta input not mutated');
const lostRun = C.scriptedLoss(5, 0);
lostRun.rescued = 5; lostRun.blueprints = 4; lostRun.relays = 3; lostRun.rooms = 2;
const loss = C.finishRun(win.meta, lostRun, 'lost', 'collapse', 2);
ok(loss.meta.runs === 2 && loss.meta.losses === 1, 'loss meta saved');
ok(loss.rewards.survivors === 2 && loss.rewards.blueprints === 0, 'loss halves survivors, drops blueprints');
ok(loss.meta.blueprints === win.meta.blueprints, 'loss adds no blueprints');
ok(loss.meta.best.length === 2, 'loss best saved');

// 12. Unlocks are threshold-based and reported once.
const unlockMeta = C.defaultMeta();
unlockMeta.survivors = 3; unlockMeta.blueprints = 3; unlockMeta.relays = 3;
const u = C.finishRun(unlockMeta, runResult.run, 'won', '', 3);
ok(u.unlocked.includes('menders') && u.unlocked.includes('pry') && u.unlocked.includes('survey'), 'unlocks fire');
const u2 = C.finishRun(u.meta, runResult.run, 'won', '', 4);
ok(u2.unlocked.length === 0, 'unlocks are one-shot');

// 13. Score is deterministic.
ok(C.scoreRun(runResult.run, true) === C.scoreRun(runResult.run, true), 'score deterministic');

console.log(`CORE OK: ${checks} checks, 1000 rooms validated`);

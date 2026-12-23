import { floorEnd, Match } from "../src/sim.js";
import assert from "node:assert/strict";
for (let i = 0; i < Number(process.argv[2] || 12); i++) {
  const m = new Match(true, !!(i % 2));
  let stats = {};
  while (!m.done) {
    m.step();
    for (let [k] of m.events) stats[k] = (stats[k] || 0) + 1;
    for (let p of m.all) {
      assert(Number.isFinite(p.x + p.at.y + p.z));
      if (p.owner) assert(p.owner.hold === p && !p.hold && !p.owner.owner);
    }
    assert(m.time < floorEnd + 4);
    assert.equal(
      m.world.constraints.length,
      m.players.filter((p) => p.joints).length * 4 +
        m.players.filter((p) => p.hands).length * 2,
    );
  }
  console.log(i, m.time.toFixed(1), m.winner?.id, stats);
}

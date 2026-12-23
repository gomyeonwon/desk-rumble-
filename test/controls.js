// Exercise human input paths that the six-AI balance runner cannot reach.
import { floorEnd, Match } from "../src/sim.js";
import assert from "node:assert/strict";
let escapes = 0,
  attacks = 0,
  queued = 0,
  linked = 0;
const rounds = Number(process.argv[2] || 30);
for (let i = 0; i < rounds; i++) {
  const m = new Match(false, i % 2 === 1);
  const p = m.players[0];
  let frame = 0;
  while (!m.done) {
    const target = m.live
      .filter((q) => q !== p)
      .sort((a, b) => p.at.distanceTo(a.at) - p.at.distanceTo(b.at))[0];
    const a = target ? Math.atan2(target.x - p.x, target.z - p.z) : 0;
    if (frame++ % (6 + (i % 7)) === 0) {
      const held = !!p.owner;
      m.command(p.dead || frame % 3 === 1);
      if (held && !p.owner) escapes++;
      if (m.pending) queued++;
      if (p.swing === 0.24) attacks++;
    }
    const prevLink = p.link;
    m.step({ x: Math.sin(a), z: Math.cos(a) });
    if (prevLink) linked++;
    assert(m.time < floorEnd + 4 && Number.isFinite(p.x + p.z));
    assert(!p.owner || p.owner.hold === p);
    assert(!p.hold || p.hold.owner === p);
    assert(!p.owner || !p.hold);
    assert.equal(p.body.collisionResponse, !p.owner);
  }
}
console.log({ rounds, escapes, attacks, queued, ghostFrames: linked });

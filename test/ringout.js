import { Match, X, Z } from "../src/sim.js";
import assert from "node:assert/strict";
function lane(distance = 4) {
  const m = new Match();
  for (const t of m.all.slice(2)) m.world.removeBody(t.body);
  m.players = m.all = m.players.slice(0, 2);
  const [p, q] = m.players;
  p.at.set(0, 0.37, 0);
  q.at.set(distance, 0.37, 0);
  m.face(p, 1, 0);
  q.think = 100;
  const run = (n, x = 0) => {
    for (let i = 0; i < n; i++) m.step({ x, z: 0 });
  };
  run(4);
  return { m, p, q, run };
}
{
  const { m, p, q, run } = lane(2.6);
  run(32, 1);
  m.command(false);
  assert.equal(p.move, "rush");
  assert(q.stun > 0 && q.v.x > 2.7);
}
{
  const { m, p, q, run } = lane(1.6);
  assert(m.jump());
  run(10);
  m.command(false);
  assert.equal(p.move, "kick");
  assert(q.dazed && q.stun >= 1 && !p.missed);
  run(3);
  assert(q.joints);
}
{
  const { m, p, run } = lane();
  assert(m.jump());
  run(12);
  m.command(false);
  run(16);
  assert(p.stun > 0 && p.joints && !p.dead);
}
{
  const { m, p, q, run } = lane(1);
  m.hit(q, 1, 0, 5, 36, undefined, p);
  run(1);
  assert(q.dazed);
  m.command(true);
  assert.equal(p.hands.length, 2);
  assert.equal(m.world.constraints.length, 2);
  run(30);
  assert(q.at.y > p.at.y + 0.9);
  m.command(true);
  assert(!q.owner && q.stun > 0 && q.v.x > 3);
  assert.equal(m.world.constraints.length, 0);
}
{
  const { m, p, q, run } = lane();
  for (let i = 0; i < 150; i++) {
    m.hit(q, 0, 0, 0, 1000, undefined, p);
    run(1);
    assert(!q.dead && !("hp" in q));
  }
  assert.equal(p.kos, 0);
  run(90);
  assert(!q.joints && !q.dead);
}
{
  const { m, p, run } = lane();
  m.next = 80;
  m.time = m.lastAction = 14;
  run(1);
  assert(m.world.gravity.x < -4);
  m.time = m.lastAction = 30;
  assert.equal(m.scale, 1);
  run(1);
  assert(m.world.gravity.x > 4);
  assert(m.scale < 1);
  m.time = m.lastAction = 43.5;
  run(1);
  const half = m.floor.shapes[0].halfExtents;
  assert(Math.abs(half.x - X / 2) < 0.01 && Math.abs(half.z - Z / 2) < 0.01);
  run(50);
  assert(m.done && m.winner === p);
}
{
  const { m, run } = lane();
  m.time = m.lastAction = 56.999;
  for (const p of m.players) p.probe = null;
  m.next = 90;
  run(60);
  assert(m.done && !m.floor.world && !m.live.length && !m.winner);
}
console.log(
  "rush, kick, miss, two-hand lift, repeated hits, tilt and collapse passed",
);

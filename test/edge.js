import assert from "node:assert/strict";
import { Match, X, Z } from "../src/sim.js";
function setup() {
  const m = new Match();
  for (const t of m.all.slice(2)) m.world.removeBody(t.body);
  m.players = m.all = m.players.slice(0, 2);
  const [p, q] = m.players;
  p.think = q.think = 100;
  p.at.set(0, 0.38, 0);
  q.at.set(0, 0.38, 1);
  return { m, p, q };
}
function fall(m, p, x = X + 0.45, z = 0) {
  p.at.set(x, -0.02, z);
  p.v.set(0, -3, 0);
  m.step();
}
function run(m, n) {
  for (let i = 0; i < n; i++) m.step();
}
for (const [x, z] of [
  [X + 0.45, 0],
  [-X - 0.45, 0],
  [0, Z + 0.45],
  [0, -Z - 0.45],
  [X + 0.4, Z + 0.4],
]) {
  const { m, p, q } = setup();
  m.grab(p, q);
  fall(m, p, x, z);
  assert(p.ledge && !p.hold && !q.owner);
  run(m, 24);
  assert(m.jump() && !m.jump());
  run(m, 50);
  assert(!p.dead && Math.abs(p.x) < X && Math.abs(p.z) < Z && m.canJump(p));
  fall(m, p, x, z);
  run(m, 30);
  assert(p.dead);
}
{
  const { m, p, q } = setup();
  m.hit(p, 1, 0, 6, 15, undefined, q);
  fall(m, p);
  assert(p.ledge && !p.joints);
  run(m, 120);
  assert(p.dead && q.kos === 1);
}
{
  const { m, q } = setup();
  fall(m, q);
  run(m, 90);
  assert(!q.dead && q.x < X && m.canJump(q));
}
{
  const { m, p } = setup();
  m.time = m.lastAction = 29.98;
  fall(m, p);
  assert(p.ledge);
}
{
  const { m, p } = setup();
  m.time = m.lastAction = 30;
  m.next = 50;
  fall(m, p);
  run(m, 20);
  assert(p.dead && !p.saved);
}
{
  const { m, p } = setup();
  fall(m, p);
  m.hit(p, 1, 0, 8, 20);
  assert(!p.ledge && !m.jump());
}
{
  const { m, p, q } = setup();
  m.grab(q, p);
  m.step({ x: 1, z: 0 });
  const first = p.at.y;
  for (let i = 0; i < 28; i++) m.step({ x: 1, z: 0 });
  assert(q.x > 0.2 && p.at.y > first + 0.8);
  m.command(false);
  m.command(false);
  assert(!p.owner);
}
console.log("edge, climb and resistance passed");

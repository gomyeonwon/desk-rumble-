import assert from "node:assert/strict";
import { Match, dt } from "../src/sim.js";
function fixture() {
  const m = new Match();
  for (const q of m.players) q.think = 100;
  const [p, q] = m.players;
  p.at.set(0, 0.38, 0);
  q.at.set(0, 0.38, 1);
  return { m, p, q };
}
{
  const { m, p, q } = fixture();
  m.grab(p, q);
  m.grab(q, p);
  m.grab(m.players[2], p);
  assert(p.hold === q && q.owner === p && !p.owner && !q.hold);
  m.step();
  m.strike(p);
  assert(q.stun > 0 && !q.owner && q.body.collisionResponse);
  m.step();
  assert.equal(m.world.constraints.length, 4);
  for (let i = 0; i < 50; i++) m.step();
  assert(!q.joints);
}
{
  const { m, p, q } = fixture();
  const pencil = m.add("pencil", 0.1, 0.5, 0);
  m.grab(p);
  assert.equal(p.hold, pencil);
  m.strike(p);
  assert(Math.abs(q.hp - 85.3952) < 1e-6);
  for (let i = 0; i < 44; i++) m.step();
  m.grab(p);
  assert(!p.hold && pencil.v.length() > 6);
}
{
  const { m, p, q } = fixture();
  p.at.y = -1;
  m.step();
  assert(p.dead);
  m.grab(p);
  assert(p.link === q);
  for (let i = 0; i < 100; i++) m.step();
  assert(!p.link && p.cd > 0);
  m.grab(p);
  assert(!p.link);
}
{
  const { m, p, q } = fixture();
  m.grab(p, q);
  p.hp = 0;
  m.step();
  assert(!q.owner && q.body.collisionResponse);
}
{
  const { m } = fixture();
  m.time = 74.99;
  m.next = 90;
  m.step();
  assert(m.done && m.winner && m.players.every((p) => p.rank > 0));
}
console.log("mechanics passed");

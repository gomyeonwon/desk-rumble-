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
  for (const t of m.all.slice(3)) m.world.removeBody(t.body);
  m.all = m.players = m.players.slice(0, 3);
  m.players[2].at.set(1, 0.38, 0);
  m.grab(p, q);
  m.grab(q, p);
  m.players[2].at.set(5, 0.38, 0); // Keep the third fighter outside the throw path.
  m.grab(m.players[2], p);
  assert(p.hold === q && q.owner === p && !p.owner && !q.hold);
  m.step();
  m.strike(p);
  assert(q.owner === p && p.swing > 0);
  for (let i = 0; i < 31; i++) m.step();
  m.command(true);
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
  assert(Math.abs(q.hp - 90.0896) < 1e-6);
  for (let i = 0; i < 64; i++) m.step();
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
{
  const { m, p, q } = fixture();
  p.cd = 0.09;
  m.command(false);
  assert(m.pending && !p.swing);
  for (let i = 0; i < 7; i++) m.step();
  assert(!m.pending && p.swing > 0 && q.hp < 100);
  m.command(true);
  assert(!m.pending);
}
{
  const { m, p, q } = fixture();
  m.grab(q, p);
  m.command(false);
  assert(p.owner === q && p.struggle === 1);
  m.command(true);
  assert(
    !p.owner && !q.hold && p.body.collisionResponse && q.cd > 0 && p.hp === 100,
  );
  m.step();
  assert(p.joints);
}
{
  const { m, p } = fixture();
  const t = m.add("eraser", 0.2, 0.23, 0);
  m.grab(p, t);
  p.swing = 0.09;
  m.command(true);
  assert(m.pending);
  m.release(p);
  for (let i = 0; i < 10; i++) m.step();
  assert(!m.pending && !p.hold);
}
{
  const { m, p } = fixture();
  // Keep the spinning book clear of randomly rotated props and fighters.
  for (const t of m.all.slice(2)) m.world.removeBody(t.body);
  m.all = m.players = m.players.slice(0, 2);
  const item = m.add("book", 3, 0.32, 0);
  const held = m.add("eraser", 0, 0.25, 0.35);
  m.grab(p, held);
  m.time = 5.5;
  m.next = 30;
  m.step();
  assert(m.events.some(([kind]) => kind === "knock"));
  assert(item.v.y > 4 && p.hold === held && p.v.y < 1);
  m.step();
  assert(!m.events.some(([kind]) => kind === "knock"));
}
console.log("mechanics passed");

import assert from "node:assert/strict";
import { Match, dt } from "../src/sim.js";

function lane(bot, night) {
  const m = new Match(bot, night);
  for (const t of m.all.slice(2)) m.world.removeBody(t.body);
  m.players = m.all = m.players.slice(0, 2);
  const [p, q] = m.players;
  p.at.set(0, 0.37, 0);
  q.at.set(-4, 0.37, 0);
  p.think = q.think = 100;
  return m;
}

function travel(bot, night, x, z) {
  const m = lane(bot, night);
  const [p] = m.players;
  p.ax = x;
  p.az = z;
  for (let i = 0; i < 1 / dt; i++) m.step({ x, z });
  return Math.hypot(p.x, p.z);
}
for (const bot of [false, true])
  for (const night of [false, true]) {
    const straight = travel(bot, night, 1, 0);
    const diagonal = travel(bot, night, Math.SQRT1_2, Math.SQRT1_2);
    assert(Math.abs(diagonal / straight - 1) < 0.05);
    assert(
      bot ? straight > 1.25 && straight < 1.5 : straight > 2 && straight < 2.25,
    );
  }

{
  const m = lane(false, true);
  m.next = 21;
  for (const [t, warning, wind] of [
    [16, false, 0],
    [17, true, 0],
    [18, true, -1],
    [19.1, false, 0],
    [21, false, 0],
    [37, true, 1],
  ]) {
    m.lastAction = m.time = t;
    m.step();
    assert.equal(m.fanWarning, warning);
    assert.equal(m.wind, wind);
    if (t === 21) assert.equal(m.all.at(-1).kind, "duck");
  }
}
{
  const m = lane(false, false);
  const [p, q] = m.players;
  q.at.x = 1;
  m.grab(q, p);
  q.think = 0;
  for (let i = 0; i < 54; i++) m.step();
  assert.equal(p.owner, q);
  m.command(false);
  m.command(true);
  assert(!p.owner && !q.hold);
}
{
  const m = lane(false, false),
    [p] = m.players;
  for (let i = 0; i < 10; i++) m.step();
  assert(m.jump());
  assert(!m.jump());
  for (let i = 0; i < 16; i++) m.step();
  assert(p.at.y > 1.2 && !m.jump());
  for (let i = 0; i < 45; i++) m.step();
  assert(m.canJump(p));
  const item = m.add("eraser", 0.4, 0.25, 0);
  m.command(true);
  assert.equal(p.hold, item);
  m.command(false);
  assert(p.swing > 0 && p.hold === item);
  for (let i = 0; i < 20; i++) m.step();
  assert(p.cd > 0);
  m.command(true);
  assert(!p.hold && item.v.length() > 5);
}
console.log("tempo passed");

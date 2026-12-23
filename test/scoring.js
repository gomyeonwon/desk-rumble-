import { Match } from "../src/sim.js";
import assert from "node:assert/strict";
function fixture() {
  const m = new Match();
  const [p, q, r] = m.players;
  for (const t of m.players) t.think = 100;
  p.at.set(0, 0.4, 0);
  q.at.set(0, 0.4, 1);
  return { m, p, q, r };
}
{
  const { m, p, q } = fixture();
  m.strike(p);
  assert.equal(p.hits, 1);
  q.at.y = -1;
  m.step();
  assert.equal(p.kos, 1);
  assert(m.events.some(([k, t, a]) => k === "out" && t === q && a === p));
  m.step();
  assert.equal(p.kos, 1);
}
{
  const { m, p, q, r } = fixture();
  m.grab(p, q);
  m.command(true);
  m.hit(r, 1, 0, 3, 10, q);
  r.at.y = -1;
  m.step();
  assert.equal(p.hits, 2);
  assert.equal(p.kos, 1);
}
{
  const { m, p, q } = fixture();
  m.strike(p);
  m.time = 3;
  q.at.y = -1;
  m.step();
  assert.equal(p.kos, 0);
}
{
  const { m, p, q } = fixture();
  m.strike(p);
  m.hit(q, 0, 1, 3, 10, m.add("duck", 0, 7, 0));
  q.at.y = -1;
  m.step();
  assert.equal(p.kos, 0);
}
{
  const { m, p, q } = fixture();
  m.grab(p, q);
  m.release(p);
  assert.equal(p.hits, 0);
}
console.log("scoring passed");

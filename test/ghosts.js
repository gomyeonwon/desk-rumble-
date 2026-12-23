import { Match } from "../src/sim.js";
import { targetFor } from "../src/ghosts.js";
import assert from "node:assert/strict";
function lane() {
  const m = new Match();
  for (const t of m.all.slice(3)) m.world.removeBody(t.body);
  m.players = m.players.slice(0, 3);
  m.all = m.players.slice();
  const [p, q, r] = m.players;
  p.at.set(0, 0.37, 0);
  q.at.set(1, 0.37, 0);
  r.at.set(-5, 0.37, 0);
  for (const t of m.players) t.think = 100;
  const run = (n, x = 0) => {
    for (let i = 0; i < n; i++) m.step({ x, z: 0 });
  };
  run(3);
  return { m, p, q, r, run };
}
function walk(slow) {
  const { m, p, q, run } = lane();
  p.at.y = -1;
  run(2);
  assert.equal(targetFor(m, p), q);
  q.ax = 1;
  if (slow) {
    m.command(true);
    assert(q.haunt === p && p.link === q);
    assert(m.events.some(([type]) => type === "haunt"));
  }
  const start = q.x;
  run(60);
  const d = q.x - start;
  if (slow) {
    assert(p.link === q && p.at.y > q.at.y);
    run(40);
    assert(!q.haunt && !p.link && p.cd > 0);
  }
  return d;
}
const ratio = walk(true) / walk(false);
assert(ratio > 0.35 && ratio < 0.6);
{
  const { m, p, q, r, run } = lane();
  q.at.y = -1;
  run(2);
  assert(q.dead && q.at.y > 0 && !q.body.world);
  q.cd = 0;
  run(1);
  assert(q.link === p && p.haunt === q);
  const extra = m.add("toy", -5, 0.37, 2, 3);
  extra.think = 100;
  m.players.push(extra);
  r.at.set(0.5, -1, 0);
  run(1);
  r.cd = 0;
  m.grab(r);
  assert(!r.link);
  p.at.y = -1;
  run(1);
  assert(!q.link && !p.haunt);
}
{
  const { m, p, q, r, run } = lane();
  p.at.y = -1;
  run(2);
  m.command(true);
  r.at.set(2, 0.37, 0);
  m.grab(r, q);
  assert(!p.link && !q.haunt && q.owner === r);
}
console.log(
  "player speed ratio",
  ratio,
  "AI haunt, release and non-stacking passed",
);

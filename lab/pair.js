import { Lab } from "./world.js";
import assert from "node:assert/strict";
const m = new Lab(2);
const [p, q] = m.rigs;
for (let i = 0; i < 35; i++) m.tick({ x: 1 }, [{ x: -1 }]);
console.log("distance at grip", q.base.position.x - p.base.position.x);
p.grab();
assert(p.load === q.chest && q.chest.holder === p);
q.grab();
assert(!q.load);
for (let i = 0; i < 65; i++) m.tick({ x: 1 }, [{ x: -1 }]);
console.log(
  "pair",
  p.state,
  q.state,
  !!p.load,
  p.base.position.x,
  q.base.position.x,
);
assert(p.load);
const momentum = () =>
  m.rigs.flatMap((r) => r.parts).reduce((v, b) => v + b.mass * b.velocity.x, 0);
const before = momentum(),
  a = p.base.velocity.x,
  b = q.base.velocity.x;
p.drop(true);
assert(
  !p.load && !q.chest.holder && p.base.velocity.x < a && q.base.velocity.x > b,
);
assert(Math.abs(momentum() - before) < 1e-6);
for (let i = 0; i < 600; i++) {
  m.tick();
  for (const r of m.rigs)
    assert(r.parts.every((b) => Number.isFinite(b.position.y)));
}
console.log("two rigs, grip ownership, equal and opposite impulse passed");

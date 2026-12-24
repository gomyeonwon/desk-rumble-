import { Vec3 } from "cannon-es";
import assert from "node:assert/strict";
import { Lab } from "./world.js";

for (const reverse of [true, false]) {
  const lab = new Lab(2, "round");
  for (let i = 0; i < 48; i++) lab.tick({ x: 1 }, [{ x: -1 }]);
  const [a, b] = reverse ? lab.rigs.slice().reverse() : lab.rigs;
  a.grab();
  b.grab();
  assert(a.hand && b.hand && a.pair === b.pair);
  const velocities = () =>
    lab.rigs.flatMap((r) => r.parts.map((p) => p.velocity.toArray()));
  const before = velocities();
  a.drop(true);
  assert(!a.load && b.load && a.pair === b.pair);
  b.drop(true);
  assert(!a.pair && !b.pair && !a.load && !b.load);
  assert.deepEqual(velocities(), before);
  a.grab();
  b.grab();
  assert(!a.load && !b.load);
}
console.log("Both release orders neutral, cooldown observed");

// Inject only test impulses. Verify a grip can break without a timer
// or an extra throwing impulse. Check the budget on a partial release.
for (const id of ["round", "bridge", "hill"]) {
  const l = new Lab(2, id);
  for (let i = 0; i < (id === "hill" ? 46 : 48); i++)
    l.tick({ x: 1 }, [{ x: -1 }]);
  const [a, b] = l.rigs;
  a.grab();
  assert(a.grip);
  const initial = l.world.constraints.length;
  b.grab();
  assert(b.grip);
  assert.equal(l.world.constraints.length, initial + 1);
  const sum = () =>
    l.rigs.reduce(
      (s, r) => s + Math.sqrt(3) * 60 * (r.grip?.equations[0].maxForce || 0),
      0,
    );
  assert(Math.abs(sum() - 23) < 1e-8);
  a.drop();
  assert(b.grip && !a.grip);
  assert(Math.abs(sum() - 23) < 1e-8);
  a.grab();
  assert(!a.grip);
  for (const r of [a, b])
    for (const p of r.parts)
      p.applyImpulse(new Vec3((r === a ? -1 : 1) * p.mass * 10, 0, 0));
  for (let n = 0; n < 20 && b.grip; n++) l.tick({}, [{}]);
  assert(!a.pair && !b.pair && !b.grip);
  assert.equal(l.world.constraints.length, 10);
  assert(
    ["distance", "separation", "shoulder", "overload"].includes(
      b.lastRelease.reason,
    ),
  );
  console.log(id, b.lastRelease);
}

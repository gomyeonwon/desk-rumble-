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

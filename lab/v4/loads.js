import { Lab as V3 } from "../v3/world.js";
import { Lab as V4 } from "./world.js";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const loads = [],
  impacts = [];
for (const [version, Lab] of [
  ["v3", V3],
  ["v4", V4],
]) {
  const desk = new Lab(1, "desk"),
    a = desk.rigs[0];
  // Match the existing collision experiment in play.js.
  for (let i = 0; i < 25; i++) desk.tick();
  desk.mug.position.set(a.base.position.x + 1.15, 1.26, a.base.position.z);
  desk.mug.velocity.set(-5.5, 0, 0);
  for (let i = 0; i < 50; i++) {
    desk.tick();
    if (a.lastImpact) {
      impacts.push({
        i,
        ...a.lastImpact,
        v: a.chest.velocity.toArray(),
        mug: desk.mug.velocity.toArray(),
      });
      break;
    }
  }
  for (const id of ["round", "bridge", "hill"])
    for (const resist of [false, true]) {
      const l = new Lab(2, id),
        [a, b] = l.rigs;
      for (let i = 0; i < 100 && !a.load; i++) {
        l.tick({ x: 1 }, [{ x: -1 }]);
        a.grab();
      }
      assert(a.load);
      const initial = b.base.position.x;
      let force = 0,
        steps = 0;
      const apply = b.chest.applyForce.bind(b.chest);
      b.chest.applyForce = (f, ...args) => {
        force = Math.max(force, f.length());
        apply(f, ...args);
      };
      for (let i = 0; i < 60 && a.load; i++) {
        l.tick({ x: 1 }, [{ x: resist ? -1 : 0 }]);
        steps++;
      }
      loads.push({
        version,
        id,
        resist,
        force,
        steps,
        dx: b.base.position.x - initial,
      });
    }
}
assert(impacts.length === 2 && impacts[0].shock > 0);
assert.deepEqual(...impacts);
console.table(loads);
console.log(impacts);
writeFileSync("lab/v4/loads.json", JSON.stringify({ loads, impacts }));

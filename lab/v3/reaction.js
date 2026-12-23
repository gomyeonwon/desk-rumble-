import { Lab } from "./world.js";
import assert from "node:assert/strict";

for (const id of ["round", "bridge", "hill"]) {
  for (const i of [0, 1]) {
    const lab = new Lab(2, id),
      p = lab.rigs[i],
      q = lab.rigs[1 - i];
    for (let tick = 0; tick < 120 && !p.load; tick++) {
      lab.tick({ x: 1 }, [{ x: -1 }]);
      p.grab();
      if (tick === 32) assert(!p.load);
    }
    assert(p.load === q.chest);
    q.grab();
    assert(!q.load);
    const impulses = [];
    for (const b of [...p.parts, ...q.parts]) {
      const apply = b.applyForce.bind(b);
      b.applyForce = (f, ...args) => {
        impulses.push([b, f.clone()]);
        apply(f, ...args);
      };
    }
    p.control({});
    const index = impulses.findIndex(([b]) => b === q.chest);
    assert(index >= 0);
    const reaction = impulses.slice(index, index + 4);
    assert(reaction[0][1].length() > 0);
    assert(reaction.slice(1).every(([b]) => p.parts.includes(b)));
    assert(
      reaction
        .reduce((sum, [, v]) => sum.vadd(v), q.chest.velocity.scale(0))
        .length() < 1e-9,
    );
    const momentum = () =>
      [...p.parts, ...q.parts].reduce(
        (sum, b) => sum.vadd(b.velocity.scale(b.mass)),
        p.base.velocity.scale(0),
      );
    const before = momentum();
    p.drop(true);
    assert(before.distanceTo(momentum()) < 1e-9);
    assert(!q.chest.holder && !p.load);
    console.log(
      id,
      i,
      lab.time,
      reaction[0][1].length(),
      before.distanceTo(momentum()),
    );
  }
}

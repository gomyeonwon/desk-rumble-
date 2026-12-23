import assert from "node:assert/strict";
import { Vec3 } from "cannon-es";
import { Lab } from "./world.js";
import { terrain } from "./terrain.js";

const sim = new Lab(1, terrain("round"));
const [rig] = sim.rigs;
const idle = new Lab(1, "round");
const deltas = [];
for (let i = 0; i < 80; i++) {
  sim.tick();
  idle.tick();
}
for (const limb of rig.limbs) {
  const { body, parent, joint } = limb;
  assert(sim.world.constraints.includes(joint));
  assert.equal(body.collisionFilterGroup & parent.collisionFilterMask, 0);
  assert(body.collisionFilterMask & sim.desk.collisionFilterGroup);
  body.applyImpulse(new Vec3(0.065, 0, 0), new Vec3(0, -0.12, 0));
}
for (let i = 0; i < 6; i++) {
  sim.tick();
  idle.tick();
}
for (const [j, l] of rig.limbs.entries()) {
  const delta = l.tip().distanceTo(idle.rigs[0].limbs[j].tip());
  assert(delta > 0.01 && delta < 0.5);
  deltas.push(+delta.toFixed(3));
}
console.log("Tip displacement after 6 ticks", deltas);
const pair = new Lab(2, "bridge");
const [p, q] = pair.rigs;
let contacts = 0;
for (let i = 0; i < 90 && !contacts; i++) {
  pair.tick({ x: 1, z: i < 24 ? 0.42 : 0 }, [{ x: -1 }]);
  for (const { bi, bj } of pair.world.contacts) {
    if (bi.rig && bj.rig) {
      assert.notEqual(bi.rig, bj.rig);
      if ([bi, bj].some((b) => b.rig.limbs.some((l) => l.body === b)))
        contacts++;
    }
  }
}
assert(contacts > 0);
p.grab();
assert(p.load === q.chest && p.hand.arm);
const hand = p.hand;
const start = hand.tip().distanceTo(q.chest.position);
for (let i = 0; i < 32; i++) pair.tick({}, [{}]);
const end = hand.tip().distanceTo(q.chest.position);
console.log("Contacts, reach before and after", contacts, start, end);
assert(p.load && end < p.chest.position.distanceTo(q.chest.position));
p.drop();
assert(!p.hand && !q.chest.holder);

import { strict as assert } from "node:assert";
import { photoMap } from "./map.js";
import { Lab } from "../world.js";
const mask = new Float32Array(320 * 320);
const depth = new Float32Array(mask.length).fill(0.45);
assert.equal(photoMap({ mask, depth }).steer, undefined);
for (let i = 0; i < mask.length; i++) {
  const x = i % 320,
    y = Math.floor(i / 320);
  mask[i] = Number(
    (x >= 35 &&
      x <= 285 &&
      y >= 35 &&
      y <= 285 &&
      (y < 155 || x < 125 || x > 195)) ||
      (x < 12 && y < 12),
  );
}
const m = photoMap({ mask, depth });
assert(m.steer);
assert(!m.boundary({ x: 0, z: 2.4 }).inside);
assert(m.boundary({ x: 0, z: -2.4 }).inside);
const left = { x: -2, z: 2 },
  right = { x: 2, z: 2 };
for (
  let i = 0;
  i < 100 && Math.hypot(left.x - right.x, left.z - right.z) > 0.4;
  i++
) {
  const d = m.steer(left, right);
  left.x += d.x * 0.5;
  left.z += d.z * 0.5;
  assert(m.boundary(left).inside);
}
assert(Math.hypot(left.x - right.x, left.z - right.z) < 0.4);
assert(m.blocks.length);
const [x, z, w, d, y] = m.blocks[0];
assert(
  m.occluded(
    { x: x - w - 0.1, z, y: y - 0.1 },
    { x: x + w + 0.1, z, y: y - 0.1 },
  ),
);
assert(
  !m.occluded(
    { x: x - w - 0.1, z, y: y + 0.1 },
    { x: x + w + 0.1, z, y: y + 0.1 },
  ),
);
const l = new Lab(1, { ...m, spawns: [[0, 2.4]] });
for (let i = 0; i < 120 && !l.result; i++) l.tick({});
assert(l.rigs[0].out);
console.log(
  "empty mask, island removal, concave gap, safe route, obstacle occlusion and unsupported fall passed",
);

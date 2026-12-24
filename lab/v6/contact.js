import { Lab as V5 } from "../v5/world.js";
import { Lab as V6, gap } from "./world.js";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const results = [];
function surfaces(r, q) {
  let min = Infinity;
  for (let a of r.limbs.filter((a) => a.arm))
    for (let [i, s] of a.body.shapes.entries()) {
      const p = a.body.pointToWorldFrame(a.body.shapeOffsets[i]);
      for (let part of q.parts)
        for (let [k, t] of part.shapes.entries())
          min = Math.min(
            min,
            p.distanceTo(part.pointToWorldFrame(part.shapeOffsets[k])) -
              s.radius -
              t.radius,
          );
    }
  return min;
}
for (const [v, Lab] of [
  [5, V5],
  [6, V6],
])
  for (let id of ["round", "bridge", "hill"])
    for (let z of [0, -0.09, 0.09])
      for (let third of [false, true]) {
        const l = new Lab(third ? 6 : 2, id, 43),
          [a, b, c] = l.rigs;
        const row = {
          v,
          id,
          z,
          third,
          trace: [],
          min: Infinity,
          max: -Infinity,
          joint: 0,
          hits: 0,
        };
        let first;
        for (let n = 0; n < 480 && !l.result; n++) {
          const u = { x: 1, z: first ? 0 : z },
            w = { x: -1, z: first ? 0 : -z };
          const dir = c ? a.base.position.vsub(c.base.position) : {};
          l.tick(n < 360 ? u : {}, [
            n < 360 ? w : {},
            third && first && n < 360 ? dir : {},
            {},
            {},
            {},
          ]);
          if (!first && n < 100) {
            a.grab();
            b.grab();
            if (a.grip) {
              first = n;
              assert(a.load === b.chest);
              row.first = n;
              row.surface = surfaces(a, b);
              assert(row.surface <= 0.05001);
            }
          }
          if (n == 360) {
            a.drop();
            b.drop();
            c?.drop();
          }
          if (c && a.pair && a.pair.other(a) === b && n < 360) {
            if (
              l.world.contacts.some(
                (x) =>
                  [x.bi.rig, x.bj.rig].includes(c) &&
                  [x.bi.rig, x.bj.rig].some((r) => r === a || r === b),
              )
            )
              row.hits++;
            c.grab();
            assert(!c.pair || ![a, b].includes(c.pair.other(c)));
            c.drop();
          }
          if (a.grip) {
            const s = surfaces(a, b);
            row.min = Math.min(row.min, s);
            row.max = Math.max(row.max, s);
            row.joint = Math.max(row.joint, gap(a.hand.joint));
            if (n % 6 === 0)
              row.trace.push([
                n,
                s,
                gap(a.grip),
                a.pair.tension,
                a.state,
                b.state,
              ]);
          }
        }
        row.end = l.result || [a.state, b.state];
        row.release = a.lastRelease;
        results.push(row);
      }
for (const [v, Lab] of [
  [5, V5],
  [6, V6],
]) {
  const l = new Lab(2, "desk", 8);
  let cup = 0,
    used = 0;
  for (let i = 0; i < 600; i++) {
    const b = l.rigs[1],
      before = !!b.prop;
    l.tick({});
    if (b.prop) cup++;
    if (before && !b.prop) used++;
  }
  console.log({ v, cup, used });
  results.push({ v, cup, used });
}
writeFileSync("lab/v6/contact.json", JSON.stringify(results));

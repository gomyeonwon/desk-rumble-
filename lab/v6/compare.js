import { Lab as V5 } from "../v5/world.js";
import { Lab as V6 } from "./world.js";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const terrain = ["round", "bridge", "hill"];
const momentum = (parts) =>
  parts.reduce(
    (p, b) => p.vadd(b.velocity.scale(b.mass)),
    parts[0].velocity.scale(0),
  );
const error = (l) =>
  Math.max(
    0,
    ...l.world.constraints.map((j) =>
      j.bodyA
        .pointToWorldFrame(j.pivotA)
        .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB)),
    ),
  );
const data = { throws: [], pairs: [] };
for (const [version, Lab] of [
  ["v5", V5],
  ["v6", V6],
]) {
  for (const id of [...terrain, "desk"])
    for (const shove of [true, false]) {
      const prop = id === "desk",
        l = new Lab(prop ? 1 : 2, id),
        [a, b] = l.rigs,
        q = prop ? l.mug : b.chest,
        parts = prop ? [q] : b.parts;
      let contact = 0;
      for (let i = 0; i < 100 && !a.load; i++) {
        l.tick({ x: 1 }, [{ x: -1 }]);
        if (prop) {
          if (
            !l.world.contacts.some(
              (c) =>
                (c.bi === q && c.bj.rig === a) ||
                (c.bj === q && c.bi.rig === a),
            )
          )
            continue;
          contact = i + 1;
        }
        a.grab();
      }
      assert.equal(a.load === q, true);
      const hold = shove ? 10 : 22;
      for (let i = 0; i < hold; i++) l.tick({}, [{}]);
      assert(a.load === q);
      const p = momentum(a.parts),
        t = momentum(parts),
        v = q.velocity.clone(),
        start = q.position.clone();
      a.drop(true, shove);
      const dp = momentum(a.parts).vsub(p),
        dt = momentum(parts).vsub(t);
      assert(dp.vadd(dt).length() < 1e-9);
      const row = {
        version,
        id,
        shove,
        contact,
        hold,
        mass: parts.reduce((s, b) => s + b.mass, 0),
        before: v.toArray(),
        after: q.velocity.toArray(),
        dv: v.distanceTo(q.velocity),
        reaction: dp.toArray(),
        impulse: dt.toArray(),
        height: 0,
        distance: 0,
      };
      for (let i = 0; i < 36; i++) {
        l.tick({}, [{}]);
        const d = q.position.vsub(start);
        row.height = Math.max(row.height, d.y);
        row.distance = Math.max(row.distance, Math.hypot(d.x, d.z));
      }
      data.throws.push(row);
    }
  // Reconstruct the v5 qualifying surface points for comparison only.
  function reference(r, other) {
    if (r.grip) return r.grip;
    const arm = r.hand.body;
    for (const [i, s] of arm.shapes.entries()) {
      const a = arm.pointToWorldFrame(arm.shapeOffsets[i]);
      for (const part of other.parts)
        for (const [k, t] of part.shapes.entries()) {
          const b = part.pointToWorldFrame(part.shapeOffsets[k]);
          if (a.distanceTo(b) > s.radius + t.radius + 0.05) continue;
          const n = b.vsub(a).unit();
          return {
            bodyA: arm,
            bodyB: part,
            pivotA: arm.pointToLocalFrame(a.vadd(n.scale(s.radius))),
            pivotB: part.pointToLocalFrame(b.vsub(n.scale(t.radius))),
          };
        }
    }
    throw Error("no contact");
  }
  for (const id of terrain)
    for (const mode of [
      "single",
      "mutual",
      "onePull",
      "pull",
      "quarter",
      "half",
      "threeQuarter",
      "push",
      "circle",
      "edge",
    ]) {
      const l = new Lab(2, id),
        [a, b] = l.rigs;
      const approach = id === "hill" ? 46 : 48;
      for (let i = 0; i < approach; i++) l.tick({ x: 1 }, [{ x: -1 }]);
      a.grab();
      if (mode !== "single") b.grab();
      assert(a.load && (mode === "single" || b.load));
      const refs = l.rigs.map((r, i) => r.hand && reference(r, l.rigs[1 - i]));
      const row = {
        version,
        id,
        mode,
        approach,
        trace: [],
        peakGap: 0,
        peakJoint: 0,
        peakSpeed: 0,
        peakForce: 0,
        bothDown: 0,
      };
      data.pairs.push(row);
      for (let i = 1; i <= 420 && !l.result; i++) {
        const u =
          mode === "circle"
            ? { x: Math.cos(i / 18), z: Math.sin(i / 18) }
            : mode === "edge"
              ? { x: 1 }
              : mode === "quarter"
                ? { x: -0.25 }
                : mode === "half"
                  ? { x: -0.5 }
                  : mode === "threeQuarter"
                    ? { x: -0.75 }
                    : mode === "push"
                      ? { x: 1 }
                      : mode === "pull" || mode === "onePull"
                        ? { x: -1 }
                        : { x: 0 };
        const v =
          mode === "onePull"
            ? {}
            : mode === "edge"
              ? u
              : { x: -u.x, z: -(u.z || 0) };
        if (i === 301) {
          a.drop();
          b.drop();
        }
        l.tick(i <= 300 ? u : {}, [i <= 300 ? v : {}]);
        const tension = a.pair?.tension ?? 0;
        const bodies = l.rigs.map((r, k) => {
          const j = refs[k],
            held = !!r.load;
          const gap = held
            ? j.bodyA
                .pointToWorldFrame(j.pivotA)
                .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB))
            : null;
          if (held) row.peakGap = Math.max(row.peakGap, gap);
          const speed = r.chest.velocity.length(),
            joint = error({
              world: { constraints: r.limbs.map((x) => x.joint) },
            });
          row.peakJoint = Math.max(row.peakJoint, joint);
          row.peakSpeed = Math.max(row.peakSpeed, speed);
          if (j && !held)
            row["release" + k] ??= {
              tick: i,
              reason:
                r.lastRelease?.reason ??
                (i === 301
                  ? "release"
                  : r.out
                    ? "out"
                    : i >= 144
                      ? "timer"
                      : "distance"),
              error: r.lastRelease?.gap,
            };
          return [held, r.state, gap, speed, joint, r.tilt];
        });
        row.peakForce = Math.max(row.peakForce, tension);
        if (a.pair && a.state === "down" && b.state === "down") row.bothDown++;
        if (
          i % 6 === 0 ||
          i === 1 ||
          i === 145 ||
          i === 301 ||
          [row.release0?.tick, row.release1?.tick].includes(i)
        )
          row.trace.push([i, tension, ...bodies]);
      }
      row.end = l.result || l.rigs.map((r) => r.state);
      assert(
        !a.pair &&
          !b.pair &&
          row.peakForce <= 23.00001 &&
          Number.isFinite(row.peakSpeed),
      );
      if (version === "v6") {
        assert(row.peakGap <= 0.14 && row.peakJoint < 0.12);
        if (mode === "mutual")
          assert(
            row.release0.tick === 301 &&
              row.release1.tick === 301 &&
              row.bothDown > 0,
          );
      }
      console.log(
        version,
        id,
        mode,
        row.release0.tick,
        row.release0.reason,
        row.peakGap.toFixed(3),
        row.bothDown,
        row.end,
      );
    }
}
for (const [i, row] of data.throws.slice(8).entries()) {
  const old = data.throws[i];
  assert(Math.abs(old.dv - row.dv) < 1e-8);
  if (row.id === "desk") assert.deepEqual({ ...old, version: "v6" }, row);
}
writeFileSync(
  "lab/v6/compare.json",
  JSON.stringify(data, (k, v) => (typeof v === "number" ? +v.toFixed(5) : v)),
);

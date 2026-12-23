import { Lab as V3 } from "../v3/world.js";
import { Lab as V4 } from "./world.js";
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
  ["v3", V3],
  ["v4", V4],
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
  for (const id of terrain)
    for (const mode of [
      "AB",
      "BA",
      "simultaneous",
      "turn",
      "edge",
      "timeout",
    ]) {
      const l = new Lab(2, id),
        [a, b] = l.rigs;
      const row = {
        version,
        id,
        mode,
        trace: [],
        maxJoint: 0,
        maxSpeed: 0,
        maxForce: 0,
        maxDeltaV: 0,
      };
      let first,
        mutual,
        together = false,
        one = false;
      for (let i = 0; i < 340 && !l.result; i++) {
        const [u, v] = mode === "BA" ? [b, a] : [a, b];
        if (first === undefined && i < 100) {
          u.grab();
          if (u.load) first = i;
        }
        const age = i - first;
        if (
          age >= (["AB", "BA"].includes(mode) ? 2 : 0) &&
          age < 40 &&
          !v.load
        ) {
          v.grab();
          if (v.load) mutual = i;
        }
        if (mode !== "timeout" && mode !== "edge") {
          if (age === 80) u.drop();
          if (age === 90) v.drop();
        }
        const x =
          first === undefined
            ? 1
            : age >= 80 && mode !== "edge"
              ? 0
              : mode === "turn"
                ? Math.cos(i / 15)
                : mode === "edge"
                  ? 0
                  : -1;
        const z =
          first === undefined
            ? 0
            : mode === "edge"
              ? 1
              : mode === "turn" && age < 80
                ? Math.sin(i / 15)
                : 0;
        const prev = l.rigs.map((r) => r.chest.velocity.clone());
        l.tick({ x, z }, [{ x: -x, z: mode === "edge" ? z : -z }]);
        const down = l.rigs.filter((r) => r.state === "down").length;
        if (a.pair && down === 2) together = true;
        if (a.pair && down === 1) one = true;
        const force = a.pair?.tension ?? 0;
        row.maxForce = Math.max(row.maxForce, force);
        row.maxJoint = Math.max(row.maxJoint, error(l));
        for (const [j, r] of l.rigs.entries()) {
          row.maxSpeed = Math.max(row.maxSpeed, r.chest.velocity.length());
          row.maxDeltaV = Math.max(
            row.maxDeltaV,
            r.chest.velocity.distanceTo(prev[j]),
          );
        }
        const state = (r) => [
          !!r.load,
          r.state,
          r.grounded,
          r.tilt,
          ...r.chest.position.toArray(),
        ];
        if (i % 4 === 0 || (i >= 40 && i < 155))
          row.trace.push([
            i + 1,
            ...state(a),
            ...state(b),
            a.chest.position.distanceTo(b.chest.position),
            force,
            ...momentum([...a.parts, ...b.parts]).toArray(),
          ]);
      }
      Object.assign(row, {
        first,
        mutual,
        one,
        together,
        states: l.rigs.map((r) => r.state),
        result: l.result,
      });
      data.pairs.push(row);
      assert(
        !a.load &&
          !b.load &&
          !a.pair &&
          !b.pair &&
          row.maxJoint < 0.15 &&
          row.maxForce <= 19,
      );
      if (version === "v4") {
        assert(mutual !== undefined);
        if (mode === "edge") assert.equal(l.result, "동반 탈락");
        else assert(l.rigs.every((r) => r.state === "upright"));
      }
    }
}
for (const row of data.throws.slice(8)) {
  const old = data.throws.find((t) => t.id === row.id && t.shove === row.shove);
  if (row.id === "desk") assert.deepEqual({ ...old, version: "v4" }, row);
  else assert(Math.abs(row.dv / old.dv - 0.42) < 1e-8);
}
assert(data.pairs.some((r) => r.together));
console.table(
  data.throws.map(({ version, id, shove, dv, height, distance }) => ({
    version,
    id,
    shove,
    dv,
    height,
    distance,
  })),
);
console.table(
  data.pairs
    .slice(18)
    .map(({ id, mode, first, mutual, one, together, maxJoint }) => ({
      id,
      mode,
      first,
      mutual,
      one,
      together,
      maxJoint,
    })),
);
writeFileSync(
  "lab/v4/compare.json",
  JSON.stringify(data, (k, v) => (typeof v === "number" ? +v.toFixed(5) : v)),
);

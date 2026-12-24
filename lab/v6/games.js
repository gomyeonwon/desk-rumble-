import { Lab as V5 } from "../v5/world.js";
import { Lab as V6, gap } from "./world.js";
import { appendFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const file = "lab/v6/games.jsonl";
writeFileSync(file, "");
for (let seed = 1; seed <= 10; seed++)
  for (let id of ["round", "bridge", "hill"])
    for (let version of seed % 2 ? [5, 6] : [6, 5]) {
      const l = new (version === 5 ? V5 : V6)(6, id, seed);
      let rnd = seed;
      for (let r of l.rigs) {
        const dz =
          ((rnd = (Math.imul(1664525, rnd) + 1013904223) >>> 0) / 2 ** 32 -
            0.5) *
          0.14;
        for (let p of r.parts) p.position.z += dz;
      }
      const row = {
        version,
        seed,
        id,
        central: 0,
        bins: [0, 0, 0, 0],
        changes: 0,
        grabs: 0,
        releases: 0,
        throws: 0,
        down: 0,
        rises: 0,
        edge: 0,
        maxAge: 0,
        force: 0,
        error: 0,
        modes: {},
        trace: [],
      };
      const ms = [],
        prev = l.rigs.map((r) => ({
          state: r.state,
          min: Infinity,
          max: -Infinity,
        }));
      for (let r of l.rigs) {
        const old = r.drop.bind(r);
        r.drop = (...args) => {
          const q = r.load,
            v = q?.velocity.clone();
          old(...args);
          if (q && q.velocity.distanceTo(v) > 0) row.throws++;
        };
      }
      for (let n = 0; n < 2702 && !l.result; n++) {
        let t = performance.now();
        l.tick({});
        ms.push(performance.now() - t);
        let center = 0,
          sample = [];
        for (let [i, r] of l.rigs.entries()) {
          const p = prev[i];
          if (r.grip && !p.grip) row.grabs++;
          if (!r.grip && p.grip) row.releases++;
          p.grip = !!r.grip;
          if (!r.active) continue;
          if (r.state === "upright" && p.state === "rising") row.rises++;
          p.state = r.state;
          if (r.pair?.a === r) {
            assert(r.pair.other(r).pair === r.pair);
            if (r.state === "down" && r.pair.b.state === "down") row.down++;
            row.maxAge = Math.max(row.maxAge, l.time - r.pair.started);
            row.force = Math.max(row.force, r.pair.tension);
          }
          if (r.anchor && !p.anchor) row.edge++;
          p.anchor = !!r.anchor;
          if (!i) continue;
          const { x, z } = r.base.position;
          assert(Number.isFinite(x + z));
          p.min = Math.min(x, p.min);
          p.max = Math.max(x, p.max);
          const radius = Math.hypot(x, z);
          if (radius < 1.5) center++;
          row.bins[Math.min(3, Math.floor(radius))]++;
          const target = r.brain?.target;
          if (target && p.target && target !== p.target) row.changes++;
          p.target = target;
          const mode = r.brain?.mode ?? "path";
          row.modes[mode] = (row.modes[mode] || 0) + 1;
          if (n % 60 === 0)
            sample.push([
              i,
              +x.toFixed(2),
              +z.toFixed(2),
              mode,
              l.rigs.indexOf(target),
            ]);
        }
        if (n % 60 === 0) row.trace.push(sample);
        if (center >= 3) row.central++;
        for (const j of l.world.constraints)
          row.error = Math.max(row.error, gap(j));
      }
      assert(l.result);
      Object.assign(row, {
        out: l.rigs.filter((r) => r.out).length,
        result: l.result,
        ticks: ms.length,
        p95: ms.sort((a, b) => a - b)[Math.floor(ms.length * 0.95)],
        span: prev.slice(1).map((p) => p.max - p.min),
      });
      appendFileSync(file, JSON.stringify(row) + "\n");
      console.log(
        version,
        seed,
        id,
        row.out,
        row.central,
        row.grabs,
        row.maxAge,
        row.p95,
      );
    }

import { Lab, step } from "./world.js";
import assert from "node:assert/strict";
const report = [];
for (const count of [1, 2, 6]) {
  const timings = [];
  let maxStretch = 0,
    falls = 0,
    grabs = 0,
    longestRise = 0,
    fallOff = 0;
  for (let i = 0; i < 10; i++) {
    const lab = new Lab(count);
    const p = lab.rigs[0];
    for (let f = 0; f < 900; f++) {
      for (const [j, r] of lab.rigs.entries()) {
        if ((f + 13 * i + 29 * j) % 105 === 0) r.jump();
        if ((f + 17 * j) % 101 === 0) r.grab();
        if ((f + 17 * j) % 101 === 63 && r.load) {
          r.drop(true);
          grabs++;
        }
      }
      const a = f * step * 1.7 + i * 0.7;
      const input = {
        x: 2 * Math.sin(a) - p.base.position.x,
        z: Math.sin(a * 2) - p.base.position.z,
      };
      const start = performance.now();
      lab.tick(input);
      timings.push(performance.now() - start);
      assert.equal(lab.world.constraints.length, count * 5);
      assert.equal(lab.world.bodies.length, count * 6 + 2);
      for (const r of lab.rigs) {
        for (const b of r.parts)
          assert(
            Number.isFinite(
              b.position.length() +
                b.angularVelocity.length() +
                b.velocity.length(),
            ),
          );
        if (r.load) assert(r.load.holder === r && !r.chest.holder);
        if (!r.active) continue;
        for (const j of [r.waist, ...r.limbs.map((l) => l.joint)])
          maxStretch = Math.max(
            maxStretch,
            j.bodyA
              .pointToWorldFrame(j.pivotA)
              .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB)),
          );
        if (r.state === "rising" && !r.chest.holder)
          longestRise = Math.max(longestRise, lab.time - r.since);
      }
    }
    falls += lab.rigs.reduce((n, r) => n + r.falls, 0);
    fallOff += lab.rigs.filter((r) => !r.active).length;
  }
  timings.sort((a, b) => a - b);
  const quantile = (q) => +timings[Math.floor(q * timings.length)].toFixed(3);
  report.push({
    count,
    ticks: timings.length,
    p50ms: quantile(0.5),
    p95ms: quantile(0.95),
    p99ms: quantile(0.99),
    falls,
    grabs,
    fallOff,
    maxStretch: +maxStretch.toFixed(3),
    longestRise: +longestRise.toFixed(2),
  });
}
console.table(report);
for (const test of report) {
  assert(test.maxStretch < 0.08, "unstable joint");
  assert(test.longestRise < 2, "stuck recovering");
  assert(test.grabs > 0);
}

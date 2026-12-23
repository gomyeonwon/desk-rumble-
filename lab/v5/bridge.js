import { Lab as V4 } from "../v4/world.js";
import { Lab as V5 } from "./world.js";
import { writeFileSync } from "node:fs";
const traces = [];
for (const [version, Lab] of [
  ["v4", V4],
  ["v5", V5],
]) {
  const l = new Lab(2, "bridge"),
    [a, b] = l.rigs;
  const balls = (body) =>
    body.shapes.map((s, i) => [
      body.pointToWorldFrame(body.shapeOffsets[i]),
      s.radius,
    ]);
  for (let i = 0; i < 150 && !l.result; i++) {
    const gap = Math.min(
      ...a.limbs
        .filter((l) => l.arm)
        .flatMap((l) => balls(l.body))
        .flatMap(([p, r]) =>
          b.parts.flatMap(balls).map(([q, s]) => p.distanceTo(q) - r - s),
        ),
    );
    const facing = b.chest.position.vsub(a.chest.position).dot(a.direction);
    a.grab();
    if (i >= 40 && i <= 75)
      traces.push({ version, i, gap, facing, held: !!a.load });
    if (a.load) break;
    l.tick({ x: 27 / (97.5 * 0.31) });
  }
}
writeFileSync("lab/v5/bridge.json", JSON.stringify(traces));
console.table(
  traces.filter((r) => r.version === "v5" && r.i >= 46 && r.i < 62),
);

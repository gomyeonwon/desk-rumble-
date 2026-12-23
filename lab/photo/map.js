import { silhouette } from "./shape.js";
import { Heightfield, Quaternion, Vec3 } from "cannon-es";
import { boundaryFor } from "../terrain.js";
const nx = 20,
  nz = 14,
  cell = 0.4,
  w = (nx * cell) / 2,
  d = (nz * cell) / 2;
const grid = (fn) =>
  Array.from({ length: nx + 1 }, (_, i) =>
    Array.from({ length: nz + 1 }, (_, j) => fn(i, j)),
  );
export function photoMap(data, u = 1, v = 1) {
  const shapeMap = data && silhouette(data, u, v);
  if (shapeMap) return { id: "photo", ...shapeMap, bot };
  // A failed analysis is the only rectangular fallback.
  const h = grid(() => 0);
  const shape = new Heightfield(h, { elementSize: cell });
  const height = (x, z) => shape.getHeightAt(x + w, d - z, true);
  function normal(x, z) {
    const n = new Vec3();
    shape.getNormalAt(x + w, d - z, true, n);
    return n;
  }
  const vertices = [],
    faces = [],
    uv = [],
    rim = [];
  const index = (i, j) => i * (nz + 1) + j;
  for (const [i, row] of h.entries())
    for (const [j, y] of row.entries()) {
      vertices.push(new Vec3(i * cell - w, y, d - j * cell));
      uv.push(i / nx, j / nz);
      const a = index(i, j),
        b = index(i + 1, j);
      if (i < nx && j < nz) faces.push([a, b, a + 1], [b + 1, a + 1, b]);
    }
  for (let i = 0; i < nx; i++) rim.push(index(i, nz));
  for (let j = nz; j > 0; j--) rim.push(index(nx, j));
  for (let i = nx; i > 0; i--) rim.push(index(i, 0));
  for (let j = 0; j < nz; j++) rim.push(index(0, j));
  const corners = [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ];
  return {
    id: "photo",
    height,
    vertices,
    faces,
    uv,
    outline: rim.map((k) => vertices[k]),
    rim: corners,
    blocks: [],
    slope(x, z) {
      const n = normal(x, z);
      return -n.x / n.z;
    },
    slopeZ(x, z) {
      const n = normal(x, z);
      return n.y / n.z;
    },
    attach(body) {
      body.addShape(
        shape,
        new Vec3(-w, 0, d),
        new Quaternion().setFromEuler(-Math.PI / 2, 0, 0),
      );
    },
    boundary: boundaryFor(corners, height),
    spawns: [
      [-2, 0],
      [2, 0],
      [-1.2, -1.6],
      [1.2, -1.6],
      [-1.2, 1.6],
      [1.2, 1.6],
    ],
    bot,
  };
}
function bot(r, lab, i) {
  const p = r.base.position;
  const target = lab.rigs
    .filter((t) => t.active && t !== r && !t.anchor)
    .sort(
      (a, b) => p.distanceTo(a.base.position) - p.distanceTo(b.base.position),
    )[0];
  const edge = lab.map.boundary(p);
  if (r.load && lab.time - r.grabTime > 0.38 + 0.07 * i) {
    r.drop(true);
    r.nextGrab = lab.time + 1.35;
  }
  if (!r.load && lab.time > (r.nextGrab ?? 1.6 + i * 0.28)) r.grab();
  const goal = r.load ? edge.point : target?.base.position;
  if (lab.map.steer) {
    if (lab.time >= (r.routeTime ?? 0)) {
      r.route = lab.map.steer(p, goal ?? p);
      r.routeTime = lab.time + 0.13;
    }
    return r.route;
  }
  if (!goal || edge.dist < 0.56 || !edge.inside) return { x: -p.x, z: -p.z };
  return { x: goal.x - p.x, z: goal.z - p.z };
}

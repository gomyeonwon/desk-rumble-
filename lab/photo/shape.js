import { Box, Trimesh, Vec3 } from "cannon-es";
import { boundaryFor } from "../terrain.js";

// All indices increase rightwards and towards the viewer. Leave a moat
// so a four-neighbour flood cannot wrap across rows.
const N = 48,
  offsets = [1, N, -1, -N],
  X = (k) => k % N,
  Z = (k) => Math.floor(k / N);
const cells = Array.from({ length: N * N }, (_, k) => k);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function flood(seed, valid, step = N) {
  const seen = new Set([seed]);
  for (const k of seen)
    for (const d of [1, -1, step, -step])
      if (!seen.has(k + d) && valid(k + d)) seen.add(k + d);
  return seen;
}
function subject(mask) {
  const pending = new Set();
  for (let p = 0; p < mask.length; p++)
    if (mask[p] > 0.5) pending.add(p + 2 * Math.floor(p / 320) + 323);
  let main = new Set();
  while (pending.size) {
    const part = flood(
      pending.values().next().value,
      (k) => pending.has(k),
      322,
    );
    for (const k of part) pending.delete(k);
    if (part.size > main.size) main = part;
  }
  if (main.size < 450 || main.size > 99500) return;
  let l = 320,
    t = 320,
    r = 0,
    b = 0;
  for (const k of main) {
    const x = (k % 322) - 1,
      y = Math.floor(k / 322) - 1;
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  return { main, l, r, t, b };
}
export function silhouette(data, u, v, maxBlocks = 2) {
  const light = data.light ?? data.depth;
  const bounds = subject(data.mask);
  if (!bounds) return;
  const { main, l, r, t, b } = bounds;
  const aspect = clamp(
    ((r - l + 1) * u * 1.38) / ((b - t + 1) * v),
    0.62,
    2.25,
  );
  const dx = (r - l + 1) / Math.min(40, 40 * aspect),
    dz = (b - t + 1) / Math.min(40, 40 / aspect);
  const px = (i) => (l + r) / 2 + (i - N / 2) * dx,
    pz = (j) => (t + b) / 2 + (j - N / 2) * dz;
  const pixel = (x, z) =>
    clamp(Math.round(x), 0, 319) + 320 * clamp(Math.round(z), 0, 319);
  const sample = (k) => pixel(px(X(k)), pz(Z(k)));
  const raw = new Set(
    cells.filter((k) => {
      const x = Math.round(px(X(k) + 0.5)),
        z = Math.round(pz(Z(k) + 0.5));
      return (
        x >= 0 &&
        x < 320 &&
        z >= 0 &&
        z < 320 &&
        main.has(x + 1 + (z + 1) * 322)
      );
    }),
  );
  // Widen fine features and discard any detached islands after resampling.
  const expanded = new Set();
  for (const k of raw)
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) expanded.add(k + a + b * N);
  let floor = new Set();
  while (expanded.size) {
    const part = flood(expanded.values().next().value, (k) => expanded.has(k));
    for (const k of part) expanded.delete(k);
    if (part.size > floor.size) floor = part;
  }
  if (floor.size < 190) return;
  // Close cracks too small for a fighter to fall through.
  for (const k of cells)
    for (const d of [1, N])
      if (floor.has(k) && floor.has(k + 3 * d)) {
        floor.add(k + d);
        floor.add(k + 2 * d);
      }
  const sea = flood(0, (k) => k >= 0 && k < N * N && !floor.has(k));
  floor = new Set(cells.filter((k) => !sea.has(k)));
  const s = clamp(Math.sqrt(45 / floor.size), 0.17, 0.3);
  const center = (k) => [(X(k) + 0.5 - N / 2) * s, (Z(k) + 0.5 - N / 2) * s];
  const next = new Map();
  for (const k of floor) {
    const corners = [k, k + 1, k + N + 1, k + N];
    for (const [i, d] of [-N, 1, N, -1].entries())
      if (!floor.has(k + d)) next.set(corners[i], corners[(i + 1) % 4]);
  }
  const loop = [];
  let k = next.keys().next().value;
  while (next.has(k)) {
    loop.push(k);
    const a = k;
    k = next.get(k);
    next.delete(a);
  }
  if (next.size || k !== loop[0]) return;
  const dist = cells.map(
    (k) =>
      Math.min(...loop.map((j) => (X(k) - X(j)) ** 2 + (Z(k) - Z(j)) ** 2)) **
        0.5 *
      s,
  );
  // Distance from the lip provides bulk. Local contrast and the synthetic
  // estimate only modulate it. Bound every axial difference before meshing.
  let h = cells.map(
    (k) =>
      0.26 * Math.min(dist[k], 3) +
      0.25 * data.depth[sample(k)] +
      0.22 * light[sample(k)],
  );
  for (let pass = 0; pass < 4; pass++)
    h = h.map(
      (y, k) =>
        0.4 * y + 0.15 * offsets.reduce((a, d) => a + (h[k + d] ?? y), 0),
    );
  for (let pass = 0; pass < 2; pass++)
    for (const order of [cells, cells.slice().reverse()])
      for (const k of order)
        for (const d of offsets)
          h[k] = Math.min(h[k], (h[k + d] ?? Infinity) + 0.28 * s);
  const low = Math.min(...loop.map((k) => h[k]));
  h = h.map((y) => y - low);
  const vertices = [],
    faces = [],
    uv = [],
    ids = new Map();
  function vertex(k) {
    if (!ids.has(k)) {
      ids.set(k, vertices.length);
      vertices.push(new Vec3((X(k) - N / 2) * s, h[k], (Z(k) - N / 2) * s));
      uv.push(
        0.5 + u * (px(X(k)) / 319 - 0.5),
        0.5 - v * (pz(Z(k)) / 319 - 0.5),
      );
    }
    return ids.get(k);
  }
  const first = new Int32Array(N * N).fill(-1);
  for (const k of floor) {
    first[k] = faces.length;
    const [a, b, c, d] = [k, k + 1, k + N, k + N + 1].map(vertex);
    faces.push([a, c, b], [b, c, d]);
  }
  function plane(x, z) {
    const i = clamp(x / s + N / 2, 1, N - 2),
      j = clamp(z / s + N / 2, 1, N - 2);
    const k = Math.floor(i) + N * Math.floor(j),
      a = i % 1,
      b = j % 1;
    const y = h[k],
      u = h[k + 1],
      v = h[k + N],
      w = h[k + N + 1];
    return a + b <= 1
      ? [y + (u - y) * a + (v - y) * b, (u - y) / s, (v - y) / s]
      : [w + (v - w) * (1 - a) + (u - w) * (1 - b), (w - v) / s, (w - u) / s];
  }
  const height = (x, z) => plane(x, z)[0];
  const outline = loop.map((k) => vertices[vertex(k)]),
    rim = outline.map((p) => [p.x, p.z]);
  const boundary = boundaryFor(rim, height);
  const clearance = new Map(
    [...floor].map((k) => {
      const [x, z] = center(k);
      return [k, boundary({ x, z }).dist];
    }),
  );
  const valid = [...floor].filter((k) => clearance.get(k) > 0.47);
  if (!valid.length) return;
  let paths = new Set();
  const unvisited = new Set(valid);
  while (unvisited.size) {
    const part = flood(unvisited.values().next().value, (k) =>
      unvisited.has(k),
    );
    for (const k of part) unvisited.delete(k);
    if (part.size > paths.size) paths = part;
  }
  if (paths.size < 0.32 * floor.size) return;
  const blocks = [];
  const peaks = [...paths].filter((k) => clearance.get(k) > 1.35);
  const score = (k) =>
    h[k] + 0.45 * Math.abs(light[sample(k)] - light[sample(k + N + 1)]);
  peaks.sort((a, b) => score(b) - score(a));
  for (const k of peaks) {
    if (!maxBlocks) break;
    const [x, z] = center(k);
    if (blocks.some(([a, b]) => Math.hypot(a - x, b - z) < 2.65)) continue;
    const w = 0.33 + 0.18 * light[sample(k)],
      d = 0.33 + 0.13 * data.depth[sample(k)];
    const safe = new Set(
      [...paths].filter((j) => {
        const [a, b] = center(j);
        return Math.abs(a - x) > w + 0.47 || Math.abs(b - z) > d + 0.47;
      }),
    );
    if (
      safe.size < 0.31 * floor.size ||
      flood(safe.values().next().value, (j) => safe.has(j)).size !== safe.size
    )
      continue;
    paths = safe;
    blocks.push([x, z, w, d, height(x, z) + 0.65 + 0.28 * light[sample(k)]]);
    if (blocks.length === maxBlocks) break;
  }
  const spawns = [];
  for (let i = 0; i < 6; i++) {
    let best,
      maximum = -1;
    for (const k of paths) {
      const [x, z] = center(k);
      const margin = Math.min(
        clearance.get(k),
        ...blocks.map(([a, b, w, d]) =>
          Math.hypot(
            Math.max(0, Math.abs(a - x) - w),
            Math.max(0, Math.abs(b - z) - d),
          ),
        ),
      );
      const gap = Math.min(...spawns.map(([a, b]) => Math.hypot(x - a, z - b)));
      if (margin < 0.76 || gap < 1.52) continue;
      const value = Math.min(gap, 3.2) + 0.64 * margin;
      if (value > maximum) {
        best = [x, z];
        maximum = value;
      }
    }
    // Keep the silhouette when an optional obstacle crowds the sixth spawn.
    if (!best)
      return blocks.length
        ? silhouette(data, u, v, blocks.length - 1)
        : undefined;
    spawns.push(best);
  }
  const nearest = (p) => {
    let best,
      min = Infinity;
    for (const k of paths) {
      const [x, z] = center(k),
        d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < min) {
        min = d;
        best = k;
      }
    }
    return best;
  };
  function steer(p, goal) {
    const from = nearest(p),
      to = nearest(goal);
    const queue = new Set([to]),
      back = new Map();
    for (const k of queue) {
      if (k === from) break;
      for (const d of offsets)
        if (paths.has(k + d) && !queue.has(k + d)) {
          queue.add(k + d);
          back.set(k + d, k);
        }
    }
    let k = from;
    for (let i = 0; i < 3 && back.has(k); i++) k = back.get(k);
    const [x, z] = center(k);
    return { x: x - p.x, z: z - p.z };
  }
  function occluded(a, b) {
    return blocks.some(([x, z, w, d, y]) => {
      let enter = 0,
        exit = 1;
      for (const [axis, c, r] of [
        ["x", x, w],
        ["z", z, d],
        ["y", y / 2, y / 2],
      ]) {
        const delta = b[axis] - a[axis];
        if (Math.abs(delta) < 1e-7) {
          if (Math.abs(a[axis] - c) > r) return false;
          continue;
        }
        const lo = (c - r - a[axis]) / delta,
          hi = (c + r - a[axis]) / delta;
        enter = Math.max(enter, Math.min(lo, hi));
        exit = Math.min(exit, Math.max(lo, hi));
      }
      return enter <= exit;
    });
  }
  return {
    occluded,
    vertices,
    faces,
    uv,
    outline,
    rim,
    blocks,
    height,
    boundary,
    spawns,
    steer,
    walk: paths.size * s * s,
    slope: (x, z) => plane(x, z)[1],
    slopeZ: (x, z) => plane(x, z)[2],
    attach(body) {
      const mesh = new Trimesh(
        vertices.flatMap((p) => p.toArray()),
        faces.flat(),
      );
      // Cannon's octree visits every node. The fixed, unscaled terrain
      // already has a direct spatial index for local sphere queries.
      mesh.getTrianglesInAABB = ({ lowerBound: lo, upperBound: hi }, out) => {
        const index = (x) => clamp(Math.floor(x / s + N / 2), 0, N - 1);
        for (let j = index(lo.z - 1e-6); j <= index(hi.z + 1e-6); j++)
          for (let i = index(lo.x - 1e-6); i <= index(hi.x + 1e-6); i++) {
            const f = first[j * N + i];
            if (f >= 0) out.push(f, f + 1);
          }
        return out;
      };
      body.addShape(mesh);
      for (const [x, z, w, d, y] of blocks)
        body.addShape(new Box(new Vec3(w, y / 2, d)), new Vec3(x, y / 2, z));
    },
  };
}

import { Box, ConvexPolyhedron, Vec3 } from "cannon-es";

export const modes = {
  desk: "책상",
  bridge: "다리",
  round: "원형",
  hill: "경사",
  ridge: "언덕",
  step: "단차",
  pass: "통로",
  cut: "비정형",
};
const rect = (x, z) => [
  [-x, -z],
  [x, -z],
  [x, z],
  [-x, z],
];
export function terrain(id) {
  if (!Object.hasOwn(modes, id)) throw new RangeError("unknown fixture");
  const ridge = id === "ridge";
  const narrow = id === "bridge";
  const rim =
    id === "desk"
      ? rect(7, 4.25)
      : narrow
        ? rect(4.6, 1.05)
        : ridge
          ? [
              [-4, -2.6],
              [0, -2.6],
              [4, -2.6],
              [4, 2.6],
              [0, 2.6],
              [-4, 2.6],
            ]
          : id === "round"
            ? Array.from({ length: 24 }, (_, i) => [
                4 * Math.cos((i * Math.PI) / 12),
                4 * Math.sin((i * Math.PI) / 12),
              ])
            : id === "cut"
              ? [
                  [-4, -2],
                  [1, -3],
                  [4, -1],
                  [3, 2],
                  [-2, 3],
                  [-4, 1],
                ]
              : rect(4, 2.6);
  const slope = (x) =>
    ridge ? -0.11 * Math.sign(x) : id === "hill" ? 0.13 : 0;
  const floor = (x) => (ridge ? 0.11 * (4 - Math.abs(x)) : slope(x) * (x + 4));
  // All vertices wind CCW in x,z. Share these exact faces with the renderer.
  const n = rim.length,
    indices = rim.map((_, i) => i);
  const vertices = [0, -0.7].flatMap((d) =>
    rim.map(([x, z]) => new Vec3(x, ridge && d < 0 ? d : floor(x) + d, z)),
  );
  const faces = ridge
    ? [
        [5, 4, 1, 0],
        [4, 3, 2, 1],
        [6, 8, 9, 11],
        [0, 1, 2, 8, 6],
        [2, 3, 9, 8],
        [3, 4, 5, 11, 9],
        [5, 0, 6, 11],
      ]
    : [
        indices.slice().reverse(),
        indices.map((i) => i + n),
        ...indices.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n]),
      ];

  const blocks =
    id === "step"
      ? [[1.75, 0, 2.25, 2.6, 0.09]]
      : id === "pass"
        ? [-1, 1].map((s) => [0, s * 1.6, 0.65, 1, 0.54])
        : [];
  const height = (x, z) =>
    floor(x) +
    (blocks.find(
      ([a, b, w, d]) => Math.abs(x - a) <= w && Math.abs(z - b) <= d,
    )?.[4] ?? 0);
  function attach(body) {
    // Build around an interior origin for Cannon's face normal checks.
    const y = floor(0) - 0.35;
    body.addShape(
      new ConvexPolyhedron({
        vertices: vertices.map((v) => new Vec3(v.x, v.y - y, v.z)),
        faces,
      }),
      new Vec3(0, y, 0),
    );
    for (const [x, z, w, d, h] of blocks)
      body.addShape(new Box(new Vec3(w, h / 2, d)), new Vec3(x, h / 2, z));
  }
  const boundary = boundaryFor(rim, height);
  const spawns =
    id === "desk"
      ? [
          [-1.8, 0],
          [1.8, 0],
          [-2.9, -1.8],
          [-2.9, 1.8],
          [2.9, -1.8],
          [2.9, 1.8],
        ]
      : [
          [-1.8, 0],
          [1.8, 0],
          [-2.85, -0.46],
          [-2.85, 0.46],
          [2.85, -0.46],
          [2.85, 0.46],
        ];
  return {
    id,
    rim,
    vertices,
    faces,
    blocks,
    height,
    slope,
    attach,
    boundary,
    spawns,
    lane: narrow ? 0.4 : id === "pass" ? 0.16 : 1.2,
  };
}

export function boundaryFor(rim, height) {
  // Crossing parity handles concavities. Evaluate the height only at the
  // winning projection, including for points in a notch.
  const edges = rim.map(([a, b], i) => {
    const [u, v] = rim[(i + 1) % rim.length],
      dx = u - a,
      dz = v - b;
    return { a, b, v, dx, dz, len2: dx * dx + dz * dz };
  });
  return function boundary({ x, z }) {
    let inside = false,
      best = Infinity,
      px,
      pz,
      normalX,
      normalZ;
    for (const { a, b, v, dx, dz, len2 } of edges) {
      const crosses = b > z !== v > z;
      if (crosses && x < a + (dx * (z - b)) / dz) inside = !inside;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / len2));
      const u = a + t * dx,
        w = b + t * dz,
        d2 = (x - u) ** 2 + (z - w) ** 2;
      if (d2 < best) {
        best = d2;
        px = u;
        pz = w;
        normalX = dz;
        normalZ = -dx;
      }
    }
    if (best <= 1e-12) inside = true;
    const out = inside
      ? new Vec3(normalX, 0, normalZ)
      : new Vec3(x - px, 0, z - pz);
    return {
      inside,
      dist: Math.sqrt(best),
      point: new Vec3(px, height(px, pz), pz),
      out: out.unit(),
    };
  };
}

import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export const colors = [
  "#ff5416",
  "#268dff",
  "#c4ec38",
  "#b17aff",
  "#ffbd08",
  "#ff3d69",
];
const ink = "#19212c",
  steel = "#546074",
  white = "#f6eee0",
  black = "#090e17";
const cache = new Map();
function cached(id, make) {
  if (!cache.has(id)) cache.set(id, make());
  return cache.get(id);
}
function material(c) {
  return c.isMaterial
    ? c
    : cached(
        c,
        () =>
          new T.MeshStandardMaterial({
            color: c,
            roughness: c === steel ? 0.3 : 0.46,
            metalness: c === steel ? 0.52 : 0.08,
          }),
      );
}
export function group(parent, x = 0, y = 0, z = 0) {
  const a = new T.Group();
  parent?.add(a);
  a.position.set(x, y, z);
  return a;
}
function mesh(p, g, c, x, y, z) {
  const a = new T.Mesh(g, material(c));
  a.position.set(x, y, z);
  a.castShadow = a.receiveShadow = true;
  p.add(a);
  return a;
}
const box = (p, c, x, y, z, w, h, d, r = 0.02) =>
  mesh(
    p,
    cached("b" + [w, h, d, r], () =>
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
    ),
    c,
    x,
    y,
    z,
  );
const ball = (p, c, x, y, z, w, h = w, d = w) => {
  const a = mesh(
    p,
    cached("s", () => new T.SphereGeometry(1, 14, 9)),
    c,
    x,
    y,
    z,
  );
  a.scale.set(w, h, d);
  return a;
};
function cyl(p, c, x, y, z, r, h, axis = "y", top = r) {
  const a = mesh(
    p,
    cached("c" + [r, h, top], () => new T.CylinderGeometry(top, r, h, 16)),
    c,
    x,
    y,
    z,
  );
  if (axis === "x") a.rotation.z = -Math.PI / 2;
  if (axis === "z") a.rotation.x = Math.PI / 2;
  return a;
}
function texture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function decal(p, label, x, y, z, w, h, c = white) {
  const m = cached(
    label + c,
    () =>
      new T.MeshStandardMaterial({
        transparent: true,
        map: texture(256, 128, (g) => {
          g.fillStyle = c;
          g.font = "italic 1000 116px Arial";
          g.textAlign = "center";
          g.fillText(label, 128, 105, 245);
        }),
      }),
  );
  return mesh(
    p,
    cached("l" + [w, h], () => new T.PlaneGeometry(w, h)),
    m,
    x,
    y,
    z,
  );
}
// Batch rigid pieces, keeping articulated joints independent.
export function batch(root) {
  const sets = new Map();
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const paint = o.material,
      combine =
        paint.isMeshStandardMaterial && !paint.map && paint.metalness < 0.3;
    const m = combine
      ? cached(
          "vertices",
          () =>
            new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46 }),
        )
      : paint;
    let a = sets.get(m) || [];
    sets.set(m, a);
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (combine) {
      const count = g.attributes.position.count,
        rgb = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) paint.color.toArray(rgb, 3 * i);
      g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    }
    a.push(g.applyMatrix4(inv.clone().multiply(o.matrixWorld)));
  });
  root.clear();
  for (let [m, a] of sets) {
    const g = mergeGeometries(a);
    g.userData.owned = true;
    mesh(root, g, m, 0, 0, 0);
  }
}
export function prop(parent, k) {
  const a = group(parent);
  if (k === "ball") ball(a, white, 0, 0, 0, 0.33);
  if (k === "lucky") {
    ball(a, "#ffc000", 0, 0, 0, 0.44);
    cyl(a, "#e41752", 0, 0, 0, 0.455, 0.24);
    for (const y of [-0.13, 0.13]) cyl(a, "#fff79b", 0, y, 0, 0.465, 0.04);
    for (let i = 0; i < 8; i++)
      ball(
        a,
        "#fff7c1",
        0.453 * Math.cos((i * Math.PI) / 4),
        0,
        0.453 * Math.sin((i * Math.PI) / 4),
        0.065,
      );
  }
  if (k === "orange") {
    ball(a, "#ff8700", 0, 0, 0, 0.65);
    ball(a, "#417b31", 0.11, 0.63, 0, 0.19, 0.048, 0.1);
  }
  if (k === "pencil") {
    cyl(a, "#ffb208", 0, 0, 0, 0.096, 1.58, "x");
    cyl(a, "#e6bf90", 0.89, 0, 0, 0.096, 0.22, "x", 0.018);
    cyl(a, ink, 1.017, 0, 0, 0.028, 0.07, "x", 0);
    cyl(a, steel, -0.84, 0, 0, 0.099, 0.14, "x");
    cyl(a, "#ff7171", -0.97, 0, 0, 0.095, 0.125, "x");
  }
  if (k === "eraser") {
    box(a, "#ff7867", 0, 0, 0, 0.84, 0.34, 0.48, 0.055);
    box(a, "#265399", -0.065, 0, 0, 0.445, 0.35, 0.49);
    decal(a, "DR", -0.07, 0, 0.249, 0.356, 0.21);
  }
  if (k === "phone") {
    box(a, steel, 0, 0, 0, 0.92, 0.18, 1.72, 0.08);
    box(a, black, 0, 0.081, 0, 0.89, 0.046, 1.68);
    box(a, "#41819c", 0, 0.105, 0, 0.8, 0.008, 1.51);
    box(a, black, 0, 0.115, -0.69, 0.26, 0.016, 0.07);
  }
  if (k === "book") {
    box(a, white, 0, 0, 0, 2.27, 0.38, 1.65);
    for (let y of [-0.21, 0.21]) box(a, "#ac3024", 0, y, 0, 2.36, 0.061, 1.72);
    box(a, "#ac3024", 0, 0, 0.82, 2.36, 0.48, 0.09);
    decal(a, "MECHANICS", 0, 0, 0.87, 1.92, 0.31);
  }
  if (k === "mug") {
    cyl(a, white, 0, 0, 0, 0.447, 1.1, "y", 0.48);
    cyl(a, "#351d16", 0, 0.551, 0, 0.428, 0.008);
    mesh(
      a,
      cached("handle", () => new T.TorusGeometry(0.298, 0.073, 10, 24)),
      white,
      0.467,
      0,
      0,
    );
    decal(a, "DR", 0, 0, 0.47, 0.46, 0.28, ink);
  }
  if (k === "duck") {
    ball(a, "#ffcb00", 0, -0.21, 0, 1, 0.75, 1);
    ball(a, "#ffcb00", 0, 0.46, 0.27, 0.665);
    for (let s of [-1, 1]) {
      ball(a, black, 0.317 * s, 0.59, 0.827, 0.077);
      ball(a, "#ffb200", s * 0.84, -0.155, 0, 0.231, 0.354, 0.629);
    }
    ball(a, "#ff5b00", 0, 0.367, 0.935, 0.36, 0.146, 0.304);
  }
  batch(a);
  return a;
}
export function desk(scene) {
  const a = group(scene);
  const grain = texture(2048, 1024, (g, w, h) => {
    g.fillStyle = "#ae7450";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 32000; i++) {
      g.strokeStyle = Math.random() < 0.5 ? "#39170a14" : "#ffde9918";
      g.beginPath();
      let x = Math.random() * w,
        y = Math.random() * h;
      g.moveTo(x, y);
      g.quadraticCurveTo(
        x - 100,
        y + Math.sin(y / 30) * 6,
        x - Math.random() * 440,
        y + Math.random() * 4,
      );
      g.stroke();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = "#38211924";
      g.fillRect(0, i * 128, w, 2);
    }
  });
  box(
    a,
    new T.MeshStandardMaterial({ map: grain, roughness: 0.66 }),
    0,
    -0.35,
    0,
    14,
    0.7,
    8.5,
    0.085,
  );
  box(a, ink, 0, -0.691, 0, 13.88, 0.16, 8.37);
  for (let s of [-1, 1])
    for (let t of [-1, 1]) {
      box(a, "#ffc047", s * 6.53, 0.006, t * 3.98, 0.51, 0.009, 0.052);
      box(a, "#ffc047", s * 6.76, 0.005, t * 3.74, 0.052, 0.009, 0.52);
      cyl(a, steel, s * 6.63, 0.002, t * 3.815, 0.062, 0.01);
    }
  batch(a);
}
// A self-healing cutting mat for the second desk layout.
export function cuttingMat(scene) {
  const map = texture(1792, 1088, (g, w, h) => {
    g.fillStyle = "#134554";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < Math.max(w, h); i += 16) {
      g.fillStyle = i % 128 ? "#88e4d827" : "#88e4d86e";
      g.fillRect(i, 0, 1, h);
      g.fillRect(0, i, w, 1);
    }
    g.strokeStyle = "#9deed960";
    g.lineWidth = 3;
    g.strokeRect(32, 32, w - 64, h - 64);
    for (let r of [128, 166, 240, 320]) {
      g.beginPath();
      g.arc(w / 2, h / 2, r, 0, 2 * Math.PI);
      g.stroke();
    }
    g.fillStyle = "#a9f8dbba";
    g.font = "bold 32px monospace";
    g.fillText("A2   /   CUTTING MAT", 56, 86);
    for (let i = 0; i < 14; i++) {
      g.fillRect(i * 128, h - 40, 3, 24);
      g.fillText(i, i * 128 + 8, h - 50);
    }
  });
  const mat = mesh(
    scene,
    new T.PlaneGeometry(13.87, 8.38),
    new T.MeshStandardMaterial({ map, roughness: 0.73 }),
    0,
    0.011,
    0,
  );
  mat.rotation.x = -Math.PI / 2;
  mat.visible = false;
  mat.castShadow = false;
  return mat;
}

export function glove(parent) {
  const g = group(parent);
  ball(g, "#ef2828", 0, 0, 0.08, 0.27, 0.25, 0.28);
  ball(g, "#c32131", 0.19, -0.1, 0.01, 0.15, 0.13, 0.18);
  box(g, white, 0, 0, -0.17, 0.38, 0.34, 0.17, 0.05);
  batch(g);
  return g;
}

export function boot(parent) {
  const g = group(parent);
  box(g, ink, 0, 0, 0.06, 0.41, 0.15, 0.79, 0.06);
  box(g, "#ff6421", 0, 0.16, 0.06, 0.39, 0.28, 0.74, 0.09);
  box(g, white, 0, 0.34, -0.14, 0.38, 0.2, 0.32, 0.04);
  for (const z of [0.04, 0.15]) box(g, white, 0, 0.3, z, 0.29, 0.05, 0.045);
  batch(g);
  return g;
}

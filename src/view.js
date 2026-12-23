import * as T from "three";
import { toy, prop, desk, cuttingMat, group } from "./art.js";
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(37, 2, 0.08, 65);
scene.background = new T.Color("#192638");
scene.fog = new T.FogExp2("#18263a", 0.029);
const renderer = new T.WebGLRenderer({
  antialias: true,
  canvas: document.querySelector("canvas"),
  powerPreference: "high-performance",
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const sun = new T.DirectionalLight("#fff0d9", 2.44);
sun.position.set(4, 9, 5);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -9,
  right: 9,
  top: 8,
  bottom: -8,
  near: 0.1,
  far: 28,
});
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.normalBias = 0.012;
sun.shadow.bias = -0.00028;
const rim = new T.DirectionalLight("#a4ddff", 2.3);
rim.position.set(-2, 3, -5);
scene.add(sun, rim, new T.HemisphereLight("#e9f5ff", "#edba8a", 1.6));
desk(scene);
const mat = cuttingMat(scene);
export function lighting(night) {
  mat.visible = night;
  rim.color.set(night ? "#6cdfff" : "#a4ddff");
  sun.color.set(night ? "#ffc3ba" : "#fff0d9");
}
const lobby = group(scene),
  stage = group(scene);
function place(k, x, y, z, angle, s = 1) {
  let o = prop(lobby, k);
  o.position.set(x, y, z);
  o.rotation.y = angle;
  o.scale.setScalar(s);
  return o;
}
place("mug", 2.1, 1.1, -2.3, -0.55, 2);
place("pencil", -1, 0.16, 1.02, -0.42, 1.65);
place("eraser", 1.38, 0.22, 0.62, 0.48, 1.26);
place("ball", -1.37, 0.29, -0.36, 0, 0.9);
place("book", -3.1, 0.33, -2.67, -0.24, 1.39);
place("pencil", 1.66, 0.14, -0.68, 1.2, 1.4);
let hero;
function discard(root) {
  root.removeFromParent();
  root.traverse((o) => {
    if (o.geometry?.userData.owned) o.geometry.dispose();
    if (o.material?.userData.owned) o.material.dispose();
  });
}
export function select(skin) {
  if (hero) discard(hero.root);
  hero = toy(lobby, 0, skin);
  if (quality <= 0.8) simplify(hero.root);
  hero.root.rotation.y = -0.36;
  hero.arms[0].rotation.x = -0.7;
  hero.arms[1].rotation.x = -0.38;
  hero.arms[0].rotation.z = -0.33;
  hero.arms[1].rotation.z = 0.34;
  hero.legs[0].rotation.z = -0.2;
  hero.legs[1].rotation.z = 0.2;
  hero.root.position.y = 0.4;
}
let quality = 1.45;
const lightweight = new Map();
function simplify(root) {
  root.traverse((node) => {
    const m = node.material;
    if (!m?.isMeshStandardMaterial) return;
    if (!lightweight.has(m)) {
      lightweight.set(
        m,
        new T.MeshLambertMaterial({
          color: m.color,
          vertexColors: m.vertexColors,
          map: m.map,
          transparent: m.transparent,
        }),
      );
    }
    node.material = lightweight.get(m);
  });
}
export function resize(q = quality) {
  if (q > quality) q = quality;
  if (quality > 0.8 && q <= 0.8) simplify(scene);
  quality = q;
  renderer.shadowMap.enabled = q > 0.8;
  renderer.setPixelRatio(
    Math.min(
      devicePixelRatio,
      quality,
      Math.sqrt(2200000 / (innerWidth * innerHeight)),
    ),
  );
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
}
addEventListener("resize", () => resize());
resize();
const disc = new T.PlaneGeometry(1.34, 1.34);
const contact = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader:
    "varying vec2 v; void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
  fragmentShader:
    "varying vec2 v; void main(){float d=length(v-.5);gl_FragColor=vec4(.03,.015,.02,.43*(1.-smoothstep(.07,.5,d)));}",
});
const shadows = [];
for (let i = 0; i < 36; i++) {
  let o = new T.Mesh(disc, contact);
  o.rotation.x = -Math.PI / 2;
  stage.add(o);
  shadows.push(o);
}
const views = new Map(),
  ring = new T.Mesh(
    new T.RingGeometry(0.56, 0.615, 48),
    new T.MeshBasicMaterial({ color: 0xe5ff66, side: T.DoubleSide }),
  );
ring.rotation.x = -Math.PI / 2;
stage.add(ring);
const limit = ring.clone();
limit.material = new T.MeshBasicMaterial({
  color: 0xff5421,
  side: T.DoubleSide,
});
stage.add(limit);
const warning = ring.clone();
warning.material = new T.MeshBasicMaterial({
  color: 0xff3c0b,
  transparent: true,
  opacity: 0.9,
});
stage.add(warning);
const arcGeo = new T.RingGeometry(0.89, 1.02, 24, 1, -2.64, 2.14);
const arcMat = new T.MeshBasicMaterial({
  color: 0xfff5bb,
  transparent: true,
  opacity: 0.78,
  side: T.DoubleSide,
});
const arcs = Array.from({ length: 6 }, () => {
  let a = new T.Mesh(arcGeo, arcMat);
  stage.add(a);
  return a;
});
const dust = [],
  chip = new T.BoxGeometry(0.087, 0.087, 0.087),
  gold = new T.MeshBasicMaterial({ color: "#ffe268" });
for (let i = 0; i < 32; i++) {
  const o = new T.Mesh(chip, gold);
  o.visible = false;
  stage.add(o);
  dust.push(o);
}
let shake = 0,
  focus = new T.Vector3(),
  zoom = 1;
export function knockCamera() {
  shake = 0.26;
}
export function impact(p) {
  shake = p.id === 0 ? 0.12 : 0.044;
  for (let i = 0; i < 9; i++) {
    let o = dust.shift();
    dust.push(o);
    o.visible = true;
    o.position.copy(p.at);
    o.vel = new T.Vector3(
      Math.random() - 0.5,
      Math.random(),
      Math.random() - 0.5,
    ).multiplyScalar(7);
  }
}
export function clear() {
  for (let a of views.values()) discard(a.root);
  views.clear();
  dust.forEach((o) => (o.visible = false));
  focus.set(0, 0, 0);
  zoom = 1;
  shake = 0;
}
const pointer = document.querySelector("#you");
export function draw(m, skin, time, delta) {
  lobby.visible = !m;
  stage.visible = !!m;
  cam.clearViewOffset();
  if (!m) {
    const tall = cam.aspect < 1;
    hero.head.rotation.y = 0.06 * Math.sin(time * 1.3);
    hero.head.position.y = 0.855 + 0.014 * Math.cos(time * 2.8);
    cam.position.set(0.52, 1.58, tall ? 5.4 : 3.53);
    cam.lookAt(0, 0.9, 0);
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      tall ? -0.12 * innerWidth : -0.201 * innerWidth,
      tall ? 0.194 * innerHeight : 0,
      innerWidth,
      innerHeight,
    );
  } else {
    const me = m.players[0],
      live = m.live;
    const drop = m.all.find(
      (q) => !q.toy && !q.owner && q.at.y > 2.7 && q.v.y < 0,
    );
    warning.visible = !!drop;
    if (drop) {
      const fall = (drop.v.y + Math.sqrt(drop.v.y ** 2 + 42 * drop.at.y)) / 21;
      warning.scale.setScalar(1.6 + 0.25 * Math.sin(time * 24));
      warning.position.set(
        drop.x + drop.v.x * fall,
        0.045,
        drop.z + drop.v.z * fall,
      );
    }
    for (const p of m.players) {
      const arc = arcs[p.id];
      arc.visible = p.swing > 0 && !p.dead && !p.owner;
      if (!arc.visible) continue;
      arc.position.set(p.x, p.at.y + 0.24, p.z);
      arc.rotation.set(
        -Math.PI / 2,
        0,
        Math.atan2(p.dx, p.dz) + (0.12 - p.swing) * 4,
        "YXZ",
      );
      arc.scale.setScalar(
        (p.hold ? 1.9 : 1.18) * (0.77 + 0.25 * Math.sin(p.swing * 13)),
      );
    }
    for (let i = 0; i < shadows.length; i++) {
      let p = m.all[i],
        o = shadows[i];
      o.visible =
        !!p &&
        !p.dead &&
        !p.owner &&
        Math.abs(p.x) < 7 &&
        Math.abs(p.z) < 4.25 &&
        p.at.y < 2;
      if (o.visible) {
        o.position.set(p.x, 0.017, p.z);
        o.scale.setScalar(p.toy ? 1 : Math.min(1.4, p.h + 0.43));
      }
    }
    for (let [p, a] of views)
      if (!m.all.includes(p)) {
        discard(a.root);
        views.delete(p);
      }
    for (let p of m.all) {
      let a = views.get(p);
      if (!a) {
        a = p.toy
          ? toy(stage, p.id, (p.id + skin) % 6)
          : { root: prop(stage, p.kind) };
        if (quality <= 0.8) simplify(a.root);
        views.set(p, a);
      }
      const o = a.root;
      o.position.copy(p.at);
      if (!p.toy) {
        o.quaternion.copy(p.body.quaternion);
        continue;
      }
      o.visible = !p.dead || !p.id;
      if (!o.visible) continue;
      if (p.dead && !a.ghost) {
        a.ghost = true;
        o.traverse((b) => {
          if (b.isMesh) {
            b.material = new T.MeshBasicMaterial({
              color: 0x96efff,
              transparent: true,
              opacity: 0.3,
              depthWrite: false,
            });
            b.material.userData.owned = true;
          }
        });
      }
      if (p.owner || (p.stun > 0 && !p.dead))
        o.quaternion.copy(p.body.quaternion);
      else
        o.rotation.set(0, Math.atan2(p.dx, p.dz), Math.sin(p.stride) * 0.065);
      const run = Math.min(1, Math.hypot(p.v.x, p.v.z) * 0.32);
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1,
          step = s * Math.sin(p.stride) * run;
        if (p.joints) {
          const inv = o.quaternion.clone().invert();
          a.arms[i].quaternion.copy(inv).multiply(p.joints[i].bodyB.quaternion);
          a.legs[i].quaternion
            .copy(inv)
            .multiply(p.joints[i + 2].bodyB.quaternion);
          continue;
        }
        a.arms[i].rotation.set(0, 0, 0);
        a.legs[i].rotation.set(0, 0, 0);
        a.legs[i].rotation.x =
          p.stun > 0 ? Math.sin(time * 22 + i) * 1.24 : step * 0.66;
        a.arms[i].rotation.x =
          p.stun > 0
            ? -2 + Math.sin(time * 18 + i)
            : p.hold
              ? -2.54
              : p.swing > 0
                ? -1.74
                : -0.23 - step * 0.57;
        a.arms[i].rotation.z = s * (p.swing > 0 ? 0.8 : 0.22);
      }
    }
    ring.visible = !me.dead;
    ring.position.set(me.x, 0.024, me.z);
    limit.visible = m.time > 45;
    limit.scale.setScalar(m.radius / 0.61);
    limit.position.y = 0.026;
    for (let o of dust)
      if (o.visible) {
        o.position.addScaledVector(o.vel, delta);
        o.vel.y -= delta * 24;
        o.rotation.x += delta * 12;
        if (o.position.y < 0) o.visible = false;
      }
    const target = me;
    const span = Math.max(
      0,
      ...live.map((q) => Math.hypot(q.x - target.x, q.z - target.z)),
    );
    const closeness = Math.min(1, Math.max(0, 1 - span / 11));
    focus.lerp(
      new T.Vector3(
        target.x * (0.13 + closeness * 0.45),
        0.21,
        target.z * (0.14 + closeness * 0.36),
      ),
      1 - Math.exp(-delta * 4),
    );
    zoom += (1 - closeness * 0.24 - zoom) * (1 - Math.exp(-delta * 2));
    const far = Math.max(15.6, 26 / Math.max(cam.aspect, 0.6)) * zoom;
    cam.position.set(
      focus.x + shake * (Math.random() - 0.5),
      far * 0.76,
      focus.z + far * 0.65,
    );
    cam.lookAt(focus);
    shake *= 0.79;
    cam.updateMatrixWorld();
    const uv = new T.Vector3(me.x, me.at.y + 1.65, me.z).project(cam);
    pointer.style.left = (uv.x + 1) * 50 + "%";
    pointer.style.top = (1 - uv.y) * 50 + "%";
  }
  renderer.render(scene, cam);
}
export const info = renderer.info;

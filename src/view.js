import { shrinkStart } from "./sim.js";
import { marquee } from "./marquee.js";
import * as T from "three";
import { fighter, pose } from "./animals.js";
import { boot, glove, prop, desk, cuttingMat, group } from "./art.js";
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(37, 2, 0.08, 65);
const sky = new T.TextureLoader().load("media/sky.webp");
sky.colorSpace = T.SRGBColorSpace;
scene.background = sky;
scene.fog = new T.FogExp2("#18263a", 0.012);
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
const platform = group(scene),
  surface = group(platform);
desk(surface);
const mat = cuttingMat(surface);
export function lighting(night) {
  mat.visible = night;
  rim.color.set(night ? "#6cdfff" : "#a4ddff");
  sun.color.set(night ? "#ffc3ba" : "#fff0d9");
}
const stage = group(platform);
function discard(root) {
  root.removeFromParent();
  root.traverse((o) => {
    if (o.geometry?.userData.owned) o.geometry.dispose();
    if (o.material?.userData.owned) o.material.dispose();
  });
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
// Measure the actual control gap once per layout, after the HUD is shown.
// A half desk spans about 0.75 viewport heights in the near-corner view.
// Keep another 0.18 for wings, camera lag and swings.
let cornerFollow;
function measureCornerFollow() {
  const center = innerWidth / 2;
  const rect = (id) => document.getElementById(id).getBoundingClientRect();
  const gap = Math.min(
    center - rect("stick").right,
    rect("hit").left - center,
    rect("jump").left - center,
  );
  return T.MathUtils.clamp(1 - (gap / innerHeight - 0.18) / 0.75, 0, 0.9);
}
export function resize(q = quality) {
  cornerFollow = undefined;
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
const aim = new T.Mesh(new T.CircleGeometry(0.15, 3), ring.material);
aim.rotation.order = "YXZ";
aim.rotation.x = -Math.PI / 2;
stage.add(aim);
const border = new T.LineLoop(
  new T.BufferGeometry().setFromPoints(
    [
      [-7, -4.25],
      [7, -4.25],
      [7, 4.25],
      [-7, 4.25],
    ].map(([x, z]) => new T.Vector3(x, 0.035, z)),
  ),
  new T.LineBasicMaterial({ color: 0xff4919 }),
);
surface.add(border);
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
function copyPart(part) {
  const instance = part.clone();
  stage.add(instance);
  return instance;
}
const gloveModel = glove(stage),
  bootModel = boot(stage);
const fists = arcs.map((_, i) => (i ? copyPart(gloveModel) : gloveModel));
const boots = arcs.map((_, i) => (i ? copyPart(bootModel) : bootModel));
const sleeve = new T.BoxGeometry(0.13, 0.13, 1);
const rubber = new T.MeshStandardMaterial({ color: 0x212234 });
const arms = fists.map(() =>
  [-1, 1].map(() => {
    const arm = new T.Mesh(sleeve, rubber),
      hand = copyPart(gloveModel);
    stage.add(arm);
    hand.scale.setScalar(0.66);
    return { arm, hand };
  }),
);
const starShape = new T.OctahedronGeometry(0.115);
const yellow = new T.MeshBasicMaterial({ color: 0xffe22a });
const sparks = fists.map(() =>
  [0, 1, 2].map(() => {
    const spark = new T.Mesh(starShape, yellow);
    stage.add(spark);
    return spark;
  }),
);
let accent = 0;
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
  if (p.dazed && (!p.id || p.lastHit?.by.id === 0)) accent = 1;
  shake = Math.max(shake, accent ? 0.21 : p.id === 0 ? 0.12 : 0.044);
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
  cornerFollow = undefined;
  focus.set(0, 0, 0);
  zoom = 1;
  accent = 0;
  shake = 0;
}
const pointer = document.querySelector("#you");
export function draw(m, skin, time, delta) {
  if (!m) {
    if (!renderer.info.render.frame) renderer.render(scene, cam);
    return;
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
      const kick = p.move === "kick";
      const fist = kick ? boots[p.id] : fists[p.id];
      boots[p.id].visible = fists[p.id].visible = false;
      arms[p.id].forEach(({ arm, hand }, i) => {
        arm.visible = hand.visible = !!p.hands;
        if (!p.hands) return;
        const joint = p.hands[i];
        hand.position.copy(joint.bodyB.pointToWorldFrame(joint.pivotB));
        const side = joint.pivotB.x;
        arm.position.set(p.x + side * p.dz, p.at.y + 0.38, p.z - side * p.dx);
        const delta = hand.position.clone().sub(arm.position);
        arm.scale.z = delta.length();
        arm.position.addScaledVector(delta, 0.5);
        arm.quaternion.setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          delta.normalize(),
        );
      });
      sparks[p.id].forEach((star, i) => {
        star.visible = !!p.dazed && p.stun > 0 && !p.dead && !p.owner;
        if (!star.visible) return;
        const a = time * 6 + i * 2.094;
        star.position.set(
          p.x + Math.sin(a) * 0.46,
          p.at.y + 1.18,
          p.z + Math.cos(a) * 0.38,
        );
        star.rotation.z = a;
      });
      fist.visible =
        p.swing > 0 && !p.dead && !p.owner && !p.hold && p.stun <= 0;
      if (fist.visible) {
        const l =
          0.61 +
          (kick ? 0.98 : p.move === "rush" ? 0.84 : 0.58) *
            Math.sin((Math.PI * p.swing) / 0.24);
        fist.position.set(
          p.x + l * p.dx,
          p.at.y + (kick ? -0.17 : 0.54),
          p.z + l * p.dz,
        );
        fist.rotation.y = Math.atan2(p.dx, p.dz);
      }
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
        (p.hold ? 1.9 : kick ? 1.68 : p.move === "rush" ? 1.5 : 1.18) *
          (0.77 + 0.25 * Math.sin(p.swing * 13)),
      );
    }
    for (let i = 0; i < shadows.length; i++) {
      let p = m.all[i],
        o = shadows[i];
      o.visible =
        !!p &&
        !p.dead &&
        !p.owner &&
        Math.abs(p.x) < 7 * m.scale &&
        Math.abs(p.z) < 4.25 * m.scale &&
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
          ? fighter(stage, (p.id + skin) % 6)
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
      pose(a, p, time, delta);
    }
    aim.visible = !me.dead && !me.owner && me.stun <= 0;
    aim.position.set(me.x + me.dx * 0.82, 0.035, me.z + me.dz * 0.82);
    aim.rotation.y = Math.atan2(me.dx, me.dz) + Math.PI / 6;
    ring.visible = !me.dead;
    ring.position.set(me.x, 0.024, me.z);
    surface.visible = m.scale > 0;
    surface.scale.set(m.scale, 1, m.scale);
    border.visible = m.time >= shrinkStart;
    platform.rotation.z = m.tilt;
    const rotation = platform.quaternion;
    accent *= Math.exp(-delta * 6);
    for (let o of dust)
      if (o.visible) {
        o.position.addScaledVector(o.vel, delta);
        o.vel.y -= delta * 24;
        o.rotation.x += delta * 12;
        if (o.position.y < 0) o.visible = false;
      }
    const target = me.link || me;
    const span = Math.max(
      0,
      ...live.map((q) => Math.hypot(q.x - target.x, q.z - target.z)),
    );
    const closeness = Math.min(1, Math.max(0, 1 - span / 11));
    const rescue = me.ledge || me.climb;
    // Only pull toward the player near the two lower control clusters.
    if (!rescue && !me.dead) cornerFollow ??= measureCornerFollow();
    const corner =
      cam.aspect >= 1 && !rescue && cornerFollow
        ? T.MathUtils.smoothstep(target.z, -1.5, 2.4) *
          T.MathUtils.smoothstep(Math.abs(target.x), 1, 5)
        : 0;
    focus.lerp(
      new T.Vector3(
        target.x *
          (rescue
            ? 0.72
            : Math.max(0.13 + closeness * 0.45, corner * (cornerFollow ?? 0))),
        0.21,
        target.z *
          (rescue ? 0.72 : Math.max(0.14 + closeness * 0.36, corner * 0.4)),
      ).applyQuaternion(rotation),
      1 - Math.exp(-delta * (4 + 3 * corner)),
    );
    zoom +=
      (1 + corner * 0.12 - closeness * 0.24 - (rescue ? 0.1 : 0) - zoom) *
      (1 - Math.exp(-delta * 2));
    const far =
      Math.max(15.6, 26 / Math.max(cam.aspect, 0.6)) *
      zoom *
      (1 - accent * 0.042 + Math.abs(m.tilt) * 0.46);
    cam.position.set(
      focus.x + shake * (Math.random() - 0.5),
      far * 0.76,
      focus.z + far * 0.65,
    );
    cam.lookAt(focus);
    shake *= 0.79;
    cam.updateMatrixWorld();
    marquee(m, skin, ({ x, y, z }) => {
      const v = new T.Vector3(x, y, z).applyQuaternion(rotation).project(cam);
      return {
        x: ((v.x + 1) * innerWidth) / 2,
        y: ((1 - v.y) * innerHeight) / 2,
      };
    });
    pointer.hidden = me.hold?.kind === "lucky" || !!me.link;
    const uv = new T.Vector3(
      me.x,
      Math.max(me.at.y, me.hold?.at.y ?? me.at.y) + 1.65,
      me.z,
    )
      .applyQuaternion(rotation)
      .project(cam);
    pointer.style.left = (uv.x + 1) * 50 + "%";
    pointer.style.top = (1 - uv.y) * 50 + "%";
  }
  renderer.render(scene, cam);
}
export const info = renderer.info;

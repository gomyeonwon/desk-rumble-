import { segments } from "./limbs.js";
import { modes } from "../v3/terrain.js";
import * as T from "three";
import { desk, prop, group } from "../../src/art.js";
import { Lab, step } from "./world.js";
const $ = (id) => document.getElementById(id);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(38, 1, 0.08, 70);
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector("canvas"),
  alpha: true,
  antialias: true,
});
const sun = new T.DirectionalLight(0xffe6ba, 2.8);
sun.position.set(-4, 9, 3);
scene.add(sun, new T.HemisphereLight(0xeaf5ff, 0xe6b396, 1.75));
const rim = new T.DirectionalLight(0xc0ebff, 2.3);
rim.position.set(3, 3, -5);
scene.add(rim);
const table = group(scene);
desk(table);
const stages = new Map();
function showTerrain(map) {
  table.visible = mug.visible = !sim.trial;
  for (const o of stages.values()) o.visible = false;
  if (!sim.trial) return;
  if (!stages.has(map.id)) {
    const stage = group(scene);
    stages.set(map.id, stage);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        map.vertices.flatMap((v) => v.toArray()),
        3,
      ),
    );
    geometry.setIndex(
      map.faces.flatMap((f) =>
        f.slice(2).flatMap((k, i) => [f[0], f[i + 1], k]),
      ),
    );
    geometry.computeVertexNormals();
    mesh(stage, geometry, 0x468584).material.flatShading = true;
    const edge = new T.LineLoop(
      new T.BufferGeometry().setFromPoints(
        map.vertices.slice(0, map.rim.length),
      ),
      new T.LineBasicMaterial({ color: 0xffdb8a }),
    );
    edge.position.y = 0.01;
    stage.add(edge);
    for (const [x, z, w, d, h] of map.blocks)
      mesh(stage, new T.BoxGeometry(w * 2, h, d * 2), 0xd78c54).position.set(
        x,
        h / 2,
        z,
      );
  }
  stages.get(map.id).visible = true;
}
const mug = prop(scene, "mug");
const ink = 0x222d3b;
function mesh(parent, geo, color, y = 0, z = 0) {
  const part = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color, roughness: 0.4 }),
  );
  parent.add(part);
  part.position.set(0, y, z);
  return part;
}
function shadow(size) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"),
    rad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rad.addColorStop(0, "#000b");
  rad.addColorStop(1, "#0000");
  g.fillStyle = rad;
  g.fillRect(0, 0, 64, 64);
  const o = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  );
  o.rotation.x = -Math.PI / 2;
  scene.add(o);
  return o;
}
function shade(o, b) {
  const { x, y, z } = b.position;
  o.visible = sim.map.boundary(b.position).inside && y > 0;
  o.position.set(x, sim.map.height(x, z) + 0.012, z);
  o.rotation.y = Math.atan(sim.map.slope(x));
  o.material.opacity = Math.min(0.86, 0.48 / Math.max(0.1, y));
}
const mugShadow = shadow(1.75);
const visuals = [];
// One draw per segment length. Compact surviving fighters into the same buffers.
const batches = [segments[0], segments[2]].map(({ half, radius }) => {
  const geometry = new T.CapsuleGeometry(radius, 2 * half, 3, 8);
  const positions = geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < positions.count; i++) {
    const end = Math.abs(positions.getY(i)) >= half - 0.01;
    colors.push(...new T.Color(end ? 0x393939 : 0xffffff).toArray());
  }
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const batch = new T.InstancedMesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true }),
    12,
  );
  batch.frustumCulled = false;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(batch);
  return batch;
});
const pose = new T.Object3D();
function makeRig(color) {
  // Test shells follow the body frames, including all three rotation axes.
  const base = group(scene),
    chest = group(scene);
  mesh(base, new T.SphereGeometry(0.27, 20, 14), ink, 0.06);
  mesh(base, new T.CylinderGeometry(0.285, 0.285, 0.07, 20), color, 0.08);
  for (const y of [-0.145, 0.145])
    mesh(chest, new T.SphereGeometry(0.315, 20, 14), color, y);
  mesh(chest, new T.CylinderGeometry(0.32, 0.32, 0.14, 20), ink, 0.04);
  mesh(chest, new T.BoxGeometry(0.18, 0.067, 0.04), 0xfffbe1, 0.04, 0.31);
  const handle = mesh(scene, new T.CylinderGeometry(0.048, 0.048, 1, 8), ink);
  const ring = new T.Mesh(
    new T.RingGeometry(0.51, 0.56, 36),
    new T.MeshBasicMaterial({ color }),
  );
  scene.add(ring);
  ring.rotation.x = -Math.PI / 2;
  return { base, chest, ring, handle, shade: shadow(1.48) };
}
function sync(obj, body) {
  obj.position.copy(body.position);
  obj.quaternion.copy(body.quaternion);
}
const axis = new T.Vector3(0, 1, 0);
const focus = new T.Vector3();
let sim,
  me,
  elapsed = 0,
  previous = 0,
  stick = null,
  hold = null,
  joy = { x: 0, z: 0 };
const keys = new Set();
function releaseStick() {
  stick = null;
  joy = { x: 0, z: 0 };
  $("joy").firstElementChild.style.transform = "";
}
function clearInput() {
  keys.clear();
  releaseStick();
  hold = null;
  me?.drop(false, false, "cancel");
  if (me) me.jumpBuffer = 0;
}
let count = 1,
  distance = 0,
  pressedAt,
  acquired = null,
  regripped = false;
for (const [id, label] of Object.entries(modes))
  $("terrain").add(new Option(label, id));
$("terrain").onchange = () => {
  if ($("terrain").value === "bridge") count = 2;
  start();
};
// A slip can reconnect only to this press's original fighter.
// A new press is required to throw after any automatic reconnect.
function seek() {
  if (
    hold === null ||
    me.load ||
    !me.active ||
    sim.result ||
    (acquired && !acquired.rig)
  )
    return;
  me.grab(false, acquired);
  if (me.load) {
    regripped = !!acquired;
    acquired = me.load;
  }
}
function press(id) {
  hold = id;
  pressedAt = sim.time;
  acquired = null;
  regripped = false;
  seek();
}
const colors = [0xffbe16, 0x38b7ff, 0xf5664d, 0xa88cff, 0x76db7e, 0xf3eee8];
for (const n of [1, 2, 6]) {
  const button = document.createElement("button");
  button.textContent = n + "인";
  button.dataset.count = n;
  button.onclick = () => {
    count = n;
    start();
  };
  $("modes").append(button);
}
function start() {
  clearInput();
  sim?.rigs.forEach((r) => r.releaseAll("reset"));
  sim = new Lab(count, $("terrain").value);
  showTerrain(sim.map);
  $("bump").hidden = sim.trial;
  distance = 0;
  document.querySelector("footer").textContent = sim.trial
    ? "WASD 이동　 SPACE 짧게 밀기 · 길게 잡고 떼면 던지기　 J 점프 / 복귀"
    : "WASD 이동　 SPACE 잡기 · 떼면 던지기　 J 점프　 R 초기화";
  me = sim.rigs[0];
  elapsed = 0;
  while (visuals.length < count) visuals.push(makeRig(colors[visuals.length]));
  visuals.forEach((v, i) =>
    Object.values(v).forEach((o) => (o.visible = i < count)),
  );
  for (const button of $("modes").children) {
    const on = Number(button.dataset.count) === count;
    button.classList.toggle("selected", on);
    button.setAttribute("aria-pressed", on);
  }
  focus.set(0, 0.4 + sim.map.height(0, 0), 0);
}
function resize() {
  renderer.setPixelRatio(
    Math.min(
      1.6,
      devicePixelRatio,
      Math.sqrt(1600000 / (innerWidth * innerHeight)),
    ),
  );
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
function move(e) {
  if (e.pointerId !== stick) return;
  const b = $("joy").getBoundingClientRect(),
    x = e.clientX - b.left - b.width / 2,
    z = e.clientY - b.top - b.height / 2;
  const radius = b.width * 0.31,
    len = Math.max(radius, Math.hypot(x, z));
  joy = { x: x / len, z: z / len };
  $("joy").firstElementChild.style.transform =
    "translate(" + joy.x * radius + "px," + joy.z * radius + "px)";
}
$("joy").onpointerdown = (e) => {
  if (stick !== null) return;
  stick = e.pointerId;
  e.currentTarget.setPointerCapture(stick);
  move(e);
};
$("joy").onpointermove = move;
$("joy").onpointercancel =
  $("joy").onlostpointercapture =
  $("joy").onpointerup =
    (e) => {
      if (e.pointerId === stick) releaseStick();
    };
$("hold").onpointerdown = (e) => {
  if (hold !== null) return;
  press(e.pointerId);
  e.currentTarget.setPointerCapture(hold);
};
function letGo(id, throwing) {
  if (id !== hold) return;
  hold = null;
  me.drop(
    throwing && !regripped,
    sim.trial && sim.time - pressedAt < 0.32,
    throwing ? "release" : "cancel",
  );
}
$("hold").onpointerup = (e) => letGo(e.pointerId, true);
$("hold").onlostpointercapture = $("hold").onpointercancel = (e) =>
  letGo(e.pointerId, false);
$("jump").onpointerdown = () => me.jump();
$("reset").onclick = start;
$("bump").onclick = () => {
  start();
  // Let shoulders settle into the starting heading before the test impact.
  for (let i = 0; i < 25; i++) sim.tick();
  sim.mug.position.set(me.base.position.x + 1.15, 1.26, me.base.position.z);
  sim.mug.velocity.set(-5.5, 0, 0);
};
addEventListener("keydown", (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "KeyR") start();
  if (e.code === "KeyJ") me.jump();
  if (e.code === "Space") {
    e.preventDefault();
    if (hold === null) {
      press("Space");
    }
  }
});
addEventListener("keyup", (e) => {
  keys.delete(e.code);
  letGo(e.code, true);
});
addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", () => {
  clearInput();
  previous = 0;
  elapsed = 0;
});
function draw(delta) {
  sync(mug, sim.mug);
  shade(mugShadow, sim.mug);
  for (const batch of batches) batch.count = 0;
  sim.rigs.forEach((r, i) => {
    const v = visuals[i];
    if (r.out) {
      for (const o of Object.values(v)) o.visible = false;
      return;
    }
    sync(v.base, r.base);
    sync(v.chest, r.chest);
    for (const { body, arm } of r.limbs) {
      const batch = batches[arm ? 0 : 1];
      sync(pose, body);
      pose.updateMatrix();
      batch.setMatrixAt(batch.count, pose.matrix);
      batch.setColorAt(batch.count++, v.ring.material.color);
    }
    shade(v.shade, r.base);
    v.ring.visible = v.shade.visible && i === 0;
    v.ring.position.copy(v.shade.position);
    v.ring.position.y += 0.01;
    v.ring.rotation.copy(v.shade.rotation);
    v.handle.visible = !!r.load;
    if (r.load) {
      const j = r.grip;
      const a = new T.Vector3().copy(
          j ? j.bodyA.pointToWorldFrame(j.pivotA) : r.hand.tip(),
        ),
        b = new T.Vector3().copy(
          j ? j.bodyB.pointToWorldFrame(j.pivotB) : r.load.position,
        );
      v.handle.position.lerpVectors(a, b, 0.5);
      v.handle.scale.y = a.distanceTo(b);
      v.handle.quaternion.setFromUnitVectors(axis, b.sub(a).normalize());
    }
  });
  for (const batch of batches) {
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
  }
  const b = me.base;
  // Fixed pitch and center. Fit the near corners even on a narrow viewport.
  function fit(x, y, z) {
    const depth = 0.65 * (y - focus.y) + 0.76 * z;
    const vertical = 0.76 * (y - focus.y) - 0.65 * z;
    return (
      depth + Math.max(Math.abs(x) / camera.aspect, Math.abs(vertical)) / 0.3
    );
  }
  const map = sim.map;
  const minimum = Math.max(
    ...map.rim.map(([x, z]) => fit(x, map.height(x, z), z)),
  );
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity,
    required = minimum;
  for (const r of sim.rigs) {
    if (
      !r.active ||
      (!r.anchor &&
        !map.boundary(r.base.position).inside &&
        r.base.velocity.y < 0)
    )
      continue;
    for (const part of r.parts) {
      const { x, y, z } = part.position;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      required = Math.max(
        required,
        fit(Math.abs(x) + 0.45, y + 0.5, z),
        fit(x, y - 0.4, z),
      );
    }
  }
  const spread = Math.max(0, maxX - minX, maxZ - minZ) * 0.5;
  const target = Math.max(
    required,
    minimum * (1 + Math.min(0.22, spread * 0.05)),
  );
  distance = distance
    ? T.MathUtils.lerp(distance, target, 1 - Math.exp(-delta * 4))
    : target;
  distance = Math.max(distance, required * 0.91);
  camera.position.set(0, focus.y + distance * 0.65, distance * 0.76);
  camera.lookAt(focus);
  renderer.render(scene, camera);
  $("state").textContent = me.anchor
    ? "매달림"
    : !me.active
      ? "낙하"
      : me.state === "down"
        ? "넘어짐"
        : me.state === "rising"
          ? "기상 중"
          : !me.grounded
            ? "공중"
            : me.load
              ? me.pair?.other(me).hand
                ? "맞잡기"
                : "잡는 중"
              : me.pair
                ? "잡힘"
                : "균형";
  $("speed").textContent = Math.hypot(b.velocity.x, b.velocity.z).toFixed(1);
  $("tilt").textContent = Math.round((me.tilt * 180) / Math.PI) + "°";
  $("hold").textContent =
    hold !== null && acquired && !me.load
      ? acquired.rig
        ? "다시 잡기"
        : "놓침"
      : regripped && me.load
        ? "놓기"
        : me.pair &&
            (me.pair.other(me).hand || me.state !== "upright") &&
            me.load
          ? "놓기"
          : me.load
            ? sim.trial && sim.time - pressedAt < 0.32
              ? "밀기"
              : "던지기"
            : sim.trial
              ? "밀기/잡기"
              : "잡기";
  $("hold").classList.toggle("loaded", !!me.load);
  $("jump").textContent = me.anchor ? "복귀" : "점프";
  $("notice").hidden =
    !sim.result && me.active && (sim.trial || sim.mug.position.y > -5);
  $("notice").textContent = (sim.result ?? "낙하") + " · ↻ 다시 시작";
}
function frame(now) {
  const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
  previous = now;
  if (!document.hidden && !window.lab?.manual) {
    const key = (a, b) => Number(keys.has(a) || keys.has(b));
    const input = {
      x: joy.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
      z: joy.z + key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
    };
    elapsed += delta;
    while (elapsed >= step) {
      seek();
      sim.tick(input);
      if ((sim.result || !me.active) && hold !== null) clearInput();
      elapsed -= step;
    }
    draw(delta);
  }
  requestAnimationFrame(frame);
}
resize();
start();
if (location.search === "?qa")
  window.lab = {
    get sim() {
      return sim;
    },
    get inputs() {
      return { moving: !!joy.x || !!joy.z, held: hold !== null };
    },
    draw,
    camera,
    visuals,
    batches,
    renderer,
  };
requestAnimationFrame(frame);

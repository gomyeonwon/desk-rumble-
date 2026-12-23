import * as T from "three";
import { desk, prop, group } from "../src/art.js";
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
desk(scene);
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
  o.visible = Math.abs(x) < 7 && Math.abs(z) < 4.25 && y > 0;
  o.position.set(x, 0.012, z);
  o.material.opacity = Math.min(0.86, 0.48 / Math.max(0.1, y));
}
const mugShadow = shadow(1.75);
const visuals = [];
function makeRig(color) {
  // Test shells follow the body frames, including all three rotation axes.
  const base = group(scene),
    chest = group(scene);
  mesh(base, new T.SphereGeometry(0.34, 20, 14), ink);
  mesh(base, new T.CylinderGeometry(0.345, 0.345, 0.07, 20), color);
  mesh(chest, new T.CapsuleGeometry(0.315, 0.29, 6, 20), color);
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
  me?.drop();
}
let count = 1;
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
  sim = new Lab(count);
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
  focus.set(-0.5, 0.34, 0);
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
  hold = e.pointerId;
  e.currentTarget.setPointerCapture(hold);
  me.grab();
};
function letGo(id, throwing) {
  if (id !== hold) return;
  hold = null;
  me.drop(throwing);
}
$("hold").onpointerup = (e) => letGo(e.pointerId, true);
$("hold").onlostpointercapture = $("hold").onpointercancel = (e) =>
  letGo(e.pointerId, false);
$("jump").onpointerdown = () => me.jump();
$("reset").onclick = start;
$("bump").onclick = () => {
  start();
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
      hold = "Space";
      me.grab();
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
  sim.rigs.forEach((r, i) => {
    const v = visuals[i];
    sync(v.base, r.base);
    sync(v.chest, r.chest);
    shade(v.shade, r.base);
    v.ring.visible = v.shade.visible && i === 0;
    v.ring.position.set(r.base.position.x, 0.02, r.base.position.z);
    v.handle.visible = !!r.load;
    if (r.load) {
      const a = v.chest.position,
        b = new T.Vector3().copy(r.load.position);
      v.handle.position.lerpVectors(a, b, 0.5);
      v.handle.scale.y = a.distanceTo(b);
      v.handle.quaternion.setFromUnitVectors(axis, b.sub(a).normalize());
    }
  });
  const b = me.base;
  const track = count === 6 ? 0.48 : 0.8;
  if (me.active)
    focus.lerp(
      new T.Vector3(b.position.x * track + 0.38, 0.32, b.position.z * track),
      1 - Math.exp(-delta * 6),
    );
  const far = Math.max(
    count === 6 ? 11.2 : count === 2 ? 9.3 : 7.9,
    (count === 6 ? 14 : 9) / camera.aspect,
  );
  camera.position.set(focus.x, far * 0.65, focus.z + far * 0.76);
  camera.lookAt(focus);
  renderer.render(scene, camera);
  $("state").textContent = !me.active
    ? "낙하"
    : me.state === "down"
      ? "넘어짐"
      : me.state === "rising"
        ? "기상 중"
        : !me.grounded
          ? "공중"
          : me.load
            ? "잡는 중"
            : "균형";
  $("speed").textContent = Math.hypot(b.velocity.x, b.velocity.z).toFixed(1);
  $("tilt").textContent = Math.round((me.tilt * 180) / Math.PI) + "°";
  $("hold").textContent = me.load ? "던지기" : "잡기";
  $("hold").classList.toggle("loaded", !!me.load);
  $("notice").hidden = me.active && sim.mug.position.y > -5;
  $("notice").textContent = "↻ 를 눌러 다시 시작";
}
function frame(now) {
  const delta = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
  previous = now;
  if (!document.hidden) {
    const key = (a, b) => Number(keys.has(a) || keys.has(b));
    const input = {
      x: joy.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
      z: joy.z + key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp"),
    };
    elapsed += delta;
    while (elapsed >= step) {
      if (hold !== null && !me.load) me.grab();
      sim.tick(input);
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
    visuals,
    renderer,
  };
requestAnimationFrame(frame);

import { Lab, step } from "./world.js";
import assert from "node:assert/strict";
import { Match } from "../src/sim.js";
const go = { x: 1, z: 0 },
  back = { x: -1, z: 0 };
function rig() {
  const m = new Lab(),
    r = m.rigs[0];
  const run = (n, input) => {
    for (let i = 0; i < n; i++) m.tick(input);
  };
  run(25);
  return { m, r, run };
}
function measure(current) {
  const m = current ? new Lab() : new Match();
  const p = current ? m.rigs[0] : m.players[0];
  const b = current ? p.base : p.body;
  if (!current) {
    // Preserve the original movement, contact solver and attack code.
    for (const q of m.all.slice(2)) m.world.removeBody(q.body);
    m.players = m.all = m.players.slice(0, 2);
    m.players[1].at.set(-5, 0.37, -3);
    m.players[1].think = 100;
    p.at.set(-1.8, 0.37, 0);
  } else m.mug.position.z = 3;
  const advance = (input) => (current ? m.tick(input) : m.step(input));
  const run = (n, input) => {
    for (let i = 0; i < n; i++) advance(input);
  };
  run(25);
  const x = b.position.x;
  let start,
    reverse,
    stop,
    lean = 0;
  for (let i = 1; i <= 60; i++) {
    advance(go);
    if (b.velocity.x >= 1.8) start ??= i;
    const tilt = current
      ? p.tilt
      : Math.acos(
          Math.min(1, 1 - 2 * (b.quaternion.x ** 2 + b.quaternion.z ** 2)),
        );
    lean = Math.max(lean, tilt);
  }
  const distance = b.position.x - x;
  for (let i = 1; i <= 38; i++) {
    advance(back);
    if (b.velocity.x < 0) reverse ??= i;
  }
  const turn = b.position.x;
  for (let i = 1; i <= 60; i++) {
    advance();
    if (Math.abs(b.velocity.x) < 0.2) stop ??= i;
  }
  const slide = turn - b.position.x;
  const ground = b.position.y;
  if (current) p.jump();
  else m.jump();
  let height = 0;
  for (let i = 1; i <= 70; i++) {
    advance();
    height = Math.max(height, b.position.y - ground);
  }
  const ms = (t) => Math.round(t * step * 1000);
  return {
    distance: +distance.toFixed(3),
    to1_8ms: ms(start),
    reverseMs: ms(reverse),
    stopMs: ms(stop),
    slide: +slide.toFixed(3),
    jump: +height.toFixed(3),
    lean: Math.round((lean * 180) / Math.PI),
  };
}
const old = measure(false),
  now = measure(true);
console.table({ old, now });
assert(now.distance > 1.9 && now.distance < 2.5 && now.to1_8ms <= 120);
assert(now.reverseMs <= 105 && now.slide > old.slide && now.slide < 0.45);
assert(now.jump > 0.85 && now.jump < 1.15 && now.lean > 3);
{
  const { m, r, run } = rig();
  run(250);
  assert.equal(m.world.bodies.length, 4);
  assert.equal(m.world.constraints.length, 1);
  assert(r.tilt < 0.02 && Math.abs(r.base.position.x + 1.8) < 0.02);
  for (let i = 0; i < 360; i++) {
    if (i % 64 === 0) r.jump();
    m.tick({ x: 0, z: Math.sign(Math.sin(i * 0.13)) });
    assert(r.active && r.parts.every((b) => !b.fixedRotation));
  }
  console.log("reversal falls", r.falls);
  assert(!r.falls);
}
const bumps = [];
for (const y of [0.56, 1.26])
  for (const speed of [4, 5.5, 9]) {
    const { m, r } = rig();
    m.mug.position.set(-0.65, y, 0);
    m.mug.velocity.set(-speed, 0, 0);
    let peak = 0,
      back = 0;
    for (let i = 1; i <= 180; i++) {
      m.tick();
      peak = Math.max(peak, r.tilt);
      if (r.falls && !back && r.state === "upright") back = i;
    }
    bumps.push({
      y,
      speed,
      peak: Math.round((peak * 180) / Math.PI),
      falls: r.falls,
      upMs: Math.round(back * 1000 * step),
    });
    assert(r.state === "upright" && r.tilt < 0.12 && r.active);
  }
console.table(bumps);
assert(bumps[1].falls === 0 && bumps[4].falls === 1 && bumps[2].falls === 1);
{
  const { m, r, run } = rig();
  m.mug.position.x = -0.7;
  r.grab();
  run(66);
  assert(r.load && !r.falls && m.mug.position.y > 0.85);
  const momentum = () =>
    r.parts.concat(m.mug).reduce((s, b) => s + b.mass * b.velocity.x, 0);
  const before = momentum();
  r.drop(true);
  assert(
    Math.abs(before - momentum()) < 1e-6 &&
      r.base.velocity.x < 0 &&
      m.mug.velocity.x > 0,
  );
  run(90);
  assert(!r.load && r.active);
}

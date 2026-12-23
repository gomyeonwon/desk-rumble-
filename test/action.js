import assert from "node:assert/strict";
import { Match } from "../src/sim.js";

const right = { x: 1, z: 0 },
  left = { x: -1, z: 0 };
function arena() {
  const m = new Match();
  for (const u of m.all.slice(3)) m.world.removeBody(u.body);
  m.players = m.players.slice(0, 3);
  m.all = m.players.slice();
  const [p, q, r] = m.players;
  p.at.set(0, 0.37, 0);
  q.at.set(4, 0.37, 0);
  r.at.set(-4, 0.37, 0);
  q.think = r.think = 100;
  m.next = m.lucky.next = 80;
  m.face(p, 1, 0);
  const run = (n, input) => {
    for (let i = 0; i < n; i++) m.step(input);
  };
  return { m, p, q, r, run };
}
{
  const { m, p, q, run } = arena();
  q.at.x = 1;
  m.pressAction();
  assert(p.swing > 0 && q.stun > 0 && !p.hold);
  run(10);
  m.endAction();
  run(15);
  assert(!p.hold && !m.action && p.hits === 1);
}
for (const clock of [0, 22, 40]) {
  const { m, p, q, run } = arena();
  m.time = m.lastAction = clock;
  q.at.x = 1.5;
  m.pressAction();
  run(14);
  assert(p.hold === q && q.owner === p && p.hands.length === 2);
  run(100);
  assert(p.hold === q && p.hands.length === 2);
  m.endAction(left);
  assert(q.v.x < -3 && !q.owner && !p.hands && q.body.collisionResponse);
  m.endAction();
  assert.equal(m.events.filter(([k]) => k === "throw").length, 1);
}
{
  const { m, p, q, r, run } = arena();
  q.at.x = 1.35;
  r.at.x = -0.85;
  m.pressAction(right);
  assert(q.stun > 0 && !r.stun, "Direct punch toward the stick, not behind");
  run(18, right);
  assert(p.hold === q);
  m.endAction(right);
}
{
  const { m, p, q, run } = arena();
  m.pressAction(right);
  run(20, right);
  assert(!p.hold);
  q.at.x = p.x + 1.2;
  run(1, right);
  assert(p.hold === q, "keep reaching as a target arrives");
  m.hit(p, 1, 0, 5, 17, undefined, q);
  m.endAction();
  assert(
    !q.owner && !p.hold && !m.action && !m.events.some(([k]) => k === "throw"),
  );
}
{
  const { m, p, q, run } = arena();
  const prop = m.add("eraser", 1, 0.25, 0);
  m.pressAction();
  m.endAction();
  assert(prop.v.x > 6 && !p.hold);
  run(60);
  m.pressAction();
  run(18);
  assert(!p.hold);
  m.endAction();
  m.grab(q, p);
  assert(!p.owner); // too far
}
for (const kind of ["toy", "eraser", "pencil", "mug"]) {
  const { m, p, q, r, run } = arena();
  const load = kind === "toy" ? q : m.add(kind, 1, 0.38, 0);
  load.at.x = 1;
  r.at.set(0, 0.37, 1.8);
  const ball = m.add("ball", -1.6, 0.36, 0.45);
  const far = m.add("eraser", 3, 0.18, -2);
  m.pressAction();
  run(21);
  assert(p.hold === load && r.stun <= 0 && !ball.launch);
  for (let i = 1; i <= 42; i++)
    m.step({ x: Math.cos(i * 0.12), z: Math.sin(i * 0.12) });
  assert(
    p.hold === load &&
      r.lastHit?.by === p &&
      ball.launch?.by === p &&
      !far.launch,
    kind + " swept path",
  );
  m.endAction(undefined, true);
  assert(!p.hold && !load.owner && !load.launch && !m.action);
}
{
  const { m, p, q, r, run } = arena();
  const item = m.add("ball", 1, 0.34, 0);
  m.pressAction();
  run(18);
  assert(p.hold === item);
  q.at.set(2, 0.37, -1.6);
  r.at.set(3.4, 0.37, 0.3);
  m.endAction(right);
  assert(
    item.v.z > 0 && item.v.z < item.v.x * 0.37,
    "ignore closer off-axis target",
  );
}
{
  const { m, p, q, run } = arena();
  q.at.x = 1;
  m.grab(q, p);
  m.pressAction();
  assert(p.owner === q && !p.struggle);
  assert(m.jump() && p.owner === q && p.struggle === 1);
  run(1);
  assert(m.jump() && !p.owner && !q.hold && !q.hands);
}
{
  const { m, p, q, run } = arena();
  run(32, right);
  q.at.x = p.x + 1.4;
  m.pressAction(right);
  assert(p.move === "rush" && q.stun > 0);
}
{
  const { m, p, q, run } = arena();
  run(8);
  assert(m.jump());
  run(9);
  q.at.x = 1.4;
  m.pressAction(right);
  assert(p.move === "kick" && q.dazed);
}
{
  const { m, p, run } = arena();
  const orb = (m.lucky.orb = m.add("lucky", 1, 0.42, 0));
  m.pressAction();
  run(150);
  assert(p.hold === orb && !m.lucky.spin);
  run(12);
  assert(m.lucky.spin && !m.action && !p.hold);
  m.endAction();
  assert(!m.events.some(([k]) => k === "throw"));
}
console.log(
  "continuous press, drag, turn, assisted release, jump and interruptions passed",
);

import assert from "node:assert/strict";
import { Lab } from "./world.js";
import { modes } from "./terrain.js";
const fixtures = Object.keys(modes).filter((id) => id !== "desk");
const run = (l, n, x = 0, other = 0) => {
  for (let i = 0; i < n; i++) l.tick({ x }, [{ x: other }]);
};
for (const id of fixtures) {
  for (const climb of [false, true]) {
    const l = new Lab(1, id),
      r = l.rigs[0];
    run(l, 30);
    if (id === "hill") assert(Math.abs(r.base.position.x + 1.8) < 0.04);
    r.jump();
    run(l, 10);
    assert(!r.grounded && r.base.velocity.y > 0);
    run(l, 55);
    assert(r.grounded);
    for (let i = 0; i < 250 && !r.anchor; i++) l.tick({ x: 1 });
    assert(r.anchor, id);
    run(l, 48);
    assert(r.anchor);
    if (climb) {
      r.jump();
      run(l, 95);
      assert(
        r.active && r.grounded && l.map.boundary(r.base.position).inside,
        id,
      );
      run(l, 190, 1);
    } else run(l, 75);
    assert(r.out && l.result && !r.anchor && !l.world.constraints.length, id);
  }
}
console.log(
  "seven surfaces: jump, crossing, timed hang, return and second fall OK",
);
function pair() {
  const l = new Lab(2, "bridge");
  run(l, 35, 1, -1);
  return l;
}
const push = pair(),
  brace = pair();
run(push, 27, 1);
run(brace, 27, 1, -1);
assert(
  brace.rigs.every((r) => r.balance < 0.9 && Math.abs(r.base.position.x) < 0.4),
);
assert(
  push.rigs[1].base.position.x > 0.7 && push.rigs[0].base.position.x < 0.25,
);
console.log(
  "push / brace x",
  ...[push, brace].map((l) => l.rigs.map((r) => r.base.position.x.toFixed(3))),
);
for (const x of [-1, 1]) {
  const l = pair(),
    [p, q] = l.rigs;
  p.grab();
  q.grab();
  assert(p.load === q.chest && !q.load);
  run(l, 40, x, -1);
  assert(q.base.position.x * x > 1 && q.base.position.y > 0.39 && p.load);
  const momentum = () =>
    l.rigs
      .flatMap((r) => r.parts)
      .reduce((m, b) => m + b.mass * b.velocity.x, 0);
  const before = momentum(),
    v = p.base.velocity.x;
  p.drop(true);
  assert(
    Math.abs(momentum() - before) < 1e-6 &&
      (p.base.velocity.x - v) * x < 0 &&
      !q.chest.holder,
  );
}
{
  const l = pair(),
    [p, q] = l.rigs;
  p.grab();
  run(l, 185);
  assert(!p.load && !q.chest.holder);
  run(l, 2800);
  assert.equal(l.result, "시간 종료");
}
{
  const l = pair(),
    [p, q] = l.rigs;
  p.grab();
  for (let i = 0; i < 210; i++) l.tick({ z: 1 }, [{}]);
  assert.equal(l.result, "동반 탈락");
  assert(p.used && !p.load && !q.chest.holder && !l.world.constraints.length);
}
for (const both of [false, true]) {
  const l = new Lab(2, "bridge");
  for (let i = 0; i < 250; i++) l.tick({ z: 1 }, [{ z: both ? 1 : 0 }]);
  assert.equal(l.result, both ? "동반 탈락" : "2번 승리");
  assert.equal(l.world.constraints.length, both ? 0 : 5);
  assert(l.rigs.every((r) => !r.load && !r.chest.holder && !r.anchor));
}
console.log(
  "drag, reversal, lift, recoil, grip expiry, timeout, winner, joint falls OK",
);
for (const id of fixtures) {
  const l = new Lab(6, id),
    ts = [];
  let stretch = 0;
  for (const [i, r] of l.rigs.entries()) {
    const edge = l.map.boundary(r.base.position);
    assert(edge.inside && edge.dist > 0.34, id);
    for (const q of l.rigs.slice(i + 1))
      assert(r.base.position.distanceTo(q.base.position) > 0.68);
  }
  for (let i = 0; i < 2702 && !l.result; i++) {
    for (const [j, r] of l.rigs.entries()) {
      if ((i + 17 * j) % 131 === 0) r.grab();
      if ((i + 17 * j) % 131 === 61) r.drop(true);
      if ((i + 23 * j) % 163 === 0) r.jump();
    }
    const start = performance.now();
    l.tick({ x: Math.cos(i / 40), z: 0.2 * Math.sin(i / 25) });
    ts.push(performance.now() - start);
    assert.equal(
      l.world.constraints.length,
      l.rigs.filter((r) => !r.out).length * 5,
    );
    for (const r of l.rigs) {
      if (r.load) assert(r.load.holder === r && !r.chest.holder);
      for (const b of r.parts)
        assert(
          Number.isFinite(
            b.position.length() +
              b.velocity.length() +
              b.angularVelocity.length() +
              b.quaternion.w,
          ),
        );
      if (r.out) continue;
      for (const j of [r.waist, ...r.limbs.map((l) => l.joint)])
        stretch = Math.max(
          stretch,
          j.bodyA
            .pointToWorldFrame(j.pivotA)
            .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB)),
        );
    }
  }
  console.log(
    id,
    l.result,
    ts.length,
    "ticks, max stretch",
    stretch.toFixed(3),
    "p95 ms",
    ts.sort((a, b) => a - b)[Math.floor(ts.length * 0.95)].toFixed(3),
  );
  assert(l.result && stretch < 0.08);
}

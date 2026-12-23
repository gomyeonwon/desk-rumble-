import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
const page = readFileSync("dist-lab/index.html");
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(page);
});
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const p = await b.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(String(e));
    errors.push(String(e));
  });
  await p.goto("http://127.0.0.1:" + server.address().port + "/?qa");
  await p.waitForFunction(() => window.lab?.sim.time > 0.3);
  const shot = async (name) =>
    p.screenshot({ path: "dist-lab/" + name + ".png" });
  await shot("single");
  await p.locator("#bump").tap();
  await p.waitForFunction(() => lab.sim.rigs[0].state === "down", null, {
    timeout: 4000,
  });
  await shot("down");
  await p.waitForFunction(() => lab.sim.rigs[0].state === "upright");
  await p.locator("#reset").tap();
  const c = await p.context().newCDPSession(p);
  const touch = (type, ...touchPoints) =>
    c.send("Input.dispatchTouchEvent", { type, touchPoints });
  const joy = { x: 136, y: 311, id: 1 },
    action = { x: 757, y: 319, id: 2 };
  await touch("touchStart", joy);
  await p.waitForFunction(() => lab.sim.rigs[0].base.position.x > -0.35);
  await touch("touchStart", joy, action);
  await p.waitForFunction(() => !!lab.sim.rigs[0].load, null, {
    timeout: 3000,
  });
  await touch("touchEnd", joy);
  await p.waitForFunction(() => lab.sim.mug.position.y > 0.86);
  await shot("grab");
  await touch("touchEnd", action);
  assert(await p.evaluate(() => !lab.sim.rigs[0].load));
  await p.locator("#jump").tap();
  await p.waitForFunction(() => lab.sim.rigs[0].base.position.y > 0.72, null, {
    timeout: 4000,
  });
  console.log("touch grab, throw, jump, fall and recovery OK");
  const memories = [];
  for (const n of [2, 6, 1, 6, 1, 6]) {
    await p.locator('[data-count="' + n + '"]').tap();
    await p.waitForFunction(
      (n) => lab.sim.rigs.length === n && lab.sim.time > 0.3,
      n,
    );
    const sample = await p.evaluate(() => {
      const aligned = lab.sim.rigs.every(
        (r, i) =>
          r.limbs.every(({ body }, j) => {
            const batch = lab.batches[Math.floor(j / 2)];
            const limb = lab.visuals[i].base.clone(false);
            batch.getMatrixAt(2 * i + (j % 2), limb.matrix);
            limb.matrix.decompose(limb.position, limb.quaternion, limb.scale);
            return (
              limb.position.distanceTo(body.position) < 1e-6 &&
              Math.abs(
                ["x", "y", "z", "w"].reduce(
                  (s, k) => s + limb.quaternion[k] * body.quaternion[k],
                  0,
                ),
              ) > 0.99999
            );
          }) &&
          ["base", "chest"].every((k) => {
            const a = r[k],
              b = lab.visuals[i][k];
            return (
              b.position.distanceTo(a.position) < 1e-6 &&
              ["x", "y", "z", "w"].every(
                (c) => Math.abs(b.quaternion[c] - a.quaternion[c]) < 1e-6,
              )
            );
          }),
      );
      return {
        aligned,
        visible: lab.visuals.filter((v) => v.chest.visible).length,
        ...lab.renderer.info.memory,
        calls: lab.renderer.info.render.calls,
      };
    });
    console.log(n, sample);
    assert(sample.aligned && sample.visible === n);
    if (n === 6) memories.push([sample.geometries, sample.textures]);
    if (n === 2 || (n === 6 && memories.length === 1))
      await shot(n === 2 ? "pair" : "six");
  }
  for (const memory of memories) assert.deepEqual(memory, memories[0]);
  await p.setViewportSize({ width: 640, height: 360 });
  await p.selectOption("#terrain", "bridge");
  await p.waitForFunction(
    () => lab.sim.map.id === "bridge" && lab.sim.time > 0.15,
  );
  // Manual stepping only in QA, so captures use identical inputs and ticks.
  await p.evaluate(() => {
    lab.manual = true;
  });
  const reset = () => p.locator("#reset").tap();
  const advance = (n, x = 0, z = 0, ox = 0, oz = 0) =>
    p.evaluate(
      ([n, x, z, ox, oz]) => {
        for (let i = 0; i < n; i++) lab.sim.tick({ x, z }, [{ x: ox, z: oz }]);
        lab.draw(0.12);
      },
      [n, x, z, ox, oz],
    );
  const center = async (sel, id) => {
    const b = await p.locator(sel).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id };
  };
  const j = await center("#joy", 1),
    h = await center("#hold", 2);
  j.x += 40;
  const prepare = async () => {
    await reset();
    await advance(35, 1, 0, -1);
    await touch("touchStart", j);
    await touch("touchStart", j, h);
    assert(
      await p.evaluate(
        () => lab.inputs.moving && lab.inputs.held && !!lab.sim.rigs[0].load,
      ),
    );
  };
  await prepare();
  await touch("touchEnd", h);
  assert(
    await p.evaluate(
      () =>
        lab.inputs.moving &&
        !lab.inputs.held &&
        lab.sim.rigs[0].base.velocity.x < 1,
    ),
  );
  await touch("touchEnd", j);
  await prepare();
  await advance(0);
  await shot("approach");
  await touch("touchMove", { ...j, x: j.x - 80 }, h);
  await advance(15, -1);
  await shot("turn");
  await advance(25, -1);
  await shot("drag");
  await touch("touchEnd", h);
  assert(
    await p.evaluate(
      () => !lab.sim.rigs[0].load && lab.sim.rigs[1].base.velocity.x < -3,
    ),
  );
  await touch("touchEnd", j);
  await advance(11);
  await shot("release");
  await prepare();
  await touch("touchCancel");
  assert(
    await p.evaluate(
      () => !lab.inputs.moving && !lab.inputs.held && !lab.sim.rigs[0].load,
    ),
  );
  await prepare();
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    lab.manual = false;
  });
  const frozen = await p.evaluate(() => lab.sim.time);
  await p.waitForTimeout(260);
  assert.equal(await p.evaluate(() => lab.sim.time), frozen);
  assert(
    await p.evaluate(
      () => !lab.inputs.moving && !lab.inputs.held && !lab.sim.rigs[0].load,
    ),
  );
  await touch("touchCancel");
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.waitForFunction((t) => lab.sim.time > t, frozen);
  await p.evaluate(() => (lab.manual = true));
  await reset();
  await advance(59, 0, 1);
  assert(await p.evaluate(() => !!lab.sim.rigs[0].anchor));
  await shot("hanging");
  await p.locator("#jump").tap();
  await advance(74);
  assert(
    await p.evaluate(() => lab.sim.rigs[0].grounded && !lab.sim.rigs[0].anchor),
  );
  await shot("back");
  await p.locator('[data-count="6"]').tap();
  await advance(10);
  await shot("bridge-six");
  for (const id of [
    "bridge",
    "hill",
    "ridge",
    "cut",
    "pass",
    "step",
    "round",
    "desk",
  ]) {
    await p.selectOption("#terrain", id);
    await advance(10);
    assert(
      await p.evaluate(() => {
        const v = lab.visuals[0].base.position.clone();
        const fits = (x, y, z) => {
          v.set(x, y, z).project(lab.camera);
          return Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
        };
        return (
          lab.sim.map.rim.every(([x, z]) =>
            fits(x, lab.sim.map.height(x, z), z),
          ) &&
          lab.sim.rigs.every((r) =>
            r.parts.every(({ position: a }) => fits(a.x, a.y, a.z)),
          )
        );
      }),
      id,
    );
  }
  console.log(
    "640x360 simultaneous shove, carry, throw, cancel, visibility, climb, 6-rig framing OK",
  );
  assert.deepEqual(errors, []);
} finally {
  server.close();
  await b.close();
}

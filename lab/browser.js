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
      const aligned = lab.sim.rigs.every((r, i) =>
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
  assert.deepEqual(errors, []);
} finally {
  server.close();
  await b.close();
}

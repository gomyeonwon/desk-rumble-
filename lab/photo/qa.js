import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fixture } from "./fixtures.js";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
try {
  const p = await b.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (
      r.method() !== "GET" ||
      !["blob:", "data:", "http://127.0.0.1:8100/play/photo-lab/"].some(
        (prefix) => r.url().startsWith(prefix),
      )
    )
      errors.push("unexpected request");
  });
  const url = "http://127.0.0.1:8100/play/photo-lab/";
  await p.goto(url + "?qa");
  const c = await p.context().newCDPSession(p);
  const point = async (sel, id, offset = 0) => {
    const box = await p.locator(sel).boundingBox();
    return { x: box.x + box.width / 2 + offset, y: box.y + box.height / 2, id };
  };
  let memory;
  const shot = (name) => p.screenshot({ path: "dist-lab/" + name + ".png" });
  for (const type of ["face", "blanket", "standing", "desk", "offline"]) {
    if (type === "offline") await p.route("**/u2netp.onnx", (r) => r.abort());
    const file = {
      name: "synthetic.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        await p.evaluate(fixture, type === "offline" ? "desk" : type),
        "base64",
      ),
    };
    await p.setInputFiles("#pick", file);
    await p.waitForSelector("#studio", { state: "hidden", timeout: 55000 });
    const report = await p.innerText("#report");
    console.log(type, report);
    assert(report.includes(type === "offline" ? "AI 미적용" : "WASM"));
    await shot(type + "-preview");
    await p.tap("#compare");
    await shot(type + "-maps");
    await p.tap("#return");
    const metrics = await p.evaluate(() => {
      const { map, rigs } = lab.sim;
      const check = (v, msg) => {
        if (!v) throw Error(msg);
      };
      check(rigs.length === 6, "count");
      for (const [i, r] of rigs.entries()) {
        const pos = r.base.position;
        check(
          map.boundary(pos).dist > 0.75 && map.boundary(pos).inside,
          "edge",
        );
        for (const q of rigs.slice(i + 1))
          check(pos.distanceTo(q.base.position) > 1.5, "overlap");
      }
      let slope = 0;
      const graph = map.vertices.map(() => new Set());
      for (const f of map.faces) {
        const [a, b, c] = f.map((i) => map.vertices[i]);
        const x = (a.x + b.x + c.x) / 3,
          z = (a.z + b.z + c.z) / 3;
        check(
          Math.abs((a.y + b.y + c.y) / 3 - map.height(x, z)) < 1e-5,
          "surface",
        );
        slope = Math.max(slope, Math.hypot(map.slope(x, z), map.slopeZ(x, z)));
        for (const i of f) for (const j of f) graph[i].add(j);
      }
      const connected = new Set([0]);
      for (const k of connected) for (const j of graph[k]) connected.add(j);
      check(connected.size === graph.length && slope < 0.397, "path");
      const one = new lab.sim.constructor(1, map);
      const r = one.rigs[0];
      for (let i = 0; i < 40; i++) one.tick({});
      check(r.grounded, "contact");
      r.jump();
      for (let i = 0; i < 10; i++) one.tick({});
      check(!r.grounded && r.base.velocity.y > 0, "jump");
      for (let i = 0; i < 60; i++) one.tick({});
      check(r.grounded, "landing");
      const { point } = map.boundary(r.base.position);
      const input = {
        x: point.x - r.base.position.x,
        z: point.z - r.base.position.z,
      };
      for (let i = 0; i < 500 && !one.result; i++) one.tick(input);
      check(
        r.out && one.result && !map.boundary(r.base.position).inside,
        "crossing and fall",
      );
      // Warm the lazy grab handles before comparing GPU allocations.
      for (const v of lab.visuals) v.handle.visible = true;
      lab.renderer.render(lab.visuals[0].handle.parent, lab.camera);
      lab.draw(0);
      return { slope, memory: { ...lab.renderer.info.memory } };
    });
    assert.equal(metrics.slope === 0, type === "offline");
    if (memory)
      assert(
        metrics.memory.geometries <= memory.geometries + 2 &&
          metrics.memory.textures <= memory.textures,
      );
    memory = metrics.memory;
    await p.tap("#play");
    await p.waitForFunction(() => lab.sim.time > 0.15);
    const points = [
      await point("#joy", 1, 28),
      await point("#hold", 2),
      await point("#jump", 3),
    ];
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await p.waitForFunction(
      () =>
        lab.inputs.moving &&
        lab.inputs.held &&
        lab.sim.rigs[0].base.velocity.y > 0,
    );
    await c.send("Input.dispatchTouchEvent", {
      type: "touchCancel",
      touchPoints: [],
    });
    assert(await p.evaluate(() => !lab.inputs.moving && !lab.inputs.held));
    await shot(type + "-match");
    const frames = await p.evaluate(async () => {
      const times = [];
      for (let i = 0; i < 41; i++)
        times.push(await new Promise(requestAnimationFrame));
      lab.manual = true;
      return times
        .slice(1)
        .map((t, i) => t - times[i])
        .sort((a, b) => a - b);
    });
    const result = await p.evaluate(() => {
      const l = lab.sim;
      for (let i = 0; i < 2710 && !l.result; i++) {
        l.tick({});
        for (const r of l.rigs)
          for (const part of r.parts)
            if (!Number.isFinite(part.position.length()))
              throw Error("nonfinite");
      }
      lab.draw(0);
      return [l.result, l.time, l.rigs.filter((r) => r.out).length];
    });
    assert(result[0]);
    await p.tap("#reset");
    assert(
      await p.evaluate(
        () => lab.sim.time === 0 && lab.sim.rigs.every((r) => r.active),
      ),
    );
    await p.evaluate(() => (lab.manual = false));
    await c.send("HeapProfiler.collectGarbage");
    console.log(
      metrics,
      result,
      "frames mean / p95",
      frames.reduce((a, b) => a + b) / 40,
      frames[37],
      "heap",
      await p.evaluate(() => performance.memory.usedJSHeapSize),
    );
    await p.tap("#change");
  }
  assert.deepEqual(errors, []);
  console.log("PASS", b.version());
} finally {
  await b.close();
}

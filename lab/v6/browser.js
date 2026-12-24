import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
});
const root = "http://127.0.0.1:8100/play/",
  path = "lab/v6/",
  log = [],
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const snap = async (name) =>
  p.screenshot({ path: path + name + ".jpeg", quality: 82 });
try {
  for (const version of [5, 6]) {
    await p.goto(root + "physics-lab-v" + version + "/?qa");
    await p.selectOption("#terrain", "round");
    await p.tap('[data-count="6"]');
    const perf = await p.evaluate(async () => {
      let prev,
        frames = [],
        ticks = [],
        l = lab.sim,
        start = l.time,
        wall = performance.now(),
        tick = l.tick.bind(l);
      l.tick = (...a) => {
        let t = performance.now();
        tick(...a);
        ticks.push(performance.now() - t);
      };
      while (frames.length < 45) {
        let t = await new Promise(requestAnimationFrame);
        if (prev) frames.push(t - prev);
        prev = t;
      }
      lab.manual = true;
      return {
        frames,
        ticks,
        sim: l.time - start,
        wall: (performance.now() - wall) / 1000,
      };
    });
    log.push({ version, perf });
    await snap("six-" + version);
    await p.tap('[data-count="2"]');
    await p.evaluate(() => {
      lab.manual = true;
      const l = lab.sim,
        [a, b] = l.rigs;
      window.stepTo = (n) => {
        while (Math.round(l.time * 60) < n) l.tick({ x: 1 }, [{ x: -1 }]);
        lab.draw(0);
      };
      stepTo(48);
    });
    const c = await p.context().newCDPSession(p),
      box = await p.locator("#hold").boundingBox();
    const touch = (type) =>
      c.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchStart"
            ? [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }]
            : [],
      });
    await touch("touchStart");
    await p.evaluate(() => {
      const [a, b] = lab.sim.rigs;
      if (!a.load) throw Error("no grip");
      b.grab();
    });
    for (let n of [49, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 348]) {
      log.push(
        await p.evaluate((n) => {
          stepTo(n);
          return [n, ...lab.sim.rigs.map((r) => [r.state, !!r.grip])];
        }, n),
      );
      await snap("push-" + version + "-" + n);
    }
    await touch("touchCancel");
    assert(await p.evaluate(() => !lab.inputs.held && !lab.sim.rigs[0].load));
    await p.tap("#reset");
    await p.evaluate(() => {
      lab.manual = true;
      const l = lab.sim,
        [a, b] = l.rigs;
      for (let n = 0; n < 48; n++) l.tick({ x: 1 }, [{ x: -1 }]);
      lab.draw(0);
    });
    await touch("touchStart");
    await p.evaluate(() => {
      const l = lab.sim,
        [a, b] = l.rigs;
      if (!a.load) throw Error("missing");
      for (const scale of [12, -12]) {
        for (const r of l.rigs)
          for (const body of r.parts)
            body.applyImpulse(
              body.velocity
                .clone()
                .set((r === a ? -1 : 1) * body.mass * scale, 0, 0),
            );
        if (scale > 0) l.tick({}, [{}]);
      }
      if (a.grip) throw Error("still attached");
      window.trace = [];
      const tick = l.tick.bind(l);
      l.tick = () => {
        const dir = b.base.position
          .vsub(a.base.position)
          .unit()
          .scale(trace.length < 19 ? -1 : 1);
        tick(dir, [dir.negate()]);
        trace.push([
          l.time,
          a.lastRelease?.reason,
          !!a.load,
          a.chest.position.distanceTo(b.chest.position),
        ]);
        if (a.load || trace.length >= 120) lab.manual = true;
      };
      lab.manual = false;
    });
    await p.waitForFunction(() => lab.manual, null, { timeout: 60000 });
    const data = await p.evaluate(() => {
      const [a, b] = lab.sim.rigs;
      window.v = b.chest.velocity.clone();
      return {
        trace,
        held: lab.inputs.held,
        grab: !!a.grip,
        label: document.querySelector("#hold").textContent,
      };
    });
    log.push(data);
    await snap("retry-" + version);
    await touch("touchEnd");
    const dv = await p.evaluate(() =>
      v.distanceTo(lab.sim.rigs[1].chest.velocity),
    );
    log.push({ dv });
    console.log(version, data.trace.length, data.label, data.grab, dv);
    assert(
      data.held &&
        data.grab === (version === 6) &&
        data.trace.length >= 12 &&
        dv === 0,
    );
  }
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(path + "browser.json", JSON.stringify({ log, errors }));
  await browser.close();
}

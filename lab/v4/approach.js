import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [],
  runs = [],
  performanceSamples = [];
try {
  for (const version of ["v4", "v3"]) {
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:8100/play/physics-lab-" + version + "/?qa");
    const c = await p.context().newCDPSession(p);
    const points = await p.evaluate(() =>
      ["joy", "hold"].map((id, i) => {
        const b = document.getElementById(id).getBoundingClientRect();
        return {
          id: i + 1,
          x: b.x + b.width / 2 + (i ? 0 : 27),
          y: b.y + b.height / 2,
        };
      }),
    );
    for (const id of ["round", "bridge", "hill"]) {
      const stats = await p.evaluate(async (id) => {
        lab.manual = true;
        document.querySelector("#terrain").value = id;
        document.querySelector('[data-count="6"]').click();
        const s = lab.sim,
          step = s.tick.bind(s),
          ticks = [],
          frames = [];
        s.tick = (...args) => {
          const t = performance.now();
          step(...args);
          ticks.push(performance.now() - t);
        };
        lab.manual = false;
        let prev;
        while (frames.length < 90) {
          const now = await new Promise(requestAnimationFrame);
          if (prev) frames.push(now - prev);
          prev = now;
        }
        lab.manual = true;
        const p95 = (a) =>
          a.slice().sort((a, b) => a - b)[Math.ceil(a.length * 0.95) - 1];
        return { frame: p95(frames), tick: p95(ticks), frames, ticks };
      }, id);
      performanceSamples.push({ version, id, ...stats });
      console.log(version, id, stats.frame, stats.tick);
      for (let repeat = 0; repeat < 4; repeat++) {
        await p.evaluate(() => {
          document.querySelector('[data-count="2"]').click();
          const l = lab.sim,
            [a, b] = l.rigs,
            tick = l.tick.bind(l);
          window.sample = {
            first: null,
            counter: null,
            mutual: null,
            contact: null,
          };
          l.tick = (...args) => {
            const n = Math.round(l.time * 60);
            if (a.load) sample.first ??= n;
            if (b.load) sample.counter ??= n;
            if (a.load && b.load) sample.mutual ??= n;
            tick(...args);
            if (
              l.world.contacts.some(
                (c) => c.bi.rig && c.bj.rig && c.bi.rig !== c.bj.rig,
              )
            )
              sample.contact ??= n + 1;
            if (l.time >= 2.5) lab.manual = true;
          };
        });
        await c.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: points,
        });
        await p.evaluate(() => {
          if (!lab.inputs.held || !lab.inputs.moving) throw Error("inputs");
          lab.manual = false;
        });
        await p.waitForFunction(() => lab.manual);
        await c.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        runs.push({ version, id, repeat, ...(await p.evaluate(() => sample)) });
      }
      writeFileSync(
        "lab/v4/approach.json",
        JSON.stringify({ runs, performanceSamples, errors }),
      );
    }
    await p.close();
  }
  console.table(runs);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

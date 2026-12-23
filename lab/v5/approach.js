import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [],
  runs = [],
  offsets = [
    [27, 0],
    [30, 0],
    [27, 5],
  ];
try {
  for (const version of ["v5", "v4"]) {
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
      for (const [dx, dz] of id === "bridge" ? offsets : offsets.slice(0, 1))
        for (let repeat = 0; repeat < 2; repeat++) {
          await p.evaluate((id) => {
            lab.manual = true;
            document.querySelector("#terrain").value = id;
          }, id);
          await p.evaluate(
            (extended) => {
              document.querySelector('[data-count="2"]').click();
              const l = lab.sim,
                [a, b] = l.rigs,
                tick = l.tick.bind(l);
              window.sample = {
                first: null,
                acquisitions: 0,
                attemptsAfterLoss: 0,
                snapshots: [],
                counter: null,
                mutual: null,
                contact: null,
              };
              const grab = a.grab.bind(a);
              a.grab = (...args) => {
                if (sample.lost != null) sample.attemptsAfterLoss++;
                const held = !!a.load;
                grab(...args);
                if (!held && a.load) sample.acquisitions++;
              };
              l.tick = (...args) => {
                const n = Math.round(l.time * 60);
                if (a.load) sample.first ??= n;
                if (b.load) sample.counter ??= n;
                if (a.load && b.load) sample.mutual ??= n;
                tick(...args);
                if (sample.first !== null && !a.load) sample.lost ??= n + 1;
                if (extended && n % 15 === 0)
                  sample.snapshots.push([
                    n + 1,
                    !!a.load,
                    !!b.load,
                    a.state,
                    b.state,
                    a.lastRelease?.reason,
                  ]);
                if (
                  l.world.contacts.some(
                    (c) => c.bi.rig && c.bj.rig && c.bi.rig !== c.bj.rig,
                  )
                )
                  sample.contact ??= n + 1;
                if (l.time >= (extended ? 6 : 2.5) || l.result)
                  lab.manual = true;
              };
            },
            id === "round" && repeat === 1,
          );
          await c.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [
              { id: 1, x: points[0].x - 27 + dx, y: points[0].y + dz },
              points[1],
            ],
          });
          await p.evaluate(() => {
            if (!lab.inputs.held || !lab.inputs.moving) throw Error("inputs");
            lab.manual = false;
          });
          await p.waitForFunction(() => lab.manual);
          await p.evaluate(() => {
            if (sample.acquisitions > 1 || sample.attemptsAfterLoss)
              throw Error("unintended retry");
            sample.held = lab.inputs.held;
            sample.sim = lab.sim.time;
            sample.button = document.querySelector("#hold").textContent;
          });
          await c.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          runs.push({
            version,
            id,
            dx,
            dz,
            repeat,
            ...(await p.evaluate(() => sample)),
          });
        }
      writeFileSync("lab/v5/approach.json", JSON.stringify({ runs, errors }));
    }
    await p.close();
  }
  console.table(runs);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

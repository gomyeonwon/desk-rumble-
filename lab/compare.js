// Serve the staged public tree on port 8100. Only the baseline HTML is intercepted.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const url = "http://127.0.0.1:8100/play/physics-lab/?qa";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
mkdirSync("dist-lab/compare", { recursive: true });
try {
  for (const version of ["before", "after"]) {
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
    });
    if (version === "before") {
      const body = execFileSync(
        "git",
        ["show", "cf02576:public/play/physics-lab/index.html"],
        { maxBuffer: 3000000 },
      );
      await p.route(url, (r) =>
        r.fulfill({ body, contentType: "text/html; charset=utf-8" }),
      );
    }
    await p.goto(url);
    await p.evaluate(() => {
      lab.manual = true;
    });
    const stage = async (id, n) => {
      await p.selectOption("#terrain", id);
      await p.tap('[data-count="' + n + '"]');
    };
    const advance = async (n, x = 0, z = 0, other = 0) =>
      p.evaluate(
        ([n, x, z, other]) => {
          for (let i = 0; i < n; i++) lab.sim.tick({ x, z }, [{ x: other }]);
          lab.draw(0.1);
        },
        [n, x, z, other],
      );
    const shot = async (name) =>
      p.screenshot({
        path: "dist-lab/compare/" + name + "-" + version + ".png",
      });
    await stage("bridge", 2);
    await advance(25, 1, 0, -1);
    await shot("01-run");
    await advance(10, 1, 0, -1);
    await p.evaluate(() => lab.sim.rigs[0].grab());
    await advance(15, -1, 0, -1);
    await shot("02-turn");
    await advance(25, -1, 0, -1);
    await shot("03-drag");
    assert(await p.evaluate(() => !!lab.sim.rigs[0].load));
    await stage("desk", 1);
    await advance(25);
    await p.evaluate(() => {
      const m = lab.sim.mug;
      m.position.set(-0.65, 1.26, 0);
      m.velocity.set(-5.5, 0, 0);
    });
    await advance(32);
    await shot("04-down");
    await advance(24);
    await shot("05-rise");
    await advance(50);
    await shot("06-up");
    await stage("bridge", 1);
    await advance(59, 0, 1);
    await shot("07-hang");
    assert(await p.evaluate(() => !!lab.sim.rigs[0].anchor));
    await p.tap("#jump");
    await advance(74);
    await shot("08-back");
    assert(await p.evaluate(() => lab.sim.rigs[0].grounded));
    await stage("round", 6);
    const data = await p.evaluate(async () => {
      const frames = [],
        ticks = [];
      const stats = (a) => {
        a.sort((x, y) => x - y);
        return [0.5, 0.95].map((q) => +a[Math.floor(q * a.length)].toFixed(3));
      };
      const input = (i) => ({ x: Math.cos(i / 40), z: 0.2 * Math.sin(i / 25) });
      let prev;
      for (let i = 0; i <= 120; i++) {
        const now = await new Promise(requestAnimationFrame);
        if (i > 20) frames.push(now - prev);
        prev = now;
        lab.sim.tick(input(i));
        lab.draw(1 / 60);
        if (lab.sim.rigs.some((r) => !r.active)) throw Error("lost fighter");
      }
      for (let i = 0; i < 1100; i++) {
        if (i % 100 === 0) document.querySelector("#reset").click();
        const a = performance.now();
        lab.sim.tick(input(i));
        if (i >= 100) ticks.push(performance.now() - a);
        if (lab.sim.rigs.some((r) => !r.active)) throw Error("lost fighter");
      }
      return {
        frames: stats(frames),
        tick: stats(ticks),
        calls: lab.renderer.info.render.calls,
        active: lab.sim.rigs.filter((r) => r.active).length,
      };
    });
    console.log(version, data);
    await p.close();
  }
} finally {
  await browser.close();
}

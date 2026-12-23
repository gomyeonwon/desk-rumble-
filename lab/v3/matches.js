import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const version of ["v2", "v3"]) {
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:8100/play/physics-lab-" + version + "/?qa");
    await p.selectOption("#terrain", "round");
    await p.tap('[data-count="6"]');
    const perf = await p.evaluate(async () => {
      const frames = [],
        ticks = [],
        sim = lab.sim,
        step = sim.tick.bind(sim);
      sim.tick = (...args) => {
        const t = performance.now();
        step(...args);
        ticks.push(performance.now() - t);
      };
      let prev;
      while (frames.length < 240) {
        const now = await new Promise(requestAnimationFrame);
        if (prev) frames.push(now - prev);
        prev = now;
      }
      lab.manual = true;
      return { frames, ticks };
    });
    const summary = (a) =>
      [0.5, 0.95].map(
        (q) =>
          +a
            .slice()
            .sort((x, y) => x - y)
            [Math.ceil(q * a.length) - 1].toFixed(2),
      );
    const stats = { frame: summary(perf.frames), tick: summary(perf.ticks) };
    console.log(version, stats);
    const games = [];
    for (const id of ["round", "bridge", "hill"])
      for (let seed = 0; seed < 3; seed++) {
        const row = await p.evaluate(
          ({ id, seed }) => {
            document.querySelector("#terrain").value = id;
            document.querySelector('[data-count="6"]').click();
            const l = lab.sim;
            let stretch = 0,
              grabs = 0;
            for (let i = 0; i < 2702 && !l.result; i++) {
              for (const [j, r] of l.rigs.entries()) {
                if ((i + 17 * j + seed) % 131 === 0) {
                  r.grab();
                  if (r.load) grabs++;
                }
                if ((i + 17 * j + seed) % 131 === 61) r.drop(true);
                if ((i + 23 * j + seed) % 163 === 0) r.jump();
              }
              l.tick({
                x: Math.cos(i / 40 + seed),
                z: 0.2 * Math.sin(i / 25 + seed),
              });
              if (
                l.world.constraints.length !==
                5 * l.rigs.filter((r) => !r.out).length
              )
                throw Error("constraints");
              for (const r of l.rigs)
                if (!r.out)
                  for (const { joint: j } of r.limbs) {
                    stretch = Math.max(
                      stretch,
                      j.bodyA
                        .pointToWorldFrame(j.pivotA)
                        .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB)),
                    );
                  }
            }
            return {
              id,
              seed,
              stretch,
              grabs,
              ticks: Math.round(l.time * 60),
              result: l.result,
            };
          },
          { id, seed },
        );
        assert(row.result && Number.isFinite(row.stretch));
        games.push(row);
      }
    console.table(games);
    writeFileSync(
      "lab/v3/" + version + "-matches.json",
      JSON.stringify({ stats, games, perf, errors }),
    );
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}

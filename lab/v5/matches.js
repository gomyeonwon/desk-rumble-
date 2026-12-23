import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [run, version] of ["v4", "v5", "v5", "v4"].entries()) {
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
      if (document.hidden) throw Error("hidden");
      const start = performance.now(),
        startSim = sim.time;
      while (frames.length < 90) {
        const now = await new Promise(requestAnimationFrame);
        if (prev) frames.push(now - prev);
        prev = now;
      }
      lab.manual = true;
      return {
        frames,
        ticks,
        wall: (performance.now() - start) / 1000,
        sim: sim.time - startSim,
        hidden: document.hidden,
      };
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
    if (run < 2)
      for (const id of ["round", "bridge", "hill"])
        for (let repeat = 0; repeat < 2; repeat++) {
          const row = await p.evaluate(
            ({ id, repeat }) => {
              document.querySelector("#terrain").value = id;
              document.querySelector('[data-count="6"]').click();
              const l = lab.sim;
              let stretch = 0,
                grabs = 0,
                releases = 0,
                mutual = 0,
                bothDown = 0,
                rises = 0,
                maxForce = 0,
                maxDist = 0,
                peakSpeed = 0,
                maxAge = 0;
              const previous = new Map();
              for (let i = 0; i < 2702 && !l.result; i++) {
                l.tick({});
                for (const r of l.rigs) {
                  const old = previous.get(r) || {};
                  if (r.load && !old.load) grabs++;
                  if (old.load && !r.load) releases++;
                  if (old.state === "rising" && r.state === "upright") rises++;
                  const pair = r.pair,
                    other = pair?.other(r);
                  const mutualNow = pair?.a === r && r.hand && other.hand;
                  const downNow =
                    pair?.a === r &&
                    r.state === "down" &&
                    other.state === "down";
                  if (mutualNow && !old.mutual) mutual++;
                  if (downNow && !old.down) bothDown++;
                  previous.set(r, {
                    load: r.load,
                    state: r.state,
                    mutual: mutualNow,
                    down: downNow,
                  });
                  if (pair) {
                    if (
                      other.pair !== pair ||
                      (!r.hand && !other.hand) ||
                      r.out ||
                      r.anchor
                    )
                      throw Error("dangling grip");
                    maxForce = Math.max(maxForce, pair.tension);
                    maxDist = Math.max(
                      maxDist,
                      r.chest.position.distanceTo(other.chest.position),
                    );
                    maxAge = Math.max(
                      maxAge,
                      l.time - (pair.started ?? pair.until - 2.4),
                    );
                  }
                  peakSpeed = Math.max(peakSpeed, r.chest.velocity.length());
                }
                if (
                  l.world.constraints.length !==
                  5 * l.rigs.filter((r) => !r.out).length +
                    l.rigs.filter((r) => r.grip).length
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
                repeat,
                stretch,
                grabs,
                releases,
                mutual,
                bothDown,
                rises,
                maxForce,
                maxDist,
                maxAge,
                peakSpeed,
                falls: l.rigs.reduce((n, r) => n + r.falls, 0),
                out: l.rigs.filter((r) => r.out).length,
                ticks: Math.round(l.time * 60),
                result: l.result,
              };
            },
            { id, repeat },
          );
          assert(
            row.result &&
              Number.isFinite(row.stretch) &&
              row.stretch < 0.15 &&
              row.grabs === row.releases &&
              row.maxForce <= 19.00001 &&
              row.maxAge <= 2.40001 &&
              !perf.hidden &&
              Number.isFinite(row.peakSpeed),
          );
          games.push(row);
        }
    console.table(games);
    writeFileSync(
      "lab/v5/" + version + (run < 2 ? "-matches" : "-reverse") + ".json",
      JSON.stringify({ stats, games, perf, errors }),
    );
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}

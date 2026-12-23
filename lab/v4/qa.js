import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const version = process.argv[2];
assert(["v3", "v4"].includes(version));
const root = "http://127.0.0.1:8100/play/physics-lab-" + version + "/";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
const errors = [],
  results = { version, browser: browser.version(), errors };
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (!r.url().startsWith(root) || r.method() !== "GET") errors.push(r.url());
});
try {
  await p.goto(root + "?qa");
  await p.evaluate(() => {
    lab.manual = true;
    window.reset = (id, n) => {
      document.querySelector("#terrain").value = id;
      document.querySelector('[data-count="' + n + '"]').click();
      return lab.sim;
    };
    window.gap = (p, q) => {
      const balls = (b) =>
        b.shapes.map((s, i) => [
          b.pointToWorldFrame(b.shapeOffsets[i]),
          s.radius,
        ]);
      return Math.min(
        ...p.limbs
          .filter((l) => l.arm)
          .flatMap((l) => balls(l.body))
          .flatMap(([a, r]) =>
            q.parts.flatMap(balls).map(([b, s]) => a.distanceTo(b) - r - s),
          ),
      );
    };
    window.trial = (id, kind, wait) => {
      const l = reset(id, 2),
        [p, q] = l.rigs;
      for (let i = 0; i < wait; i++) l.tick({}, [{}]);
      for (let i = 1; i <= 120; i++) {
        l.tick({ x: 1 }, [{ x: -1 }]);
        if (kind === "contact" ? gap(p, q) <= 0.05 : i === 33) break;
      }
      window.observe = () => ({
        tick: Math.round(l.time * 60),
        gap: gap(p, q),
        linked:
          p.load === q.chest &&
          (q.chest.holder === p || (p.pair && p.pair === q.pair)) &&
          !!p.hand,
        free: !p.load && !q.chest.holder && !q.pair,
      });
      const row = { id, kind, wait };
      window.holdTest = () => {
        row.acquire = observe();
        row.trace = [];
        for (let i = 0; i < (kind === "far" ? 2 : 21); i++) {
          l.tick({}, [{}]);
          row.trace.push(observe());
        }
        window.v = q.chest.velocity.clone();
      };
      window.finish = () => ({
        ...row,
        end: observe(),
        dv: v.distanceTo(q.chest.velocity),
      });
      if (kind === "touch") {
        lab.draw(0);
        return;
      }
      p.grab();
      holdTest();
      p.drop(true);
      return finish();
    };
  });
  results.grips = [];
  for (const id of ["round", "bridge", "hill"]) {
    for (const wait of [0, 10, 20, 30, 60])
      for (const kind of wait === 10 ? ["far"] : ["far", "contact"]) {
        const row = await p.evaluate((a) => trial(...a), [id, kind, wait]);
        results.grips.push(row);
      }
    await p.evaluate((id) => trial(id, "touch", 0), id);
    const c = await p.context().newCDPSession(p),
      b = await p.locator("#hold").boundingBox();
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    });
    await p.evaluate(() => {
      if (!lab.inputs.held) throw Error("press");
      holdTest();
    });
    await c.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    results.grips.push(await p.evaluate(() => finish()));
  }
  results.edges = await p.evaluate(() => {
    const rows = [];
    for (const id of ["round", "bridge", "hill"])
      for (const delay of [0, 1, 2, 48, null])
        for (const duplicate of delay === null ? [false] : [false, true]) {
          const l = reset(id, 1),
            r = l.rigs[0],
            path = [];
          const sample = () =>
            path.push([
              Math.round(l.time * 60),
              ...r.base.position.toArray(),
              ...r.base.velocity.toArray(),
              !!r.anchor,
              r.grounded,
            ]);
          while (!r.anchor && !l.result) l.tick({ x: 1 });
          if (!r.anchor) throw Error("missed edge");
          sample();
          for (let i = 0; i < delay; i++) l.tick({});
          sample();
          if (delay !== null) {
            r.jump();
            if (duplicate) r.jump();
          }
          sample();
          for (let i = 0; i < (delay === null ? 180 : 95) && !r.out; i++) {
            l.tick({});
            sample();
          }
          const landed = !!(
            r.active &&
            r.grounded &&
            l.map.boundary(r.base.position).inside
          );
          for (let i = 0; i < 200 && !r.out; i++) {
            l.tick({ x: 1 });
            if (r.anchor) throw Error("second anchor");
          }
          rows.push({ id, delay, duplicate, path, landed, out: !!r.out });
        }
    return rows;
  });
  console.table(
    results.grips.map((r) => [
      r.id,
      r.kind,
      r.acquire.gap,
      r.acquire.linked,
      r.trace.at(-1).gap,
      r.dv,
    ]),
  );
  console.log(results.edges.map((r) => [r.id, r.delay, r.landed, r.out]));
  {
    for (const r of results.grips) {
      const valid = r.kind === "contact";
      assert(
        r.end.free &&
          r.acquire.linked === valid &&
          r.trace.every((s) => s.linked === valid),
      );
      assert(
        valid
          ? r.acquire.gap <= 0.05 &&
              (version === "v3" ? r.dv > 7 : r.dv > 2 && r.dv < 4)
          : r.acquire.gap > 0.05 && r.dv === 0,
      );
    }
    assert(
      results.edges.every((r) => r.landed === (r.delay !== null) && r.out),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(
    "lab/v4/" + version + ".json",
    JSON.stringify(results, (k, v) =>
      typeof v === "number" ? +v.toFixed(6) : v,
    ),
  );
  await browser.close();
}

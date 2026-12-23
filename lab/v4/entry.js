import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (
      new URL(r.url()).origin !== "http://127.0.0.1:8100" ||
      r.method() !== "GET"
    )
      errors.push(r.url());
  });
  await p.goto("http://127.0.0.1:8100/play/lab-versions/");
  await p.tap('[href="../physics-lab-v4/"]');
  await p.waitForURL("**/physics-lab-v4/");
  await p.selectOption("#terrain", "bridge");
  await p.tap('[data-count="6"]');
  await p.tap("#jump");
  await p.tap("#reset");
  await p.tap('nav a[href="../physics-lab-v3/"]');
  await p.waitForURL("**/physics-lab-v3/");
  await p.tap('nav a[href="../lab-versions/"]');
  await p.waitForURL("**/lab-versions/");
  for (const version of ["v3", "v4"]) {
    await p.goto("http://127.0.0.1:8100/play/physics-lab-" + version + "/?qa");
    await p.evaluate(() => {
      lab.manual = true;
      document.querySelector("#terrain").value = "round";
      document.querySelector('[data-count="2"]').click();
      const l = lab.sim,
        [a, b] = l.rigs;
      for (let n = 0; n < 48; n++) l.tick({ x: 1 }, [{ x: -1 }]);
      lab.draw(1 / 60);
    });
    const c = await p.context().newCDPSession(p);
    const b = await p.locator("#hold").boundingBox();
    await c.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
    });
    const trace = [];
    for (const n of [0, 12, 24, 36, 48, 60, 72, 80, 90, 120, 180]) {
      if (n === 90)
        await c.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      const state = await p.evaluate((n) => {
        const l = lab.sim,
          [a, b] = l.rigs;
        if (n === 0) b.grab();
        while (!l.result && Math.round(l.time * 60) < 48 + n) {
          const x = n <= 80 ? -1 : 0;
          l.tick({ x }, [{ x: -x }]);
        }
        if (n === 90) b.drop();
        lab.draw(1 / 60);
        return l.rigs.map((r) => [!!r.load, r.state, r.tilt, r.grounded]);
      }, n);
      trace.push([n, ...state]);
      await p.screenshot({
        path: "lab/v4/" + version + "-" + n + ".jpeg",
        quality: 82,
      });
    }
    console.log(version, trace);
    assert(trace[0][1][0] && trace[0][2][0] === (version === "v4"));
    if (version === "v4")
      assert(
        trace.some(
          ([, a, b]) => a[1] === "down" && b[1] === "down" && a[0] && b[0],
        ),
      );
    assert(
      trace
        .at(-1)
        .slice(1)
        .every(([held, state]) => !held && state === "upright"),
    );
    await c.detach();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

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
  await p.tap('[href="../physics-lab-v3/"]');
  await p.waitForURL("**/physics-lab-v3/");
  await p.selectOption("#terrain", "bridge");
  await p.tap('[data-count="6"]');
  await p.tap("#jump");
  await p.tap("#reset");
  await p.tap('nav a[href="../physics-lab-v2/"]');
  await p.waitForURL("**/physics-lab-v2/");
  await p.tap('nav a[href="../lab-versions/"]');
  await p.waitForURL("**/lab-versions/");
  await p.goto("http://127.0.0.1:8100/play/physics-lab-v3/?qa");
  await p.evaluate(() => {
    lab.manual = true;
    document.querySelector("#terrain").value = "bridge";
    document.querySelector('[data-count="2"]').click();
    const l = lab.sim,
      [a, b] = l.rigs;
    window.run = (n, x = 0) => {
      while (n--) l.tick({ x }, [{ x: -x }]);
      lab.draw(1 / 60);
    };
    run(30);
    for (let i = 0; i < 120; i++) {
      run(1, 1);
      const nearby = a.limbs.some(
        ({ arm, body }) =>
          arm &&
          body.shapes.some((s, j) =>
            b.parts.some((t) =>
              t.shapes.some(
                (q, k) =>
                  body
                    .pointToWorldFrame(body.shapeOffsets[j])
                    .distanceTo(t.pointToWorldFrame(t.shapeOffsets[k])) <=
                  s.radius + q.radius + 0.05,
              ),
            ),
          ),
      );
      if (nearby) break;
    }
  });
  const c = await p.context().newCDPSession(p),
    b = await p.locator("#hold").boundingBox();
  await c.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
  });
  for (const n of [1, 21, 29, 39]) {
    if (n === 29)
      await c.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    assert.equal(
      await p.evaluate(
        (n) => {
          run(n);
          return !!lab.sim.rigs[0].load;
        },
        n === 1 ? 1 : n === 21 ? 20 : n === 29 ? 8 : 10,
      ),
      n <= 21,
    );
    await p.screenshot({ path: "lab/v3/bridge-" + n + ".jpeg", quality: 85 });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

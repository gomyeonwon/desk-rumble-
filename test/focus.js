import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 760, height: 360 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    (process.argv[2] || "http://127.0.0.1:8111/public/play/") + "?qa",
  );
  await page.waitForFunction(() => window.qa && qa.info.render.frame > 0);
  const findings = await page.evaluate(() => {
    const $ = (id) => document.getElementById(id);
    $("start").click();
    const issues = [];
    for (let i = 0; i < 5; i++) {
      window.dispatchEvent(new Event("blur"));
      if (!$("modal").hidden) {
        issues.push([
          $("title").textContent,
          $("body").textContent.includes("조이스틱"),
        ]);
        $("ok").click();
      }
    }
    return issues;
  });
  console.log("Unrequested dialogs on five focus losses", findings);
  assert.deepEqual(findings, []);
  await page.waitForFunction(() => qa.match.time > 0);
  const checks = await page.evaluate(async () => {
    const $ = (id) => document.getElementById(id);
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    const visible = () => !$("modal").hidden;
    const escape = () =>
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" }));
    const setHidden = (value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const time = qa.match.time;
    setHidden(true);
    await frame();
    await frame();
    const stopped = qa.match.time === time && !visible();
    setHidden(false);
    await frame();
    await frame();
    const resumed = qa.match.time > time && !visible();
    $("pause").click();
    setHidden(true);
    setHidden(false);
    const paused =
      visible() &&
      $("title").textContent === "PAUSED" &&
      !$("body").textContent.includes("조이스틱");
    escape();
    const closed = !visible();
    $("help").click();
    const explicit = visible() && $("title").textContent === "HOW TO PLAY";
    $("ok").click();
    window.dispatchEvent(new Event("blur"));
    const noReopen = !visible();
    qa.launch(false);
    escape();
    const home = !visible();
    $("help").click();
    escape();
    const dismiss = !visible();
    delete document.hidden;
    return {
      stopped,
      resumed,
      paused,
      closed,
      explicit,
      noReopen,
      home,
      dismiss,
    };
  });
  console.log(checks);
  assert(Object.values(checks).every(Boolean));
  const controls = await page.evaluate(() => {
    qa.launch();
    return new Promise((resolve) => {
      const run = () => {
        const m = qa.match;
        if (m.time <= 0) return requestAnimationFrame(run);
        const [p, q] = m.players;
        const press = (id) => {
          for (const type of ["pointerdown", "pointerup"])
            document
              .getElementById(id)
              .dispatchEvent(
                new PointerEvent(type, { bubbles: true, cancelable: true }),
              );
        };
        p.cd = 0.1;
        press("hit");
        const queued = !!m.pending;
        window.dispatchEvent(new Event("blur"));
        const cancelled = !m.pending;
        m.release(q);
        q.stun = q.cd = 0;
        q.at.set(p.x, 0.4, p.z - 1);
        m.grab(q, p);
        press("hit");
        const blocked = p.struggle === 0 && p.owner === q;
        press("jump");
        const first = p.struggle === 1 && p.owner === q;
        press("jump");
        resolve({
          queued,
          cancelled,
          blocked,
          first,
          escaped: !p.owner && !q.hold && p.body.collisionResponse,
        });
      };
      requestAnimationFrame(run);
    });
  });
  console.log(controls);
  assert(Object.values(controls).every(Boolean));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

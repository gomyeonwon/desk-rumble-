import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const base = process.argv[2] || "http://127.0.0.1:8100/dist/";
  await page.goto(base + "?qa");
  await page.waitForFunction(() => window.qa && qa.info.render.frame > 0);
  const tap = (s) => page.locator(s).tap();
  await page.screenshot({ path: "title.jpg" });
  await tap("#arena");
  await tap("#colors button:nth-child(2)");
  await tap("#start");
  await page.waitForFunction(() => qa.match.time > 0);
  console.log(await page.evaluate(() => [qa.info.memory, qa.info.render]));
  await page.screenshot({ path: "match.jpg" });
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints });
  const joy = { x: 131, y: 311, id: 1 },
    action = { x: 758, y: 322, id: 2 };
  await page.evaluate(() => {
    qa.match.players[0].stun = 0;
    qa.match.players[0].cd = 0;
  });
  await touch("touchStart", joy);
  await Promise.all([
    touch("touchStart", joy, action),
    touch("touchEnd", action),
  ]);
  console.log(
    "input",
    await page.evaluate(() => [qa.joy, qa.match.players[0].cd]),
  );
  assert(
    await page.evaluate(() => qa.joy.x > 0.6 && qa.match.players[0].cd > 0),
  );
  await touch("touchEnd");
  await page.waitForFunction(() => qa.joy.x === 0);
  const scale = await page.evaluate(() => visualViewport.scale);
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(400, 180);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => visualViewport.scale), scale);
  console.log("double tap scale", scale);
  // Isolate one stationary prop so gesture assertions do not race nearby bots.
  await page.evaluate(() => {
    const m = qa.match,
      p = m.players[0];
    m.next = 90;
    m.lastAction = m.time;
    for (const t of m.players) m.release(t);
    for (const t of m.all) if (!t.toy) m.world.removeBody(t.body);
    m.all = m.players.slice();
    for (const q of m.players.slice(1)) {
      q.at.set((q.id - 3) * 1.8, 0.38, -2.6);
      q.probe = null;
      q.think = 30;
      q.ax = q.az = 0;
      q.v.setZero();
    }
    p.at.set(0, 0.38, 0);
    m.pending = null;
    p.cd = p.stun = 0;
    p.v.setZero();
    m.add("eraser", 0.32, 0.2, 0);
  });
  await touch("touchStart", action);
  assert(
    await page.evaluate(() => qa.match.players[0].cd > 0 && !!qa.match.action),
  );
  await page.waitForFunction(
    () => qa.match.players[0].hold?.kind === "eraser",
    null,
    { timeout: 4000 },
  );
  await touch("touchStart", action, joy);
  await page.waitForFunction(
    () => qa.joy.x > 0.6 && qa.match.players[0].hold?.kind === "eraser",
  );
  await page.evaluate(() => {
    window.loadToThrow = qa.match.players[0].hold;
    window.throws = [];
    const m = qa.match;
    const release = m.release.bind(m);
    m.release = (p, power, lift) => {
      const q = p.hold;
      release(p, power, lift);
      if (q === window.loadToThrow)
        window.throws.push([!!q.launch, q.v.x, qa.joy.x]);
    };
  });
  await touch("touchEnd", action);
  await page.waitForFunction(
    () => !qa.match.players[0].hold && !qa.match.action,
    null,
    { timeout: 3000 },
  );
  const throws = await page.evaluate(() => window.throws);
  assert.equal(throws.length, 1);
  assert(throws[0][0] && throws[0][1] > 0 && throws[0][2] > 0.6);
  await touch("touchEnd");
  console.log("press, hold, aim with second finger, release passed");
  await page.waitForFunction(() => qa.match.canJump(qa.match.players[0]));
  await tap("#jump");
  await page.waitForFunction(() => qa.match.players[0].at.y > 0.7, null, {
    timeout: 3000,
  });
  await page.evaluate(() => {
    const p = qa.match.players[0];
    p.at.set(0, -0.02, 4.7);
    p.v.set(0, -3, 0);
  });
  await page.waitForFunction(
    () => document.querySelector("#jump").textContent === "오르기",
    null,
    { timeout: 4000 },
  );
  assert(await page.locator("#hit").isHidden());
  if (process.env.CAPTURE_EDGE)
    await page.screenshot({ path: "/tmp/edge.jpg" });
  await tap("#jump");
  await page.waitForFunction(
    () => {
      const p = qa.match.players[0];
      return !p.dead && p.z < 4.25 && qa.match.canJump(p);
    },
    null,
    { timeout: 15000 },
  );
  assert(await page.locator("#hit").isVisible());
  console.log("touch climb passed");
  await tap("#pause");
  await tap("#ok");
  await page.evaluate(() => {
    for (const p of qa.match.players.slice(1)) p.at.y = -1;
  });
  await page.waitForSelector("#modal:not([hidden])");
  assert.equal(await page.locator("#title").textContent(), "VICTORY");
  assert.match(await page.locator("#body").textContent(), /내 기록.*KO.*적중/);
  await tap("#ok");
  await page.waitForFunction(() => qa.match.live.length === 6);
  let memory = [];
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => qa.launch());
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
    memory.push(await page.evaluate(() => qa.info.memory.geometries));
  }
  console.log("restart geometries", memory);
  assert(Math.max(...memory) - Math.min(...memory) < 5);
  if (process.env.FULL_MATCH) {
    const [first, start] = await page.evaluate(() => {
      qa.match.bot = true;
      return [qa.info.render.frame, performance.now()];
    });
    await page.waitForFunction(
      () => qa.match.time > 12 || qa.match.done,
      null,
      { timeout: 180000 },
    );
    await page.screenshot({ path: "chaos.jpg" });
    await page.waitForFunction(() => qa.match.done, null, { timeout: 180000 });
    console.log(
      "full match",
      await page.evaluate(
        ([f, t]) => ({
          seconds: qa.match.time,
          fps: ((qa.info.render.frame - f) * 1000) / (performance.now() - t),
          rank: qa.match.players[0].rank,
        }),
        [first, start],
      ),
    );
    await page.screenshot({ path: "result.jpg" });
  }
  await page.evaluate(() => {
    qa.launch();
    qa.match.players[0].at.y = -1;
  });
  await page.waitForFunction(
    () => qa.match.players[0].dead && qa.match.time > 0.15,
  );
  assert(await page.evaluate(() => !document.querySelector("#hp, #track")));
  await page.evaluate(() => qa.launch(false));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "portrait.jpg" });
  assert.deepEqual(errors, []);
  console.log("passed");
} finally {
  await browser.close();
}

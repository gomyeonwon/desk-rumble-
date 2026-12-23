// Freeze only the physics clock between gestures to inspect sub-second moves on software WebGL.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 844, height: 390 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto((process.argv[2] || "http://127.0.0.1:8100/dist/") + "?qa");
  await page.locator("#start").tap();
  await page.waitForFunction(() => window.qa?.match?.time > 0);
  await page.evaluate(() => {
    const m = qa.match,
      [p, q] = m.players;
    for (const t of m.all.slice(2)) m.world.removeBody(t.body);
    m.players = m.all = [p, q];
    p.at.set(0, 0.37, 0);
    q.at.set(1.6, 0.37, 0);
    q.think = 90;
    m.face(p, 1, 0);
    const advance = m.step.bind(m);
    m.step = () => {};
    window.advance = (n) => {
      for (let i = 0; i < n; i++) advance();
    };
    window.advance(6);
  });
  await page.locator("#jump").tap();
  await page.evaluate(() => window.advance(10));
  await page.waitForFunction(
    () => document.querySelector("#tap").textContent === "날아차기",
  );
  await page.locator("#hit").tap();
  assert(
    await page.evaluate(
      () => qa.match.players[1].dazed && qa.match.players[0].move === "kick",
    ),
  );
  await page.evaluate(() => window.advance(5));
  await page.screenshot({ path: "/tmp/kick9.jpg" });
  await page.evaluate(() => {
    const m = qa.match,
      [p, q] = m.players;
    // Reset both the launch and the struck fighter for the grounded hold.
    p.cd = p.swing = p.stun = p.run = 0;
    p.jumped = p.missed = false;
    m.ragdoll(q, false);
    q.stun = q.immune = 0;
    q.dazed = false;
    q.body.quaternion.set(0, 0, 0, 1);
    q.body.angularVelocity.setZero();
    p.v.setZero();
    p.at.set(0, 0.37, 0);
    q.at.set(1, 0.37, 0);
    q.v.setZero();
    m.time = m.lastAction = 14;
    m.next = m.lucky.next = 90;
  });
  await page.keyboard.down("e");
  await page.evaluate(() => window.advance(22));
  assert(
    await page.evaluate(
      () => qa.match.players[0].hands?.length === 2 && qa.match.tilt > 0,
    ),
  );
  await page.waitForFunction(
    () => document.querySelector("#tap").textContent === "손 떼기",
  );
  await page.screenshot({ path: "/tmp/lift9.jpg" });
  await page.keyboard.up("e");
  assert(await page.evaluate(() => !qa.match.players[0].hands));
  await page.evaluate(() => {
    qa.launch();
  });
  await page.waitForFunction(() => qa.match.time > 0);
  await page.evaluate(() => {
    const m = qa.match,
      p = m.players[0];
    m.next = m.lucky.next = 90;
    const step = m.step.bind(m);
    m.step = () => {};
    window.advance = (n) => {
      for (let i = 0; i < n; i++) step();
    };
    m.lucky.orb = m.add("lucky", p.x, 0.45, p.z - 0.45);
    for (const q of m.players) q.think = 100;
  });
  await page.keyboard.down("e");
  await page.evaluate(() => window.advance(88));
  await page.waitForSelector("#fortune:not([hidden])");
  await page.screenshot({ path: "/tmp/charge9.jpg" });
  await page.evaluate(() => {
    window.advance(73);
    qa.match.lucky.spin.win = true;
    window.advance(75);
  });
  await page.waitForFunction(() => document.querySelector("#clock").hidden);
  await page.screenshot({ path: "/tmp/reach9.jpg" });
  await page.evaluate(() => window.advance(55));
  assert(await page.evaluate(() => !!qa.match.lucky.spin.origin));
  await page.screenshot({ path: "/tmp/win9.jpg" });
  await page.evaluate(() => window.advance(80));
  assert(await page.evaluate(() => !qa.match.lucky.spin));
  await page.keyboard.up("e");
  await page.evaluate(() => qa.launch());
  await page.waitForFunction(() => qa.match.time > 0);
  await page.evaluate(() => {
    const m = qa.match;
    const step = m.step.bind(m);
    window.advance = (n) => {
      for (let i = 0; i < n; i++) step();
    };
    m.step = () => {};
    for (const q of m.players) q.think = 100;
    m.players[0].at.set(-1, -1, 0);
    m.players[1].at.set(0.65, 0.38, 0);
    m.players[2].at.set(3, -1, 1);
    m.players[3].at.set(-3, -1, 1);
    window.advance(5);
  });
  await page.waitForSelector("#hit.inRange");
  await page.locator("#hit").tap();
  await page.evaluate(() => window.advance(22));
  await page.waitForFunction(
    () => document.querySelector("#tap").textContent === "매달림",
  );
  assert(
    await page.evaluate(
      () =>
        qa.match.players[0].link === qa.match.players[1] &&
        qa.match.players[2].at.y > 0,
    ),
  );
  await page.screenshot({ path: "/tmp/ghost9.jpg" });
  await page.evaluate(() => window.advance(80));
  assert(
    await page.evaluate(
      () => !qa.match.players[0].link && !qa.match.players[1].haunt,
    ),
  );
  console.log("three ghosts, touch attach and release OK");
  await page.locator("#help").tap();
  assert(
    await page.evaluate(
      () =>
        document.querySelector("#ok").getBoundingClientRect().bottom <
        innerHeight,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("touch kick, daze, two hands, tilt, throw and help OK");
} finally {
  await browser.close();
}

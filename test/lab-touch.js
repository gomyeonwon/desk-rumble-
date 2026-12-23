import { chromium } from "playwright";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const origin = process.argv[2] || "http://127.0.0.1:8100";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const landscape = { width: 844, height: 390 };
try {
  for (const name of ["physics", "photo"]) {
    const p = await browser.newPage({
      viewport: landscape,
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(origin + "/play/" + name + "-lab/?qa");
    if (name === "photo") {
      const file = await p.evaluate(
        () => document.createElement("canvas").toDataURL().split(",")[1],
      );
      await p.setInputFiles("#pick", {
        name: "blank.png",
        mimeType: "image/png",
        buffer: Buffer.from(file, "base64"),
      });
      await p.tap("#play", { timeout: 55000 });
    } else {
      await p.selectOption("#terrain", "round");
      await p.tap('[data-count="6"]');
    }
    await p.waitForFunction(() => lab.sim.time > 0.1);
    // Freeze physics so a ring-out cannot mask input counts on slow software GPUs.
    await p.evaluate(() => {
      lab.manual = true;
      window.counts = {
        grab: 0,
        drop: 0,
        jump: 0,
        click: 0,
        start: 0,
        end: 0,
        cancel: 0,
      };
      const me = lab.sim.rigs[0];
      for (const key of ["grab", "drop", "jump"]) {
        const original = me[key];
        me[key] = function (...args) {
          counts[key]++;
          return original.apply(this, args);
        };
      }
      for (const type of ["touchstart", "touchend", "pointercancel", "click"])
        document.addEventListener(type, (e) => {
          if (type === "click") counts.click++;
          else if (type === "pointercancel") counts.cancel++;
          else if (e.defaultPrevented) counts[type.slice(5)]++;
        });
    });
    const c = await p.context().newCDPSession(p);
    const touch = (type, ...touchPoints) =>
      c.send("Input.dispatchTouchEvent", { type, touchPoints });
    const point = async (sel, id, dx = 0) => {
      const b = await p.locator(sel).boundingBox();
      return { x: b.x + b.width / 2 + dx, y: b.y + b.height / 2, id };
    };
    const joy = await point("#joy", 1, 26),
      hold = await point("#hold", 2),
      jump = await point("#jump", 3);
    const surfaces = [hold, jump, { x: 420, y: 190, id: 4 }];
    for (const pt of surfaces) {
      console.log(
        name,
        await p.evaluate(({ x, y }) => {
          const path = [];
          for (let n = document.elementFromPoint(x, y); n; n = n.parentElement)
            path.push(
              (n.id || n.tagName) + "=" + getComputedStyle(n).touchAction,
            );
          return path;
        }, pt),
      );
      for (const gap of [100, 200, 300]) {
        await p.touchscreen.tap(pt.x, pt.y);
        await sleep(gap);
        await p.touchscreen.tap(pt.x, pt.y);
        assert.equal(await p.evaluate(() => visualViewport.scale), 1);
      }
    }
    assert.deepEqual(await p.evaluate(() => counts), {
      grab: 6,
      drop: 6,
      jump: 6,
      click: 0,
      start: 18,
      end: 18,
      cancel: 0,
    });
    await touch("touchStart", joy, hold, jump);
    assert.deepEqual(await p.evaluate(() => lab.inputs), {
      held: true,
      moving: true,
    });
    await touch("touchCancel");
    assert.deepEqual(await p.evaluate(() => lab.inputs), {
      held: false,
      moving: false,
    });
    assert.equal(await p.evaluate(() => counts.cancel), 3);
    for (const size of [{ width: 390, height: 844 }, landscape]) {
      await p.setViewportSize(size);
      await p.tap("#jump");
      assert.equal(await p.evaluate(() => visualViewport.scale), 1);
    }
    assert.equal(await p.evaluate(() => counts.jump), 9);
    await p.evaluate(() => (window.before = lab.sim));
    await p.tap("#reset");
    assert(await p.evaluate(() => before !== lab.sim));
    await p.tap("#hold");
    assert.equal(await p.evaluate(() => lab.inputs.held), false);
    if (name === "photo") {
      await p.tap("#change");
      assert(await p.isVisible("#studio"));
    }
    assert.deepEqual(errors, []);
    console.log(name, "passed");
    await p.close();
  }
} finally {
  await browser.close();
}

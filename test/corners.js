// Point this at a staged build served with python3 -m http.server 8211 --directory public/play
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import * as sim from "../src/sim.js";
// Keep this check usable if the timing commit is reverted on its own.
const { X, Z, shrinkStart = 45, floorEnd = 72 } = sim;
const dir = process.argv[2] || "dist/corners";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: {
      width: Number(process.argv[3] || 844),
      height: Number(process.argv[4] || 390),
    },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    let state = 71;
    Math.random = () =>
      (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  });
  await page.goto("http://127.0.0.1:8211/?qa");
  await page.locator("#colors button:nth-child(2)").tap();
  await page.locator("#start").tap();
  await page.waitForFunction(() => window.qa?.match?.time > 0);
  await page.evaluate(() => {
    const m = qa.match;
    // Keep six fighters and normal HUD. Stop physics, let the real camera follow.
    m.step = () => {};
    for (const p of m.players) {
      p.v.setZero();
      p.at.y = 0.37;
    }
  });
  for (const [name, x, z] of [
    ["bottom-right", X, Z],
    ["bottom-left", -X, Z],
    ["top-left", -X, -Z],
    ["top-right", X, -Z],
  ]) {
    await page.evaluate(
      ([x, z]) => {
        window.stable = 0;
        window.prevX = undefined;
        const p = qa.match.players[0];
        p.at.set(x, 0.37, z);
        p.dx = 0;
        p.dz = -1;
      },
      [x, z],
    );
    await page.waitForFunction(() => {
      const marker = document.querySelector("#you");
      const current = marker.getBoundingClientRect();
      const d = Math.hypot(
        current.x - (window.prevX ?? 0),
        current.y - (window.prevY ?? 0),
      );
      window.prevX = current.x;
      window.prevY = current.y;
      window.stable = d < 0.12 ? (window.stable ?? 0) + 1 : 0;
      return window.stable >= 5;
    });
    await page.screenshot({ path: dir + "/" + name + ".png" });
    const [marker, ...controls] = await page.evaluate(() => {
      const rect = (id) => {
        const { x, y, width, height } = document
          .querySelector(id)
          .getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      };
      return ["#you", "#hit", "#jump", "#stick"].map(rect);
    });
    console.log(name, marker, controls);
    // The YOU marker projects above and a little farther out than the
    // stationary fighter. Reserve extra space for the wings and idle movement.
    const [mx, my, mw] = marker;
    const h = page.viewportSize().height;
    const xCenter = mx + mw / 2;
    const pad = h * 0.14;
    for (const [x, y, w, height] of controls) {
      assert(
        xCenter + pad < x ||
          xCenter - pad > x + w ||
          my + h * 0.31 < y ||
          my > y + height,
        name + " overlaps a control",
      );
    }
  }
  for (const time of [
    0,
    shrinkStart - 0.01,
    shrinkStart,
    shrinkStart + 1.99,
    shrinkStart + 2,
    45,
    floorEnd,
  ]) {
    const seconds = Math.ceil(floorEnd - time);
    const clock = [Math.floor(seconds / 60), seconds % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    const banner =
      time >= shrinkStart && time < shrinkStart + 2 ? "책상 축소" : "";
    await page.evaluate((t) => {
      qa.match.time = t;
    }, time);
    await page.waitForFunction(
      ([text, msg]) =>
        document.querySelector("#clock").textContent === text &&
        document.querySelector("#alert").textContent === msg,
      [clock, banner],
      { timeout: 5000 },
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

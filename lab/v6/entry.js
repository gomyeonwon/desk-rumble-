import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const base = process.argv[2] || "http://127.0.0.1:8100";
  await p.goto(base + "/play/lab-versions/");
  await p.tap('a[href="../physics-lab-v6/"]');
  await p.waitForURL(base + "/play/physics-lab-v6/");
  await p.selectOption("#terrain", "round");
  await p.tap('[data-count="2"]');
  await p.keyboard.down("d");
  await p.keyboard.down("Space");
  await p.waitForSelector("#hold.loaded", { timeout: 20000 });
  await p.screenshot({ path: "lab/v6/entry.jpeg" });
  await p.keyboard.up("Space");
  await p.keyboard.up("d");
  await p.tap('[data-count="6"]');
  await p.tap("#reset");
  assert.equal(
    await p.locator('[data-count="6"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(errors, []);
  console.log(p.url(), "pass");
} finally {
  await browser.close();
}

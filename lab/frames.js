import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const p = await b.newPage({
  viewport: { width: 640, height: 360 },
  hasTouch: true,
  isMobile: true,
});
await p.goto((process.argv[2] ?? "http://127.0.0.1:8100/dist-lab/") + "?qa");
if (process.argv[3]) await p.selectOption("#terrain", process.argv[3]);
await p.locator('[data-count="6"]').tap();
await p.waitForFunction(() => lab.sim.time > 0.4);
console.log(
  "6 rigs, mean/p95 frame ms",
  await p.evaluate(async () => {
    const t = [];
    for (let i = 0; i < 41; i++)
      t.push(await new Promise(requestAnimationFrame));
    return [
      (t[40] - t[0]) / 40,
      t
        .slice(1)
        .map((v, i) => v - t[i])
        .sort((a, b) => a - b)[37],
    ];
  }),
);
await b.close();

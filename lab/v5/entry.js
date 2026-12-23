import { writeFileSync } from "node:fs";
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
  await p.tap('[href="../physics-lab-v5/"]');
  await p.waitForURL("**/physics-lab-v5/");
  await p.selectOption("#terrain", "bridge");
  await p.tap('[data-count="6"]');
  await p.tap("#jump");
  await p.tap("#reset");
  await p.tap('nav a[href="../physics-lab-v4/"]');
  await p.waitForURL("**/physics-lab-v4/");
  await p.tap('nav a[href="../lab-versions/"]');
  await p.waitForURL("**/lab-versions/");
  const trace = [];
  for (const version of ["v4", "v5"]) {
    await p.goto("http://127.0.0.1:8100/play/physics-lab-" + version + "/?qa");
    await p.evaluate(() => {
      lab.manual = true;
      window.setup = (id) => {
        document.querySelector("#terrain").value = id;
        document.querySelector('[data-count="2"]').click();
        const l = lab.sim;
        for (let n = 0; n < (id === "hill" ? 46 : 48); n++)
          l.tick({ x: 1 }, [{ x: -1 }]);
        lab.draw(1 / 60);
        window.old = l;
        window.vel = () =>
          l.rigs.flatMap((r) => r.parts.flatMap((p) => p.velocity.toArray()));
      };
    });
    const c = await p.context().newCDPSession(p);
    const box = await p.locator("#hold").boundingBox();
    const touch = (type) =>
      c.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchStart"
            ? [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]
            : [],
      });
    for (const id of ["round", "bridge", "hill"]) {
      await p.evaluate((id) => setup(id), id);
      await touch("touchStart");
      for (const n of [
        0, 36, 54, 60, 72, 84, 90, 120, 144, 150, 174, 186, 198, 210, 228, 240, 252, 270, 300, 330, 390,
      ]) {
        if (n === 330) await touch("touchEnd");
        const state = await p.evaluate(
          ({ id, n }) => {
            const l = lab.sim,
              [a, b] = l.rigs;
            if (!n) b.grab();
            if (n === 330) b.drop(true);
            while (
              !l.result &&
              Math.round(l.time * 60) < (id === "hill" ? 46 : 48) + n
            )
              l.tick({}, [{}]);
            lab.draw(1 / 60);
            return {
              held: lab.inputs.held,
              label: document.querySelector("#hold").textContent,
              rigs: l.rigs.map((r) => ({
                load: !!r.load,
                state: r.state,
                tilt: r.tilt,
                release: r.lastRelease,
              })),
            };
          },
          { id, n },
        );
        trace.push({ version, id, n, ...state });
        if (n <= 300) {
          assert(state.held);
          assert(
            state.rigs.every((r) => r.load === (version === "v5" || n <= 144)),
          );
        } else assert(!state.held && state.rigs.every((r) => !r.load));
        if (id === "round" || [60, 150, 240, 300].includes(n))
          await p.screenshot({
            path: "lab/v5/" + version + "-" + id + "-" + n + ".jpeg",
            quality: 82,
          });
      }
    }
    if (version === "v5")
      for (const mode of ["cancel", "blur", "reset", "slip", "throw"]) {
        await p.evaluate(() => setup("round"));
        await touch("touchStart");
        const before = await p.evaluate((mode) => {
          const [a, b] = old.rigs;
          if (!a.grip) throw Error("no grip");
          if (mode === "reset" || mode === "slip") b.grab();
          if (mode === "slip")
            for (let i = 0; i < 45; i++) old.tick({ x: -1 }, [{ x: 1 }]);
          if (mode === "throw") for (let i = 0; i < 22; i++) old.tick({}, [{}]);
          lab.draw(1 / 60);
          return vel();
        }, mode);
        if (mode === "slip") {
          assert.equal(await p.locator("#hold").textContent(), "놓침");
          await p.screenshot({ path: "lab/v5/slip.jpeg" });
        }
        if (mode === "blur")
          await p.evaluate(() => window.dispatchEvent(new Event("blur")));
        if (mode === "reset")
          await p.evaluate(() => document.querySelector("#reset").click());
        await touch(mode === "cancel" ? "touchCancel" : "touchEnd");
        const after = await p.evaluate(() => ({
          vel: vel(),
          clean:
            old.world.constraints.length === 10 &&
            old.rigs.every((r) => !r.load && !r.pair) &&
            !lab.inputs.held,
          reason: old.rigs[0].lastRelease?.reason,
        }));
        assert(after.clean);
        if (mode === "throw") assert.notDeepEqual(before, after.vel);
        else assert.deepEqual(before, after.vel);
        trace.push({ mode, reason: after.reason, clean: after.clean });
      }
    await c.detach();
  }
  assert.deepEqual(errors, []);
  writeFileSync("lab/v5/touch.json", JSON.stringify(trace));
} finally {
  await browser.close();
}

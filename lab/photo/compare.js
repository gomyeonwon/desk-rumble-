import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
const p = await b.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
const errors = [];
p.on("console", (m) => {
  if (m.text().startsWith("probes")) console.log(m.text());
});
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (
    r.method() !== "GET" ||
    !/^blob:|^data:|^http:\/\/127\.0\.0\.1:8100\/play\/photo-lab\//.test(
      r.url(),
    )
  )
    errors.push("request");
});
try {
  await p.goto(
    "http://127.0.0.1:8100/play/photo-lab/?qa" +
      (process.env.GPU ? "&gpu" : ""),
  );
  const old = process.argv[2] === "before";
  for (const file of [
    "face.jpg",
    "lie.png",
    "stand.png",
    "cup.png",
    "bird.jpg",
  ]) {
    await p.setInputFiles(
      "#pick",
      (process.env.SAMPLES || "/tmp") + "/" + file,
    );
    await p.waitForSelector("#review", { timeout: 55000 });
    const report = await p.innerText("#report");
    console.log(file, report);
    assert(!report.includes("평면 대체"));
    if (old)
      await p.evaluate(() => {
        const scene = lab.visuals[0].handle.parent;
        scene.traverse((o) => {
          if (o.material?.map === lab.sim.map.texture) {
            o.material.map = null;
            o.material.color.setHex(0x649da4);
            o.material.needsUpdate = true;
          }
        });
        lab.draw(0);
      });
    else await p.tap("#texture");
    const shot = async (label) =>
      p.screenshot({
        path: "dist-lab/" + file.split(".")[0] + "-" + label + ".png",
      });
    await shot(old ? "before" : "after");
    if (!old) {
      await p.tap("#debug");
      await shot("debug");
      await p.tap("#debug");
    }
    console.log(
      await p.evaluate(() => {
        const m = lab.sim.map,
          h = m.vertices.map((v) => v.y).sort((a, b) => a - b);
        let slope = 0,
          area = 0;
        for (const f of m.faces) {
          const [a, b, c] = f.map((i) => m.vertices[i]);
          area +=
            Math.abs((a.x - b.x) * (a.z - c.z) - (a.x - c.x) * (a.z - b.z)) / 2;
          const x = (a.x + b.x + c.x) / 3,
            z = (a.z + b.z + c.z) / 3;
          if (
            Math.abs(m.height(x, z) - (a.y + b.y + c.y) / 3) > 1e-5 ||
            !m.boundary({ x, z }).inside
          )
            throw Error("mesh");
          slope = Math.max(slope, Math.hypot(m.slope(x, z), m.slopeZ(x, z)));
        }
        const run = (start, dir, climb = false, delay = 0) => {
          const sim = new lab.sim.constructor(1, { ...m, spawns: [start] });
          const r = sim.rigs[0],
            p = r.base.position;
          let hit = false,
            hung = false,
            recovered = false;
          for (let i = 0; i < 420 && !sim.result; i++) {
            sim.tick(i < 25 || (hung && climb) ? {} : dir);
            if (
              sim.world.contacts.some((c) =>
                sim.desk.shapes
                  .slice(1)
                  .some((sh) => sh === c.si || sh === c.sj),
              )
            )
              hit = true;
            if (r.anchor && !hung) {
              hung = true;
              if (climb) {
                for (let j = 0; j < delay; j++) sim.tick({});
                r.jump();
              }
            }
            if (hung && climb && r.grounded && m.boundary(p).inside) {
              recovered = true;
              break;
            }
          }
          return [p.x.toFixed(2), p.z.toFixed(2), hit, hung, recovered, r.out];
        };
        const [x, z] = m.spawns[0],
          near = m.boundary({ x, z }).point;
        const motion = run([x, z], { x: 1 });
        const climb = run([x, z], { x: near.x - x, z: near.z - z }, true);
        const settled = run([x, z], { x: near.x - x, z: near.z - z }, true, 48);
        const block = m.blocks.map(([a, b, w]) =>
          run([a - w - 0.65, b], { x: 1 }),
        );
        const minEdge = Math.min(
          ...m.spawns.map(([x, z]) => m.boundary({ x, z }).dist),
        );
        const minPair = Math.min(
          ...m.spawns.flatMap(([x, z], i) =>
            m.spawns.slice(i + 1).map(([a, b]) => Math.hypot(x - a, z - b)),
          ),
        );
        if (minEdge < 0.75 || minPair < 1.5 || m.spawns.length !== 6)
          throw Error("spawn");
        if (m.steer && (!climb[4] || !settled[4] || block.some((b) => !b[2])))
          throw Error("recovery or contact");
        console.log(
          "probes",
          JSON.stringify({ motion, climb, settled, block, minEdge, minPair }),
        );
        return {
          area,
          vertices: m.rim.length,
          h: [h[0], h[h.length >> 1], h.at(-1)],
          degrees: (Math.atan(slope) * 180) / Math.PI,
          blocks: m.blocks,
          spawn: m.spawns,
          walk: m.walk,
          corner: m.boundary({ x: 3, z: 2 }).inside,
        };
      }),
    );
    await p.tap("#play");
    await p.waitForFunction(() => lab.sim.time > 0.1);
    const times = await p.evaluate(async () => {
      const a = [];
      for (let i = 0; i < 41; i++)
        a.push(await new Promise(requestAnimationFrame));
      lab.manual = true;
      return a
        .slice(1)
        .map((t, i) => t - a[i])
        .sort((a, b) => a - b);
    });
    console.log(
      "p95",
      times[37],
      await p.evaluate(() => {
        const l = lab.sim;
        for (let i = 0; i < 2710 && !l.result; i++) l.tick({});
        if (
          !l.result ||
          l.rigs.some((r) => !Number.isFinite(r.base.position.length()))
        )
          throw Error("match");
        return [
          l.result,
          l.time,
          l.rigs.filter((r) => r.out).length,
          lab.renderer.info.memory,
          performance.memory.usedJSHeapSize,
        ];
      }),
    );
    await p.tap("#reset");
    await p.evaluate(() => (lab.manual = false));
    await p.tap("#change");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}

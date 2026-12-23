import { floorEnd, Match } from "../src/sim.js";
import assert from "node:assert/strict";
const rounds = Number(process.argv[2] || 30);
const seed = Number(process.argv[3] || 17);
const original = Math.random;
try {
  for (const night of [false, true]) {
    let shots = 0,
      hits = 0,
      stuck = 0,
      duration = 0,
      drought = 0,
      first = 0,
      instant = 0,
      maxHold = 0,
      falls = 0;
    const wins = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < rounds; i++) {
      let state = i + seed;
      Math.random = () =>
        (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
      const m = new Match(true, night);
      const active = new Map(),
        timers = new Map(),
        picked = new Map(),
        samples = new Map();
      let last = 0,
        lost = false;
      while (!m.done) {
        m.step();
        for (const [type, p, item] of m.events) {
          if (type === "throw" && !item.toy) {
            shots++;
            if (picked.get(p) === m.time) instant++;
            active.set(item, { thrower: p, time: m.time });
          }
          if (type === "grab") {
            picked.set(p, m.time);
            active.delete(p.hold);
          }
          if (type === "hit" || type === "out") {
            drought = Math.max(drought, m.time - last);
            last = m.time;
          }
          if (type === "hit" && active.has(item)) {
            const shot = active.get(item);
            if (m.time - shot.time < 0.85 && p !== shot.thrower) {
              hits++;
              active.delete(item);
            }
          }
          if (type === "out") {
            if (!lost) {
              first += m.time;
              lost = true;
            }
            assert(p.at.y < -0.6, "Elimination without a fall");
            falls++;
          }
        }
        for (const p of m.live) {
          if (p.owner) {
            if (!timers.has(p)) timers.set(p, m.time);
            maxHold = Math.max(maxHold, m.time - timers.get(p));
          } else timers.delete(p);
          if (p.owner || p.stun > 0 || p.swing > 0 || p.hold) {
            samples.delete(p);
            continue;
          }
          const probe = samples.get(p);
          if (!probe || Math.hypot(probe.x - p.x, probe.z - p.z) > 0.45)
            samples.set(p, { x: p.x, z: p.z, t: m.time });
          else if (m.time - probe.t > 2) {
            if (process.env.TRACE)
              console.log(
                i + seed,
                night,
                p.id,
                m.time.toFixed(1),
                [p.x, p.at.y, p.z, p.ax, p.az]
                  .map((v) => v.toFixed(1))
                  .join(","),
                m.all
                  .filter(
                    (t) => t !== p && Math.hypot(p.x - t.x, p.z - t.z) < 2,
                  )
                  .map((t) => t.kind),
              );
            stuck++;
            samples.delete(p);
          }
        }
        assert(m.time < floorEnd + 4);
      }
      assert(m.players.reduce((sum, p) => sum + p.kos, 0) <= 6 - m.live.length);
      assert(m.players.every((p) => p.hits >= p.kos));
      if (m.winner) wins[m.winner.id]++;
      duration += m.time;
    }
    assert.equal(instant, 0);
    assert(maxHold < 1.5);
    if (night && rounds === 1 && seed === 51) {
      assert.equal(stuck, 0);
      assert(drought < 6, "Finalists stuck behind books");
    }
    console.log({
      night,
      rounds,
      shots,
      hits,
      instant,
      rate: (hits / shots).toFixed(3),
      stuck,
      maxHold: maxHold.toFixed(2),
      maxQuiet: drought.toFixed(2),
      mean: (duration / rounds).toFixed(2),
      first: (first / rounds).toFixed(2),
      falls,
      wins,
    });
  }
} finally {
  Math.random = original;
}

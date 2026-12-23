// Use an identical list of seeds and alternating arenas for each revision.
// Run with "node test/compare.js > games.csv" in each checkout.
import * as sim from "../src/sim.js";
import assert from "node:assert/strict";
const random = Math.random;
try {
  console.log(
    "seed,night,seconds,shrank,reached39,orbs,orb39,blasts,directOut,nearOut",
  );
  for (let seed = 1; seed <= 300; seed++) {
    let state = seed;
    Math.random = () =>
      (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
    const night = seed % 2 === 0;
    const m = new sim.Match(true, night);
    let shrank = false,
      blasts = 0,
      orbs = 0,
      orb39 = 0,
      direct = 0,
      near = 0,
      last = -Infinity;
    const hits = new WeakSet();
    const blast = m.lucky.blast.bind(m.lucky);
    // Tag only new hit records created inside blast. A subsequent hit or grab
    // replaces that record, while a ledge catch may extend its attribution.
    m.lucky.blast = (game, spin) => {
      const previous = m.players.map((p) => p.lastHit);
      blast(game, spin);
      m.players.forEach((p, i) => {
        if (
          p.lastHit &&
          p.lastHit !== previous[i] &&
          p.lastHit.by === spin.caster
        )
          hits.add(p.lastHit);
      });
    };
    while (!m.done) {
      m.step();
      // Original 0.9.1 has no exported floorEnd.
      assert(m.time < (sim.floorEnd ?? 72) + 4);
      if (m.scale < 1) shrank = true;
      for (const [type, p, by] of m.events) {
        if (type === "chime" && by === 960) {
          orbs++;
          if (m.time >= 39) orb39++;
        }
        if (type === "blast") {
          blasts++;
          last = m.time;
        }
        if (type === "out") {
          assert(p.at.y < -0.6);
          if (by && hits.has(p.lastHit)) direct++;
          if (m.time - last <= 2.25) near++;
        }
      }
    }
    console.log(
      [
        seed,
        +night,
        m.time.toFixed(5),
        +shrank,
        +(m.time >= 39),
        orbs,
        orb39,
        blasts,
        direct,
        near,
      ].join(","),
    );
  }
} finally {
  Math.random = random;
}

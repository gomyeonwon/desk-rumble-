// Compare two tables under the same reproducible series of starting seeds.
import { floorEnd, Match, names } from "../src/sim.js";
import assert from "node:assert/strict";
const original = Math.random;
const rounds = Number(process.argv[2] || 50);
try {
  for (const night of [false, true]) {
    const wins = Object.fromEntries(
      [...names, "draw"].map((name) => [name, 0]),
    );
    let elapsed = 0,
      first = 0,
      falls = 0,
      breaks = 0,
      duck = 0;
    for (let i = 0; i < rounds; i++) {
      let state = i + 17;
      Math.random = () =>
        (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
      const m = new Match(true, night);
      let lost = false,
        seen = false;
      while (!m.done) {
        m.step();
        if (!seen && m.all.some((p) => p.kind === "duck")) {
          duck++;
          seen = true;
        }
        for (const [type, p] of m.events) {
          if (type !== "out") continue;
          if (!lost) {
            first += m.time;
            lost = true;
          }
          if (p.at.y < -0.6) falls++;
          else breaks++;
        }
        assert(m.time < floorEnd + 4);
      }
      wins[names[m.winner?.id] || "draw"]++;
      elapsed += m.time;
    }
    console.log({
      night,
      rounds,
      meanSeconds: elapsed / rounds,
      meanFirstOut: first / rounds,
      falls,
      breaks,
      duck,
      wins,
    });
  }
} finally {
  Math.random = original;
}

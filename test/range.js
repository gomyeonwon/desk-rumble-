// Fixed shooting lane, both standing and crossing targets.
import { Match, botSpeed } from "../src/sim.js";
import assert from "node:assert/strict";
const original = Math.random;
let state = 315;
Math.random = () =>
  (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
try {
  let total = 0,
    hits = 0;
  for (const kind of ["pencil", "eraser", "ball", "phone", "mug", "orange"]) {
    let row = {};
    for (const distance of [2, 3, 4, 5]) {
      row[distance] = 0;
      for (const lateral of [-0.9, 0, 0.9]) {
        const m = new Match();
        const [p, q] = m.players;
        for (const t of m.all.slice(2)) m.world.removeBody(t.body);
        m.all = m.players = [p, q];
        p.at.set(-2.5, 0.37, 0);
        q.at.set(p.x + distance, 0.37, 0);
        q.think = 100;
        q.az = lateral;
        q.v.z = lateral * botSpeed;
        m.face(p, 1, 0);
        const item = m.add(kind, p.x + 0.4, 0.6, 0);
        m.grab(p, item);
        m.step();
        m.command(true);
        assert(!p.hold);
        total++;
        for (let j = 0; j < 46; j++) {
          m.step();
          if (
            m.events.some(
              ([type, victim, cause]) =>
                type === "hit" && victim === q && cause === item,
            )
          ) {
            hits++;
            row[distance]++;
            break;
          }
        }
      }
    }
    console.log(kind, row);
  }
  console.log({ total, hits });
  assert(hits >= 58, "Throw accuracy regressed on the fixed lane");
} finally {
  Math.random = original;
}

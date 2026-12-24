// Simulate one press against the default second-player bot, with
// joystick paths timed relative to first contact. No bot overrides.
import { Lab as V5 } from "../v5/world.js";
import { Lab as V6 } from "./world.js";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const rows = [];
for (const [v, Lab] of [
  ["v5", V5],
  ["v6", V6],
])
  for (const id of ["round", "bridge", "hill"])
    for (const path of ["rest", "push", "reverse", "turn"]) {
      const l = new Lab(2, id, 28),
        [a, b] = l.rigs;
      const row = {
        v,
        id,
        path,
        mutual: 0,
        bothDown: 0,
        held: 0,
        peak: 0,
        trace: [],
      };
      for (let i = 0; i < 480 && !l.result; i++) {
        if (
          row.first !== undefined &&
          v === "v6" &&
          !a.load &&
          i - row.first < 300
        ) {
          a.grab(false, b.chest);
          if (a.load) row.reconnected = true;
        }
        if (row.first === undefined) {
          a.grab();
          if (a.load) row.first = i;
        }
        const dt = i - (row.first ?? i);
        const input =
          row.first === undefined || path === "push"
            ? { x: 1 }
            : path === "reverse"
              ? { x: -1 }
              : path === "turn"
                ? { x: Math.cos(dt / 20), z: Math.sin(dt / 20) }
                : {};
        if (dt === 300) a.drop(!row.reconnected);
        l.tick(input);
        if (a.load) row.held++;
        else if (row.first !== undefined && row.reason === undefined)
          row.reason =
            a.lastRelease?.reason ?? (dt >= 144 ? "timeout" : "lost");
        if (a.load && b.load) row.mutual++;
        if (a.pair && a.state === "down" && b.state === "down") row.bothDown++;
        if (i % 12 === 0)
          row.trace.push([
            i,
            !!a.load,
            !!b.load,
            a.state,
            b.state,
            a.pair?.tension,
          ]);
        row.peak = Math.max(row.peak, a.pair?.tension || 0);
        if (dt > 360) break;
      }
      assert(row.peak <= 23.00001);
      row.result = l.result;
      console.log(
        v,
        id,
        path,
        row.first,
        row.held,
        row.reason,
        row.mutual,
        row.bothDown,
        l.result || "",
      );
      rows.push(row);
    }
writeFileSync("lab/v6/player.json", JSON.stringify(rows));

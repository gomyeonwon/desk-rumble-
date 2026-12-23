import assert from "node:assert/strict";
import { Match } from "../src/sim.js";
const original = Math.random;
try {
  for (const win of [true, false]) {
    const m = new Match();
    for (const q of m.all.slice(3)) m.world.removeBody(q.body);
    m.players = m.all = m.players.slice(0, 3);
    const [p, q, r] = m.players;
    p.at.set(-1, 0.37, 0);
    q.at.set(1.6, 0.37, 0);
    r.at.set(6, 0.37, 0);
    q.think = r.think = 100;
    m.next = 80;
    m.lucky.next = 0;
    m.time = m.lastAction = 0;
    Math.random = () => 0.4;
    m.step();
    const orb = m.lucky.orb;
    assert(orb);
    orb.at.set(-1, 0.42, 0.75);
    m.command(true);
    assert(p.hold === orb);
    const run = (n) => {
      for (let i = 0; i < n; i++) {
        q.probe = r.probe = null;
        m.step();
      }
    };
    run(100);
    m.hit(p, 0, 0, 0, 2, undefined, q);
    assert(!orb.owner && !m.lucky.spin);
    run(30);
    orb.at.set(p.x, 0.42, p.z + 0.75);
    m.command(true);
    run(140);
    assert(orb.owner === p && !m.lucky.spin);
    Math.random = () => (win ? 0.5999 : 0.6);
    run(6);
    assert(m.lucky.spin && !m.lucky.orb && !orb.body.world && !p.hold);
    run(37);
    assert.equal(m.lucky.spin.locked, 1);
    run(34);
    assert.equal(m.lucky.spin.locked, 2);
    run(42);
    assert.equal(m.lucky.spin.locked, 3);
    assert.equal(!!m.lucky.spin.origin, win);
    assert.equal(!!q.dazed, win);
    assert(!q.dead && !r.dead && !r.dazed);
    assert.equal(p.hits, win ? 1 : 0);
    run(88);
    assert(!m.lucky.spin);
  }
  const m = new Match();
  Math.random = () => 0.95;
  for (const t of [9, 24, 39]) {
    m.time = t;
    m.lucky.update(m);
    assert.equal(m.lucky.orb?.born, t);
    m.world.removeBody(m.lucky.orb.body);
    m.lucky.orb = null;
  }
  m.time = 54;
  m.lucky.update(m);
  assert.equal(m.lucky.orb, null);
  const busy = new Match();
  busy.time = 9;
  busy.lucky.update(busy);
  const first = busy.lucky.orb;
  busy.time = 24;
  busy.lucky.update(busy);
  assert.equal(busy.lucky.orb, first);
  const [caster, victim] = m.players;
  caster.at.set(0, 0.37, 0);
  victim.at.set(2, 0.37, 0);
  m.time = 24;
  m.lucky.blast(m, { caster });
  assert(Math.abs(victim.v.x - (20 - 1.25 * 2) * (0.38 + 24 * 0.011)) < 1e-6);
  m.lucky.spin = { caster: m.players[1], start: 24, locked: 1, win: true };
  m.players[1].dead = true;
  m.lucky.update(m);
  assert(!m.lucky.spin);
  console.log(
    "lucky spawn, interruption, countdown, reels, hit radius, miss, removal and caster elimination passed",
  );
} finally {
  Math.random = original;
}

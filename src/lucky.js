// All timing runs on the physics clock, including when a match is paused.
export const chargeTime = 2.4,
  stops = [0.6, 1.12, 1.86],
  blastRadius = 6.5;
export class Lucky {
  next = 9;
  orb = null;
  spin = null;
  update(m) {
    const t = m.time;
    if (t >= this.next && this.next < 45) {
      this.next += 15;
      if (!this.orb && !this.spin && Math.random() < 0.55) {
        this.orb = m.add(
          "lucky",
          (Math.random() - 0.5) * 5,
          3.5,
          (Math.random() - 0.5) * 2.5,
        );
        this.orb.born = t;
        m.events.push(["chime", this.orb, 960]);
      }
    }
    const orb = this.orb;
    if (orb?.dead) this.orb = null;
    else if (orb?.owner && t - orb.since >= chargeTime) {
      const caster = orb.owner;
      m.release(caster);
      orb.dead = true;
      m.world.removeBody(orb.body);
      this.orb = null;
      this.spin = { caster, start: t, locked: 0, win: Math.random() < 0.6 };
      m.events.push(["chime", caster, 1150]);
    }
    const s = this.spin;
    if (!s) return;
    const age = t - s.start;
    if (age > 3.25 || (s.caster.dead && s.locked < 3)) {
      this.spin = null;
      return;
    }
    while (s.locked < 3 && age >= stops[s.locked]) {
      s.locked++;
      m.events.push([
        "chime",
        s.caster,
        [0, 1300, 1720, s.win ? 2100 : 260][s.locked],
      ]);
      if (s.locked === 3 && s.win) this.blast(m, s);
    }
  }
  blast(m, s) {
    const p = s.caster;
    s.origin = { x: p.x, z: p.z, y: p.at.y };
    if (p.owner) m.release(p.owner);
    p.stun = 0;
    p.dazed = false;
    p.immune = 0.86;
    const targets = m.all.filter(
      (q) =>
        q !== p && !q.dead && Math.hypot(q.x - p.x, q.z - p.z) < blastRadius,
    );
    for (const q of targets) if (q.owner) m.release(q.owner);
    for (const q of targets) {
      const x = q.x - p.x,
        z = q.z - p.z,
        d = Math.hypot(x, z);
      const force = 16 - 1.25 * d;
      if (q.toy) m.hit(q, x || 0.01, z, force, 42, undefined, p);
      else {
        q.body.wakeUp();
        q.v.set((force * x) / (d || 1), 5, (force * z) / (d || 1));
        q.body.angularVelocity.set(6, 4, 8);
        q.source = p;
        q.safe = 0.6;
        q.launch = { by: p, until: m.time + 0.85 };
      }
    }
    m.events.push(["blast", p]);
  }
}

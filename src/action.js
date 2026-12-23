// One live human press. All timings use the same clock as the physics world.
export const grabDelay = 0.22;
const clamp = (x, limit) => Math.max(-limit, Math.min(limit, x));
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const distance = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const moving = ({ x, z }) => Math.hypot(x, z) > 0.2;

function available(p, q) {
  return (
    q !== p &&
    !q.owner &&
    !q.hold &&
    !q.dead &&
    !q.ledge &&
    q.body.mass <= 2 &&
    Math.abs(q.at.y - p.at.y) < 1.3 &&
    q.at.y > -0.1 &&
    !(q.source === p && q.safe > 0)
  );
}

// Prefer the stick direction, then distance. A close orb keeps its priority.
function pick(p, all, input) {
  let best,
    score = Infinity;
  for (const q of all) {
    if (!available(p, q)) continue;
    const d = distance(p, q);
    if (d > 1.54) continue;
    const dot = ((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) / (d || 1);
    if (moving(input) && dot < -0.35 && d > 0.88) continue;
    const cost =
      d - dot * (moving(input) ? 0.72 : 0.21) - (q.kind === "lucky" ? 2 : 0);
    if (cost < score) {
      score = cost;
      best = q;
    }
  }
  return best;
}

// Use a narrow cone for deliberate throws. Aim once, never steer in flight.
export function throwTarget(m, p) {
  let target,
    score = Infinity;
  for (const q of m.live) {
    if (q === p || q.owner || Math.abs(q.at.y - p.at.y) >= 1.4) continue;
    const d = distance(p, q);
    const dot = ((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) / (d || 1);
    if (d >= 6 || dot < 0.92) continue;
    const cost = (1 - dot) * 32 + d * 0.35;
    if (cost < score) {
      score = cost;
      target = q;
    }
  }
  return target;
}

export function aimThrow(m, p, target, lead) {
  const heading = Math.atan2(p.dz, p.dx);
  const aim = Math.atan2(
    target.z - p.z + target.v.z * lead,
    target.x - p.x + target.v.x * lead,
  );
  const angle = heading + clamp(wrap(aim - heading), 0.35);
  m.face(p, Math.cos(angle), Math.sin(angle));
}

export class Action {
  constructor(m, p, input) {
    this.start = m.time;
    this.directed = moving(input);
    this.turn = 0;
    this.cooldowns = new Map();
    if (this.directed && p.swing <= 0) m.face(p, input.x, input.z);
    this.preferred = pick(p, m.all, input);
  }

  update(m, p, input, dt) {
    if (!p.hold) {
      if (
        m.time - this.start < grabDelay ||
        p.missed ||
        (p.swing > 0 && p.move !== "punch")
      )
        return;
      const directed = moving(input);
      if (directed) m.face(p, input.x, input.z);
      let q = pick(p, m.all, input);
      const contact = this.contact;
      // Only the fighter actually punched by this press gets follow-through.
      if (
        contact &&
        available(p, contact) &&
        m.time - this.start < 0.32 &&
        contact.lastHit?.by === p &&
        distance(p, contact) <= 2.4 &&
        (!directed ||
          (contact.x - p.x) * p.dx + (contact.z - p.z) * p.dz > 0) &&
        (!q || this.preferred === contact)
      )
        q = contact;
      if (!q) return;
      if (!directed) m.face(p, q.x - p.x, q.z - p.z);
      m.grab(p, q, this);
      if (!p.hold) return;
      m.pending = null;
      p.swing = 0;
      this.held = q;
      this.angle = Math.atan2(p.dz, p.dx);
    }
    // Limit the turn rate even for a digital 180 degree stick reversal.
    if (moving(input)) this.lastAim = input;
    const change = moving(input)
      ? clamp(wrap(Math.atan2(input.z, input.x) - this.angle), 9 * dt)
      : 0;
    this.angle += change;
    this.turn += (change / dt - this.turn) * (1 - Math.exp(-dt * 12));
    m.face(p, Math.cos(this.angle), Math.sin(this.angle));
  }

  get spin() {
    return Math.max(0, Math.min(1, (Math.abs(this.turn) - 1.4) / 4));
  }

  // Held bodies have collision response disabled to keep the carrier stable.
  // Check the swept path of the actual load, including the tip of long props.
  sweep(m, p, q) {
    const length = q.kind === "pencil" ? 0.94 : q.kind === "phone" ? 0.72 : 0;
    const x = q.x + length * p.dx,
      z = q.z + length * p.dz;
    const prev = this.prev;
    this.prev = { x, z };
    if (!prev || this.spin < 0.18 || q.kind === "lucky") return;
    const vx = x - prev.x,
      vz = z - prev.z;
    const speed = Math.hypot(vx, vz);
    if (speed < 0.015) return;
    for (const t of m.all) {
      if (
        t === p ||
        t.dead ||
        t.owner ||
        t.immune > 0 ||
        this.cooldowns.get(t) > m.time ||
        Math.abs(t.at.y + (t.toy ? 0.24 : 0) - q.at.y) >
          (t.toy ? 0.92 : t.h + 0.67)
      )
        continue;
      const radius =
        (t.toy ? 0.42 : Math.min(0.8, t.body.boundingRadius)) +
        (length ? 0.23 : q.toy ? 0.48 : Math.min(0.63, q.body.boundingRadius));
      const u = Math.max(
        0,
        Math.min(
          1,
          ((t.x - prev.x) * vx + (t.z - prev.z) * vz) / (speed * speed),
        ),
      );
      const tip = Math.hypot(t.x - prev.x - u * vx, t.z - prev.z - u * vz);
      const along = Math.max(
        0,
        Math.min(length, (t.x - q.x) * p.dx + (t.z - q.z) * p.dz),
      );
      if (
        tip > radius &&
        Math.hypot(t.x - q.x - along * p.dx, t.z - q.z - along * p.dz) > radius
      )
        continue;
      this.cooldowns.set(t, m.time + 0.46);
      const force = (3.8 + 2 * q.body.mass) * (0.55 + 0.7 * this.spin);
      const dx = vx / speed + (t.x - p.x) * 0.32,
        dz = vz / speed + (t.z - p.z) * 0.32;
      if (t.toy) m.hit(t, dx, dz, force, 23, q, p);
      else m.bat(p, t, dx, dz, Math.min(13, force / Math.sqrt(t.body.mass)));
    }
  }

  finish(m, p, input) {
    if (p.hold && p.hold === this.held) {
      const aim = moving(input) ? input : this.lastAim;
      if (aim) m.face(p, aim.x, aim.z);
      if (p.hold.toy) m.release(p, 10 / Math.sqrt(p.hold.body.mass + 0.25));
      else m.throwProp(p, true);
    } else if (
      this.reserved &&
      available(p, this.reserved) &&
      distance(p, this.reserved) < 1.85
    ) {
      m.bat(p, this.reserved, p.dx, p.dz, 8);
    }
  }
}

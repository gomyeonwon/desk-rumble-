import { attach, drive } from "../v3/limbs.js";
import { terrain } from "../v3/terrain.js";
import {
  Body,
  Box,
  ContactMaterial,
  Material,
  PointToPointConstraint,
  Sphere,
  Vec3,
  World,
} from "cannon-es";

export const step = 1 / 60;
const up = new Vec3(0, 1, 0),
  forward = new Vec3(0, 0, 1);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const limit = (v, n) => {
  const l = v.length();
  if (l > n) v.scale(n / l, v);
  return v;
};
const make = (mass, shape, x, y, z) =>
  new Body({
    mass,
    shape,
    position: new Vec3(x, y, z),
    material: new Material(),
    angularDamping: 0.28,
    linearDamping: 0.075,
  });

// Upright spring with angular damping. No orientation or speed writes.
function motor(body, leanX, leanZ, yaw, gain, strength) {
  const vertical = body.quaternion.vmult(up);
  const target = new Vec3(leanX, 1, leanZ);
  target.normalize();
  const error = vertical.cross(target);
  const sin = error.length();
  const arc = Math.atan2(sin, vertical.dot(target));
  if (sin > 1e-6) error.scale(arc / sin, error);
  else if (arc > 1) error.x = arc;
  const heading = body.quaternion.vmult(forward);
  const turn = angle(yaw - Math.atan2(heading.x, heading.z));
  const w = body.angularVelocity;
  const t = new Vec3(
    error.x * strength - w.x * 1.15,
    turn * 1.85 * Math.max(0, vertical.y) - w.y * 0.41,
    error.z * strength - w.z * 1.15,
  );
  limit(t, strength * 0.93).scale(gain, t);
  body.torque.vadd(t, body.torque);
}

// Bind the exact two sphere surfaces that qualified at acquisition.
// Local pivots rotate with each body, even when a fighter is down.
function touchingArm(hands, opponent) {
  const a = new Vec3(),
    b = new Vec3();
  for (const hand of hands) {
    const arm = hand.body;
    for (const [i, sphere] of arm.shapes.entries()) {
      arm.pointToWorldFrame(arm.shapeOffsets[i], a);
      for (const part of opponent.parts) {
        for (const [j, other] of part.shapes.entries()) {
          part.pointToWorldFrame(part.shapeOffsets[j], b);
          if (a.distanceSquared(b) > (sphere.radius + other.radius + 0.05) ** 2)
            continue;
          const normal = b.vsub(a).unit();
          return {
            hand,
            part,
            localArm: arm.pointToLocalFrame(
              a.vadd(normal.scale(sphere.radius)),
            ),
            localPart: part.pointToLocalFrame(
              b.vsub(normal.scale(other.radius)),
            ),
          };
        }
      }
    }
  }
}

export function gap(j) {
  return j.bodyA
    .pointToWorldFrame(j.pivotA)
    .distanceTo(j.bodyB.pointToWorldFrame(j.pivotB));
}

const maxGripForce = 19;
class Clinch {
  constructor(a, b) {
    this.a = a;
    this.b = b;
    a.pair = b.pair = this;
    this.started = a.lab.time;
    this.tension = 0;
  }
  other(r) {
    return r === this.a ? this.b : this.a;
  }
  bind(r, { hand, part, localArm, localPart }) {
    const j = new PointToPointConstraint(hand.body, localArm, part, localPart);
    // Keep contact response enabled. Cannon clamps impulse per axis,
    // so split a single 19 N vector budget between the active hands.
    r.grip = j;
    r.lab.world.addConstraint(j);
    this.budget();
  }
  budget() {
    const cap =
      (maxGripForce * step) / Math.sqrt(3) / (this.a.grip && this.b.grip ? 2 : 1);
    for (const r of [this.a, this.b])
      if (r.grip)
        for (const e of r.grip.equations) {
          e.maxForce = cap;
          e.minForce = -cap;
        }
  }
  unbind(r, reason) {
    if (!r.grip) return;
    r.lastRelease = { reason, time: r.lab.time, gap: gap(r.grip) };
    r.lab.world.removeConstraint(r.grip);
    r.grip = r.hand = null;
    r.retry = r.lab.time + 0.38;
    this.budget();
  }
  clear(reason) {
    for (const r of [this.a, this.b]) {
      this.unbind(r, reason);
      r.pair = null;
      r.retry = Math.max(r.retry || 0, r.lab.time + 0.38);
    }
  }
  check() {
    const { a, b } = this;
    if (!a.active || !b.active || a.anchor || b.anchor)
      return this.clear("inactive");
    if (a.chest.position.distanceTo(b.chest.position) > 1.65)
      return this.clear("distance");
    this.tension = 0;
    // Both loads were solved against the same budget this tick.
    const threshold = a.grip && b.grip ? 5 : 10;
    for (const r of [a, b]) {
      if (!r.grip) continue;
      const load = Math.hypot(...r.grip.equations.map((e) => e.multiplier));
      this.tension += load;
      const error = gap(r.grip);
      if (gap(r.hand.joint) > 0.12) this.unbind(r, "shoulder");
      else if (error > 0.14) this.unbind(r, "separation");
      else {
        const stressed = error > 0.065 && load > threshold;
        r.grip.strain = stressed ? (r.grip.strain || 0) + 1 : 0;
        if (r.grip.strain >= 6) this.unbind(r, "overload");
      }
    }
    if (!a.grip && !b.grip) this.clear();
  }
}

class Rig {
  constructor(lab, x, z, index) {
    this.lab = lab;
    this.base = make(0.5, new Sphere(0.34), x, 0.34, z);
    this.chest = make(0.44, null, x, 0.975, z);
    for (const s of [-1, 1])
      this.chest.addShape(new Sphere(0.315), new Vec3(0, 0.145 * s, 0));
    for (const b of [this.base, this.chest])
      b.position.y += lab.map.height(x, z);
    this.parts = [this.base, this.chest];
    for (const b of this.parts) {
      b.rig = this;
      lab.add(b, b === this.base ? 0.0009 : 0.34);
      b.addEventListener("collide", (e) => this.contact(b, e));
    }
    this.waist = lab.join(
      this.base,
      new Vec3(0, 0.3, 0),
      this.chest,
      new Vec3(0, -0.335, 0),
      120,
    );
    this.phase = 0;
    this.limbs = attach(this, make, 2 << index);
    this.yaw = Math.PI / 2;
    this.state = "upright";
    this.since = 0;
    this.balance = 1;
    this.grounded = false;
    this.falls = 0;
    this.jumpBuffer = 0;
    this.lastGround = -1;
    this.cooldown = 0;
  }
  get tilt() {
    return Math.acos(clamp(this.chest.quaternion.vmult(up).y, -1, 1));
  }
  get direction() {
    return new Vec3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  contact(body, { body: other, contact: c }) {
    if (other === this.lab.desk || other.rig === this || other === this.load)
      return;
    const speed = Math.abs(c.getImpactVelocityAlongNormal());
    if (speed < 1.35 || this.state === "down" || this.lab.time < this.cooldown)
      return;
    const r = c.bi === body ? c.ri : c.rj;
    const height = clamp(
      body.position.y + r.y - this.base.position.y + 0.34,
      0,
      1.45,
    );
    // Higher hits have a longer lever arm about the foot contact.
    const shock =
      (speed - 1.35) *
      Math.min(1.25, Math.sqrt(other.mass)) *
      (0.105 + 0.115 * height);
    this.balance = Math.max(0, this.balance - shock);
    this.cooldown = this.lab.time + 0.1;
    this.lastImpact = { speed, height, shock };
    if (this.balance <= 0.04) this.change("down");
  }
  change(state) {
    this.state = state;
    this.since = this.lab.time;
    if (state === "down") {
      this.falls++;
      if (!this.pair) this.drop();
      this.jumpBuffer = 0;
    }
  }
  jump() {
    if (!this.active || this.lab.result || this.climbing > this.lab.time)
      return;
    if (this.anchor) {
      // Keep the input on this anchor only. Give the existing damped
      // spring six physics steps to arrest outward and downward drift.
      if (this.lab.time < this.anchor.ready) {
        this.anchor.requested = true;
        return;
      }
      const push = this.anchor.out.scale(-2.55);
      push.y = 6.7;
      for (const b of this.parts) b.applyImpulse(push.scale(b.mass));
      this.anchor = null;
      this.lastGround = -1;
      this.climbing = this.lab.time + 0.32;
      return;
    }
    if (this.state === "upright") this.jumpBuffer = 0.12;
  }
  get load() {
    return this.pair && this.hand ? this.pair.other(this).chest : this.prop;
  }
  grab(charactersOnly = false) {
    if (this.lab.result || this.anchor || this.load || this.state !== "upright")
      return;
    const facing = this.direction;
    if (!this.active || this.retry > this.lab.time) return;
    // An existing partner is the only possible counter-grip.
    const candidates = (
      this.pair
        ? [this.pair.other(this).chest]
        : [
            ...(charactersOnly ? [] : [this.lab.mug]),
            ...this.lab.rigs.map((r) => r.chest),
          ]
    )
      .filter(
        (b) =>
          b !== this.chest &&
          !b.holder &&
          (!b.rig ||
            (!b.rig.prop &&
              (!b.rig.pair || b.rig.pair === this.pair) &&
              !(b.rig.retry > this.lab.time))) &&
          (!b.rig || (b.rig.active && !b.rig.anchor)) &&
          b.position.y > 0 &&
          b.position.vsub(this.chest.position).dot(facing) >= -0.05,
      )
      .sort(
        (a, b) =>
          a.position.distanceTo(this.chest.position) -
          b.position.distanceTo(this.chest.position),
      );
    const hands = this.limbs.filter((l) => l.arm);
    let target, hand, contact;
    for (const body of candidates) {
      if (body.position.distanceTo(this.chest.position) > 1.65) break;
      const distance = (l) => l.tip().distanceTo(body.position);
      hands.sort((a, b) => distance(a) - distance(b));
      contact = body.rig && touchingArm(hands, body.rig);
      hand = body.rig
        ? contact?.hand
        : distance(hands[0]) <= 1.49
          ? hands[0]
          : null;
      if (hand) {
        target = body;
        break;
      }
    }
    if (!target) return;
    const delta = target.position.vsub(this.chest.position);
    this.hand = hand;
    this.grabTime = this.lab.time;
    if (target.rig) {
      if (!this.pair) new Clinch(this, target.rig);
      this.pair.bind(this, contact);
      return;
    }
    target.holder = this;
    this.prop = target;

    this.reach = Math.max(0.82, Math.hypot(delta.x, delta.z));
    this.lift = delta.y;
  }
  drop(throwing = false, shove = false, reason = "release") {
    if (!this.load) return;
    const q = this.load;

    this.hand = null;
    if (this.pair) {
      this.pair.unbind(this, reason);
      if (q.rig.hand) {
        this.pair.releasedAt = this.lab.time;
        return;
      }
      // Two releases on the same tick must not reward iteration order.
      if (this.pair.releasedAt === this.lab.time) throwing = false;
      this.pair.clear();
      if (this.state !== "upright") return;
    } else {
      q.holder = null;
      this.prop = null;
    }
    if (throwing) {
      // Equal and opposite impulses: heavier loads leave more slowly.
      const push = this.direction.scale(shove ? 2.3 : 4.4);
      push.y = shove ? 0.25 : 2.55;
      if (q.rig) push.scale(0.42, push);
      // Impulse across the connected masses, preserving a little pitch.
      if (q.rig) {
        q.rig.base.applyImpulse(push.scale(0.38));
        q.applyImpulse(push.scale(0.62));
      } else q.applyImpulse(push);
      for (const b of this.parts) b.applyImpulse(push.scale(-b.mass / 1.1));
    }
  }
  releaseAll(reason = "out") {
    this.pair?.clear(reason);
    this.drop();
    this.jumpBuffer = 0;
    this.anchor = null;
  }
  edge() {
    const { lab, base } = this;
    const edge = lab.map.boundary(base.position);
    const dy = base.position.y - edge.point.y;
    if (
      !edge.inside &&
      !this.used &&
      !this.pair &&
      this.state === "upright" &&
      edge.dist < 0.68 &&
      dy < 0.18 &&
      dy > -0.36 &&
      base.velocity.y < 0
    ) {
      this.releaseAll();
      this.used = true;
      this.anchor = {
        ...edge,
        ready: lab.time + 7 * step - 1e-9,
        until: lab.time + 1.6,
      };
    }
    if (
      this.anchor &&
      (lab.time >= this.anchor.until || this.state !== "upright")
    )
      this.anchor = null;
    if (
      (!this.anchor && dy < -0.65 && !edge.inside) ||
      base.position.y < -0.75
    ) {
      this.releaseAll();
      this.out = true;
      lab.world.removeConstraint(this.waist);
      for (const { joint } of this.limbs) lab.world.removeConstraint(joint);
      for (const b of this.parts) lab.world.removeBody(b);
    }
  }
  control({ x = 0, z = 0 } = {}) {
    const { lab, base, chest } = this;
    if (!this.active) return;
    const t = lab.time,
      age = t - this.since;
    if (this.anchor?.requested && t >= this.anchor.ready) this.jump();
    if (this.anchor) {
      const { point, out } = this.anchor;
      const target = point.vadd(out.scale(0.42));
      target.y -= 0.1;
      const pull = target
        .vsub(base.position)
        .scale(155)
        .vsub(base.velocity.scale(20));
      pull.y += 23.1;
      base.applyForce(limit(pull, 80));
      motor(base, 0, 0, this.yaw, 1, 9);
      motor(chest, -out.x * 0.27, -out.z * 0.27, this.yaw, 1, 12);
      this.grounded = false;
      return;
    }
    const contact = lab.world.contacts.some(
      (c) =>
        (c.bi === lab.desk && c.bj === base && c.ni.y > 0.65) ||
        (c.bj === lab.desk && c.bi === base && c.ni.y < -0.65),
    );
    this.grounded = contact;
    if (contact && base.velocity.y < 0.6) this.lastGround = t;
    const tilt = this.tilt;
    if (this.state === "down") {
      if (age > 0.56 && this.parts.some((b) => lab.supported.has(b)))
        this.change("rising");
      return;
    }
    if (this.state === "rising" && tilt < 0.25 && contact && age > 0.23) {
      this.balance = 1;
      this.change("upright");
    } else if (this.state === "upright" && tilt > 1.06) {
      this.change("down");
      return;
    }
    this.balance = Math.min(1, this.balance + step * 0.84);
    const rising = this.state === "rising";
    const power = rising
      ? clamp(age / 0.42, 0.12, 1)
      : 0.18 + 0.82 * this.balance;
    const mag = Math.hypot(x, z);
    const amount = mag < 0.11 || rising ? 0 : Math.min(1, mag);
    const dx = amount ? x / mag : 0,
      dz = amount ? z / mag : 0;
    if (amount)
      this.yaw += clamp(
        angle(Math.atan2(dx, dz) - this.yaw),
        -step * 10,
        step * 10,
      );
    if (this.prop) {
      this.reach += (0.98 - this.reach) * 0.12;

      this.lift += (0.04 - this.lift) * 0.095;
      const offset = this.direction.scale(this.reach);
      offset.y = this.lift;
      const delta = chest.position.vadd(offset).vsub(this.load.position);
      if (
        this.load.position.distanceTo(chest.position) > 2.25 ||
        this.hand.tip().distanceTo(this.load.position) > 2.3
      )
        this.drop();
      else {
        // Compliant grip. Equal and opposite reaction at the shoulder, bounded
        // even when the player reverses direction or the load gets wedged.
        const pull = delta
          .scale(128)
          .vadd(chest.velocity.vsub(this.load.velocity).scale(17));
        pull.y += this.load.mass * 21;
        limit(pull, 54);
        this.load.applyForce(pull);
        this.hand.body.applyForce(pull.scale(-0.035));
        base.applyForce(pull.scale(-0.665));
        chest.applyForce(pull.scale(-0.3), this.direction.scale(0.12));
      }
    }
    if (this.jumpBuffer > 0 && t - this.lastGround < 0.08 && !rising) {
      for (const b of this.parts)
        b.applyImpulse(new Vec3(0, b.mass * (this.load ? 5.3 : 6.6), 0));
      this.jumpBuffer = 0;
      this.lastGround = -1;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - step);
    const speed = 2.35 * amount;
    const error = new Vec3(
      dx * speed - base.velocity.x,
      0,
      dz * speed - base.velocity.z,
    );
    // Keep the first step responsive. Braking or carrying weight uses the
    // softer motor so that momentum is still evident after release.
    const driving = amount > 0 && !this.load;
    const force = limit(error.scale(driving ? 16 : 13), driving ? 31 : 23);
    force.scale((contact ? 1 : 0.14) * power * (this.pair ? 0.72 : 1), force);
    if (contact)
      force.x +=
        lab.map.slope(base.position.x, base.position.z) * 21 * 1.1 * power;
    if (contact && lab.map.slopeZ)
      force.z +=
        lab.map.slopeZ(base.position.x, base.position.z) * 21 * 1.1 * power;
    if (!(this.climbing > t)) base.applyForce(force);
    const leanX = dx * amount * 0.09 + force.x * 0.014,
      leanZ = dz * amount * 0.09 + force.z * 0.014;
    // Bracing and pulling occupy the arms and reduce postural control.
    // Use the previous solved load to reduce available postural torque
    // by at most half. Leave the get-up motor at its original strength.
    let brace = power;
    if (this.pair && !rising) {
      const load = this.pair.tension / maxGripForce;
      brace *= this.hand ? 0.32 / (1 + load) : 0.65;
    }
    motor(base, leanX * 0.25, leanZ * 0.25, this.yaw, brace, 9);
    motor(chest, leanX, leanZ, this.yaw, brace, 12);
  }
  get active() {
    return !this.out && this.base.position.y > -5;
  }
}

export class Lab {
  constructor(count = 1, id = "desk") {
    if (![1, 2, 6].includes(count))
      throw new RangeError("unsupported rig count");
    this.time = 0;
    this.world = new World({ gravity: new Vec3(0, -21, 0) });
    this.world.solver.iterations = 14;
    this.map = typeof id === "string" ? terrain(id) : id;
    this.trial = id !== "desk";
    if (this.trial) {
      this.desk = make(0, null, 0, 0, 0);
      this.map.attach(this.desk);
    } else this.desk = make(0, new Box(new Vec3(7, 0.35, 4.25)), 0, -0.35, 0);
    this.world.addBody(this.desk);
    this.supported = new Set();
    this.mug = make(1.7, new Box(new Vec3(0.48, 0.56, 0.48)), 1, 0.56, 0);
    if (!this.trial) {
      this.add(this.mug, 0.45);
      if (count >= 2) this.mug.position.z = -1.65;
    } else this.mug.position.y = -10;
    this.rigs = this.map.spawns
      .slice(0, count)
      .map(([x, z], i) => new Rig(this, x, z, i));
  }
  add(b, friction) {
    this.world.addBody(b);
    this.world.addContactMaterial(
      new ContactMaterial(b.material, this.desk.material, {
        friction,
        restitution: 0.015,
      }),
    );
  }
  join(a, p, b, q, max) {
    const j = new PointToPointConstraint(a, p, b, q, max);
    j.collideConnected = false;
    this.world.addConstraint(j);
    return j;
  }
  tick(input, others) {
    if (this.result) return;
    this.time += step;
    this.supported.clear();
    for (const c of this.world.contacts) {
      if (c.bi === this.desk) this.supported.add(c.bj);
      if (c.bj === this.desk) this.supported.add(c.bi);
    }
    this.rigs[0].control(input);
    for (let i = 1; i < this.rigs.length; i++) {
      const r = this.rigs[i];
      if (!r.active) continue;
      if (!others && r.anchor && r.anchor.until - this.time < 0.9) r.jump();
      if (!others) {
        if (r.load) {
          if (this.time - r.grabTime > 0.85 + 0.17 * (i % 4)) {
            r.drop(true);
            r.retry = this.time + 0.65;
          }
        } else if (!(r.retry > this.time)) r.grab(true);
      }
      const pos = r.base.position;
      const a = this.time * 1.35 + i;
      const x = 2.6 * Math.cos(a) - pos.x,
        z = this.map.lane * Math.sin(2 * a) - pos.z;
      r.control(
        others ? others[i - 1] : (this.map.bot?.(r, this, i) ?? { x, z }),
      );
    }
    // Alternating bot re-grabs must not renew the original AI timeout.
    // Explicit second-player input and the human's own hand are exempt.
    if (!others) {
      for (const r of this.rigs) {
        const pair = r.pair;
        if (pair?.a !== r || this.time < pair.started + 2.4) continue;
        if (!this.rigs[0].grip || this.rigs[0].pair !== pair)
          pair.clear("ai-limit");
      }
    }
    for (const r of this.rigs) if (r.active) drive(r, step);
    this.world.step(step);
    for (const r of this.rigs) if (r.pair?.a === r) r.pair.check();
    if (this.trial) {
      for (const r of this.rigs) if (!r.out) r.edge();
      const alive = this.rigs.filter((r) => r.active);
      if (!alive.length)
        this.result = this.rigs.length === 1 ? "탈락" : "동반 탈락";
      else if (this.time >= 45) this.result = "시간 종료";
      else if (alive.length === 1 && this.rigs.length > 1) {
        this.lastPair ??= this.time;
        if (
          this.time - this.lastPair > 0.9 &&
          !alive[0].anchor &&
          alive[0].grounded
        )
          this.result = this.rigs.indexOf(alive[0]) + 1 + "번 승리";
      }
      if (this.result) for (const r of alive) r.releaseAll("end");
    }
  }
}

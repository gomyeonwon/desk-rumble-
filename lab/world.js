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

class Rig {
  constructor(lab, x, z) {
    this.lab = lab;
    this.base = make(0.58, new Sphere(0.34), x, 0.34, z);
    this.chest = make(0.52, null, x, 0.975, z);
    for (const s of [-1, 1])
      this.chest.addShape(new Sphere(0.315), new Vec3(0, 0.145 * s, 0));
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
      this.drop();
      this.jumpBuffer = 0;
    }
  }
  jump() {
    if (this.state === "upright") this.jumpBuffer = 0.12;
  }
  grab() {
    if (this.load || this.state !== "upright") return;
    const facing = this.direction;
    if (this.chest.holder || !this.active) return;
    // A body can be carried or carry something, never both.
    const target = [this.lab.mug, ...this.lab.rigs.map((r) => r.chest)]
      .filter(
        (b) =>
          b !== this.chest &&
          !b.holder &&
          !b.rig?.load &&
          b.position.y > 0 &&
          b.position.vsub(this.chest.position).dot(facing) >= -0.05,
      )
      .sort(
        (a, b) =>
          a.position.distanceTo(this.chest.position) -
          b.position.distanceTo(this.chest.position),
      )[0];
    if (!target) return;
    const delta = target.position.vsub(this.chest.position);
    if (delta.length() > 1.65) return;
    target.holder = this;
    this.load = target;

    this.reach = Math.max(0.82, Math.hypot(delta.x, delta.z));
    this.lift = delta.y;
  }
  drop(throwing = false) {
    if (!this.load) return;
    const q = this.load;

    q.holder = null;
    this.load = null;
    if (throwing) {
      // Equal and opposite impulses: heavier loads leave more slowly.
      const push = this.direction.scale(4.4);
      push.y = 2.55;
      // Impulse across the connected masses, preserving a little pitch.
      if (q.rig) {
        q.rig.base.applyImpulse(push.scale(0.38));
        q.applyImpulse(push.scale(0.62));
      } else q.applyImpulse(push);
      for (const b of this.parts) b.applyImpulse(push.scale(-b.mass / 1.1));
    }
  }
  control({ x = 0, z = 0 } = {}) {
    const { lab, base, chest } = this;
    if (!this.active) return;
    const t = lab.time,
      age = t - this.since;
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
    if (this.load) {
      this.reach += (0.98 - this.reach) * 0.12;
      this.lift += (0.04 - this.lift) * 0.095;
      const offset = this.direction.scale(this.reach);
      offset.y = this.lift;
      const delta = chest.position.vadd(offset).vsub(this.load.position);
      if (this.load.position.distanceTo(chest.position) > 2.25) this.drop();
      else {
        // Compliant grip. Equal and opposite reaction at the shoulder, bounded
        // even when the player reverses direction or the load gets wedged.
        const pull = delta
          .scale(128)
          .vadd(chest.velocity.vsub(this.load.velocity).scale(17));
        pull.y += this.load.mass * 21;
        limit(pull, 54);
        this.load.applyForce(pull);
        base.applyForce(pull.scale(-0.7));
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
    force.scale(
      (contact ? 1 : 0.14) * power * (chest.holder ? 0.38 : 1),
      force,
    );
    base.applyForce(force);
    const leanX = dx * amount * 0.09 + force.x * 0.014,
      leanZ = dz * amount * 0.09 + force.z * 0.014;
    motor(base, leanX * 0.25, leanZ * 0.25, this.yaw, power, 9);
    motor(chest, leanX, leanZ, this.yaw, power, 12);
  }
  get active() {
    return this.base.position.y > -5;
  }
}

export class Lab {
  constructor(count = 1) {
    if (![1, 2, 6].includes(count))
      throw new RangeError("unsupported rig count");
    this.time = 0;
    this.world = new World({ gravity: new Vec3(0, -21, 0) });
    this.world.solver.iterations = 10;
    this.desk = make(0, new Box(new Vec3(7, 0.35, 4.25)), 0, -0.35, 0);
    this.world.addBody(this.desk);
    this.supported = new Set();
    this.mug = make(1.7, new Box(new Vec3(0.48, 0.56, 0.48)), 1, 0.56, 0);
    this.add(this.mug, 0.45);
    this.rigs = [new Rig(this, -1.8, 0)];
    if (count >= 2) {
      this.mug.position.z = -1.65;
      this.rigs.push(new Rig(this, 1.8, 0));
    }
    if (count === 6) {
      for (const x of [-2.9, 2.9])
        for (const z of [-1.8, 1.8]) this.rigs.push(new Rig(this, x, z));
    }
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
    this.time += step;
    this.supported.clear();
    for (const c of this.world.contacts) {
      if (c.bi === this.desk) this.supported.add(c.bj);
      if (c.bj === this.desk) this.supported.add(c.bi);
    }
    this.rigs[0].control(input);
    for (let i = 1; i < this.rigs.length; i++) {
      const r = this.rigs[i];
      const pos = r.base.position;
      const a = this.time * 1.35 + i;
      const x = 2.6 * Math.cos(a) - pos.x,
        z = 1.2 * Math.sin(2 * a) - pos.z;
      r.control(others ? others[i - 1] : { x, z });
    }
    this.world.step(step);
  }
}

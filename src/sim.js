import { Action, throwTarget, aimThrow } from "./action.js";
import { attach, detach, drift } from "./ghosts.js";
import { Lucky } from "./lucky.js";
import {
  PointToPointConstraint,
  World,
  Body,
  Vec3,
  Box,
  Sphere,
  Material,
  ContactMaterial,
} from "cannon-es";
export const dt = 1 / 60,
  X = 7,
  Z = 4.25;
export const shrinkStart = 30,
  floorEnd = shrinkStart + 27;
export const botSpeed = 1.55;
const fanPeriod = 19;
export const names = ["YOU", "BOLT", "DASH", "HEX", "TANK", "GLITCH"];
// half extents, mass, friction, bounce
export const specs = {
  lucky: [0.42, 0.42, 0.42, 0.84, 0.7, 0.09],
  pencil: [1.04, 0.096, 0.096, 0.36, 0.26, 0.2],
  eraser: [0.42, 0.17, 0.24, 0.63, 0.8, 0.15],
  ball: [0.33, 0.33, 0.33, 0.18, 0.15, 0.89],
  phone: [0.46, 0.09, 0.86, 1.45, 0.17, 0.1],
  mug: [0.48, 0.56, 0.48, 1.7, 0.45, 0.19],
  book: [1.18, 0.24, 0.86, 3, 0.55, 0.12],
  duck: [1, 1, 1, 2.6, 0.18, 0.7],
  orange: [0.65, 0.65, 0.65, 1.2, 0.35, 0.48],
};
const rand = (a, b) => a + Math.random() * (b - a),
  pick = (a) => a[Math.floor(Math.random() * a.length)];
const dist = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const nearest = (p, a) => a.sort((u, v) => dist(p, u) - dist(p, v))[0];
export class Match {
  constructor(bot = false, night = false) {
    this.night = night;
    this.wind = 0;
    this.bot = bot;
    this.world = new World({ gravity: new Vec3(0, -21, 0), allowSleep: true });
    this.time = 0;
    this.lucky = new Lucky();
    this.next = 7;
    this.lastAction = 0;
    this.events = [];
    this.all = [];
    this.players = [];
    this.floor = new Body({
      material: new Material(),
      shape: new Box(new Vec3(X, 0.35, Z)),
      position: new Vec3(0, -0.35, 0),
    });
    this.floor.collisionFilterGroup = 2;
    this.world.addBody(this.floor);
    // Keep YOU at the near edge but vary each bot's neighbours and loadout.
    const slots = [1, 2, 3, 4, 5];
    for (let i = 0; i < 6; i++) {
      const slot =
        i === 0
          ? 0
          : slots.splice(Math.floor(Math.random() * slots.length), 1)[0];
      const a = (slot * Math.PI) / 3;
      this.players.push(
        this.add("toy", 5 * Math.sin(a), 0.55, 2.65 * Math.cos(a), i),
      );
    }
    const loadout = night
      ? ["orange", "ball", "eraser", "pencil", "phone", "mug", "ball"]
      : ["ball", "eraser", "pencil", "phone", "mug", "pencil", "ball"];
    loadout.forEach((k, i) =>
      this.add(
        k,
        [-3, 2, -1, 5.18, -5.2, 3.3, 1][i] + rand(-0.2, 0.2),
        0.8,
        [0, 1.9, 1.5, 0, 0, -0.2, -1.6][i],
      ),
    );
  }
  add(kind, x, y, z, id) {
    const toy = kind === "toy",
      [w, h, d, m, f, b] = specs[kind] || [0.37, 0.37, 0.37, 1, 0.02, 0.03];
    const body = new Body({
      mass: m,
      material: new Material({ friction: f, restitution: b }),
      position: new Vec3(x, y, z),
      fixedRotation: toy,
      allowSleep: !toy,
      angularDamping: 0.35,
    });
    if (toy) {
      for (let height of [0, 0.49])
        body.addShape(new Sphere(w), new Vec3(0, height, 0));
    } else {
      body.addShape(w === h ? new Sphere(w) : new Box(new Vec3(w, h, d)));
      body.quaternion.setFromEuler(0, rand(-3, 3), 0);
    }
    const ground = new ContactMaterial(body.material, this.floor.material, {
      friction: this.night ? f * 0.55 : f,
      restitution: b,
    });
    this.world.addContactMaterial(ground);
    this.world.addBody(body);
    const p = {
      ground,
      slideFriction: ground.friction,
      body,
      kind,
      id,
      toy,
      h,
      at: body.position,
      v: body.velocity,
      get x() {
        return this.at.x;
      },
      get z() {
        return this.at.z;
      },
      dx: 0,
      dz: id === 0 ? -1 : 1,
      run: 0,
      kos: 0,
      hits: 0,
      stun: 0,
      cd: 0,
      immune: 0,
      swing: 0,
      stride: 0,
      think: 0,
      ax: 0,
      az: 0,
    };
    body.entity = p;
    this.all.push(p);
    if (toy)
      body.addEventListener("collide", ({ body: other, contact }) => {
        if (
          p.dead ||
          p.owner ||
          p.immune > 0 ||
          !other.entity ||
          other.entity.owner
        )
          return;
        let speed = Math.abs(contact.getImpactVelocityAlongNormal());
        // A spinning box can first touch with a corner moving away even
        // while the centre of mass is driving into the target.
        if (other.entity.launch?.until >= this.time) {
          const delta = p.at.vsub(other.position);
          delta.y += 0.25;
          delta.normalize();
          const closing = other.velocity.vsub(p.v).dot(delta);
          speed = Math.max(speed, closing);
        }
        if (speed > 6.8 && other.entity.source !== p) {
          const k = Math.min(16, speed * Math.sqrt(other.mass));
          this.hit(
            p,
            p.x - other.position.x,
            p.z - other.position.z,
            k * 0.62,
            k * 1.7,
            other.entity,
          );
        }
      });
    return p;
  }
  release(p, power = 0, lift = -1.2) {
    const q = p.hold;
    if (!q) return;
    if (!p.id) this.action = null;
    if (p.hands) {
      for (const joint of p.hands) this.world.removeConstraint(joint);
      p.hands = null;
    }
    p.hold = q.owner = null;
    q.body.collisionResponse = true;
    q.body.wakeUp();
    q.v.set(p.dx * power, power ? (q.toy ? 2.6 : lift) : 0, p.dz * power);
    q.body.angularVelocity.set(p.dz * 7, 3, -p.dx * 7);
    q.source = p;
    q.safe = 0.38;
    if (q.toy) this.hit(q, p.dx, p.dz, power, power ? 14 : 0, undefined, p);
    else q.launch = power ? { by: p, until: this.time + 0.85 } : null;
    if (power) this.events.push(["throw", p, q]);
  }
  // Add lightweight pendulums only during knockdowns. They collide with the
  // table, while the torso resolves fighter and projectile impacts.
  ragdoll(p, on) {
    if (on === !!p.joints) return;
    if (!on) {
      for (let joint of p.joints) {
        this.world.removeConstraint(joint);
        this.world.removeBody(joint.bodyB);
      }
      p.joints = null;
      return;
    }
    p.joints = [];
    for (const arms of [true, false])
      for (const side of [-1, 1]) {
        let pivot = new Vec3(
          side * (arms ? 0.345 : 0.154),
          arms ? 0.377 : 0,
          0,
        );
        let end = new Vec3(0, arms ? 0.39 : 0.244, 0);
        const limb = new Body({
          mass: 0.045,
          shape: new Sphere(0.104),
          collisionFilterMask: 2,
          angularDamping: 0.74,
        });
        p.body.pointToWorldFrame(pivot.vsub(end), limb.position);
        limb.velocity.copy(p.v);
        limb.velocity.y += side * 2;
        limb.quaternion.copy(p.body.quaternion);
        this.world.addBody(limb);
        const joint = new PointToPointConstraint(p.body, pivot, limb, end, 14);
        p.joints.push(joint);
        this.world.addConstraint(joint);
      }
  }
  hit(q, x, z, k, impact, cause, attacker) {
    if (q.dead || q.owner) return;
    if (!q.id) this.pending = this.action = null;
    q.ledge = q.climb = null;
    this.release(q);
    // A moving prop or a knocked-down toy can carry a hit into another fighter.
    // Expire ownership separately from the brief self-collision grace period.
    if (impact > 0) {
      const via = cause?.toy ? cause.lastHit : cause?.launch;
      if (
        !attacker &&
        via?.until >= this.time &&
        (!cause.toy || cause.stun > 0)
      )
        attacker = via.by;
      if (attacker && attacker !== q) {
        attacker.hits++;
        q.lastHit = { by: attacker, until: this.time + 2.25 };
      } else q.lastHit = null;
    }
    let l = Math.hypot(x, z) || 1;
    k *= Math.min(1.15, 0.38 + this.time * 0.011);
    if (impact > 0) this.lastAction = this.time;
    q.jumped = q.missed = false;
    q.run = 0;
    q.probe = null;
    q.stun = Math.min(0.78, 0.22 + k * 0.028 + Math.max(0, k - 4) * 0.065);
    q.dazed = k >= 5.5 || impact >= 32;
    if (q.dazed) q.stun = Math.max(q.stun, 1.14);
    q.immune = q.dazed ? 0.68 : 0.32;
    q.body.fixedRotation = false;
    q.body.updateMassProperties();
    q.v.set((x / l) * k, Math.min(4, k * 0.38), (z / l) * k);
    q.body.angularVelocity.set((z / l) * 10, 4, (-x / l) * 10);
    this.events.push(["hit", q, cause]);
  }
  // Keep the lower sphere outside the lip until it clears the tabletop.
  edge(p) {
    if (!p.ledge) {
      if (
        p.saved ||
        this.time >= shrinkStart ||
        p.at.y > 0.06 ||
        p.at.y < -0.6 ||
        p.v.y >= 0
      )
        return false;
      const x = Math.abs(p.x) - X,
        z = Math.abs(p.z) - Z;
      if (
        Math.max(x, z) <= 0 ||
        Math.hypot(Math.max(x, 0), Math.max(z, 0)) > 0.98
      )
        return false;
      const side = x > z;
      const sign = Math.sign(side ? p.x : p.z);
      const clamp = (v, b) => Math.max(-b + 0.35, Math.min(b - 0.35, v));
      this.release(p);
      this.ragdoll(p, false);
      if (!p.id) this.pending = null;
      if (p.haunt) detach(this, p.haunt);
      p.saved = true;
      p.jumped = p.missed = p.dazed = false;
      p.run = 0;
      p.stun = p.swing = 0;
      p.body.fixedRotation = true;
      p.body.updateMassProperties();
      p.body.quaternion.set(0, 0, 0, 1);
      p.body.angularVelocity.setZero();
      p.ledge = {
        x: side ? sign * (X + 0.44) : clamp(p.x, X),
        z: side ? clamp(p.z, Z) : sign * (Z + 0.44),
        dx: side ? -sign : 0,
        dz: side ? 0 : -sign,
        left: 1.6,
      };
      if (p.lastHit?.until >= this.time) p.lastHit.until = this.time + 2;
      this.events.push(["catch", p]);
    }
    const e = p.ledge;
    p.at.set(e.x, -0.19, e.z);
    p.v.setZero();
    this.face(p, e.dx, e.dz);
    e.left -= dt;
    if (e.left <= 0) p.ledge = null;
    else if ((p.id || this.bot) && e.left < 0.88) this.pullUp(p);
    return true;
  }
  pullUp(p) {
    p.climb = p.ledge;
    p.ledge = null;
    p.climb.left = 0.35;
    p.body.wakeUp();
    p.v.set(0, 6.6, 0);
    p.think = 0;
  }
  canJump(p) {
    if (p.ledge) return !this.done;
    return (
      !this.done &&
      !p.dead &&
      !p.owner &&
      p.stun <= 0 &&
      Math.abs(p.v.y) < 0.8 &&
      this.world.contacts.some(
        (c) =>
          (c.bi === this.floor && c.bj === p.body && c.ni.y > 0.65) ||
          (c.bj === this.floor && c.bi === p.body && c.ni.y < -0.65),
      )
    );
  }
  jump() {
    const p = this.players[0];
    if (this.bot || this.done) return false;
    if (p.owner) {
      this.command(false);
      if (p.owner) {
        p.v.y += 2;
        p.body.angularVelocity.z += 7;
        p.owner.v.x -= p.owner.dx * 0.8;
        p.owner.v.z -= p.owner.dz * 0.8;
      }
      return true;
    }
    if (!this.canJump(p)) return false;
    if (p.ledge) {
      this.pullUp(p);
      return true;
    }
    p.jumped = true;
    p.v.y = p.hold ? 5.5 : 6.6;
    return true;
  }
  pressAction(input = { x: 0, z: 0 }) {
    const p = this.players[0];
    if (this.done || this.bot || this.action || p.ledge || p.owner || p.hold)
      return;
    if (p.dead) return this.command(true);
    if (p.stun > 0.14) return;
    this.action = new Action(this, p, input);
    this.command(false);
  }
  endAction(input = { x: 0, z: 0 }, cancel = false) {
    const p = this.players[0],
      action = this.action;
    this.action = null;
    if (cancel) this.pending = null;
    if (!action) return;
    if (cancel || this.done || p.dead || p.owner || p.ledge || p.stun > 0) {
      if (p.hold) this.release(p);
      return;
    }
    action.finish(this, p, input);
  }
  // A throw can follow the swing arc before the next attack is ready.
  actionDelay(p, grab) {
    return Math.max(
      p.stun,
      grab && p.hold && !p.id && !this.bot ? p.swing : p.cd,
    );
  }
  command(grab) {
    const p = this.players[0];
    this.pending = null;
    if (this.done || this.bot || p.ledge) return;
    if (p.dead) return attach(this, p);
    if (p.owner) {
      if (++p.struggle === 2) {
        const holder = p.owner;
        this.release(holder);
        p.v.set(holder.dx * 2.4, 1.2, holder.dz * 2.4);
        holder.cd = Math.max(holder.cd, 0.55);
        holder.v.x -= holder.dx * 2;
        holder.v.z -= holder.dz * 2;
      }
      return;
    }
    const wait = this.actionDelay(p, grab);
    if (wait > 0) {
      if (wait <= 0.14)
        this.pending = {
          grab,
          held: p.hold,
          until: this.time + 0.16,
        };
      return;
    }
    if (grab) this.grab(p);
    else this.strike(p);
  }
  throwProp(p, assisted = false) {
    const item = p.hold;
    const speed = 10 / Math.sqrt(item.body.mass + 0.25);
    const target = assisted
      ? throwTarget(this, p)
      : nearest(
          p,
          this.live.filter((q) => {
            const distance = dist(p, q);
            return (
              q !== p &&
              !q.owner &&
              distance < 6 &&
              Math.abs(q.at.y - p.at.y) < 1.4 &&
              (q.x - p.x) * p.dx + (q.z - p.z) * p.dz > 0.68 * distance
            );
          }),
        );
    // Launch from the hands even when two taps arrive between physics steps.
    const reach = 0.62;
    const height = p.at.y + 0.95 + item.h * 0.5;
    let lift = -1;
    if (target) {
      const time = Math.max(0.1, (dist(p, target) - reach) / speed);
      const lead = Math.min(p.id || this.bot ? 0.115 : 0.22, time * 0.65);
      if (assisted) aimThrow(this, p, target, lead);
      else
        this.face(
          p,
          target.x - p.x + target.v.x * lead,
          target.z - p.z + target.v.z * lead,
        );
      // Choose initial vertical velocity only. Gravity, spin and collisions
      // take over after release, without steering the body in flight.
      const dy = target.at.y + 0.29 - height;
      lift = Math.max(
        -5,
        Math.min(4.8, dy / time - 0.5 * this.world.gravity.y * time),
      );
    }
    item.at.set(p.x + p.dx * reach, height, p.z + p.dz * reach);
    this.release(p, speed, lift);
  }
  grab(p, target, action) {
    if (p.ledge || target?.ledge) return;
    if (p.dead) return attach(this, p);
    const continuing = action && action === this.action && !p.id && !p.hold;
    if (p.owner || (!continuing && this.actionDelay(p, true) > 0)) return;
    if (p.hold) {
      if (!p.hold.toy) return this.throwProp(p);
      return this.release(p, 10 / Math.sqrt(p.hold.body.mass + 0.25));
    }
    const orb = this.lucky.orb;
    const available =
      orb &&
      !orb.dead &&
      !orb.owner &&
      dist(p, orb) <= 1.54 &&
      Math.abs(orb.at.y - p.at.y) < 1.3;
    const q =
      target ||
      (available && orb) ||
      nearest(
        p,
        this.all.filter(
          (q) =>
            q !== p &&
            !q.dead &&
            !q.owner &&
            !q.hold &&
            !q.ledge &&
            q.body.mass <= 2 &&
            Math.abs(q.at.y - p.at.y) < 1.3,
        ),
      );
    if (
      !q ||
      q === p ||
      q.dead ||
      q.owner ||
      q.hold ||
      dist(p, q) > (continuing && action.contact === q ? 2.4 : 1.54) ||
      q.body.mass > 2 ||
      Math.abs(q.at.y - p.at.y) > 1.3
    )
      return;
    if (q.toy) {
      this.ragdoll(q, false);
      q.body.fixedRotation = false;
      q.body.updateMassProperties();
      q.jumped = q.missed = false;
      // Two force-limited hands transfer weight and resistance back to the carrier.
      p.hands = [-1, 1].map((side) => {
        const joint = new PointToPointConstraint(
          p.body,
          new Vec3(),
          q.body,
          new Vec3(side * 0.24, 0.22, 0),
          23,
        );
        joint.collideConnected = false;
        this.world.addConstraint(joint);
        return joint;
      });
    }
    p.hold = q;
    if (q.haunt) detach(this, q.haunt);
    q.owner = p;
    if (q.kind === "lucky") q.since = this.time;
    q.climb = null;
    q.launch = null;
    q.lastHit = null;
    q.probe = null;
    q.struggle = 0;
    if (!q.id && q.toy) this.pending = this.action = null;
    p.grip = q.toy ? 1.35 : 7;
    q.body.collisionResponse = false;
    q.body.wakeUp();
    this.events.push(["grab", p]);
  }
  moveType(p) {
    if (p.hold) return "swing";
    if (p.jumped) return "kick";
    return p.run >= 0.34 ? "rush" : "punch";
  }
  bat(p, q, dx, dz, speed) {
    const k = speed / (Math.hypot(dx, dz) || 1);
    q.body.wakeUp();
    q.v.set(dx * k, 3, dz * k);
    q.source = p;
    q.safe = 0.3;
    q.launch = { by: p, until: this.time + 0.85 };
  }
  strike(p) {
    if (p.dead || p.ledge || p.owner || p.stun > 0 || p.cd > 0) return;
    if (p.hold?.toy && (p.id || this.bot)) return this.release(p, 7.3);
    // Heavy props trade recovery time for knockback. A pencil has more reach.
    const mass = p.hold?.body.mass || 0;
    p.cd = p.hold?.toy ? 0.48 : p.hold ? 0.98 + 0.18 * mass : 0.85;
    p.swing = 0.24;
    p.move = this.moveType(p);
    const kick = p.move === "kick",
      rush = p.move === "rush";
    p.run = 0;
    if (kick || rush) p.cd = kick ? 1.12 : 0.98;
    const range = kick
      ? 2.08
      : rush
        ? 1.83
        : p.hold
          ? p.hold.kind === "pencil"
            ? 2.34
            : 1.92
          : 1.57;
    const action = !p.id && this.action;
    const targets = this.all.filter(
      (q) =>
        !q.dead &&
        !q.owner &&
        q !== p &&
        !(q.toy && q.immune > 0) &&
        dist(p, q) < range &&
        Math.abs(p.at.y - q.at.y) < (kick ? 1.95 : 1.5) &&
        ((!kick && !rush && !action?.directed) ||
          (q.x - p.x) * p.dx + (q.z - p.z) * p.dz > 0),
    );
    const aim =
      action?.preferred?.toy && targets.includes(action.preferred)
        ? action.preferred
        : nearest(
            p,
            targets.filter((q) => q.toy),
          );
    if (aim) this.face(p, aim.x - p.x, aim.z - p.z);
    if (kick || rush) {
      const speed = kick ? 4.8 : 3.3;
      p.v.x = p.dx * speed;
      p.v.z = p.dz * speed;
      if (kick) {
        p.missed = !aim;
        p.v.y = Math.min(0.8, p.v.y);
      }
    }
    for (let q of targets) {
      let x = q.x - p.x,
        z = q.z - p.z;
      if (x * p.dx + z * p.dz < -0.1) continue;
      if (action && !q.toy && q === action.preferred) {
        // A tap bats the intended prop on release. A hold can still catch it.
        action.reserved = q;
        continue;
      }
      if (q.toy) {
        if (action && q === aim && !kick && !rush) action.contact = q;
        this.hit(
          q,
          x,
          z,
          kick ? 9.6 : rush ? 7.6 : p.hold ? 5.45 + mass : 4.45,
          kick ? 36 : rush ? 30 : p.hold ? 25 + mass * 3 : 17,
          undefined,
          p,
        );
      } else this.bat(p, q, p.dx, p.dz, 8);
    }
    this.events.push(["swing", p]);
  }
  face(p, x, z) {
    const l = Math.hypot(x, z);
    if (l > 0.05) {
      p.dx = x / l;
      p.dz = z / l;
    }
  }
  get live() {
    return this.players.filter((q) => !q.dead);
  }
  // A blocked bot takes a short sidestep instead of pushing into the same prop.
  unstick(p) {
    const last = p.probe;
    if (
      !last ||
      Math.hypot(p.x - last.x, p.z - last.z) >
        0.5 * (1 - (p.haunt?.slow ?? 0)) ||
      p.hold ||
      p.swing > 0
    ) {
      p.probe = { x: p.x, z: p.z, time: this.time };
    } else if (this.time - last.time > 0.74) {
      p.probe = null;
      // A second blocked escape near the same spot calls for a higher jump.
      const retry =
        p.escape &&
        this.time - p.escape.time < 1.95 &&
        Math.hypot(p.x - p.escape.x, p.z - p.escape.z) < 0.6;
      p.escape = { x: p.x, z: p.z, time: this.time };
      const side = (p.id % 2 === 0 ? 1 : -1) * (retry ? -1 : 1);
      let dx = -side * p.az,
        dz = side * p.ax;
      if (Math.abs(p.x) > X - 1 || Math.abs(p.z) > Z - 0.8) {
        dx = -p.x;
        dz = -p.z;
      }
      const len = Math.hypot(dx, dz) || 1;
      p.ax = dx / len;
      p.az = dz / len;
      p.v.x = p.ax * 3.5;
      p.v.z = p.az * 3.5;
      const barriers = this.all.filter(
        (t) =>
          !t.toy &&
          !t.owner &&
          t.body.mass > 1.4 &&
          dist(p, t) < 2.05 &&
          t.at.y < 1.4,
      );
      const blocked =
        barriers.length >= 2 || barriers.some((t) => t.body.mass > 2);
      if (retry) {
        for (const prop of barriers) {
          prop.body.wakeUp();
          prop.v.y = Math.max(prop.v.y, 4.6);
          prop.v.x += (prop.x - p.x) * 2;
          prop.v.z += (prop.z - p.z) * 2;
        }
      }
      p.v.y = Math.max(p.v.y, retry ? 7 : blocked ? 6.4 : 4.2);
      p.think = 0.36;
    }
  }
  ai(p) {
    p.think = p.id === 1 ? rand(0.24, 0.38) : rand(0.28, 0.5);
    let q = nearest(
      p,
      this.live.filter((q) => q !== p && q !== p.hold && !q.owner),
    );
    if (!q) q = p.hold || this.live.find((q) => q !== p);
    if (!q) return;
    let d = dist(p, q),
      x = q.x - p.x,
      z = q.z - p.z;
    if (
      p.id === 2 &&
      d < 2.65 &&
      !p.hold &&
      d > 1.4 &&
      this.time < 40 &&
      (q.hold || p.cd > 0 || this.live.length > 2)
    ) {
      const side = Math.sin(this.time * 2) > 0 ? 1 : -1;
      [x, z] = [-x * 0.6 - z * side, -z * 0.6 + x * side];
    }
    if (p.id === 5 && d > 1.8) {
      x += rand(-1.4, 1.4);
      z += rand(-1.4, 1.4);
    }
    if (!p.hold && d > 1.65 && Math.random() < (p.id === 3 ? 0.68 : 0.32)) {
      let t = nearest(
        p,
        this.all.filter(
          (t) =>
            !t.toy &&
            !t.dead &&
            !t.owner &&
            t.body.mass <= 2 &&
            t.at.y < 1.4 &&
            dist(p, t) < 4,
        ),
      );
      if (t) {
        x = t.x - p.x;
        z = t.z - p.z;
        if (dist(p, t) < 1.4) {
          this.grab(p, t);
          if (p.hold) {
            x = q.x - p.x;
            z = q.z - p.z;
          }
        }
      }
    }
    const orb = this.lucky.orb;
    if (
      orb &&
      !orb.owner &&
      !orb.dead &&
      !p.hold &&
      orb.at.y < 1.4 &&
      dist(p, orb) < 4.5
    ) {
      x = orb.x - p.x;
      z = orb.z - p.z;
      if (dist(p, orb) < 1.5) this.grab(p, orb);
    }
    if (p.hold?.kind === "lucky") {
      x = -p.x * 0.55 + (p.x - q.x);
      z = -p.z * 0.8 + (p.z - q.z);
    } else if (p.hold?.toy) {
      x = Math.abs(p.x) > 4 ? Math.sign(p.x) : 0;
      z = Math.sign(p.z) || 1;
      this.face(p, x, z);
      if (p.grip < 0.36) this.strike(p);
    } else if (
      p.hold &&
      p.grip < 6.45 &&
      d > 2 &&
      d < 5 &&
      Math.random() < 0.72
    ) {
      this.face(p, q.x - p.x, q.z - p.z);
      this.grab(p);
    } else if (
      d < (p.hold ? (p.hold.kind === "pencil" ? 2.27 : 1.87) : 1.5) &&
      Math.random() < (p.id === 1 ? 0.76 : 0.61)
    ) {
      if (
        !p.hold &&
        Math.random() <
          (q.dazed && q.stun > 0 ? 0.78 : p.id === 4 ? 0.31 : 0.17)
      )
        this.grab(p, q);
      else this.strike(p);
    }
    // Create space after a swing. A carrier backs up to line up a throw.
    if (
      !p.hold?.toy &&
      d < (p.hold ? 2.5 : 2) &&
      (p.cd > 0.2 || (p.hold && p.grip > 6.45))
    ) {
      x = p.x - q.x;
      z = p.z - q.z;
    }
    if (
      Math.abs(p.x) > X * this.scale - 1 ||
      Math.abs(p.z) > Z * this.scale - 0.85
    ) {
      x = -p.x;
      z = -p.z;
    }
    let l = Math.hypot(x, z) || 1;
    p.ax = x / l;
    p.az = z / l;
  }
  get scale() {
    return Math.max(
      0,
      Math.min(1, (floorEnd - this.time) / (floorEnd - shrinkStart)),
    );
  }
  get slopeTime() {
    return this.time % 16;
  }
  get slopeWarning() {
    return this.slopeTime >= 11 && this.slopeTime < 15.5;
  }
  get tilt() {
    const phase = (this.slopeTime - 12.5) / 3;
    return phase <= 0 || phase >= 1
      ? 0
      : (Math.floor(this.time / 16) % 2 ? -1 : 1) *
          0.245 *
          Math.sin(Math.PI * phase);
  }
  updateDesk() {
    // Simulation coordinates rotate with the board. Project gravity into that frame.
    const angle = this.tilt;
    this.world.gravity.set(-21 * Math.sin(angle), -21 * Math.cos(angle), 0);
    if (angle) for (const p of this.all) if (!p.dead) p.body.wakeUp();
    if (this.scale >= 1 || !this.floor.world) return;
    if (!this.scale) {
      this.world.removeBody(this.floor);
      return;
    }
    const box = this.floor.shapes[0];
    box.halfExtents.set(X * this.scale, 0.35, Z * this.scale);
    box.updateConvexPolyhedronRepresentation();
    this.floor.aabbNeedsUpdate = true;
    for (const p of this.all) if (!p.dead && p.body.sleepState) p.body.wakeUp();
  }
  // A knock under the desk frees blocked routes without launching a player.
  knock() {
    this.lastAction = this.time;
    for (const p of this.all) {
      if (p.toy || p.owner || p.dead || p.at.y > 1.6) continue;
      const a = Math.atan2(p.z, p.x) + rand(-0.58, 0.58);
      const speed = rand(3.5, 6.5);
      p.body.wakeUp();
      p.v.set(speed * Math.cos(a), rand(5, 7), speed * Math.sin(a));
      p.body.angularVelocity.set(rand(-8, 8), 3, rand(-8, 8));
      p.launch = null;
      p.source = null;
    }
    this.events.push(["knock", this.players[0]]);
  }
  get fanWarning() {
    return this.night && this.time % fanPeriod >= fanPeriod - 2.4;
  }
  step(input = { x: 0, z: 0 }) {
    if (this.done) return;
    this.events.length = 0;
    this.time += dt;
    this.updateDesk();
    if (this.time - this.lastAction > 5.5) this.knock();
    // Alternating desk fan gusts give loose objects a sideways impulse.
    this.wind =
      this.night && this.time % fanPeriod > fanPeriod - 1.1
        ? Math.floor(this.time / fanPeriod) % 2
          ? 1
          : -1
        : 0;
    if (this.wind)
      for (const q of this.all) {
        if (q.dead || q.owner) continue;
        q.body.wakeUp();
        q.body.force.x +=
          this.wind * (q.toy ? 3.7 : Math.min(5, q.body.mass * 12));
      }
    if (this.time > this.next) {
      const dropAt = this.next;
      this.next += dropAt < 28 ? 7 : 4;
      const t = pick(this.live),
        q = this.add(
          dropAt === 21
            ? "duck"
            : pick(
                dropAt < 21
                  ? ["eraser", "pencil", "ball", "phone"]
                  : ["duck", "book", "orange", "duck", "mug"],
              ),
          t.x + rand(-1, 1),
          7,
          t.z + rand(-1, 1),
        );
      q.v.set(-q.x * 0.38, -1, -q.z * 0.38);
      q.body.angularVelocity.set(2, 3, 1);
    }
    for (let p of this.all) {
      if (p.safe > 0 && (p.safe -= dt) <= 0) p.source = null;
      if (!p.toy) {
        if (!p.owner && p.at.y < -3) {
          p.dead = true;
          this.world.removeBody(p.body);
        }
        continue;
      }
      p.cd -= dt;
      p.swing -= dt;
      p.immune -= dt;
      if (!p.id && this.pending) {
        const { held, until } = this.pending;
        if (
          p.owner ||
          p.hold !== held ||
          p.dead ||
          this.time > until ||
          p.at.y < -0.6
        )
          this.pending = null;
      }
      if (p.dead) {
        drift(this, p, input, dt);
        continue;
      }
      if (p.owner) continue;
      if (this.edge(p)) {
        if (!p.id) this.action = null;
        continue;
      }
      if (p.at.y < -0.6) {
        p.ledge = p.climb = null;
        this.ragdoll(p, false);
        this.release(p);
        p.dead = true;
        if (!p.id) this.action = null;
        if (p.haunt) detach(this, p.haunt);
        p.swing = p.stun = 0;
        p.cd = p.id || this.bot ? 2 + p.id * 0.42 : 0;
        p.v.setZero();
        p.link = null;
        p.rank = this.live.length + 1;
        this.world.removeBody(p.body);
        this.lastAction = this.time;
        const killer = p.lastHit?.until >= this.time ? p.lastHit.by : null;
        if (killer) killer.kos++;
        this.events.push(["out", p, killer]);
        continue;
      }
      if (p.missed && p.swing <= 0) this.hit(p, p.dx, p.dz, 2, 0);
      p.stun -= dt;
      this.ragdoll(p, p.stun > 0);
      if (p.stun > 0) continue;
      p.dazed = false;
      if (p.jumped && this.canJump(p)) p.jumped = false;
      if (!p.body.fixedRotation) {
        p.body.fixedRotation = true;
        p.body.updateMassProperties();
        p.body.angularVelocity.setZero();
        p.body.quaternion.set(0, 0, 0, 1);
      }
      if (p.id || this.bot) {
        if ((p.think -= dt) <= 0) this.ai(p);
        if (p.at.y > 0.2) this.unstick(p);
      } else {
        p.ax = input.x;
        p.az = input.z;
      }
      if (p.swing <= 0 && !(this.action?.held && !p.id))
        this.face(p, p.ax, p.az);
      if (!p.id && this.pending && this.actionDelay(p, this.pending.grab) <= 0)
        this.command(this.pending.grab);
      const action = !p.id && this.action;
      if (action) action.update(this, p, input, dt);
      const speed =
        (p.id || this.bot ? botSpeed : 2.35) *
        (p.hold?.toy ? 0.72 : 1) *
        (1 - (p.haunt?.slow ?? 0));
      const belowEdge =
        p.at.y < 0.14 &&
        (Math.abs(p.x) > X * this.scale || Math.abs(p.z) > Z * this.scale);
      const drag = belowEdge
        ? 0
        : p.at.y < 0.54
          ? 0.24 - Math.abs(this.tilt) * 0.72
          : 0.035;
      p.v.x += (p.ax * speed - p.v.x) * drag;
      p.v.z += (p.az * speed - p.v.z) * drag;
      if (p.climb) {
        const e = p.climb;
        const speed = p.at.y > 0.4 ? 4.8 : 0;
        p.v.x = e.dx * speed;
        p.v.z = e.dz * speed;
        if ((e.left -= dt) <= 0) p.climb = null;
      }
      const forward = p.dx * p.v.x + p.dz * p.v.z;
      p.run =
        !p.hold &&
        !p.jumped &&
        !p.climb &&
        p.at.y < 0.5 &&
        p.swing <= 0 &&
        forward > (p.id || this.bot ? 1.18 : 1.8)
          ? p.run + dt
          : 0;
      p.stride += Math.hypot(p.v.x, p.v.z) * dt * 4;
      if (p.hold) {
        let q = p.hold;
        const spin = action ? action.spin : 0;
        const reach = action
          ? (q.toy ? 0.89 : 0.64) + spin * 0.6
          : p.swing > 0
            ? 1.14
            : 0.52;
        const sweep = p.swing > 0 ? (p.swing / 0.24 - 0.5) * 2.45 : 0;
        const dx = p.dx * Math.cos(sweep) + p.dz * Math.sin(sweep);
        const dz = p.dz * Math.cos(sweep) - p.dx * Math.sin(sweep);
        const lift =
          q.toy && p.swing <= 0 ? Math.min(1, (1.35 - p.grip) / 0.42) : 1;
        if (q.toy) {
          const resist = !q.id && !this.bot;
          const tx = resist ? input.x : 0,
            tz = resist ? input.z : 0;
          const height = action
            ? 0.45 + 0.12 * spin
            : p.swing > 0
              ? 0.84
              : 0.42 + 1.28 * lift;
          for (const hand of p.hands) {
            const offset = hand.pivotB.x;
            hand.pivotA.set(
              dx * reach + dz * offset + tx * 0.25,
              height,
              dz * reach - dx * offset + tz * 0.25,
            );
          }
          q.body.force.x += tx * 26;
          q.body.force.z += tz * 26;
          q.body.force.y += 15;
        } else {
          q.at.set(
            p.x + dx * reach,
            p.at.y +
              (action ? 1.18 - 1.11 * spin : p.swing > 0 ? 0.36 : 1.18) +
              q.h,
            p.z + dz * reach,
          );
          q.v.setZero();
          q.body.angularVelocity.setZero();
          q.body.quaternion.setFromEuler(
            0.1,
            Math.atan2(p.dx, p.dz) +
              (action ? (q.kind === "pencil" ? Math.PI / 2 : 0) : p.swing * 9),
            0.18,
          );
        }
        if (action) action.sweep(this, p, q);
        else if ((p.grip -= dt) < 0) this.release(p, 4);
      }
    }
    if (this.live.length > 1) this.lucky.update(this);
    this.all = this.all.filter((p) => p.toy || !p.dead);
    // Cannon limits friction per tangent. Keep walking friction low so diagonal
    // inputs work even at low speed, but retain full drag during knockdowns.
    for (const p of this.live)
      p.ground.friction = p.stun > 0 ? p.slideFriction : 0.001;
    this.world.step(dt);
    if (this.live.length <= 1) {
      this.done = true;
      const finalists = this.live;
      finalists.forEach((p, i) => (p.rank = i + 1));
      this.winner = finalists[0];
    }
  }
}

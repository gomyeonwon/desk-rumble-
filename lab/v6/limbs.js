import { ConeTwistConstraint, Sphere, Vec3 } from "cannon-es";

export const segments = [true, false].flatMap((arm) =>
  [-1, 1].map((side) => ({
    arm,
    side,
    half: arm ? 0.27 : 0.15,
    radius: arm ? 0.102 : 0.092,
  })),
);
const down = new Vec3(0, -1, 0);
export function attach(rig, make, group) {
  for (const part of rig.parts) {
    part.collisionFilterGroup = group;
    part.collisionFilterMask = ~group;
  }
  return segments.map(({ arm, side, half, radius }) => {
    const parent = arm ? rig.chest : rig.base;
    const pivotA = new Vec3(side * (arm ? 0.35 : 0.215), arm ? 0.15 : 0.075, 0);
    const pivotB = new Vec3(0, half, 0);
    const { x, y, z } = parent.pointToWorldFrame(pivotA);
    const body = make(arm ? 0.045 : 0.035, null, x, y - half, z);
    // Two rounded ends and a central contact prevent hooks on platform seams.
    for (const f of [-1, 0, 1])
      body.addShape(new Sphere(radius), pivotB.scale(f));
    body.rig = rig;
    body.collisionFilterGroup = group;
    body.collisionFilterMask = ~group;
    rig.parts.push(body);
    rig.lab.add(body, 0.035);
    const joint = new ConeTwistConstraint(parent, body, {
      pivotA,
      pivotB,
      axisA: down,
      axisB: down,
      angle: arm ? 1.85 : 1.1,
      twistAngle: 1.5,
      maxForce: 45,
    });
    rig.lab.world.addConstraint(joint);
    return {
      body,
      parent,
      arm,
      side,
      joint,
      tip: () => body.pointToWorldFrame(pivotB.scale(-1)),
    };
  });
}

// Pose only through bounded, paired torques. The solver remains in charge
// during impacts and carries the reaction back to the trunk.
export function drive(r, dt) {
  if (r.state === "down") return;
  const v = r.base.velocity;
  const pace = Math.min(1, Math.hypot(v.x, v.z) / 2.35);
  r.phase += dt * pace * 13;
  for (const { arm, side, parent, body, joint } of r.limbs) {
    const swing = side * pace * Math.sin(r.phase);
    let goal = parent.vectorToWorldFrame(
      new Vec3(
        side * (arm ? 0.24 : 0.13),
        -1,
        r.grounded ? swing * (arm ? -0.94 : 1.25) : arm ? 0.75 : side * 0.68,
      ),
    );
    if (arm && (r.load || r.anchor)) {
      const target = r.load?.position ?? r.anchor.point;
      goal = target.vsub(parent.pointToWorldFrame(joint.pivotA));
    }
    goal.normalize();
    const torque = body
      .vectorToWorldFrame(down)
      .cross(goal)
      .scale(arm ? 1.55 : 0.63);
    torque.vsub(
      body.angularVelocity
        .vsub(parent.angularVelocity)
        .scale(arm ? 0.112 : 0.036),
      torque,
    );
    const cap = arm ? 1.25 : 0.46;
    if (torque.length() > cap) torque.scale(cap / torque.length(), torque);
    if (arm && r.pair) torque.scale(0.23, torque);
    body.torque.vadd(torque, body.torque);
    parent.torque.vsub(torque, parent.torque);
  }
}

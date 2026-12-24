// Decide only on a reaction tick. In between, keep steering and holding
// the same controls as the player. No world forces or pose changes.
const styles = ["brawler", "survivor", "scavenger", "tease"];
export function think(r, i) {
  const l = r.lab,
    t = l.time;
  const b = (r.brain ??= {
    style: styles[(i - 1) % 4],
    next: t + 0.08 + 0.18 * l.random(),
    stick: {},
    mode: "wait",
    rest: 0,
  });
  if (t >= b.next) {
    b.next = t + 0.13 + 0.22 * l.random();
    const p = r.base.position,
      v = r.base.velocity;
    const near = l.map.boundary(p.vadd(v.scale(0.27)));
    const danger = !near.inside || near.dist < 0.26;
    const cautious = b.style === "survivor",
      playful = b.style === "tease";
    const peers = l.rigs.filter((q) => q !== r && q.active);
    const dist = (q) => p.distanceTo(q.base.position);
    let best = Infinity,
      target;
    for (const q of peers) {
      const score =
        dist(q) +
        (q.pair ? 1 : 0) -
        (q === b.target ? 0.75 : 0) -
        (b.style === "scavenger" && q.state === "down" ? 2 : 0) +
        l.random() * 1.2;
      if (score < best) {
        best = score;
        target = q;
      }
    }
    target = r.pair?.other(r) ?? target;
    const d = target ? dist(target) : Infinity;
    const dir = target
      ? target.base.position.vsub(p).unit()
      : p.negate().unit();
    const mug = l.mug;
    const seekCup =
      !l.trial &&
      !mug.holder &&
      mug.position.y > 0 &&
      !r.pair &&
      (b.style === "scavenger" || playful || mug.position.distanceTo(p) < d);
    const crowd = peers.filter((q) => dist(q) < 1.65).length;
    const slip = l.random() < 0.06;
    const age = t - (r.pair?.started ?? r.grabTime ?? t);
    const flank = playful ? 1 : -1;
    let mode,
      move,
      hold = false;
    if (r.anchor) {
      mode = "recover";
      move = r.anchor.out.negate();
      if (!slip) r.jump();
    } else if (r.state !== "upright") {
      mode = "rise";
      move = { x: 0, z: 0 };
      hold = !!r.load && age < 2 && !danger;
    } else if (danger && !slip) {
      mode = "escape";
      move = near.out.negate();
    } else if (r.load) {
      const edge = target && l.map.boundary(target.base.position);
      const aim = edge && edge.dist < 1.3 && dir.dot(edge.out) > 0.25;
      const release =
        (age > 0.45 && (r.prop ? d < 2.6 : aim && !target.load)) ||
        age > 2.1 + l.random() * 1.8;
      mode = release ? "release" : playful ? "twist" : "drive";
      hold = !release;
      move = aim ? edge.out : playful ? { x: -dir.z, z: dir.x } : dir;
    } else if (r.pair) {
      mode = "resist";
      move = dir.negate();
      hold = age < 2.5 && !slip && (!cautious || age < 1);
    } else if (seekCup && t > b.rest) {
      mode = "cup";
      move = mug.position.vsub(p);
      hold = move.length() < 1.25;
    } else if (
      !target ||
      crowd >= 3 ||
      t < b.rest ||
      (cautious && d < 1.75 && !slip)
    ) {
      mode = "evade";
      move = {
        x: -dir.x - 0.65 * flank * dir.z,
        z: -dir.z + 0.65 * flank * dir.x,
      };
    } else if ((playful || cautious) && d < 2.6 && l.random() < 0.55) {
      mode = "space";
      move = { x: -flank * dir.z, z: flank * dir.x };
    } else {
      mode = "chase";
      move = dir;
      hold = d < 1.75 && !slip;
    }
    if (r.load && !hold) {
      r.drop(
        mode === "release" && !r.regripped && t - r.grabTime > 0.32,
        false,
        "release",
      );
      b.rest = t + 0.45 + l.random() * 0.85;
    }
    if (!hold) b.first = null;
    b.target = target;
    b.mode = mode;
    b.down = hold;
    const jitter = (l.random() - 0.5) * (slip ? 1.4 : 0.24);
    b.stick = { x: move.x - move.z * jitter, z: move.z + move.x * jitter };
  }
  if (b.down && !r.load) {
    r.grab(false, b.first);
    if (r.load) {
      r.regripped = !!b.first;
      b.first = r.load;
    }
  }
  return b.stick;
}

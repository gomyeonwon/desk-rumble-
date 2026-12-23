// Ghosts never rejoin the physics world. Only a linked fighter's walking speed changes.
export function targetFor(m, g) {
  if (!g.dead || g.cd > 0 || g.link || m.done) return null;
  let best = null,
    range = 2.35;
  for (const q of m.players) {
    if (
      q.dead ||
      q.owner ||
      q.ledge ||
      q.climb ||
      q.haunt ||
      q.at.y < 0 ||
      m.time < q.protectedUntil
    )
      continue;
    const d = Math.hypot(q.x - g.x, q.z - g.z);
    if (d < range) {
      best = q;
      range = d;
    }
  }
  return best;
}

export function attach(m, g) {
  const q = targetFor(m, g);
  if (!q) return;
  const human = !m.bot && !g.id;
  g.link = q;
  q.haunt = g;
  g.cd = human ? 6 : 10;
  g.hang = g.duration = human ? 1.6 : 1.2;
  g.slow = human ? 0.5 : 0.35;
  g.side = g.x < q.x ? -1 : 1;
  m.events.push(["haunt", g, q]);
}
export function detach(m, g) {
  if (!g.link) return;
  const q = g.link;
  q.haunt = g.link = null;
  q.protectedUntil = m.time + 3;
  g.hang = 0;
}
export function drift(m, g, input, dt) {
  if (g.link) {
    const q = g.link;
    if (q.dead || q.ledge || q.climb || q.owner || (g.hang -= dt) <= 0)
      detach(m, g);
    else {
      const sway = Math.sin(m.time * 9 + g.id);
      const follow = 1 - Math.exp(-dt * 20);
      g.at.x += (q.x + g.side * (0.62 + sway * 0.1) - g.x) * follow;
      g.at.z += (q.z - 0.22 - g.z) * follow;
      g.at.y += (q.at.y + 0.85 + sway * 0.08 - g.at.y) * follow;
      m.face(g, q.x - g.x, q.z - g.z);
      return;
    }
  }
  const bot = m.bot || g.id;
  let dx = input.x,
    dz = input.z;
  if (bot) {
    const live = m.live;
    if (!live.length) return;
    const q = live[(g.id + Math.floor(m.time / 6)) % live.length];
    const phase = m.time * 0.95 + g.id * 2.4;
    const radius = g.cd > 0 ? 2.2 : 0.9;
    dx = q.x + Math.cos(phase) * radius - g.x;
    dz = q.z + Math.sin(phase) * radius - g.z;
    const length = Math.max(1, Math.hypot(dx, dz));
    dx /= length;
    dz /= length;
  }
  const speed = bot ? 2.8 : 5;
  const clamp = (v, b) => Math.max(-b, Math.min(b, v));
  g.at.x = clamp(g.x + dx * speed * dt, 6.6);
  g.at.z = clamp(g.z + dz * speed * dt, 3.85);
  g.at.y = 1.05 + Math.sin(m.time * 3.7 + g.id) * 0.16;
  m.face(g, dx, dz);
  if (bot && g.cd <= 0 && m.live.length >= 2) attach(m, g);
}

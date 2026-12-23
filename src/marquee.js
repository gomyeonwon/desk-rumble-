import { targetFor } from "./ghosts.js";
import { chargeTime, stops, blastRadius } from "./lucky.js";
import { animals } from "./animals.js";
const panel = document.getElementById("fortune");
const ctx = panel.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const tau = 2 * Math.PI;
const prism = [
  "#ff2753",
  "#ff970a",
  "#fff850",
  "#47ffaf",
  "#0ae3ff",
  "#9862ff",
  "#ff39e4",
];
function gradient(y, h, colors) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}
function label(
  text,
  x,
  y,
  size,
  fill,
  outline = "#330425",
  width = 4,
  font = "Race",
) {
  ctx.font = "900 " + size + "px " + font + ",sans-serif";
  ctx.lineWidth = width;
  ctx.strokeStyle = outline;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
function circle(x, y, r, color, width = 0, end = tau) {
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, end - Math.PI / 2);
  if (width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}
function flare(x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const size = i % 2 ? 0.19 * r : r;
    ctx.lineTo(Math.cos((i * tau) / 8) * size, Math.sin((i * tau) / 8) * size);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function reels(s, age, who, unit, w, h) {
  const result = s.locked === 3,
    win = result && s.win;
  ctx.save();
  ctx.translate(w / 2, h * 0.16);
  const size = (win ? 1.24 : 1) * unit;
  ctx.scale(size, size);
  // Enamel bezel, backlit lamps, three independent reel strips.
  const gold = gradient(-36, 72, [
    "#fffce0",
    "#ff9c00",
    "#fff57e",
    "#924010",
    "#ffc62d",
  ]);
  const red = gradient(-25, 53, ["#fff6a2", "#ff404b", "#a80021", "#ff141f"]);
  if (s.locked >= 2 && (!result || win)) {
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.scale(sign, 1);
      const energy = reduced.matches
        ? 1
        : Math.min(1, Math.max(0, (age - stops[1]) * 5));
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(83, -20 + i * 13);
        ctx.scale(energy, 1);
        const edge = (win ? 93 : 58) - i * 10;
        ctx.beginPath();
        ctx.moveTo(-9, -6);
        ctx.lineTo(edge * 0.53, -9);
        ctx.lineTo(edge, -19 + i * 4);
        ctx.lineTo(edge - 16, 1);
        ctx.lineTo(3, 11);
        ctx.closePath();
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#6c0c48";
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#fff8bb";
        ctx.stroke();
        ctx.fillStyle = gradient(-12, 23, [
          "#fff",
          prism[(i + 4) % 7],
          "#731248",
          "#ffb000",
        ]);
        ctx.fill();
        flare(edge * 0.46, 0, 5 + 2 * Math.cos(age * 6 + i), "#fffce4");
        ctx.restore();
      }
      ctx.restore();
    }
  }
  ctx.fillStyle = gold;
  ctx.strokeStyle = "#571034";
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const [x, y] of [
    [-103, -27],
    [-70, -32],
    [0, -44],
    [70, -32],
    [103, -27],
    [86, 28],
    [0, 40],
    [-86, 28],
  ])
    ctx.lineTo(x, y);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = "#360831";
  ctx.fillRect(-79, -29, 158, 58);
  for (const sign of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const y = i * 7 - 22;
      circle(
        sign * (92 - i * 2),
        y,
        2.7,
        (i + Math.floor(age * 8)) % 3 ? "#fffde1" : "#ff3165",
      );
    }
  for (let i = 0; i < 3; i++) {
    const x = 50 * (i - 1),
      locked = i < s.locked;
    ctx.save();
    ctx.translate(x, 0);
    ctx.beginPath();
    ctx.rect(-23, -25, 46, 50);
    ctx.clip();
    ctx.fillStyle = gradient(
      -25,
      50,
      locked
        ? ["#ffae2d", "#fffddd", "#fff", "#ffb83a"]
        : ["#4b3471", "#f2ffff", "#f2f5ff", "#5e357d"],
    );
    ctx.fillRect(-23, -25, 46, 50);
    const n = locked ? (i === 2 && !s.win ? 6 : 7) : age * (14 + i * 2) + i * 3;
    for (let j = -1; j < 2; j++) {
      const y = (n - Math.floor(n) + j) * 52;
      const digit = (Math.floor(n) - j + 9) % 9 || 9;
      label(digit, 0, y + 1, 62, locked ? red : "#713eaa", "#fff7ab", 5);
    }
    ctx.restore();
  }
  label(
    win ? "超 大 当 り" : result ? "MISS" : who + "  •  RUSH",
    0,
    -34,
    win ? 19 : 14,
    "#fffab7",
    "#780e42",
    4,
    win ? "Arial" : "Race",
  );
  label(
    win
      ? "황금 대폭발"
      : result
        ? "아깝다!"
        : s.locked === 2
          ? "리치!"
          : "LUCKY  SPIN",
    0,
    35,
    win ? 18 : 14,
    "#fff",
    "#950044",
    5,
    win || result || s.locked === 2 ? "Arial" : "Race",
  );
  ctx.restore();
}
function fireworks(o, age, w, h, unit) {
  const eased = Math.min(1, age * 2.3),
    fade = Math.min(1, (1.39 - age) * 2.8);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.globalAlpha = Math.max(0, fade) * 0.78;
  const speed = reduced.matches ? 0 : age;
  const outer = Math.hypot(w, h);
  for (let i = 0; i < 56; i++) {
    ctx.rotate(tau / 56);
    const distance =
      (95 + 55 * Math.sin(i * 43 + speed * 8) + eased * 40) * unit;
    ctx.beginPath();
    ctx.moveTo(distance, 0);
    ctx.lineTo(outer, -outer * 0.02);
    ctx.lineTo(outer, outer * 0.02);
    ctx.closePath();
    ctx.fillStyle = prism[i % 7] + "70";
    ctx.fill();
  }
  for (let i = 0; i < 84; i++) {
    const a = i * 2.4;
    const r = (45 + speed * (150 + ((i * 97) % 430))) * unit;
    flare(
      Math.cos(a) * r,
      Math.sin(a) * r + speed ** 2 * 110 * unit,
      (4 + (i % 10)) * unit,
      i % 3 ? prism[i % 7] : "#fff",
    );
  }
  ctx.restore();
}
function ghostEffects(m, project, unit) {
  const me = m.players[0],
    target = targetFor(m, me);
  if (target) {
    const o = project(target.at);
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -m.time * 22;
    circle(o.x, o.y - 8 * unit, 30 * unit, "#85ffff", 3);
    ctx.restore();
  }
  for (const g of m.players) {
    if (!g.dead || g.at.y < 0) continue;
    const a = project({ x: g.x, y: g.at.y + 0.26, z: g.z });
    const color = g.id ? "#8dfaff" : "#dcff58";
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(unit, unit);
    ctx.lineCap = "round";
    if (g.link) {
      const b = project({ x: g.link.x, y: g.link.at.y + 0.29, z: g.link.z });
      const dx = (b.x - a.x) / unit,
        dy = (b.y - a.y) / unit;
      ctx.save();
      ctx.rotate(Math.atan2(dy, dx));
      const n = Math.max(3, Math.floor(Math.hypot(dx, dy) / 8));
      for (let i = 1; i <= n; i++) {
        ctx.beginPath();
        ctx.ellipse(
          (i * Math.hypot(dx, dy)) / (n + 1),
          0,
          5,
          i % 2 ? 3 : 1.8,
          0,
          0,
          tau,
        );
        ctx.strokeStyle = "#163854";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
      circle(dx, dy, 26, "#151d42bb", 5);
      circle(dx, dy, 26, color, 3, (tau * g.hang) / g.duration);
      label(
        "▼ −" + Math.round(g.slow * 100) + "%",
        dx,
        dy + 35,
        13,
        color,
        "#111836",
        4,
        "Arial",
      );
    } else {
      for (let i = 1; i <= 3; i++)
        circle(-g.dx * i * 4, 13 + i * 3, 4 - i, color + "aa");
    }
    ctx.beginPath();
    ctx.ellipse(0, -20, 11, 3.4, -0.15, 0, tau);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#10253d88";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }
}
export function marquee(m, skin, project) {
  const { orb, spin: s } = m.lucky;
  panel.hidden = !orb && !s && !m.players.some((p) => p.dead);
  if (panel.hidden) return;
  const w = innerWidth,
    h = innerHeight,
    unit = Math.min(w / 570, h / 415, 1.65);
  const ratio = Math.min(devicePixelRatio, 1.5, 1400 / w);
  if (
    panel.width !== Math.round(w * ratio) ||
    panel.height !== Math.round(h * ratio)
  ) {
    panel.width = Math.round(w * ratio);
    panel.height = Math.round(h * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ghostEffects(m, project, unit);
  if (orb) {
    const o = project(orb.at),
      r = 25 * unit;
    const held = orb.owner,
      remaining = held ? Math.max(0, chargeTime - (m.time - orb.since)) : 0;
    circle(o.x, o.y, r, "#5e240a", 5);
    circle(
      o.x,
      o.y,
      r,
      "#ffdd31",
      3,
      held ? tau * (1 - remaining / chargeTime) : tau,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6 + (reduced.matches ? 0 : m.time * 2.4);
      flare(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, 6 * unit, "#fff9a0");
    }
    const title = held
      ? (held.id ? animals[(held.id + skin) % 6] : "버텨!") +
        " " +
        remaining.toFixed(1)
      : "꾹 잡기  777";
    label(
      title,
      o.x,
      Math.max(15, o.y - r - 13),
      14 * unit,
      "#ffe85d",
      "#35112d",
      4,
      "Arial",
    );
    return;
  }
  if (!s) return;
  const age = m.time - s.start;
  if (s.origin) {
    const elapsed = age - stops[2],
      o = project(s.origin);
    fireworks(o, elapsed, w, h, unit);
    if (elapsed < 0.75) {
      const size = blastRadius * Math.min(1, elapsed * 2.6);
      ctx.globalAlpha = Math.min(1, (0.75 - elapsed) * 3);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        for (let j = 0; j <= 72; j++) {
          const r = size * (1 - i * 0.07),
            a = (tau * j) / 72;
          const point = project({
            x: s.origin.x + Math.cos(a) * r,
            y: 0.4,
            z: s.origin.z + Math.sin(a) * r,
          });
          ctx.lineTo(point.x, point.y);
        }
        ctx.lineWidth = 5 * unit;
        ctx.strokeStyle = ["#fffbd7", "#ffbb00", "#ff208a", "#5bfcff"][i];
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  const who = s.caster.id ? animals[(skin + s.caster.id) % 6] : "YOU";
  reels(s, age, who, unit, w, h);
}

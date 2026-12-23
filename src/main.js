import { Match, dt, names } from "./sim.js";
import { colors } from "./art.js";
import {
  draw,
  select,
  lighting,
  clear,
  knockCamera,
  impact,
  info,
  resize,
} from "./view.js";
const $ = (id) => document.getElementById(id);
let night = false,
  lastOut = -10,
  m,
  skin = 0,
  ctx,
  sound = true,
  frozen = false,
  dismiss = null,
  acc = 0,
  previous = 0,
  lead = 0,
  stick = null,
  joy = { x: 0, z: 0 },
  keys = new Set(),
  slow = 0;
function beep(f, t = 0.12, type = "sine") {
  if (!ctx || !sound) return;
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    n = ctx.currentTime;
  o.type = type;
  o.frequency.value = f;
  o.frequency.exponentialRampToValueAtTime(f * 0.38, n + t);
  g.gain.setValueAtTime(0.115, n);
  g.gain.exponentialRampToValueAtTime(0.001, n + t);
  o.connect(g);
  g.connect(ctx.destination);
  o.start();
  o.stop(n + t);
}
function unlock() {
  if (window.AudioContext) {
    ctx ??= new AudioContext();
    ctx.resume();
  }
}
function choose(i) {
  skin = i;
  select(i);
  Array.from($("colors").children).forEach((b, j) =>
    b.setAttribute("aria-pressed", j === i),
  );
}
colors.forEach((c, i) => {
  const b = document.createElement("button");
  b.setAttribute(
    "aria-label",
    ["주황", "파랑", "연두", "보라", "노랑", "분홍"][i],
  );
  b.style.setProperty("--c", c);
  b.onclick = () => {
    choose(i);
    beep(400 + i * 85);
  };
  $("colors").append(b);
});
choose(0);
$("arena").onclick = () => {
  night = !night;
  lighting(night);
  $("arena").textContent = night
    ? "02  /  NIGHT SHIFT  ⇄"
    : "01  /  WORKBENCH  ⇄";
};
function resetStick() {
  stick = null;
  joy = { x: 0, z: 0 };
  $("nub").style.transform = "";
}
function resetInput() {
  if (m) m.pending = null;
  keys.clear();
  resetStick();
}
function closeDialog() {
  dismiss = null;
  frozen = false;
  previous = performance.now();
  $("modal").hidden = true;
  $("ok").onclick = null;
  resetInput();
}
function launch(play = true) {
  closeDialog();
  clear();
  unlock();
  acc = 0;
  $("home").hidden = play;
  $("play").hidden = $("pause").hidden = !play;
  m = play ? new Match(false, night) : null;
  lastOut = -10;
  lead = 1.25;
  beep(600);
  if (m) hud();
}
function modal(label, title, body, action, fn) {
  resetInput();
  frozen = true;
  dismiss = fn === closeDialog ? closeDialog : null;
  $("modal").hidden = false;
  $("back").hidden = !m;
  $("kicker").textContent = label;
  $("title").textContent = title;
  $("body").textContent = body;
  $("ok").textContent = action;
  $("ok").onclick = fn;
}
function showHelp() {
  if (frozen || m?.done) return;
  modal(
    "DESK RUMBLE",
    "HOW TO PLAY",
    "조이스틱 / WASD  ·  이동\n잡기 / E  ·  한 번 더 누르면 던지기\n밀기 / Space  ·  들고 있으면 휘두르기\n잡히면 두 번 눌러 탈출 · 탈락 후 잡기로 매달리기",
    m ? "계속하기" : "확인",
    closeDialog,
  );
}
function pause() {
  if (!m || frozen || m.done) return;
  modal("DESK RUMBLE", "PAUSED", "", "계속하기", closeDialog);
}
$("start").onclick = () => launch();
$("back").onclick = () => launch(false);
$("pause").onclick = pause;
$("help").onclick = showHelp;
$("audio").onclick = () => {
  unlock();
  sound = !sound;
  $("audio").classList.toggle("mute", !sound);
  $("audio").setAttribute("aria-pressed", sound);
  beep(780);
};
function action(grab) {
  if (document.hidden || !m || frozen || lead > 0 || m.done) return;
  m.command(grab);
  effects();
}
$("hit").onpointerdown = (e) => {
  e.preventDefault();
  action(false);
};
$("grab").onpointerdown = (e) => {
  e.preventDefault();
  action(true);
};
function move(e) {
  if (e.pointerId !== stick) return;
  const r = $("stick").getBoundingClientRect(),
    x = e.clientX - r.left - r.width / 2,
    z = e.clientY - r.top - r.height / 2;
  const l = Math.max(r.width * 0.31, Math.hypot(x, z));
  joy = { x: x / l, z: z / l };
  $("nub").style.transform =
    "translate(" +
    joy.x * r.width * 0.31 +
    "px," +
    joy.z * r.width * 0.31 +
    "px)";
}
$("stick").onpointerdown = (e) => {
  if (stick !== null || frozen || document.hidden) return;
  stick = e.pointerId;
  $("stick").setPointerCapture(stick);
  move(e);
};
$("stick").onpointermove = move;
$("stick").onpointercancel = $("stick").onlostpointercapture = (e) => {
  if (e.pointerId === stick) resetStick();
};
addEventListener("keydown", (e) => {
  if (document.hidden) return;
  if (m && !frozen && ["Space", "KeyE"].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === "Escape") {
    if (frozen) dismiss?.();
    else pause();
    return;
  }
  if (!m || frozen) return;
  keys.add(e.code);
  if (["Space", "KeyE"].includes(e.code)) {
    e.preventDefault();
    action(e.code === "KeyE");
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
// Mobile browser chrome and transient focus changes must never open a dialog.
addEventListener("blur", resetInput);
function syncVisibility() {
  resetInput();
  previous = performance.now();
  acc = 0;
}
document.addEventListener("visibilitychange", syncVisibility);
addEventListener("pageshow", syncVisibility);
addEventListener("pagehide", syncVisibility);
function effects() {
  for (let [kind, p, source] of m.events) {
    if (kind === "knock") {
      knockCamera();
      beep(90, 0.32, "triangle");
      continue;
    }
    if (kind === "out") {
      lastOut = m.time;
      $("feed").textContent = p.id
        ? (source ? names[source.id] + " → " : "") + names[p.id] + "  OUT"
        : "탈락 · 가까이 가서 매달리기";
      $("feed").style.borderColor = colors[(p.id + skin) % 6];
    }
    if (kind === "hit" || kind === "out") {
      impact(p);
      if (!p.id && sound) navigator.vibrate?.(26);
    }
    if (kind === "hit" && source && !source.toy) {
      const pitch = {
        mug: 980,
        book: 84,
        pencil: 580,
        ball: 760,
        phone: 380,
        eraser: 170,
        orange: 130,
        duck: 490,
      }[source.kind];
      beep(
        pitch,
        source.kind === "mug" ? 0.35 : 0.1,
        source.kind === "duck" ? "sawtooth" : "sine",
      );
    }
    beep(
      { hit: 125, out: 370, swing: 210, throw: 520, grab: 820 }[kind],
      kind === "out" ? 0.45 : 0.104,
      kind === "hit" ? "triangle" : "sine",
    );
  }
  m.events.length = 0;
}
function hud() {
  const p = m.players[0];
  $("left").textContent = m.live.length + "/6";
  $("feed").hidden = m.time - lastOut > 2;
  $("wind").hidden = !m.night || m.time % 12 < 9.6;
  $("wind").textContent = m.wind
    ? m.wind < 0
      ? "◀◀  FAN"
      : "FAN  ▶▶"
    : "선풍기 작동 임박";
  $("status").textContent = p.dead ? "GHOST" : p.owner ? "잡혔다!" : "YOU";
  $("you").textContent = p.dead ? "GHOST" : "YOU";
  $("hit").classList.toggle("wait", !p.owner && (p.cd > 0 || p.stun > 0));
  $("grab").classList.toggle(
    "wait",
    !p.owner && (p.cd > 0 || (!p.dead && p.stun > 0)),
  );
  $("hp").style.width =
    (p.dead
      ? Math.min(1, Math.max(0, 1 - p.cd / 6)) * 100
      : Math.max(0, p.hp)) + "%";
  const remaining = Math.max(0, Math.ceil(75 - m.time));
  $("clock").textContent =
    "0" +
    Math.floor(remaining / 60) +
    ":" +
    String(remaining % 60).padStart(2, "0");
  $("hit").hidden = p.dead;
  $("hit").textContent = p.hold ? (p.hold.toy ? "던지기" : "휘두르기") : "밀기";
  $("grab").textContent = p.dead
    ? p.cd > 0
      ? Math.ceil(p.cd) + "s"
      : "매달리기"
    : p.hold
      ? "던지기"
      : "잡기";
  if (p.owner) {
    $("grab").textContent = $("hit").textContent = p.struggle
      ? "한 번 더"
      : "탈출 ×2";
  }
  $("alert").textContent =
    lead > 0.38
      ? "READY"
      : lead > -0.45
        ? "GO!"
        : m.time > 45 && m.time < 47
          ? "OVERTIME"
          : "";
}
function tick(t) {
  if (document.hidden) {
    requestAnimationFrame(tick);
    return;
  }
  const elapsed = Math.max(0, (t - previous) / 1000),
    d = Math.min(0.2, elapsed);
  previous = t;
  if (elapsed > 0.043) {
    slow = Math.min(39, slow + 1);
    if (slow === 16) resize(0.94);
    if (slow === 38) resize(0.75);
  } else slow = Math.max(0, slow - 1);
  if (!frozen) {
    if (m && !m.done) {
      lead -= d;
      if (lead < 0) acc += d;
      const key = (a, b) => Number(keys.has(a) || keys.has(b));
      let x = joy.x + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
        z = joy.z + key("KeyS", "ArrowDown") - key("KeyW", "ArrowUp");
      let l = Math.max(1, Math.hypot(x, z));
      while (acc >= dt && !m.done) {
        m.step({ x: x / l, z: z / l });
        effects();
        acc -= dt;
      }
      hud();
      if (m.done) {
        const rank = m.players[0].rank || 1;
        modal(
          "SURVIVAL  /  " + Math.floor(m.time) + " SEC",
          !m.winner ? "DRAW" : m.winner.id ? "#" + rank : "VICTORY",
          (m.winner ? names[m.winner.id] + " 승리" : "동시 탈락") +
            "\n내 기록  ·  " +
            m.players[0].kos +
            " KO  ·  " +
            m.players[0].hits +
            "회 적중",
          "다시 경기",
          () => launch(),
        );
      }
    }
    draw(m, skin, t / 1000, d);
  }
  requestAnimationFrame(tick);
}
document.querySelector("canvas").addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  modal("GRAPHICS", "GPU RESET", "그래픽 연결이 끊겼습니다.", "새로고침", () =>
    location.reload(),
  );
  $("back").hidden = true;
});
if (location.search === "?qa")
  window.qa = {
    get match() {
      return m;
    },
    info,
    get joy() {
      return joy;
    },
    launch,
  };
requestAnimationFrame(tick);

import { targetFor } from "./ghosts.js";
import { Match, dt, floorEnd, shrinkStart } from "./sim.js";
import { animals, portrait } from "./animals.js";
import { colors } from "./art.js";
import {
  draw,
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
  $("hero").src = portrait(i);
  $("species").textContent = animals[i];
  $("number").textContent = "0" + (i + 1);
  $("avatar").src = portrait(i);
  Array.from($("colors").children).forEach((b, j) =>
    b.setAttribute("aria-pressed", j === i),
  );
}
colors.forEach((c, i) => {
  const b = document.createElement("button");
  b.setAttribute("aria-label", animals[i]);
  b.style.backgroundImage = "url(" + portrait(i) + ")";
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
  $("home").classList.toggle("night", night);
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
  cancelPress();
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
    "조이스틱 / WASD  ·  이동\n짧게 / Space  ·  펀치 또는 휘두르기\n달리며 펀치 · 강타 / 점프 후 펀치 · 날아차기\n길게 / E  ·  잡기 또는 던지기\n점프 / J  ·  잡히면 버튼 두 번으로 탈출\n절벽에서 점프로 복귀 (연장 전 1회)\n금구슬 2.4초 지키기 · 777 충격파\n유령 · 가까이서 매달리면 이동 속도 절반",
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
// Gameplay uses Pointer Events. Suppress native double-tap zoom without debouncing taps.
const preventZoom = (e) => {
  if (e.cancelable) e.preventDefault();
};
addEventListener("dblclick", preventZoom, { capture: true });
$("play").addEventListener("touchend", preventZoom, { passive: false });
$("play").addEventListener("gesturestart", preventZoom, { passive: false });
const holdMs = 320;
let press = null;
function cancelPress() {
  if (press) clearTimeout(press.timer);
  press = null;
  $("hit").classList.remove("charging");
}
function finishPress(long) {
  if (!press) return;
  const start = press;
  cancelPress();
  const p = m?.players[0];
  if (start.p === p && !p.owner && !p.dead && p.hold === start.held)
    action(long);
}
$("hit").onpointerdown = (e) => {
  e.preventDefault();
  if (
    e.button !== 0 ||
    press ||
    !m ||
    m.done ||
    frozen ||
    lead > 0 ||
    document.hidden
  )
    return;
  const p = m.players[0];
  if (p.dead || p.owner) return action(true);
  if (e.isTrusted) $("hit").setPointerCapture(e.pointerId);
  press = {
    p,
    held: p.hold,
    id: e.pointerId,
    at: e.timeStamp,
    timer: setTimeout(() => finishPress(true), holdMs),
  };
  $("hit").classList.add("charging");
};
$("hit").onpointerup = (e) => {
  if (press?.id === e.pointerId) finishPress(e.timeStamp - press.at >= holdMs);
};
$("hit").onpointercancel = $("hit").onlostpointercapture = (e) => {
  if (press?.id === e.pointerId) cancelPress();
};
$("hit").oncontextmenu = (e) => e.preventDefault();
function jump() {
  if (!m || frozen || lead > 0 || document.hidden || m.done) return;
  if (m.players[0].owner) return action(false);
  if (m.jump()) beep(680, 0.13);
}
$("jump").onpointerdown = (e) => {
  e.preventDefault();
  jump();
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
$("stick").onpointerup =
  $("stick").onpointercancel =
  $("stick").onlostpointercapture =
    (e) => {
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
  if (e.code === "KeyJ") jump();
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
const fighterName = (id) => (id ? animals[(skin + id) % 6] : "YOU");
function effects() {
  for (let [kind, p, source] of m.events) {
    if (kind === "haunt") {
      if (!p.id || !source.id) {
        beep(880, 0.22, "triangle");
        beep(440, 0.32);
        if (sound) navigator.vibrate?.([22, 30, 40]);
      }
      continue;
    }
    if (kind === "chime") {
      beep(source, 0.24, "triangle");
      continue;
    }
    if (kind === "blast") {
      knockCamera();
      for (const tone of [110, 440, 660, 880, 1320])
        beep(tone, 0.68, "triangle");
      if (sound) navigator.vibrate?.([45, 35, 70]);
      continue;
    }
    if (kind === "knock") {
      knockCamera();
      beep(90, 0.32, "triangle");
      continue;
    }
    if (kind === "out") {
      lastOut = m.time;
      $("feed").textContent = p.id
        ? (source ? fighterName(source.id) + " → " : "") +
          fighterName(p.id) +
          "  OUT"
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
        lucky: 1420,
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
      { hit: 125, out: 370, swing: 210, throw: 520, grab: 820, catch: 295 }[
        kind
      ],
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
  $("wind").hidden = !m.fanWarning && !m.slopeWarning;
  $("wind").textContent = m.slopeWarning
    ? Math.floor(m.time / 16) % 2
      ? "책상 기울기 ▶▶"
      : "◀◀ 책상 기울기"
    : m.wind
      ? m.wind < 0
        ? "◀◀  FAN"
        : "FAN  ▶▶"
      : "선풍기 작동 임박";
  const target = targetFor(m, p);
  $("status").textContent = p.link
    ? "매달림 " + p.hang.toFixed(1)
    : p.haunt
      ? "감속 중"
      : p.ledge
        ? "매달림"
        : p.dead
          ? "GHOST"
          : p.owner
            ? "잡혔다!"
            : p.dazed && p.stun > 0
              ? "기절"
              : "YOU";
  $("you").textContent = p.ledge
    ? "↑ " + p.ledge.left.toFixed(1)
    : p.dead
      ? "GHOST"
      : "YOU";
  $("hit").classList.toggle(
    "wait",
    p.dead ? !target : !p.owner && m.actionDelay(p, true) > 0,
  );
  $("hit").classList.toggle("inRange", !!target);
  $("jump").classList.toggle("wait", !p.owner && !m.canJump(p));
  const remaining = Math.max(0, Math.ceil(floorEnd - m.time));
  $("clock").hidden = !!m.lucky.spin;
  $("wind").hidden ||= !!m.lucky.spin;
  $("clock").textContent =
    "0" +
    Math.floor(remaining / 60) +
    ":" +
    String(remaining % 60).padStart(2, "0");
  $("tap").classList.toggle("wait", !!p.hold && p.cd > 0);
  $("jump").hidden = p.dead;
  $("hit").hidden = !!p.ledge;
  if (p.ledge) cancelPress();
  if (press && (p.owner || p.dead || p.stun > 0 || p.hold !== press.held))
    cancelPress();
  const escape = p.struggle ? "한 번 더" : "탈출 ×2";
  $("jump").textContent = p.ledge ? "오르기" : p.owner ? escape : "점프";
  $("tap").textContent = p.dead
    ? p.link
      ? "매달림"
      : p.cd > 0
        ? Math.ceil(p.cd) + "s"
        : "매달리기"
    : p.owner
      ? escape
      : p.hold
        ? "휘두르기"
        : m.moveType(p) === "kick"
          ? "날아차기"
          : m.moveType(p) === "rush"
            ? "강펀치"
            : "펀치";
  $("long").textContent = p.dead
    ? p.link
      ? "속도 −50%"
      : p.cd > 0
        ? "충전 중"
        : target
          ? "지금!"
          : "더 가까이"
    : p.owner
      ? ""
      : p.hold
        ? "꾹 던지기"
        : "꾹 잡기";
  $("alert").textContent =
    lead > 0.38
      ? "READY"
      : lead > -0.45
        ? "GO!"
        : m.time >= shrinkStart && m.time < shrinkStart + 2
          ? "책상 축소"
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
          (m.winner ? fighterName(m.winner.id) + " 승리" : "동시 탈락") +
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

import { photoMap } from "./map.js";
import { setArena, pauseArena } from "../play.js";
const $ = (id) => document.getElementById(id);
const original = $("original");
if (!("capture" in $("capture")) && !navigator.maxTouchPoints)
  $("cameraLabel").hidden = true;
function analyze(rgba, gpu) {
  return new Promise((resolve) => {
    let worker;
    const done = (value, cancelled = false) => {
      clearTimeout(timeout);
      worker?.terminate();
      $("skip").onclick = null;
      if (!value && gpu && !cancelled) resolve(analyze(rgba, false));
      else resolve(value);
    };
    const timeout = setTimeout(() => done(null), 45000);
    $("skip").onclick = () => done(null, true);
    try {
      worker = new Worker("./worker.js");
      worker.onerror = () => done(null);
      worker.onmessage = (e) => done(e.data);
      worker.postMessage({ rgba, gpu });
    } catch {
      done(null);
    }
  });
}
function diagnostic(id, values) {
  const canvas = $(id);
  canvas.width = canvas.height = 320;
  canvas.style.objectFit = "fill";
  const g = canvas.getContext("2d");
  const img = g.createImageData(320, 320);
  values.forEach((v, i) =>
    img.data.set([v * 255, v * 255, v * 255, 255], 4 * i),
  );
  g.putImageData(img, 0, 0);
}
// Counter the fixed camera foreshortening. Pad portraits instead of
// stretching the subject across the whole arena.
function projection(source) {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 768;
  const g = canvas.getContext("2d");
  const aspect = source.width / source.height;
  const u = Math.min(1, aspect / 2),
    v = Math.min(1, 2 / aspect);
  g.fillStyle = "#203847";
  g.fillRect(0, 0, 1536, 768);
  g.globalAlpha = 0.25;
  g.drawImage(source, 0, 0, 1536, 768);
  g.globalAlpha = 1;
  g.drawImage(source, 768 * (1 - u), 384 * (1 - v), 1536 * u, 768 * v);
  return { canvas, u, v };
}
function review() {
  pauseArena(true);
  $("studio").hidden = $("return").hidden = true;
  $("review").hidden = false;
}
$("return").onclick = review;
$("compare").onclick = () => {
  $("studio").hidden = false;
  $("return").hidden = false;
};
$("change").onclick = () => {
  pauseArena(true);
  $("studio").hidden = false;
  $("return").hidden = false;
};
$("play").onclick = () => {
  $("review").hidden = true;
  pauseArena(false);
};
for (const input of [$("pick"), $("capture")])
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    $("return").hidden = $("strip").hidden = true;
    $("pick").disabled = $("capture").disabled = true;
    const url = URL.createObjectURL(file);
    $("progress").textContent = "사진을 여는 중…";
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1536 / Math.max(image.width, image.height));
      original.width = Math.max(1, Math.round(image.width * scale));
      original.height = Math.max(1, Math.round(image.height * scale));
      original
        .getContext("2d")
        .drawImage(image, 0, 0, original.width, original.height);
      image.src = "";
      const tile = document.createElement("canvas");
      tile.width = tile.height = 320;
      const g = tile.getContext("2d");
      g.drawImage(original, 0, 0, 320, 320);
      $("strip").hidden = $("skip").hidden = false;
      for (const id of ["mask", "depth"]) $(id).parentElement.hidden = true;
      $("progress").textContent = "기기에서 피사체와 굴곡을 분석 중…";
      const gpu =
        !!navigator.gpu && new URLSearchParams(location.search).has("gpu");
      const data = await analyze(g.getImageData(0, 0, 320, 320).data, gpu);
      if (data)
        for (const id of ["mask", "depth"]) {
          diagnostic(id, data[id]);
          $(id).parentElement.hidden = false;
        }
      const { canvas, u, v } = projection(original);
      const map = photoMap(data, u, v);
      const status = map.steer
        ? "분할 AI · 합성 깊이 근사 · " +
          data.backend +
          " · 준비 " +
          data.load +
          " ms · 추론 " +
          data.ms +
          " ms"
        : data
          ? "안전한 윤곽 부족 · 평면 대체 (AI 미적용)"
          : "분석 실패 또는 중단 · 평면 대체 (AI 미적용)";
      $("progress").textContent = status;
      $("report").textContent = status + "　 /　 노란 테두리 밖은 낙사";
      setArena(map, canvas);
      review();
    } catch {
      $("progress").textContent =
        "사진을 열 수 없습니다. JPG 또는 PNG로 다시 시도하세요.";
      $("return").hidden = !$("report").textContent;
    } finally {
      URL.revokeObjectURL(url);
      $("skip").hidden = true;
      $("pick").disabled = $("capture").disabled = false;
    }
  };

import {
  ALL_FORMATS,
  BlobSource,
  Input,
  Output,
  Mp4OutputFormat,
  WebMOutputFormat,
  BufferTarget,
  Conversion,
  canEncodeVideo,
  canEncodeAudio,
} from "mediabunny";
const $ = (s) => document.querySelector(s);
const fmt = (bytes) =>
  bytes < 1000000
    ? Math.ceil(bytes / 1000) + " KB"
    : (bytes / 1000000).toFixed(2) + " MB";
let current, source, download, url;
function stop() {
  current?.abort();
  current = null;
  if (url) URL.revokeObjectURL(url);
  url = download = null;
  for (const el of [$("video"), $("img")]) {
    el.hidden = true;
    el.removeAttribute("src");
  }
  $("video").load();
  $("#save").removeAttribute("href");
  $("#save").hidden = $("#share").hidden = true;
}
function inputFor(file) {
  return new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
}
function progress(value) {
  $("progress").value = value;
  $("#pct").textContent = Math.floor(value * 100) + "%";
}
function check(signal) {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}
async function photo(file, limit, signal) {
  const image = new Image();
  const src = URL.createObjectURL(file);
  try {
    image.src = src;
    await image.decode();
    check(signal);
    const canvas = document.createElement("canvas");
    let scale = Math.min(
      1,
      2048 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    for (let i = 0; i < 5; i++) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.87 - 0.06 * i),
      );
      check(signal);
      if (!blob) throw Error();
      if (blob.size <= limit) return blob;
      scale *= 0.76;
    }
    throw Error();
  } finally {
    URL.revokeObjectURL(src);
  }
}
class Notice extends Error {}
async function video(file, limit, signal) {
  const input = inputFor(file);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode()))
      throw new Notice(
        "현재 브라우저가 이 영상을 읽지 못합니다. 최신 Safari나 Chrome에서 MP4 파일을 선택해 주세요.",
      );
    const audio = await input.getPrimaryAudioTrack();
    const duration = await input.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) throw Error();
    const w = await track.getDisplayWidth(),
      h = await track.getDisplayHeight();
    const aac = audio && (await audio.getCodec()) === "aac";
    const transcodeAAC =
      audio &&
      (await canEncodeAudio("aac", {
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 96000,
      }));
    const mp4 =
      (await canEncodeVideo("avc", {
        width: 640,
        height: 360,
        bitrate: 750000,
      })) &&
      (!audio || aac || transcodeAAC);
    if (
      !mp4 &&
      !(await canEncodeVideo("vp9", {
        width: 640,
        height: 360,
        bitrate: 750000,
      }))
    )
      throw new Notice(
        "이 브라우저에서는 영상 압축을 지원하지 않습니다. 최신 Safari 또는 Chrome으로 열어 주세요.",
      );
    const copySound = mp4 && audio && !transcodeAAC;
    const soundRate = !audio
      ? 0
      : copySound
        ? (await audio.getBitrate()) || 128000
        : 96000;
    let bitrate = Math.min(
      2200000,
      Math.floor(
        (Math.min(file.size * 0.78, limit * 0.88) * 8) / duration - soundRate,
      ),
    );
    for (let pass = 0; pass < 3; pass++) {
      check(signal);
      if (bitrate < 65000) {
        if (file.size <= limit) return file;
        throw new Notice(
          "영상 길이에 비해 목표 용량이 너무 작습니다. 더 큰 용량을 선택하거나 필요한 구간만 잘라 주세요.",
        );
      }
      const maxSide =
        bitrate >= 1200000
          ? 1280
          : bitrate >= 550000
            ? 960
            : bitrate >= 240000
              ? 720
              : 480;
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const even = (v) => Math.max(2, Math.round((v * scale) / 2) * 2);
      const width = even(w),
        height = even(h);
      const target = new BufferTarget();
      const output = new Output({
        format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
        target,
      });
      const conversion = await Conversion.init({
        input,
        output,
        tracks: "primary",
        tags: {},
        showWarnings: false,
        video: {
          codec: mp4 ? "avc" : "vp9",
          width,
          height,
          fit: "contain",
          frameRate: bitrate < 240000 ? 20 : 30,
          bitrate,
          forceTranscode: true,
          allowRotationMetadata: false,
        },
        audio: !audio
          ? { discard: true }
          : copySound
            ? { codec: "aac" }
            : {
                codec: mp4 ? "aac" : "opus",
                sampleRate: 48000,
                numberOfChannels: 2,
                bitrate: soundRate,
              },
      });
      check(signal);
      if (
        !conversion.isValid ||
        !conversion.utilizedTracks.some((t) => t.isVideoTrack()) ||
        (audio && !conversion.utilizedTracks.some((t) => t.isAudioTrack()))
      )
        throw new Notice(
          "영상이나 소리를 변환할 수 없어 중단했습니다. 최신 브라우저에서 다시 시도해 주세요.",
        );
      $("#state").textContent = pass ? "용량 다시 맞추는 중" : "영상 압축 중";
      $("#message").textContent =
        width +
        " × " +
        height +
        " · " +
        (mp4 ? "MP4" : "WebM") +
        " · " +
        (audio ? "소리 포함" : "무음 원본") +
        "\n완료될 때까지 이 화면을 열어 두세요.";
      conversion.onProgress = (v) => {
        if (!signal.aborted) progress(Math.min(0.99, v));
      };
      const cancel = () => conversion.cancel().catch(() => {});
      signal.addEventListener("abort", cancel, { once: true });
      try {
        await conversion.execute();
      } finally {
        signal.removeEventListener("abort", cancel);
      }
      check(signal);
      const blob = new Blob([target.buffer], {
        type: mp4 ? "video/mp4" : "video/webm",
      });
      if (blob.size <= limit) {
        const verify = inputFor(blob);
        try {
          if (
            !(await verify.getPrimaryVideoTrack()) ||
            (audio && !(await verify.getPrimaryAudioTrack())) ||
            (await verify.computeDuration()) < duration * 0.97
          )
            throw Error();
        } finally {
          verify.dispose();
        }
        return blob;
      }
      bitrate = Math.floor(((bitrate * limit) / blob.size) * 0.78);
    }
    throw new Notice("목표 용량을 초과했습니다. 더 큰 용량을 선택해 주세요.");
  } finally {
    input.dispose();
  }
}
async function start(file) {
  stop();
  source = file;
  const job = (current = new AbortController());
  const limit = Number($("input:checked").value) * 1000000;
  $("#drop").hidden = true;
  $("#job").hidden = false;
  $("#name").textContent = file.name + " · " + fmt(file.size);
  $("#state").textContent = "파일 확인 중";
  $("#message").textContent = "";
  $("#reset").textContent = "취소";
  progress(0);
  try {
    const image =
      /^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type) ||
      /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name);
    if (
      !file.size ||
      (!image &&
        !/^video\//.test(file.type) &&
        !/\.(mp4|mov|webm|m4v)$/i.test(file.name))
    )
      throw new Notice("동영상 또는 정지 사진을 선택해 주세요.");
    const result = await (image ? photo : video)(file, limit, job.signal);
    check(job.signal);
    const keep = result.size >= file.size;
    const ext = image ? "jpg" : result.type === "video/mp4" ? "mp4" : "webm";
    download = keep
      ? file
      : new File(
          [result],
          file.name.replace(/\.[^.]+$/, "") + "-small." + ext,
          { type: result.type },
        );
    url = URL.createObjectURL(download);
    const preview = $(image ? "img" : "video");
    preview.src = url;
    preview.hidden = false;
    $("#save").href = url;
    $("#save").download = download.name;
    $("#save").hidden = false;
    $("#share").hidden = !navigator.canShare?.({ files: [download] });
    $("#state").textContent = keep ? "원본 유지" : "압축 완료";
    $("#pct").textContent = fmt(download.size);
    $("progress").value = 1;
    $("#message").textContent = keep
      ? "이미 목표 이내이며 원본이 더 작거나 추가 압축이 불필요합니다."
      : Math.round((1 - download.size / file.size) * 100) +
        "% 감소 · " +
        ext.toUpperCase() +
        (image ? " · 투명 배경은 흰색으로 바뀝니다." : "");
  } catch (e) {
    if (job.signal.aborted) return;
    $("#state").textContent = "압축을 완료하지 못했습니다";
    $("#pct").textContent = "";
    $("#message").textContent =
      e instanceof Notice
        ? e.message
        : "파일 형식과 브라우저 지원 여부를 확인해 주세요. 원본은 그대로 있습니다.";
    console.warn(e);
  } finally {
    if (!job.signal.aborted) $("#reset").textContent = "다른 파일 선택";
  }
}
$("#file").onchange = (e) => {
  const file = e.target.files[0];
  if (file) start(file);
};
$("fieldset").onchange = () => {
  if (source) start(source);
};
$("#reset").onclick = () => {
  stop();
  source = null;
  $("#file").value = "";
  $("#job").hidden = true;
  $("#drop").hidden = false;
};
$("#share").onclick = async () => {
  try {
    await navigator.share({ files: [download] });
  } catch (e) {
    if (e.name !== "AbortError")
      $("#message").textContent =
        "공유할 수 없습니다. 파일 저장을 이용해 주세요.";
  }
};

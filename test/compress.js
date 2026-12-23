import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
const dir = mkdtempSync(tmpdir() + "/media-");
const clip = dir + "/portrait.mov";
execFileSync("ffmpeg", [
  "-loglevel",
  "error",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=720x1280:rate=30",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440",
  "-t",
  "5",
  "-threads",
  "3",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-crf",
  "12",
  "-c:a",
  "aac",
  clip,
]);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => console.log(m.text().slice(0, 240)));
  await page.goto(process.argv[2] || "http://127.0.0.1:8100/dist/compress/");
  await page.screenshot({ path: "/tmp/compress-start.jpg" });
  page.on("request", (req) => {
    if (req.url().startsWith("http")) requests.push(req.url());
  });
  const choose = (file) => page.locator("#file").setInputFiles(file);
  await page.locator('input[value="5"]').check();
  await choose(clip);
  const finish = async () => {
    await page.waitForFunction(
      () => document.querySelector("#reset").textContent === "다른 파일 선택",
      null,
      { timeout: 90000 },
    );
    console.log(await page.locator("#job").innerText());
  };
  await finish();
  await page.screenshot({ path: "/tmp/compress-result.jpg" });
  assert(await page.locator("#save").isVisible());
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#save").click(),
  ]);
  const path = await file.path();
  const size = statSync(path).size;
  const out = JSON.parse(
    execFileSync("ffprobe", [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      path,
    ]),
  );
  console.log({
    bytes: size,
    duration: out.format.duration,
    streams: out.streams.map((s) => [s.codec_name, s.width, s.height]),
  });
  assert(
    size < 5000000 &&
      out.streams.some((s) => s.codec_type === "audio") &&
      out.streams.some((s) => s.height > s.width) &&
      Math.abs(out.format.duration - 5) < 0.25,
  );
  await page.locator("#reset").click();
  if (process.env.LONG) {
    const long = dir + "/long.mp4";
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-stream_loop",
      "5",
      "-i",
      clip,
      "-c",
      "copy",
      long,
    ]);
    await page.locator('input[value="15"]').check();
    await choose(long);
    await page.waitForFunction(
      () => document.querySelector("progress").value > 0,
    );
    await page.locator('input[value="5"]').check();
    await finish();
    const [small] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#save").click(),
    ]);
    const result = await small.path();
    const seconds = Number(
      execFileSync("ffprobe", [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        result,
      ]),
    );
    console.log(
      "retarget",
      statSync(long).size,
      statSync(result).size,
      seconds,
    );
    assert(statSync(result).size <= 5000000 && Math.abs(seconds - 30) < 0.5);
    await page.locator("#reset").click();
  }
  await choose(clip);
  await page.locator("#reset").click();
  await choose({
    name: "invalid.mov",
    mimeType: "video/quicktime",
    buffer: Buffer.from("bad data"),
  });
  await finish();
  assert(await page.locator("#save").isHidden());
  await page.locator("#reset").click();
  const photo = dir + "/test.png";
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-i",
    clip,
    "-frames:v",
    "1",
    "-threads",
    "1",
    photo,
  ]);
  await choose(photo);
  await finish();
  assert(await page.locator("img").isVisible());
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log("cancel, invalid file, photo and no file uploads passed");
} finally {
  await b.close();
}

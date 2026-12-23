// Run from the repository root with the origin of a static public/ mirror.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { chromium } from "playwright";

const origin = new URL(process.argv[2]).origin;
async function compare(file, path) {
  const response = await fetch(origin + path);
  const body = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, path);
  const type = response.headers.get("content-type");
  if (file.endsWith(".wasm")) assert.match(type, /^application\/wasm/);
  if (file.endsWith(".js") || file.endsWith(".mjs"))
    assert.match(type, /javascript/);
  assert((await readFile(file)).equals(body), path);
}
await compare("legacy/index.html", "/");
for (const entry of await readdir("public/play", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const file = entry.parentPath + "/" + entry.name;
  await compare(
    file,
    file.slice("public".length).replace(/\/index\.html$/, "/"),
  );
}
console.log("Root and /play/ files match");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/");
  await page.waitForSelector("#c");
  await page.goto(origin + "/play/physics-lab/");
  await page.selectOption("#terrain", "bridge");
  await page.tap('[data-count="6"]');
  await page.tap("#reset");
  await page.goto(origin + "/play/photo-lab/");
  await page.setInputFiles("#pick", {
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await page.getByText(/사진을 열 수 없습니다/).waitFor();
  await page.goBack();
  await page.waitForURL(origin + "/play/physics-lab/");
  await page.waitForSelector("#joy");
  await page.goBack();
  await page.waitForURL(origin + "/");
  assert.deepEqual(errors, []);
  console.log("Landscape launch, invalid photo and browser back passed");
} finally {
  await browser.close();
}

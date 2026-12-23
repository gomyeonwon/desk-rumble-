import { build } from "esbuild";
import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
const photo = process.argv.includes("--photo");
const {
  outputFiles: [js],
} = await build({
  entryPoints: [photo ? "lab/photo/app.js" : "lab/play.js"],
  target: "es2020",
  bundle: true,
  minify: true,
  write: false,
  legalComments: "inline",
});
const read = (path) => readFileSync(path, "utf8");
let html = read("lab/index.html")
  .replace(
    "</body>",
    () => `<script>
${read("lab/touch.js")}</script>
</body>`,
  )
  .replace("/*STYLE*/", () => read("lab/style.css"))
  .replace("/*JS*/", () => js.text.replaceAll("</script", "<\\/script"))
  .replace("<!--LICENSES-->", () =>
    ["three", "cannon-es"]
      .map(
        (name) =>
          "<!--\n" + read("node_modules/" + name + "/LICENSE") + "\n-->",
      )
      .join("\n"),
  );
const dir = photo ? "dist-lab/photo" : "dist-lab";
mkdirSync(dir, { recursive: true });
if (photo) {
  html = html
    .replace("Physics Lab", "Photo Lab")
    .replace("PHYSICS LAB", "PHOTO LAB")
    .replace("</header>", '<button id="change">사진 변경</button></header>')
    .replace("</style>", read("lab/photo/style.css") + "</style>")
    .replace("<script>", read("lab/photo/index.html") + "<script>")
    .replace(
      "<title>",
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src 'self'; img-src blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'"><title>`,
    );
  const pkg = "lab/photo/node_modules/";
  const copy = (path) => copyFileSync(path, dir + "/" + path.split("/").pop());
  const weights = pkg + "@planby-tech/rmbg-webgpu/";
  for (const file of [
    "models/u2netp.onnx",
    "LICENSES/Apache-2.0.txt",
    "THIRD_PARTY_NOTICES.md",
  ])
    copy(weights + file);
  for (const file of ["worker.js", "depth.json", "LICENSE.txt"])
    copy("lab/photo/" + file);
  for (const mode of ["wasm", "webgpu"]) {
    const ort = pkg + "onnxruntime-web/dist/";
    copy(ort + "ort." + mode + ".min.js");
    for (const ext of ["mjs", "wasm"])
      copy(
        ort +
          "ort-wasm-simd-threaded." +
          (mode === "wasm" ? "" : "asyncify.") +
          ext,
      );
  }
}
writeFileSync(dir + "/index.html", html);

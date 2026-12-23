import { build } from "esbuild";
import { cpSync, mkdirSync, copyFileSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const old = gunzipSync(
  Buffer.from(readFileSync("game.html.gz.b64", "utf8"), "base64"),
);
assert.equal(
  createHash("sha256").update(old).digest("hex"),
  "cc87ba6c7b0e3cbc056c7648dd8842b0e2b2d32e72e976f7c58f342d49aacf40",
);
assert.ok(old.equals(readFileSync("legacy/index.html")));
mkdirSync("dist/legacy", { recursive: true });
cpSync("src/media", "dist/media", { recursive: true });
copyFileSync("legacy/index.html", "dist/legacy/index.html");
for (const file of ["index.html", "style.css"])
  copyFileSync("src/" + file, "dist/" + file);
await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  minify: true,
  outfile: "dist/game.js",
  target: "es2020",
});
for (const [font, style] of [
  ["barlow-condensed", "900-italic"],
  ["space-grotesk", "700-normal"],
]) {
  const path = "node_modules/@fontsource/" + font + "/";
  copyFileSync(
    path + "files/" + font + "-latin-" + style + ".woff2",
    "dist/" + font + ".woff2",
  );
  copyFileSync(path + "LICENSE", "dist/" + font + ".txt");
}
for (const library of ["three", "cannon-es"]) {
  copyFileSync(
    "node_modules/" + library + "/LICENSE",
    "dist/" + library + ".txt",
  );
}

mkdirSync("dist/compress", { recursive: true });
for (const name of ["index.html", "style.css"])
  copyFileSync("src/compress/" + name, "dist/compress/" + name);
copyFileSync("node_modules/mediabunny/LICENSE", "dist/compress/LICENSE.txt");
await build({
  entryPoints: ["src/compress/app.js"],
  bundle: true,
  format: "esm",
  minify: true,
  target: "es2022",
  outfile: "dist/compress/app.js",
  banner: {
    js: "/* Includes Mediabunny (MPL 2.0), https://github.com/Vanilagy/mediabunny — see LICENSE.txt */",
  },
});

// Build from the two isolated source checkouts documented in DEVELOPMENT.md.
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const touch = readFileSync("lab/touch.js", "utf8");
for (const [cwd, revision, task, output, dest] of [
  [
    process.argv[2],
    "3a76c4b25849c1087e86425fa9f69f5b7c038ec7",
    "lab:build",
    "dist-lab/index.html",
    "physics-lab/index.html",
  ],
  [
    process.argv[3],
    "554c8011968b9163c3e4b3d3c840c3c18251bc75",
    "photo:build",
    "dist-lab/photo",
    "photo-lab",
  ],
]) {
  assert(
    cwd,
    "Usage: node lab/stage-touch.js <physics checkout> <photo checkout>",
  );
  const git = (...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  assert.equal(git("rev-parse", "HEAD"), revision);
  assert.equal(git("status", "--porcelain", "--untracked-files=no"), "");
  const file = join(cwd, "lab/index.html");
  const template = readFileSync(file, "utf8");
  assert(template.includes("</body>"));
  try {
    writeFileSync(
      file,
      template.replace("</body>", () => `<script>\n${touch}</script>\n</body>`),
    );
    execFileSync("npm", ["run", task], { cwd, stdio: "inherit" });
  } finally {
    writeFileSync(file, template);
  }
  cpSync(join(cwd, output), join("public/play", dest), { recursive: true });
}

import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const {
  outputFiles: [js],
} = await build({
  entryPoints: ["lab/v3/play.js"],
  target: "es2020",
  bundle: true,
  minify: true,
  write: false,
  legalComments: "inline",
});
const read = (path) => readFileSync(path, "utf8");
const html = read("lab/v3/index.html")
  .replace(
    "</body>",
    () => `<script>\n${read("lab/v3/touch.js")}</script>\n</body>`,
  )
  .replace("/*STYLE*/", () => read("lab/v3/style.css"))
  .replace("/*JS*/", () => js.text.replaceAll("</script", "<\\/script"))
  .replace("<!--LICENSES-->", () =>
    ["three", "cannon-es"]
      .map(
        (name) =>
          "<!--\n" + read("node_modules/" + name + "/LICENSE") + "\n-->",
      )
      .join("\n"),
  );
mkdirSync("public/play/physics-lab-v3", { recursive: true });
writeFileSync("public/play/physics-lab-v3/index.html", html);

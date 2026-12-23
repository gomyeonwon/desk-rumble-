// Test exactly the public URL layout, without modifying a tracked bundle.
import { cpSync, copyFileSync } from "node:fs";
const site = "dist-lab/site";
cpSync("public", site, { recursive: true });
copyFileSync("legacy/index.html", site + "/index.html");
if (!process.argv.includes("--before"))
  cpSync("dist-lab/photo", site + "/play/photo-lab", { recursive: true });

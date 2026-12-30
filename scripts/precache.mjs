import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const assets = (await readdir("dist/assets")).sort().map(name => "/assets/" + name);
const hash = createHash("sha256").update(JSON.stringify(assets)).update(await readFile("dist/index.html")).update(await readFile("dist/manifest.webmanifest")).update(await readFile("package-lock.json")).update(await readFile("dist/sw.js")).digest("hex").slice(0, 12);
const sw = (await readFile("dist/sw.js", "utf8"))
  .replace("'frameclear-v1'", JSON.stringify("frameclear-" + hash))
  .replace("['/', '/manifest.webmanifest', '/icon.svg']", JSON.stringify(["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png", ...assets]));
await writeFile("dist/sw.js", sw);

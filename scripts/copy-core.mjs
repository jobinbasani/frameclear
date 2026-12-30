import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
const dest = resolve("public/ffmpeg");
await rm(dest, {recursive: true, force: true});
for (const [name, pkg] of [["single", "core"], ["multi", "core-mt"]]) {
  const from = resolve("node_modules/@ffmpeg", pkg, "dist/esm");
  const to = resolve(dest, name);
  await mkdir(to, {recursive: true});
  await cp(from, to, {recursive: true});
}

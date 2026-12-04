import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "esbuild";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(
  await readFile(path.join(root, "extension/manifest.json"), "utf8"),
);
const dist = path.join(root, "dist"),
  release = path.join(root, "release");
await mkdir(dist, { recursive: true });
const entries = Object.create(null);
async function add(name, bytes) {
  entries[name] = new Uint8Array(bytes);
  const dest = path.join(dist, name);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
}
async function collect(dir, prefix = "") {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + item.name,
      absolute = path.join(dir, item.name);
    if (item.isDirectory()) await collect(absolute, name + "/");
    else await add(name, await readFile(absolute));
  }
}
await collect(path.join(root, "extension"));
for (const entry of ["desk", "validator"]) {
  const bundle = await build({
    entryPoints: [path.join(root, "src", entry + ".js")],
    bundle: true,
    write: false,
    format: entry === "desk" ? "esm" : "iife",
    target: "chrome155",
    legalComments: "inline",
  });
  await add(entry + ".js", bundle.outputFiles[0].contents);
}
const font = path.join(root, "node_modules/@fontsource-variable/dm-sans");
await add(
  "font/dm-sans.woff2",
  await readFile(path.join(font, "files/dm-sans-latin-wght-normal.woff2")),
);
await add("licenses/dm-sans.txt", await readFile(path.join(font, "LICENSE")));
await mkdir(release, { recursive: true });
const zipName = "webmcp-gauge-" + manifest.version + ".zip";
await writeFile(
  path.join(release, zipName),
  zipSync(entries, { level: 9, mtime: new Date(2020, 0, 1) }),
);
console.log("Built dist/ and release/" + zipName);

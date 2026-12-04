import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "esbuild";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("../", import.meta.url));
const extension = path.join(root, "extension");
const manifest = JSON.parse(
  await readFile(path.join(extension, "manifest.json"), "utf8"),
);
const dist = path.join(root, "dist"),
  release = path.join(root, "release");

// Keep the unpacked source folder usable directly after cloning the repository.
await build({
  entryPoints: [path.join(root, "src/validator.js")],
  outfile: path.join(extension, "validator.js"),
  bundle: true,
  format: "iife",
  target: "chrome155",
  legalComments: "inline",
});
const font = path.join(root, "node_modules/@fontsource-variable/dm-sans");
await mkdir(path.join(extension, "font"), { recursive: true });
await copyFile(
  path.join(font, "files/dm-sans-latin-wght-normal.woff2"),
  path.join(extension, "font/dm-sans.woff2"),
);
await copyFile(
  path.join(font, "LICENSE"),
  path.join(extension, "licenses/dm-sans.txt"),
);

const entries = Object.create(null);
async function collect(dir, prefix = "") {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + item.name,
      absolute = path.join(dir, item.name);
    if (item.isDirectory()) {
      await collect(absolute, name + "/");
    } else {
      entries[name] = new Uint8Array(await readFile(absolute));
      const dest = path.join(dist, name);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, entries[name]);
    }
  }
}
await collect(extension);
await mkdir(release, { recursive: true });
const zipName = "webmcp-gauge-" + manifest.version + ".zip";
await writeFile(
  path.join(release, zipName),
  zipSync(entries, { level: 9, mtime: new Date(2020, 0, 1) }),
);
console.log("Built extension/, dist/ and release/" + zipName);

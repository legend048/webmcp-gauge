import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export async function startDemo(port = 0) {
  const files = new Map([
    ["/", ["index.html", "text/html"]],
    ["/demo.js", ["demo.js", "text/javascript"]],
  ]);
  const server = createServer(async (req, res) => {
    const file = files.get(new URL(req.url, "http://localhost").pathname);
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    try {
      const body = await readFile(new URL(file[0], import.meta.url));
      res.writeHead(200, {
        "Content-Type": file[1] + "; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(body);
    } catch {
      res.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return { server, url: "http://127.0.0.1:" + server.address().port + "/" };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { url } = await startDemo(4178);
  console.log("Station Archive demo: " + url);
}

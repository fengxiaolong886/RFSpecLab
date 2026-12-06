const {spawn} = require("node:child_process");
const {createReadStream} = require("node:fs");
const {readFile, stat} = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const host = process.env.RF_SPECLAB_HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const upstreamPort = Number(process.env.RF_SPECLAB_CATALOG_PORT || 18080);
const binary = process.platform === "win32" ? "3gpp-mcp.exe" : "3gpp-mcp";
const evidenceDir = process.env.RF_SPECLAB_EVIDENCE || path.join(root, "work", "evidence");
const strictDocPath = "/work/strictdoc/export/html/";
const strictDocRoot = path.join(root, strictDocPath);
const pages = new Set(["/index.html", "/rf-lab/index.html", "/rf-lab/obue.html", "/version-review/index.html"]);
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".woff": "font/woff", ".woff2": "font/woff2",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8",
};

const catalog = spawn(path.join(root, "work", "upstream", "3gpp-mcp-v1.3.0", binary), [
  "serve", "--db", path.join(evidenceDir, "rel18-18.9.0.db"),
  "--version-cache", path.join(evidenceDir, "versions.db"),
  "--transport", "http", "--addr", "127.0.0.1:" + upstreamPort, "--web",
], {cwd: root, stdio: "inherit", windowsHide: true});

function proxyCatalog(req, res) {
  const upstream = http.request({host: "127.0.0.1", port: upstreamPort,
    method: req.method, path: req.url, headers: req.headers}, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(502, {"content-type": "text/plain; charset=utf-8"});
    res.end("标准浏览服务暂时不可用");
  });
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
}

async function serveLab(req, res, pathname) {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, {allow: "GET, HEAD"}).end();
    return;
  }
  const filePath = pathname === "/lab/" ? "/index.html" : pathname.slice(4);
  const file = path.resolve(root, "." + filePath);
  const isPage = pages.has(filePath);
  if (!isPage && !(filePath.startsWith(strictDocPath) && file.startsWith(strictDocRoot))) {
    res.writeHead(404).end();
    return;
  }
  const headers = {"content-type": types[path.extname(file)] || "application/octet-stream"};
  try {
    const info = await stat(file);
    if (!info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    if (filePath === "/index.html" || filePath === "/version-review/index.html") {
      const html = (await readFile(file, "utf8"))
        .replaceAll('href="http://127.0.0.1:18080/', 'href="/')
        .replace(/href="file:\/\/\/[^"]*\/work\/strictdoc\/export\/html\//g, 'href="/lab/work/strictdoc/export/html/');
      res.writeHead(200, headers).end(req.method === "HEAD" ? undefined : html);
      return;
    }
    res.writeHead(200, {...headers, "content-length": info.size});
    if (req.method === "HEAD") res.end();
    else createReadStream(file).on("error", () => res.destroy()).pipe(res);
  } catch (error) {
    res.writeHead(error.code === "ENOENT" ? 404 : 500).end();
  }
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === "/lab") res.writeHead(302, {location: "/lab/"}).end();
  else if (pathname.startsWith("/lab/")) void serveLab(req, res, pathname);
  else proxyCatalog(req, res);
});

function stop(error) {
  if (error) {
    process.stderr.write(String(error) + "\n");
    process.exitCode = 1;
  }
  if (catalog.exitCode === null) catalog.kill();
  server.close();
}

catalog.on("error", stop);
catalog.on("exit", code => stop(code ? "3gpp-mcp exit " + code : undefined));
server.on("error", stop);
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
server.listen(port, host, () => process.stdout.write("RF SpecLab: http://" + host + ":" + port + "/lab/\n"));

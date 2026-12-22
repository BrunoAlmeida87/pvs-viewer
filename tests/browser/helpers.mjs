// Apoio dos testes no navegador: monta o site como ele é publicado (tools/build-site.mjs) com o modelo de
// exemplo (tests/fixtures/modelo-exemplo, gerado por tools/navsample.py: 21 peças) em viewer/data/, serve
// numa porta livre e abre o Chromium do Playwright.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".webmanifest": "application/manifest+json", ".bin": "application/octet-stream",
};

// PVS_SITE: testar um site já montado (por exemplo o _site do workflow). PVS_SOURCE=1: o código-fonte sem
// build, como o aplicativo desktop e o viewer/serve.py o usam. Senão monta o site numa pasta temporária.
export function buildSite() {
  let dir = process.env.PVS_SITE;
  if (!dir && process.env.PVS_SOURCE) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pvs-src-"));
    fs.cpSync(path.join(root, "viewer"), path.join(dir, "viewer"), { recursive: true, filter: (s) => !/[\\/]data(_[^\\/]*)?([\\/]|$)/.test(path.relative(root, s)) });
  } else if (!dir) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pvs-site-"));
    execFileSync(process.execPath, [path.join(root, "tools", "build-site.mjs"), dir], { stdio: "ignore" });
  }
  const data = path.join(dir, "viewer", "data");
  if (!fs.existsSync(data)) fs.cpSync(path.join(root, "tests", "fixtures", "modelo-exemplo"), data, { recursive: true });
  return dir;
}

export function serve(dir) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(dir, p);
    if (!file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, base: `http://127.0.0.1:${server.address().port}/` })));
}

export async function launch() {
  const executablePath = process.env.PVS_CHROMIUM || undefined;
  return chromium.launch(executablePath ? { executablePath } : {});
}

// A page that records what went wrong: script errors, console errors and blocked content (CSP).
export async function openPage(browser, url, contextOptions = {}) {
  const context = await browser.newContext({ serviceWorkers: "block", ...contextOptions });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push("erro: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
  await page.goto(url);
  return { context, page, problems };
}

export const loaded = (page, timeout = 30000) =>
  page.waitForFunction(() => /Modelo carregado|peças carregadas/.test(document.querySelector("#load")?.textContent || ""), null, { timeout });

// Site montado: uma aba aberta numa versão continua funcionando quando sai a versão seguinte. O service
// worker novo assume a aba (clients.claim) e os arquivos dela já não estão no site; ao abrir pela primeira
// vez uma parte lida sob demanda (vista 2D), ela usa a cópia guardada. Na versão depois dessa, as cópias da
// primeira são apagadas. As versões diferem só no PVS_BUILD_TAG (todos os hashes mudam).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { launch, loaded } from "./helpers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const skip = process.env.PVS_SOURCE ? "só no site montado por tools/build-site.mjs" : false;

let browser, server, base, current;
const versions = [];
before(async () => {
  if (skip) return;
  for (const tag of ["", "v2", "v3"]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pvs-upd-"));
    execFileSync(process.execPath, [path.join(root, "tools", "build-site.mjs"), dir], { stdio: "ignore", env: { ...process.env, PVS_BUILD_TAG: tag } });
    fs.cpSync(path.join(root, "tests", "fixtures", "modelo-exemplo"), path.join(dir, "viewer", "data"), { recursive: true });
    versions.push(dir);
  }
  current = versions[0];
  server = http.createServer((req, res) => { // serves the version published now
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(current, p);
    if (!file.startsWith(current) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await launch();
});
after(async () => { await browser?.close(); server?.close(); });

const appFiles = (dir) => fs.readdirSync(path.join(dir, "viewer", "app")).map((f) => "app/" + f);

test("uma aba aberta na versão anterior ainda abre a vista 2D depois que sai a nova", { skip }, async () => {
  const context = await browser.newContext(); // service worker allowed
  const page = await context.newPage();
  await page.goto(base + "viewer/");
  await loaded(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(800); // the files are stored while the worker installs

  const publish = async (dir) => {
    current = dir;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      const sw = reg.installing || reg.waiting;
      if (sw) await new Promise((ok) => { if (sw.state === "activated") ok(); sw.addEventListener("statechange", () => sw.state === "activated" && ok()); });
    });
  };
  const cached = () => page.evaluate(async () => (await (await caches.open("pvs-viewer")).keys()).map((r) => new URL(r.url).pathname.replace(/^.*\/viewer\//, "")));

  await publish(versions[1]);
  const status = await page.evaluate(async () => {
    const $ = (s) => document.querySelector(s);
    $("#drawMake").click();
    for (let i = 0; i < 100 && !$("#drawPreview svg") && !/Erro/.test($("#drawHint").textContent); i++) await new Promise((r) => setTimeout(r, 100));
    return $("#drawPreview svg") ? "ok" : $("#drawHint").textContent;
  });
  assert.equal(status, "ok");
  let names = await cached();
  for (const f of [...appFiles(versions[0]), ...appFiles(versions[1])]) assert.ok(names.includes(f), "falta na cópia: " + f);

  await publish(versions[2]);
  names = await cached();
  for (const f of appFiles(versions[0])) assert.ok(!names.includes(f), "cópia da primeira versão não apagada: " + f);
  for (const f of [...appFiles(versions[1]), ...appFiles(versions[2])]) assert.ok(names.includes(f), "falta na cópia: " + f);
  await context.close();
});

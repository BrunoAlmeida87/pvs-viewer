// O visualizador de verdade, no Chromium, com o modelo de exemplo: abrir, buscar, medir, interferência,
// imagem, celular, bloco danificado, atalhos sem modelo e a barra de erros. Os números são os conferidos à
// mão nas revisões anteriores (MELHORIAS.md). Roda com `npm run test:browser` na raiz e no workflow Testes.
import test from "node:test";
import assert from "node:assert/strict";
import { devices } from "playwright";
import { buildSite, serve, launch, openPage, loaded } from "./helpers.mjs";

let site, server, base, browser;
test.before(async () => {
  site = buildSite();
  ({ server, base } = await serve(site));
  browser = await launch();
});
test.after(async () => { await browser?.close(); server?.close(); });

test("abre o modelo de exemplo, sem erros", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/");
  await loaded(page);
  const r = await page.evaluate(() => {
    const app = window.pvsViewer;
    return { parts: app.nParts, loaded: app.partLoaded.reduce((s, v) => s + v, 0), status: document.querySelector("#load").textContent };
  });
  assert.deepEqual([r.parts, r.loaded], [21, 21], r.status);
  assert.match(r.status, /Modelo carregado/);
  assert.deepEqual(problems, []);
  await context.close();
});

test("busca, folga entre as bombas e interferência dão os números de sempre", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/");
  await loaded(page);
  await page.evaluate(() => window.pvsViewer.showTab("searchTab"));
  for (const [q, n] of [["bomba", 2], ["lpr dt", 2], ["/^LPR/", 8], ["Bigrama=DT", 2]]) {
    await page.fill("#q", q);
    await page.press("#q", "Enter");
    assert.match(await page.textContent("#qCount"), new RegExp(`^${n} resultado`), q);
  }
  const r = await page.evaluate(async () => {
    const app = window.pvsViewer, $ = (s) => document.querySelector(s);
    const wait = async (ok) => { for (let i = 0; i < 150 && !ok(); i++) await new Promise((r) => setTimeout(r, 100)); };
    app.select([19, 20]); // as duas bombas
    $("#mPair").click();
    await wait(() => app.measurements().length);
    app.select([0]); // tudo, contra as visíveis
    $("#intScope").value = "vis";
    $("#intRun").click();
    await wait(() => /pares verificados/.test($("#intStatus").textContent));
    return { m: app.measurements().map((x) => x.text), int: $("#intStatus").textContent };
  });
  assert.deepEqual(r.m, ["Folga 1.200,0 mm"]);
  assert.match(r.int, /^29 pares verificados em \d+s: 11 interferência\(s\), 16 contato\(s\)$/);
  assert.deepEqual(problems, []);
  await context.close();
});

test("o modelo aparece na imagem (não fica em branco)", async () => {
  const { context, page } = await openPage(browser, base + "viewer/");
  await loaded(page);
  const stats = await page.evaluate(async () => {
    const blob = await window.pvsViewer.screenshot(1);
    const bmp = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d");
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, colours = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return { w: bmp.width, h: bmp.height, colours: colours.size };
  });
  assert.ok(stats.w > 100 && stats.h > 100, JSON.stringify(stats));
  assert.ok(stats.colours > 20, `só ${stats.colours} cores na imagem: o modelo não foi desenhado`);
  await context.close();
});

test("vista 2D e glTF (partes lidas só na primeira vez que são usadas)", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/", { acceptDownloads: true });
  await loaded(page);
  const svg = await page.evaluate(async () => {
    const $ = (s) => document.querySelector(s);
    $("#drawMake").click();
    for (let i = 0; i < 100 && !$("#drawPreview svg"); i++) await new Promise((r) => setTimeout(r, 100));
    return { paths: $("#drawPreview").querySelectorAll("path, line, polyline").length, hint: $("#drawHint").textContent };
  });
  assert.ok(svg.paths > 0, svg.hint);
  const download = page.waitForEvent("download");
  await page.evaluate(() => { window.showSaveFilePicker = undefined; document.querySelector("#gltfExport").click(); });
  const d = await download;
  assert.match(d.suggestedFilename(), /-visivel\.glb$/);
  const bytes = await (await d.createReadStream()).toArray();
  const buf = Buffer.concat(bytes);
  assert.equal(buf.subarray(0, 4).toString("latin1"), "glTF");
  assert.ok(buf.length > 1000, `${buf.length} bytes`);
  assert.deepEqual(problems, []);
  await context.close();
});

test("Ver isométrico: o spool é calculado no worker e chega à aba Isométrico", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/");
  await loaded(page);
  const status = await page.evaluate(async () => {
    const app = window.pvsViewer;
    // o exemplo não tem spools: o tubo de 8" passa a ter o nome de um (como no SBR)
    app.tree.names[27] = "SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION";
    app.viewSpools([27]);
    const $ = (s) => document.querySelector(s);
    for (let i = 0; i < 150 && !/Isométrico do spool|Erro/.test($("#load").textContent); i++) await new Promise((r) => setTimeout(r, 100));
    return $("#load").textContent;
  });
  assert.match(status, /^Isométrico do spool LPR-TB70001/, status); // o código vem do part_objectid
  assert.equal(await page.evaluate(() => document.querySelector("#isoPane").hidden), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test("celular (Pixel 7): abre e a busca rápida funciona", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/?mobile", devices["Pixel 7"]);
  await loaded(page);
  const r = await page.evaluate(() => {
    const $ = (s) => document.querySelector(s);
    $("#mobileFilterText").value = "Bigrama=DT";
    $("#mobileFilterRun").click();
    return { mobile: document.documentElement.classList.contains("mobile"), parts: window.pvsViewer.nParts, count: $("#qCount").textContent };
  });
  assert.deepEqual([r.mobile, r.parts], [true, 21]);
  assert.match(r.count, /^2 resultado/, r.count);
  assert.deepEqual(problems, []);
  await context.close();
});

test("um bloco danificado não trava a abertura: o resto carrega e o status avisa", async () => {
  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.route("**/data/c/00005.bin", async (route) => {
    const r = await route.fetch();
    const body = await r.body();
    await route.fulfill({ response: r, body: body.subarray(0, body.length >> 1) });
  });
  const page = await context.newPage();
  await page.goto(base + "viewer/");
  await loaded(page);
  const status = await page.textContent("#load");
  assert.match(status, /20 de 21 peças carregadas/, status);
  assert.match(status, /1 bloco\(s\) do modelo não lido\(s\)/, status);
  await context.close();
});

test("atalhos de teclado antes de abrir um modelo não dão erro", async () => {
  const { context, page, problems } = await openPage(browser, base + "viewer/?abrir");
  await page.waitForTimeout(500);
  for (const k of ["a", "Escape", "i", "h", "g", "f", "ArrowLeft", "ArrowUp", "b", "v", "1", "2", "Home"]) await page.keyboard.press(k);
  await page.waitForTimeout(200);
  assert.deepEqual(problems, []);
  await context.close();
});

test("um erro não tratado aparece na barra com o diagnóstico", async () => {
  const { context, page } = await openPage(browser, base + "viewer/");
  await loaded(page);
  await page.evaluate(() => { setTimeout(() => { throw new Error("erro de teste"); }); });
  await page.waitForSelector("#errBar:not([hidden])");
  assert.match(await page.textContent("#errBar span"), /Erro inesperado: erro de teste/);
  const diag = await page.evaluate(() => window.pvsViewer.diagnostics());
  assert.match(diag, /Visualizador PVS \d+\.\d+\.\d+/);
  assert.match(diag, /Modelo: .* · 21 peças · 21 carregadas/);
  assert.match(diag, /erro de teste/);
  await context.close();
});

test("site montado: depois da primeira visita, abre sem internet", async (t) => {
  const sw = await (await fetch(base + "viewer/sw.js")).text();
  if (/const PRECACHE = \[\];/.test(sw)) { t.skip("só no site montado por tools/build-site.mjs"); return; }
  const context = await browser.newContext(); // service worker allowed
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(base + "viewer/");
  await loaded(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForTimeout(500); // the files are stored while the worker installs
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => !!window.pvsViewer, null, { timeout: 15000 });
  const status = await page.textContent("#load");
  assert.doesNotMatch(status, /Não foi possível iniciar/, status);
  assert.deepEqual(problems, []);
  await context.close();
});

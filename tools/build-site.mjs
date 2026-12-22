// Monta o site publicado no GitHub Pages em _site/:
//   - o index.html da raiz (que leva a viewer/) e a pasta viewer/, sem modelos convertidos nem o servidor
//     Python. Os endereços ficam os mesmos do repositório (…/pvs-viewer/viewer/?peca=…), porque links e
//     tags NFC já gravados apontam para eles;
//   - o JavaScript do visualizador num bundle (esbuild) em viewer/app/, com o hash do conteúdo no nome de
//     cada arquivo: abre com poucos pedidos e uma cópia guardada nunca fica velha. As partes usadas só em
//     algumas ações (vista 2D, glTF/IFC, OBJ, .pvs reorganizado, exportar para o celular) viram arquivos à
//     parte, lidos na primeira vez. Os workers também são empacotados;
//   - start.js novo (importa o bundle) e a lista de arquivos do service worker (sw.js) preenchida;
//   - Content-Security-Policy no index.html: só os scripts do próprio site e o script embutido do tema,
//     pelo hash calculado aqui.
// O código-fonte continua rodando sem build (viewer/serve.py, o aplicativo desktop).
//   node tools/build-site.mjs [pasta de saída]      (padrão: _site)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(root, process.argv[2] || "_site");
const src = path.join(root, "viewer");
const site = path.join(out, "viewer");
const app = path.join(site, "app");
const rel = (f) => path.relative(site, f).replace(/\\/g, "/");
const hash = (data) => crypto.createHash("sha256").update(data).digest("hex").slice(0, 10);

// ------------------------------------------------------------------ cópia
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, "index.html"), path.join(out, "index.html"));
fs.writeFileSync(path.join(out, ".nojekyll"), "");
fs.cpSync(src, site, {
  recursive: true,
  filter: (s) => {
    const r = path.relative(src, s).replace(/\\/g, "/");
    return !(r === "data" || r.startsWith("data/") || r.startsWith("data_") || r.endsWith(".py"));
  },
});

// ------------------------------------------------------------------ bundle
const common = {
  bundle: true, format: "esm", minify: true, sourcemap: false, target: "es2022", legalComments: "eof",
  absWorkingDir: root, outdir: app, entryNames: "[name]-[hash]", chunkNames: "c-[hash]", metafile: true, logLevel: "warning",
  alias: {
    three: path.join(src, "vendor", "three.module.min.js"),
    "three/addons": path.join(src, "vendor", "addons"),
  },
  // PVS_BUILD_TAG: only for tests (tests/browser/update.test.mjs), a comment that gives every bundle new
  // hashes, as a new version of the site would
  ...(process.env.PVS_BUILD_TAG ? { banner: { js: `/* ${process.env.PVS_BUILD_TAG.replace(/\*\//g, "")} */` } } : {}),
};
// workers first: their hashed names go into the code that starts them
const workers = ["olworker", "geomworker", "navworker", "spoolworker"];
const wb = await esbuild.build({ ...common, entryPoints: workers.map((w) => path.join(src, "lib", w + ".js")) });
const workerFile = {};
for (const [file, o] of Object.entries(wb.metafile.outputs)) {
  if (o.entryPoint) workerFile[path.basename(o.entryPoint, ".js")] = path.basename(file);
}
// new Worker(new URL("./lib/olworker.js", import.meta.url)) → the bundled worker, next to the bundle
const workerURLs = {
  name: "worker-urls",
  setup(b) {
    b.onLoad({ filter: /[\\/]viewer[\\/].*\.js$/ }, async (args) => {
      let code = await fs.promises.readFile(args.path, "utf8");
      code = code.replace(/new URL\(\s*["'](?:\.{1,2}\/)*(?:lib\/)?(\w+worker)\.js["']\s*,\s*import\.meta\.url\s*\)/g, (m, w) => {
        if (!workerFile[w]) throw new Error(`worker desconhecido: ${w} (${args.path})`);
        return `new URL("./${workerFile[w]}", import.meta.url)`;
      });
      return { contents: code, loader: "js" };
    });
  },
};
const mb = await esbuild.build({ ...common, entryPoints: [path.join(src, "viewer.js")], splitting: true, plugins: [workerURLs] });
const mainFile = Object.entries(mb.metafile.outputs).find(([, o]) => o.entryPoint && /(^|[\\/])viewer[\\/]viewer\.js$/.test(o.entryPoint))[0];
const appFiles = [...Object.keys(wb.metafile.outputs), ...Object.keys(mb.metafile.outputs)].map((f) => rel(path.resolve(root, f)));

// the source modules are all in the bundle now (vendor/ stays: the Isométrico page uses three.js)
for (const d of ["lib", "ui"]) fs.rmSync(path.join(site, d), { recursive: true, force: true });
fs.rmSync(path.join(site, "viewer.js"));
fs.rmSync(path.join(site, "vendor", "fflate.js"));

// ------------------------------------------------------------------ start.js e index.html
const start = `// Gerado por tools/build-site.mjs: importa o bundle do visualizador (app/, nomes com hash do conteúdo).
const sw = "serviceWorker" in navigator && !window.desktop && /^https?:$/.test(location.protocol);
if (sw) navigator.serviceWorker.register("sw.js").catch(() => {});
import("./${rel(path.resolve(root, mainFile))}").catch((err) => {
  console.error(err);
  document.querySelector("#load").textContent = "Não foi possível iniciar: " + err.message +
    ". Se o site acabou de ser atualizado, recarregue a página.";
});
`;
fs.writeFileSync(path.join(site, "start.js"), start);
let html = fs.readFileSync(path.join(site, "index.html"), "utf8");
const css = fs.readFileSync(path.join(site, "style.css"));
const once = (re, to) => {
  const n = (html.match(new RegExp(re.source, "g")) || []).length;
  if (n !== 1) throw new Error(`index.html mudou: ${re} aparece ${n} vez(es)`);
  html = html.replace(re, to);
};
once(/<script type="importmap">[\s\S]*?<\/script>\n?/, ""); // bare "three" imports are resolved in the bundle
once(/href="style\.css(\?v=[^"]*)?"/, `href="style.css?v=${hash(css)}"`);
once(/<script type="module" src="start\.js"><\/script>/, `<script type="module" src="start.js?v=${hash(start)}"></script>`);
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/\bsrc\s*=/i.test(m[1]));
const csp = [
  "default-src 'self'",
  `script-src 'self' ${inline.map((m) => `'sha256-${crypto.createHash("sha256").update(m[2], "utf8").digest("base64")}'`).join(" ")}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self' blob: data:",
  "worker-src 'self'",
  "frame-src 'self'",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
once(/<meta charset="utf-8">/, `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
fs.writeFileSync(path.join(site, "index.html"), html);

// ------------------------------------------------------------------ service worker
const warm = ["./", "index.html", "start.js", "style.css", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
  "vendor/three.module.min.js", "vendor/addons/controls/OrbitControls.js", "isometrico/index.html", "isometrico/icon.svg"]
  .filter((f) => f === "./" || fs.existsSync(path.join(site, f)));
let sw = fs.readFileSync(path.join(site, "sw.js"), "utf8");
for (const [name, list] of [["PRECACHE", appFiles], ["WARM", warm]]) {
  const re = new RegExp(`const ${name} = \\[\\];`);
  if (!re.test(sw)) throw new Error(`sw.js mudou: falta "const ${name} = [];"`);
  sw = sw.replace(re, `const ${name} = ${JSON.stringify(list)};`);
}
fs.writeFileSync(path.join(site, "sw.js"), sw);

// what opening the viewer reads: the entry and its static imports (the rest is read on first use)
const opening = new Set();
const visit = (f) => {
  if (opening.has(f)) return;
  opening.add(f);
  for (const i of mb.metafile.outputs[f].imports) if (i.kind === "import-statement") visit(i.path);
};
visit(mainFile);
const kb = (files) => (files.reduce((s, f) => s + fs.statSync(path.resolve(root, f)).size, 0) / 1024).toFixed(0);
console.log(`site montado em ${out}: ${appFiles.length} arquivos em app/ (${kb(Object.keys(wb.metafile.outputs))} KB de workers, ` +
  `${kb([...opening])} KB lidos ao abrir, ${kb(Object.keys(mb.metafile.outputs).filter((f) => !opening.has(f)))} KB sob demanda)`);

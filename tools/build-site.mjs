// Monta o site publicado no GitHub Pages em _site/: o index.html da raiz (que leva a viewer/) e a pasta
// viewer/ sem modelos convertidos nem o servidor Python. Os endereços ficam os mesmos do repositório
// (…/pvs-viewer/viewer/?peca=…), porque links e tags NFC já gravados apontam para eles.
//   node tools/build-site.mjs [pasta de saída]      (padrão: _site)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(root, process.argv[2] || "_site");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, "index.html"), path.join(out, "index.html"));
fs.writeFileSync(path.join(out, ".nojekyll"), "");
const src = path.join(root, "viewer");
fs.cpSync(src, path.join(out, "viewer"), {
  recursive: true,
  filter: (s) => {
    const rel = path.relative(src, s).replace(/\\/g, "/");
    return !(rel === "data" || rel.startsWith("data/") || rel.startsWith("data_") || rel.endsWith(".py"));
  },
});
console.log("site montado em", out);

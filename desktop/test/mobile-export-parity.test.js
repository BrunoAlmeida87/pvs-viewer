// "Exportar para o celular" has two copies of the same chunk filtering: desktop/mobile-export.js (the desktop
// app, writes a folder) and viewer/lib/browser-mobile-export.js (the browser, writes a ZIP). With the sample
// model of tests/fixtures, both must write the same files, byte for byte, for the same selection.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { exportMobile } = require("../mobile-export");

const MODEL = path.join(__dirname, "..", "..", "tests", "fixtures", "modelo-exemplo");

test("desktop and browser mobile exports write the same files", async () => {
  const { exportMobileZip } = await import("../../viewer/lib/browser-mobile-export.js");
  const { unzipSync } = await import("../../viewer/vendor/fflate.js");
  const src = { buf: async (name) => { const b = fs.readFileSync(path.join(MODEL, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } };
  const meta = JSON.parse(fs.readFileSync(path.join(MODEL, "chunks.json"), "utf8"));
  for (const parts of [[17, 18], [0, 5, 9, 20], Array.from({ length: meta.parts }, (_, i) => i)]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pvs-mobile-"));
    try {
      await exportMobile(MODEL, dir, parts);
      const zip = unzipSync(new Uint8Array(await (await exportMobileZip(src, meta, parts)).arrayBuffer()));
      const files = (d, pre = "") => fs.readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name), pre + e.name + "/") : [pre + e.name]));
      const desk = files(dir).sort();
      assert.deepEqual(desk, Object.keys(zip).sort(), `arquivos (peças ${parts})`);
      for (const f of desk) {
        const a = fs.readFileSync(path.join(dir, f)), b = Buffer.from(zip[f]);
        if (f === "chunks.json") assert.deepEqual(JSON.parse(a), JSON.parse(b), `chunks.json (peças ${parts})`);
        else assert.ok(a.equals(b), `${f} (peças ${parts})`);
      }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

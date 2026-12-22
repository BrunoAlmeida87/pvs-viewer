// Gera tests/fixtures/spools-paridade.json: malhas sintéticas de spools e o registro que o visualizador
// (viewer/lib/spools.js) calcula para cada uma. tools/test_parsers.py confere que tools/pvs_spools.py dá o
// mesmo registro, e desktop/test/spools-parity.test.js que o JS continua dando.
// Rode de novo (e confira a diferença no git) só quando uma mudança no cálculo for de propósito:
//   node desktop/test/helpers/make-spool-fixture.js
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spool, sbrTree } = require("./spool-mesh.js");

const LIB = pathToFileURL(path.join(__dirname, "..", "..", "..", "viewer", "lib", "spools.js")).href;
const OUT = path.join(__dirname, "..", "..", "..", "tests", "fixtures", "spools-paridade.json");

// [nome, cantos V (mm), opções da malha]
const CASES = [
  ["curva em L", [[1000, 2000, 3000], [1400, 2000, 3000], [1400, 2300, 3000]], {}],
  ["octógono fino sem arestas repetidas", [[0, 0, 0], [0, 300, 0], [0, 300, 250], [200, 300, 250]], { R: 5.1, Rb: 25, n: 8, dup: false }],
  ["traçado 3D sem uma borda, sem o fio", [[0, 0, 0], [500, 0, 0], [500, 400, 0], [500, 400, 300], [900, 800, 300]], { R: 18, Rb: 90, drop: [3] }],
  ["traçado 3D sem uma borda, com o fio", [[0, 0, 0], [500, 0, 0], [500, 400, 0], [500, 400, 300], [900, 800, 300]], { R: 18, Rb: 90, drop: [3], wire: true }],
  ["porca e flange sobreposto", [[0, 0, 0], [300, 0, 0], [300, 0, 200]], { conn: ["porca", "so"] }],
  ["flange de pescoço nas duas pontas", [[0, 0, 0], [0, 0, 400], [250, 0, 400]], { R: 20, Rb: 60, conn: ["pescoco", "wn"] }],
  ["tê com ramal", [[0, 0, 0], [600, 0, 0], [600, 300, 0]], { R: 10, Rb: 40, branch: [0, 150], wire: true }],
  ["retorno quase em U (mais de 150°)", [[0, 0, 0], [1500, 0, 0], [0, 200, 0]], { R: 12, Rb: 35 }],
  ["reto, coordenadas grandes", [[52000, 1100, 5360], [52300, 1100, 5360], [52300, 1500, 5360]], { R: 18, Rb: 90, conn: ["porca", null] }],
];

(async () => {
  const { findSpools, spoolRecord } = await import(LIB);
  const tree = sbrTree();
  const s = findSpools(tree)[0];
  const opts = { modelo: "SBR.pvs", assinatura: "SBR.pvs:3:abc", gerado: "2026-12-22T00:00:00Z" };
  const cases = CASES.map(([name, V, o]) => {
    const g = spool(V, o);
    // as posições como o .ol as guarda (float32), escritas como números comuns: o Python lê os mesmos valores
    const geom = { pos: Array.from(g.pos), edges: Array.from(g.edges) };
    return { name, geom, record: spoolRecord(s, g, opts) };
  });
  const doc = { about: "Gerado por desktop/test/helpers/make-spool-fixture.js: não edite à mão.", tree, options: opts, cases };
  fs.writeFileSync(OUT, JSON.stringify(doc) + "\n");
  console.log(`${cases.length} casos em ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
})();

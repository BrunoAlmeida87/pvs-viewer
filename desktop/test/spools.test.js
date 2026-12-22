const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const LIB = pathToFileURL(path.join(__dirname, "..", "..", "viewer", "lib", "spools.js")).href;

const { spool, sbrTree, near, sameLine } = require("./helpers/spool-mesh.js");

test("tubo em L: pontas no centro das bordas, canto no cruzamento dos eixos, Ø, rD e desenvolvido", async () => {
  const { centerline } = await import(LIB);
  const V = [[1000, 2000, 3000], [1400, 2000, 3000], [1400, 2300, 3000]];
  const cl = centerline(spool(V));
  assert.deepEqual(cl.avisos, []);
  assert.ok(sameLine(cl.pts, V), JSON.stringify(cl.pts));
  assert.ok(Math.abs(cl.od - 14) < 0.01, `od ${cl.od}`);
  assert.ok(Math.abs(cl.rD - 2.5) < 0.001, `rD ${cl.rD}`);
  const want = 400 + 300 - 2 * 35 + 35 * Math.PI / 2;
  assert.ok(Math.abs(cl.developed - want) < 0.5, `desenvolvido ${cl.developed} (${want})`);
  assert.deepEqual(cl.ends.map((e) => e.conn), ["", ""]);
});

test("tubo fino (octógono), sem arestas repetidas", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [0, 300, 0], [0, 300, 250], [200, 300, 250]];
  const cl = centerline(spool(V, { R: 5.1, Rb: 25, n: 8, dup: false }));
  assert.deepEqual(cl.avisos, []);
  assert.ok(sameLine(cl.pts, V), JSON.stringify(cl.pts));
  assert.ok(Math.abs(cl.od - 10.2) < 0.01);
});

test("traçado 3D com borda faltando: o fio (linha de centro do CAD) liga as estações", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [500, 0, 0], [500, 400, 0], [500, 400, 300], [900, 800, 300]];
  // sem a borda do começo da segunda curva: sem o fio a linha se parte
  const semFio = centerline(spool(V, { R: 18, Rb: 90, drop: [3] }));
  assert.ok(semFio.avisos.some((a) => /^Ramal|cobre/.test(a)), JSON.stringify(semFio.avisos));
  const cl = centerline(spool(V, { R: 18, Rb: 90, drop: [3], wire: true }));
  assert.deepEqual(cl.avisos, []);
  assert.ok(sameLine(cl.pts, V, 0.1), JSON.stringify(cl.pts));
  assert.ok(Math.abs(cl.rD - 2.5) < 0.001, `rD ${cl.rD}`);
});

test("conexões nas pontas: conector com porca (brasagem), flange sobreposto e de pescoço", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [300, 0, 0], [300, 0, 200]];
  const a = centerline(spool(V, { conn: ["porca", "so"] }));
  const [ini, fim] = near(a.pts, V) ? a.ends : [...a.ends].reverse();
  assert.ok(near(a.pts, V) || near(a.pts, [...V].reverse()));
  assert.equal(ini.conn, "bra");
  assert.ok(Math.abs(ini.sextavado - 24.8) < 0.1, `sextavado ${ini.sextavado}`);
  assert.ok(Math.abs(ini.avanco - 22) < 0.1, `avanço ${ini.avanco}`);
  assert.ok(near([ini.c], [V[0]], 0.01), "a ponta é o centro da borda do tubo");
  assert.equal(fim.conn, "flSO");
  assert.ok(Math.abs(fim.diametro - 49) < 0.1);
  const b = centerline(spool(V, { R: 12.5, Rb: 50, conn: [null, "wn"] }));
  const fimB = near(b.pts, V, 0.1) ? b.ends[1] : b.ends[0];
  assert.equal(fimB.conn, "flWN");
  assert.equal((near(b.pts, V, 0.1) ? b.ends[0] : b.ends[1]).conn, "");
  // as notas vão para os avisos do registro, não da linha de centro
  assert.deepEqual(a.avisos, []);
});

test("flange de pescoço: o tubo termina na solda; no isométrico a ponta é a face do flange", async () => {
  const { centerline, spoolRecord, findSpools } = await import(LIB);
  const V = [[0, 0, 0], [1000, 0, 0], [1000, 0, 600]];
  const geom = spool(V, { R: 36.5, Rb: 208, conn: ["pescoco", "pescoco"] });
  const cl = centerline(geom);
  assert.ok(sameLine(cl.pts, V, 0.1), JSON.stringify(cl.pts));
  assert.deepEqual(cl.ends.map((e) => [e.conn, Math.round(e.avanco)]), [["flWN", 59], ["flWN", 59]]);
  const T = 208, want = 1000 + 600 - 2 * T + (208 * Math.PI) / 2;
  assert.ok(Math.abs(cl.developed - want) < 0.5, `desenvolvido ${cl.developed} (${want})`);
  const iso = spoolRecord(findSpools(sbrTree())[0], geom, { gerado: "x" }).iso;
  const pts = [[iso.start.x * 1000, iso.start.y * 1000, iso.start.z * 1000], ...iso.segs.map((p) => [p.x, p.y, p.z])];
  // começa pela ponta mais baixa (Z), como nos documentos
  assert.ok(near(pts, [[-59, 0, 0], V[1], [1000, 0, 659]], 0.1), JSON.stringify(pts));
  assert.deepEqual([iso.ends.ini.conn, iso.ends.fim.conn].map((c) => [c.tipo, c.p.A]), [["flWN", 59], ["flWN", 59]]);
  assert.deepEqual([iso.balaoTubo, iso.ends.ini.balao, iso.ends.fim.balao], ["1", "2", "2"]);
  assert.equal(iso.bom[0].len, `${(want / 1000).toFixed(3)} M`);
  for (const W of [V, [...V].reverse()]) { // desenhado num sentido ou no outro, começa pela ponta mais baixa
    const c2 = centerline(spool(W, { R: 36.5, Rb: 208, conn: ["pescoco", "pescoco"] }));
    assert.ok(near(c2.pts, V, 0.1), JSON.stringify(c2.pts));
  }
});

test("tê: só a linha principal; o ramal vai para os avisos", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [800, 0, 0], [800, 0, 300]];
  const cl = centerline(spool(V, { R: 12.5, Rb: 50, wire: true, branch: [0, 150] }));
  assert.ok(sameLine(cl.pts, V, 0.1), JSON.stringify(cl.pts));
  assert.equal(cl.avisos.filter((a) => /^Ramal/.test(a)).length, 1, JSON.stringify(cl.avisos));
});

test("peça sem bordas de tubo", async () => {
  const { centerline } = await import(LIB);
  const cl = centerline({ pos: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), edges: Uint32Array.from([0, 1, 1, 2]) });
  assert.deepEqual(cl.pts, []);
  assert.match(cl.avisos[0], /^Não foi possível/);
  assert.match(centerline(null).avisos[0], /sem geometria/);
});

test("spools na árvore do SBR: linha, bigrama, seção, pacote e as outras peças da linha", async () => {
  const { findSpools, codeOf, itemOf, lineBigrama } = await import(LIB);
  assert.equal(codeOf("PRODUIT/SMB-P4161453", "x"), "SMB-P4161453");
  assert.equal(codeOf("", "LPR-EW50016M2 - LPR-EW50016M2"), "LPR-EW50016M2");
  assert.equal(itemOf("SMB-P4161453"), "P4161453");
  assert.equal(lineBigrama("LPR-DV50103Y1"), "DV");
  assert.equal(lineBigrama("LPR-DT20003"), "");
  const sp = findSpools(sbrTree());
  assert.equal(sp.length, 1);
  const s = sp[0];
  assert.deepEqual([s.id, s.item, s.linha, s.bigrama, s.secao, s.node, s.part], ["SMB-P4161453", "P4161453", "LPR-DV50103Y1", "DV", "SEÇÃO 4", 5, 0]);
  assert.deepEqual(s.props, { pacote: "SMB-0S04-OUT-1108 - Fitting of rigid piping bundle", grupo: "TUBULAÇÃO",
    libelle: "SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION", part_objectid: "PRODUIT/SMB-P4161453" });
  assert.deepEqual(s.outras, ["SMB-P0137237 - P235GH REDUCER OD38X2,6/26,9X2"]);
  assert.equal(findSpools(sbrTree(), { nodes: [4] }).length, 1);
  assert.equal(findSpools(sbrTree(), { nodes: [8] }).length, 0);
});

test("registro do spool e pacote no formato do isométrico", async () => {
  const { findSpools, spoolRecord, spoolsPackage } = await import(LIB);
  const s = findSpools(sbrTree())[0];
  const V = [[52000, 1100, 5360], [52300, 1100, 5360], [52300, 1500, 5360]];
  const rec = spoolRecord(s, spool(V, { R: 18, Rb: 90, conn: ["porca", null] }), { modelo: "SBR.pvs", assinatura: "SBR.pvs:3:abc", gerado: "2026-12-15T00:00:00Z" });
  const iso = rec.iso;
  assert.deepEqual([rec.id, rec.linha, rec.bigrama, rec.secao, rec.modelo], ["SMB-P4161453", "LPR-DV50103Y1", "DV", "SEÇÃO 4", "SBR.pvs"]);
  assert.deepEqual(rec.pvs, { assinatura: "SBR.pvs:3:abc", nos: [5], nomes: ["SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION"] });
  assert.equal(rec.props.pacote, "SMB-0S04-OUT-1108 - Fitting of rigid piping bundle");
  assert.deepEqual([iso.header.item, iso.header.line, iso.header.idno], ["P4161453", "LPR-DV50103Y1", "DV50103Y1"]);
  assert.equal(iso.od, 36);
  assert.equal(iso.rD, 2.5);
  assert.equal(iso.v, 4);
  // start em metros; pontos (segs) em mm, absolutos
  const pts = [[iso.start.x * 1000, iso.start.y * 1000, iso.start.z * 1000], ...iso.segs.map((p) => [p.x, p.y, p.z])];
  assert.ok(iso.segs.every((p) => p.src === "pt"));
  // conector de brasagem OD36: a ponta fica na face de vedação, 8 mm além do fim do tubo (BRA_A)
  const VB = [[51992, 1100, 5360], V[1], V[2]];
  assert.ok(sameLine(pts, VB, 0.1), JSON.stringify(pts));
  // raio de cada curva no começo do trecho seguinte (mm); o primeiro trecho não tem curva
  assert.deepEqual(iso.segs.map((p) => p.r), [undefined, 90]);
  const porcaNoInicio = near(pts, VB, 0.1);
  const ini = porcaNoInicio ? iso.ends.ini : iso.ends.fim, fim = porcaNoInicio ? iso.ends.fim : iso.ends.ini;
  assert.equal(ini.conn.tipo, "bra");
  assert.equal(ini.bra, false); // "BRA" dos documentos não é brasagem: fica para quem faz o isométrico
  assert.deepEqual(ini.conn.p, { A: 8 });
  assert.equal(fim.conn.tipo, "");
  assert.equal(ini.tag, "");
  const L = 300 + 400 - 2 * 90 + 90 * Math.PI / 2;
  assert.deepEqual(iso.bom.map((b) => [b.item, b.desc, b.len]), [["1", "TUBO OD36", `${(L / 1000).toFixed(3)} M`], ["2", "CONECTOR COM PORCA (BRASAGEM) OD36 (PELA GEOMETRIA)", "1"]]);
  assert.equal(iso.origem.pontas.length, 2);
  assert.deepEqual(iso.origem.curvas, [{ raio: 90, angulo: 90 }]);
  assert.ok(rec.avisos.some((a) => /^Peça separada na mesma linha: SMB-P0137237/.test(a)));
  assert.ok(rec.avisos.some((a) => /conector com porca sextavada/.test(a)));
  const pk = spoolsPackage([rec], { modelo: "SBR.pvs", gerado: "x", programa: "Visualizador PVS 1.7.0" });
  assert.deepEqual(Object.keys(pk), ["formato", "versao", "origem", "spools"]);
  assert.equal(pk.formato, "isometrico-spools");
  assert.equal(pk.versao, 1);
  // sem geometria: registro vazio, com aviso
  const vazio = spoolRecord(s, null, { modelo: "SBR.pvs" });
  assert.deepEqual(vazio.iso.segs, [{ src: "lg", len: "", ang: "", to: "" }]);
  assert.ok(vazio.avisos.some((a) => /sem geometria/.test(a)));
});

test("geomFromOL: faces e arestas sem unir vértices", async () => {
  const { geomFromOL } = await import(LIB);
  const ol = { groups: [{ pos: [Float32Array.from([0, 0, 0, 1, 0, 0])] }, { pos: [Float32Array.from([0, 1, 0])] }],
    edges: { a: { pos: Float32Array.from([0, 0, 0, 0, 0, 1]), segs: Uint32Array.from([0, 1]) } } };
  const g = geomFromOL(ol);
  assert.deepEqual([...g.pos], [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual([...g.edges], [3, 4]);
});

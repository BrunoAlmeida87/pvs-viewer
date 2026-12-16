const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const LIB = pathToFileURL(path.join(__dirname, "..", "..", "viewer", "lib", "spools.js")).href;

// ------------------------------------------------------------ spools sintéticos (uma peça, como no SBR)
// Como nos .ol: os vértices da superfície e as arestas do CAD — bordas circulares (polígonos de n lados)
// nas pontas de cada trecho reto, a costura do cilindro (uma reta na superfície), cada aresta vinda uma vez
// por face (repetida, com vértices próprios) e, opcionalmente, a linha de centro (o "fio").
// Tudo em mm aqui; a malha sai em metros.
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, k) => a.map((v) => v * k);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
function frame(d) {
  const t = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(cross(d, t));
  return [u, cross(d, u)];
}
class Mesh {
  constructor(dup) { this.pos = []; this.edges = []; this.dup = dup; }
  pt(p) { this.pos.push(...p); return this.pos.length / 3 - 1; }
  edge(a, b) { for (let k = 0; k < (this.dup ? 2 : 1); k++) { const i = this.pt(a), j = this.pt(b); this.edges.push(i, j); } }
  circle(c, d, r, n) { const [u, w] = frame(d); const P = []; for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; P.push(add(c, add(mul(u, r * Math.cos(a)), mul(w, r * Math.sin(a))))); } return P; }
  ring(c, d, r, n, edge = true) { const P = this.circle(c, d, r, n); for (const p of P) this.pt(p); if (edge) for (let k = 0; k < n; k++) this.edge(P[k], P[(k + 1) % n]); return P; }
  poly(P) { for (let k = 0; k + 1 < P.length; k++) this.edge(P[k], P[k + 1]); }
  done() { return { pos: Float32Array.from(this.pos.map((v) => v / 1000)), edges: Uint32Array.from(this.edges) }; }
}
// Spool pelos cantos V (mm): trechos retos e curvas de raio Rb. drop: bordas (índice na ordem das pontas
// dos trechos retos) que ficam sem aresta; conn: conexão em cada ponta ("porca", "so", "wn" ou null);
// branch: [trecho, comprimento] de um ramal a 90° no meio do trecho.
function spool(V, { R = 7, Rb = 35, n = 16, wire = false, drop = [], dup = true, conn = [null, null], branch = null } = {}) {
  const m = new Mesh(dup), ends = [V[0]], wirePts = [V[0]];
  for (let k = 1; k < V.length - 1; k++) {
    const d1 = unit(sub(V[k], V[k - 1])), d2 = unit(sub(V[k + 1], V[k]));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))), T = Rb * Math.tan(th / 2);
    const A = sub(V[k], mul(d1, T)), B = add(V[k], mul(d2, T));
    ends.push(A, B);
    // curva: anéis intermediários (só vértices); centro da curva C
    const nn = unit(sub(d2, mul(d1, dot(d1, d2)))), C = add(A, mul(nn, Rb));
    for (let s = 0; s <= 8; s++) {
      const a = (th * s) / 8, p = add(C, add(mul(nn, -Rb * Math.cos(a)), mul(d1, Rb * Math.sin(a))));
      const tan = unit(add(mul(d1, Math.cos(a)), mul(nn, Math.sin(a))));
      if (s > 0 && s < 8) m.ring(p, tan, R, n, false);
      wirePts.push(p);
    }
  }
  ends.push(V[V.length - 1]);
  wirePts.push(V[V.length - 1]);
  for (let k = 0; k < ends.length; k += 2) {
    const a = ends[k], b = ends[k + 1], d = unit(sub(b, a));
    const Pa = m.ring(a, d, R, n, !drop.includes(k)), Pb = m.ring(b, d, R, n, !drop.includes(k + 1));
    m.edge(Pa[0], Pb[0]); // costura
  }
  if (wire) m.poly(wirePts);
  if (branch) {
    const [leg, L] = branch, a = ends[2 * leg], b = ends[2 * leg + 1], d = unit(sub(b, a)), [u] = frame(d);
    const mid = mul(add(a, b), 0.5), s0 = add(mid, mul(u, R)), s1 = add(mid, mul(u, L));
    m.ring(s0, u, R, n); m.ring(s1, u, R, n);
    if (wire) m.poly([mid, s1]);
  }
  [0, 1].forEach((e) => {
    const kind = conn[e];
    if (!kind) return;
    const c = e === 0 ? V[0] : V[V.length - 1], o = unit(e === 0 ? sub(V[0], V[1]) : sub(V[V.length - 1], V[V.length - 2]));
    const at = (a) => add(c, mul(o, a));
    if (kind === "porca") { // conector com porca (brasagem): luva, sextavado (24,8 entre faces no Ø 14), face
      m.ring(at(-8), o, 1.3 * R, n); m.ring(at(2), o, 1.3 * R, n);
      for (const a of [4, 18]) { const H = m.circle(at(a), o, (24.8 / 7) * R / Math.sqrt(3), 6); m.poly([...H, H[0]]); }
      m.ring(at(22), o, 0.7 * R, n);
    } else if (kind === "so") { // flange sobreposto: o tubo entra nele; a face fica 3 mm além da borda
      m.ring(at(-12), o, 3.5 * R, n); m.ring(at(3), o, 3.5 * R, n); m.ring(at(3), o, 1.1 * R, n);
    } else if (kind === "wn") { // flange de pescoço
      m.ring(at(5), o, 1.5 * R, n); m.ring(at(20), o, 3.5 * R, n); m.ring(at(35), o, 3.5 * R, n);
    } else if (kind === "pescoco") { // flange de pescoço como no SBR: pescoço com o Ø do tubo da solda até 15 mm, cone, face a 59 mm
      m.ring(at(15), o, R, n); m.ring(at(33), o, 1.2 * R, n); m.ring(at(33), o, 2 * R, n); m.ring(at(59), o, 2 * R, n); m.ring(at(59), o, 1.4 * R, n);
    }
  });
  return m.done();
}
const near = (got, want, tol = 0.05) => got.length === want.length && got.every((p, i) => p.every((v, k) => Math.abs(v - want[i][k]) <= tol));
const sameLine = (got, want, tol) => near(got, want, tol) || near(got, [...want].reverse(), tol);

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

// SBR / SEÇÃO 4 / TUBULAÇÃO / SMB-0S04-OUT-1108 - Fitting… / LPR-DV50103Y1 - LPR-DV50103Y1 /
//   SMB-P4161453 - PIPING SPOOL…, SMB-SP0022125 - PIPING WELDING (sem peça), SMB-P0137237 - P235GH REDUCER…
// e LPR-DT20003 - BOMBA (equipamento, não é tubulação)
function sbrTree() {
  const names = ["SBR", "SEÇÃO 4", "TUBULAÇÃO", "SMB-0S04-OUT-1108 - Fitting of rigid piping bundle", "LPR-DV50103Y1 - LPR-DV50103Y1",
    "SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION", "SMB-SP0022125 - PIPING WELDING", "SMB-P0137237 - P235GH REDUCER OD38X2,6/26,9X2",
    "LPR-DT20003 - BOMBA"];
  const parent = [-1, 0, 1, 2, 3, 4, 4, 4, 0];
  const part = [-1, -1, -1, -1, -1, 0, -1, 1, 2];
  const p0 = [0, 0, 0, 0, 0, 0, 1, 1, 2], p1 = [3, 2, 2, 2, 2, 1, 1, 2, 3];
  const keys = ["libelle", "part_objectid"];
  const vals = [names[4], "LPR/LPR-DV50103Y1", names[5], "PRODUIT/SMB-P4161453", names[7], "PRODUIT/SMB-P0137237"];
  const kv = [0, 0, 1, 1, 0, 2, 1, 3, 0, 4, 1, 5];
  const start = [0, 0, 0, 0, 0, 2, 4, 4, 6, 6];
  return { names, parent, part, p0, p1, props: { keys, vals, start, kv } };
}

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

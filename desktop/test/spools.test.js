const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const LIB = pathToFileURL(path.join(__dirname, "..", "..", "viewer", "lib", "spools.js")).href;

// ------------------------------------------------------------ peças de tubo sintéticas (em metros)
// Como nos .ol: triângulos da superfície e arestas só nas bordas das faces (anéis).
const N = 24;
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
  constructor() { this.pos = []; this.idx = []; this.edges = []; }
  ring(c, d, r, edge) { // anel de N vértices; devolve o índice do primeiro
    const [u, w] = frame(d), b = this.pos.length / 3;
    for (let k = 0; k < N; k++) { const a = (2 * Math.PI * k) / N; this.pos.push(...add(c, add(mul(u, r * Math.cos(a)), mul(w, r * Math.sin(a))))); }
    if (edge) for (let k = 0; k < N; k++) this.edges.push(b + k, b + ((k + 1) % N));
    return b;
  }
  band(a, b) { for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; this.idx.push(a + k, b + k, b + k1, a + k, b + k1, a + k1); } }
  done() { return { pos: Float32Array.from(this.pos), idx: Uint32Array.from(this.idx), edges: Uint32Array.from(this.edges) }; }
}
// tubo reto de a até b (m), raio externo R, espessura t
function pipe(a, b, R, t) {
  const m = new Mesh(), d = unit(sub(b, a));
  const o1 = m.ring(a, d, R, true), o2 = m.ring(b, d, R, true);
  m.ring(a, d, R - t, true); m.ring(b, d, R - t, true);
  m.band(o1, o2);
  return m.done();
}
// curva: de T1 (tangente d1) até T2, em volta do vértice K, raio de curvatura Rb
function bend(T1, K, T2, R, t, steps = 8) {
  const m = new Mesh();
  const d1 = unit(sub(K, T1)), d2 = unit(sub(T2, K));
  const n = unit(sub(d2, mul(d1, dot(d1, d2)))); // para o centro da curva
  const Rb = Math.hypot(...sub(K, T1)) / Math.tan(Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))) / 2);
  const C = add(T1, mul(n, Rb)), th = Math.acos(dot(d1, d2));
  let prev = -1;
  for (let s = 0; s <= steps; s++) {
    const a = (th * s) / steps;
    const p = add(C, add(mul(n, -Rb * Math.cos(a)), mul(d1, Rb * Math.sin(a))));
    const tan = unit(add(mul(d1, Math.cos(a)), mul(n, Math.sin(a))));
    const edge = s === 0 || s === steps;
    const r = m.ring(p, tan, R, edge);
    if (edge) m.ring(p, tan, R - t, true);
    if (prev >= 0) m.band(prev, r);
    prev = r;
  }
  return m.done();
}
// flange: pescoço do Ø do tubo em `a`, face em `a + d·L` (furo, face, Ø do flange)
function flange(a, d, L, R, t, Rf) {
  const m = new Mesh(), f = add(a, mul(d, L));
  const hub = m.ring(a, d, R, true);
  const back = m.ring(add(a, mul(d, L * 0.6)), d, Rf, true);
  const faceOut = m.ring(f, d, Rf, true), faceIn = m.ring(f, d, R - t, true);
  m.band(hub, back); m.band(back, faceOut); m.band(faceOut, faceIn);
  return m.done();
}
const R = 0.03015, T = 0.0039; // Ø 60,3 x 3,9 mm
const leaf = (node, name, props) => ({ node, part: node, name, code: name.split(" ")[0], props });

test("tubo com curva e flange: pontos, Ø, espessura, raio, flange na ponta", async () => {
  const { centerline } = await import(LIB);
  // L: de (0,0,0) a (1,0,0) e daí para (1,1,0), curva de raio 1,5 D = 0,09045 m
  const Rb = 1.5 * 2 * R;
  const parts = [
    { geom: pipe([0, 0, 0], [1 - Rb, 0, 0], R, T), kind: "pipe", desc: "TUBO" },
    { geom: bend([1 - Rb, 0, 0], [1, 0, 0], [1, Rb, 0], R, T), kind: "elbow", desc: "CURVA" },
    { geom: pipe([1, Rb, 0], [1, 0.9, 0], R, T), kind: "pipe", desc: "TUBO" },
    { geom: flange([1, 0.9, 0], [0, 1, 0], 0.1, R, T, 0.0825), kind: "flange", desc: "FLANGE WN 2\" 150#" },
  ];
  const cl = centerline(parts);
  assert.deepEqual(cl.avisos, []);
  assert.ok(Math.abs(cl.od - 60.3) < 0.1, `od ${cl.od}`);
  assert.ok(Math.abs(cl.t - 3.9) < 0.1, `t ${cl.t}`);
  assert.ok(Math.abs(cl.rD - 1.5) < 0.01, `rD ${cl.rD}`);
  const pts = cl.pts.map((p) => p.map((v) => Math.round(v)));
  const want = [[0, 0, 0], [1000, 0, 0], [1000, 1000, 0]];
  const same = (a, b) => a.every((p, i) => p.every((v, k) => Math.abs(v - b[i][k]) <= 1));
  assert.ok(same(pts, want) || same(pts, [...want].reverse()), JSON.stringify(pts));
  const flangeEnd = same(pts, want) ? cl.ends[1] : cl.ends[0];
  assert.equal(flangeEnd.part, 3);
});

test("tê: linha principal reta, ramal nos avisos (não vira curva)", async () => {
  const { centerline } = await import(LIB);
  const C = 0.0635; // centro do tê até as pontas
  const tee = new Mesh();
  for (const [c, d] of [[[-C, 0, 0], [1, 0, 0]], [[C, 0, 0], [1, 0, 0]], [[0, C, 0], [0, 1, 0]]]) { tee.ring(c, d, R, true); tee.ring(c, d, R - T, true); }
  const g = tee.done();
  const parts = [
    { geom: pipe([-1, 0, 0], [-C, 0, 0], R, T), kind: "pipe", desc: "TUBO" },
    { geom: g, kind: "tee", desc: "TE" },
    { geom: pipe([C, 0, 0], [1, 0, 0], R, T), kind: "pipe", desc: "TUBO" },
    { geom: pipe([0, C, 0], [0, 0.4, 0], R, T), kind: "pipe", desc: "TUBO" },
  ];
  const cl = centerline(parts);
  assert.equal(cl.pts.length, 2, JSON.stringify(cl.pts));
  assert.ok(Math.abs(Math.abs(cl.pts[1][0] - cl.pts[0][0]) - 2000) < 1);
  assert.equal(cl.avisos.length, 1);
  assert.match(cl.avisos[0], /^Ramal/);
});

test("tubo reto sem arestas: ajuste pelos vértices", async () => {
  const { centerline } = await import(LIB);
  const g = pipe([0, 0, 1], [0, 0, 3], R, T);
  g.edges = new Uint32Array(0);
  const cl = centerline([{ geom: g, kind: "pipe", desc: "TUBO" }], { od: 60.3 });
  assert.equal(cl.pts.length, 2);
  assert.ok(Math.abs(Math.hypot(...cl.pts[1].map((v, k) => v - cl.pts[0][k])) - 2000) < 1);
});

test("spools na árvore, propriedades, lista de materiais e pacote", async () => {
  const { findSpools, spoolRecord, spoolsPackage, sizeFromProps, connOf, codeOf, pipeBigrama } = await import(LIB);
  assert.equal(codeOf("LPR/LPR-EW50012", "x"), "LPR-EW50012");
  assert.equal(codeOf("", "EW5001-01 - TUBO"), "EW5001-01");
  assert.equal(pipeBigrama("LPR-EW50012"), "EW");
  assert.equal(pipeBigrama("DV5123"), "DV");
  assert.equal(pipeBigrama("LPR-DT20003"), "");
  assert.deepEqual(sizeFromProps({ Section: "TUBE 60,3 x 3,91" }), { od: 60.3, t: 3.91 });
  assert.deepEqual(sizeFromProps({ Section: "Ø 33.4", Thickness: "3.38" }), { od: 33.4, t: 3.38 });
  assert.equal(connOf("FLANGE SLIP-ON 2\"").tipo, "flSO");
  assert.equal(connOf("BRIDE A COLLERETTE DN50").tipo, "flWN");
  assert.equal(connOf("TUBO SEM COSTURA").tipo, "");
  // Modelo > Tubulações > Seção 1 > EW5001 (linha) > EW5001-01 (spool) > peças; DT20003 (equipamento)
  const names = ["Modelo", "Tubulações", "Seção 1", "EW5001", "EW5001-01", "EW5001-01 - TUBO", "EW5001-01 - FLANGE", "DV5123 - TUBO", "LPR-DT20003 - BOMBA"];
  const parent = [-1, 0, 1, 2, 3, 4, 4, 2, 0];
  const part = [-1, -1, -1, -1, -1, 0, 1, 2, 3];
  const p0 = [0, 0, 0, 0, 0, 0, 1, 2, 3], p1 = [4, 3, 3, 2, 2, 1, 2, 3, 4];
  const keys = ["Description", "Section", "Material", "Length"], vals = ["TUBO AÇO CARBONO", "60,3 x 3,91", "A106 GR.B", "1.9", "FLANGE WN 2\" 150#"];
  const kv = [0, 0, 1, 1, 2, 2, 3, 3, 0, 4, 2, 2];
  const start = [0, 0, 0, 0, 0, 0, 4, 6, 6, 6];
  const tree = { names, parent, part, p0, p1, props: { keys, vals, start, kv } };
  const sp = findSpools(tree);
  assert.deepEqual(sp.map((s) => [s.id, s.linha, s.secao, s.bigrama, s.leaves.length]),
    [["EW5001-01", "EW5001", "Seção 1", "EW", 2], ["DV5123", "DV5123", "Seção 1", "DV", 1]]);
  assert.deepEqual(findSpools(tree, { nodes: [7] }).map((s) => s.id), ["DV5123"]);
  const Rb = 1.5 * 2 * R;
  const geoms = [null, null];
  const rec = spoolRecord(sp[0], geoms, { modelo: "SBR.pvs", assinatura: "SBR.pvs:4:abc", gerado: "2026-12-14T00:00:00Z" });
  assert.equal(rec.iso.od, 60.3);
  assert.equal(rec.iso.header.line, "EW5001");
  assert.equal(rec.iso.origem.espessura, 3.91);
  assert.equal(rec.iso.origem.material, "A106 GR.B");
  assert.deepEqual(rec.iso.bom.map((b) => [b.item, b.desc, b.len]),
    [["1", "TUBO AÇO CARBONO 60,3 X 3,91 A106 GR.B", "1.900 M"], ["2", "FLANGE WN 2\" 150# A106 GR.B", "1"]]);
  assert.deepEqual(rec.pvs, { assinatura: "SBR.pvs:4:abc", nos: [4, 5, 6], nomes: ["EW5001-01"] });
  assert.ok(rec.avisos.some((a) => /sem geometria/.test(a)));
  // com geometria: tubo reto até o flange
  const rec2 = spoolRecord(sp[0], [pipe([0, 0, 0], [0.9, 0, 0], R, T), flange([0.9, 0, 0], [1, 0, 0], 0.1, R, T, 0.0825)], { modelo: "SBR.pvs" });
  assert.deepEqual(rec2.avisos, []);
  assert.deepEqual(rec2.iso.start, { x: 0, y: 0, z: 0 });
  assert.deepEqual(rec2.iso.segs, [{ src: "pt", x: 1000, y: 0, z: 0 }]);
  assert.equal(rec2.iso.ends.fim.conn.tipo, "flWN");
  assert.equal(rec2.iso.ends.ini.conn.tipo, "");
  const pk = spoolsPackage([rec2], { modelo: "SBR.pvs", gerado: "x" });
  assert.equal(pk.formato, "isometrico-spools");
  assert.equal(pk.spools.length, 1);
  void Rb;
});

// traçado com curvas a partir dos vértices (como o tubo do isométrico): tubos retos + curvas, cada um uma peça
function route(V, Rb) {
  const parts = [];
  let a = V[0];
  for (let k = 1; k < V.length - 1; k++) {
    const d1 = unit(sub(V[k], V[k - 1])), d2 = unit(sub(V[k + 1], V[k]));
    const T = Rb * Math.tan(Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))) / 2);
    const T1 = sub(V[k], mul(d1, T)), T2 = add(V[k], mul(d2, T));
    parts.push({ geom: pipe(a, T1, R, T_), kind: "pipe", desc: "TUBO" }, { geom: bend(T1, V[k], T2, R, T_), kind: "elbow", desc: "CURVA" });
    a = T2;
  }
  parts.push({ geom: pipe(a, V[V.length - 1], R, T_), kind: "pipe", desc: "TUBO" });
  return parts;
}
const T_ = T;
const close = (got, want) => {
  const g = got.map((p) => p.map((v) => v / 1000));
  const ok = (w) => g.length === w.length && g.every((p, i) => p.every((v, k) => Math.abs(v - w[i][k]) < 0.002));
  return ok(want) || ok([...want].reverse());
};

test("traçado 3D com curvas em planos diferentes (inclusive 45°)", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1.2], [2, 2, 1.2]];
  const cl = centerline(route(V, 3 * R)); // raio 1,5 D
  assert.deepEqual(cl.avisos, []);
  assert.ok(close(cl.pts, V), JSON.stringify(cl.pts));
  assert.ok(Math.abs(cl.rD - 1.5) < 0.01);
});

test("loop de dilatação: a linha volta ao mesmo eixo sem pular o loop", async () => {
  const { centerline } = await import(LIB);
  const V = [[0, 0, 0], [1, 0, 0], [1, 0, 0.6], [1.5, 0, 0.6], [1.5, 0, 0], [2.5, 0, 0]];
  const cl = centerline(route(V, 3 * R));
  assert.deepEqual(cl.avisos, []);
  assert.ok(close(cl.pts, V), JSON.stringify(cl.pts));
});

// Malhas sintéticas de spools e a árvore do SBR, usadas pelos testes (spools.test.js) e pelos casos de
// paridade JS ↔ Python (make-spool-fixture.js → tests/fixtures/spools-paridade.json).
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

module.exports = { spool, sbrTree, near, sameLine };

// Spools de tubulação: do modelo (árvore + malha de cada spool) para o formato de isométrico do sistema do
// Vladimir (viewer/isometrico/, pacote "isometrico-spools"). Sem DOM: usado pela interface (ui/spools.js)
// e pelos testes; tools/pvs_spools.py faz exatamente o mesmo em Python (mesmos nomes e passos).
//
// Identificação (como o SBR está modelado). Cada spool é UMA peça, com "SPOOL" no nome
// ("SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION"). Acima dela está a linha (código de tubulação
// LPR-XX5…: o 5 depois das duas letras do bigrama), acima da linha o pacote (SMB-0S04-OUT-1108 - …) e,
// logo abaixo da raiz, a seção. As propriedades só trazem libelle e part_objectid: o resto sai da malha.
//
// Geometria (linha de centro), tudo em mm e nas coordenadas do modelo:
//   1. arestas da malha sem repetição (cada aresta do CAD vem uma vez por face) e em cadeias;
//   2. cadeias circulares viram arcos; arcos de mesmo centro, eixo e raio somando 300° ou mais são as
//      bordas (anéis). O raio do anel é o maior dos arcos (a triangulação só deixa vértices para dentro);
//   3. o tubo é o grupo de anéis de raio parecido (até 6%) que forma o caminho mais comprido; Ø externo =
//      2 × o raio. As bordas do tubo são as estações da linha de centro;
//   4. estações vizinhas se ligam: reta (eixos paralelos e alinhados) ou curva (eixos que se cruzam; o
//      ponto de cruzamento é o canto, e o raio de curvatura Rb = T / tan(θ/2)). Quando o .ol traz a linha
//      de centro do CAD como arestas (um fio pelos centros das bordas, o caso comum no SBR), ele diz quem é
//      vizinho de quem, mesmo faltando bordas; sem o fio, vale a regra geométrica (tangentes iguais);
//   5. o caminho mais comprido é a linha do isométrico; o resto (ramais, tês) vai para os avisos;
//   6. pontas = centro exato da borda circular da ponta do tubo; a conexão da ponta (flange, conector com
//      porca) é estimada pelo que há em volta e registrada à parte (origem.pontas);
//   7. conferência: a polilinha (± raio, até a face das conexões) tem de cobrir a caixa envolvente da peça.
// No isométrico: start em METROS; segs com os pontos absolutos em MM.

export const SPOOL_FORMAT = "isometrico-spools";
export const SPOOL_VERSION = 1;

// ------------------------------------------------------------------ spools na árvore
const SPOOL_NAME = /\bSPOOL\b/i;
const LINE = /^LPR-([A-Za-z]{2})5\d{3,}/i;

// O código de um item: part_objectid sem o prefixo ("PRODUIT/", "LPR/"), senão a primeira palavra do nome.
export function codeOf(objectId, name) {
  let code = String(objectId || "").trim();
  const slash = code.lastIndexOf("/");
  if (slash >= 0) code = code.slice(slash + 1);
  if (!code) code = String(name || "").split(" - ")[0];
  return code.trim().split(/\s+/)[0] || "";
}
// Número do item no isométrico: o código sem o prefixo da empresa (SMB-P4161453 -> P4161453).
export const itemOf = (code) => String(code || "").replace(/^[A-Za-z]{2,4}-(?=[A-Za-z]?\d)/, "");
export function lineBigrama(code) {
  const m = LINE.exec(code || "");
  return m ? m[1].toUpperCase() : "";
}

// tree: { names, parent, part, props: { keys, vals, start, kv } } (ordem DFS, como no visualizador).
// nodes: só os spools dentro destes nós (ou que sejam eles); vazio = todos.
export function findSpools(tree, { nodes = null } = {}) {
  const { names, parent, part } = tree, P = tree.props, N = names.length;
  const oi = P.keys.indexOf("part_objectid");
  const propsOf = (n) => { const o = {}; for (let i = P.start[n]; i < P.start[n + 1]; i++) o[P.keys[P.kv[2 * i]]] = P.vals[P.kv[2 * i + 1]]; return o; };
  const objid = (n) => { if (oi >= 0) for (let i = P.start[n]; i < P.start[n + 1]; i++) if (P.kv[2 * i] === oi) return P.vals[P.kv[2 * i + 1]]; return ""; };
  const sel = nodes && nodes.length ? new Set(nodes) : null;
  let kids = null;
  const out = [];
  for (let n = 0; n < N; n++) {
    if (part[n] < 0 || !SPOOL_NAME.test(names[n])) continue;
    const anc = [];
    for (let p = parent[n]; p >= 0; p = parent[p]) anc.push(p);
    if (sel && !sel.has(n) && !anc.some((a) => sel.has(a))) continue;
    let lineNode = -1, linha = "", big = "";
    for (const a of anc) {
      const c = codeOf(objid(a), names[a]);
      if (LINE.test(c)) { lineNode = a; linha = c; big = lineBigrama(c); break; }
    }
    const secao = anc.length >= 2 ? names[anc[anc.length - 2]] : "";
    const grupo = anc.length >= 3 ? names[anc[anc.length - 3]] : "";
    let pacote = "";
    if (lineNode >= 0 && parent[lineNode] >= 0 && parent[lineNode] !== anc[anc.length - 1]) pacote = names[parent[lineNode]];
    const code = codeOf(objid(n), names[n]);
    const props = { pacote, grupo, ...propsOf(n) };
    // outras peças da linha (reduções, braçadeiras…): só os nomes, para os avisos
    let outras = [];
    if (lineNode >= 0) {
      if (!kids) { kids = new Map(); for (let k = 0; k < N; k++) if (parent[k] >= 0) { let l = kids.get(parent[k]); if (!l) kids.set(parent[k], (l = [])); l.push(k); } }
      outras = (kids.get(lineNode) || []).filter((k) => k !== n && part[k] >= 0).map((k) => names[k]);
    }
    out.push({ node: n, part: part[n], id: code || names[n], item: itemOf(code) || names[n], nome: names[n], linha, linhaNode: lineNode,
      bigrama: big, secao, props, outras });
  }
  const seen = new Map();
  for (const s of out) { const k = seen.get(s.id) || 0; seen.set(s.id, k + 1); if (k) s.id = `${s.id}-${k + 1}`; }
  return out;
}

// ------------------------------------------------------------------ vetores (mm)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const unit = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const RAD = Math.PI / 180, DEG = 180 / Math.PI;

function solve3(M, r) {
  const A = M.map((row, i) => [...row, r[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
    if (Math.abs(A[p][i]) < 1e-18) return null;
    [A[i], A[p]] = [A[p], A[i]];
    for (let k = 0; k < 3; k++) {
      if (k === i) continue;
      const f = A[k][i] / A[i][i];
      for (let j = i; j < 4; j++) A[k][j] -= f * A[i][j];
    }
  }
  return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]];
}
// Círculo por pontos (como fitCircle de geom.js): plano pela normal do polígono, ajuste de Kåsa no plano.
export function fitCircle(pts) {
  const n = pts.length;
  if (n < 3) return null;
  const c = [0, 0, 0];
  for (const p of pts) for (let k = 0; k < 3; k++) c[k] += p[k];
  for (let k = 0; k < 3; k++) c[k] /= n;
  let N = [0, 0, 0];
  for (let i = 0; i < n; i++) N = addv(N, cross(sub(pts[i], c), sub(pts[(i + 1) % n], c)));
  const ln = vlen(N);
  if (ln < 1e-12) return null;
  N = mul(N, 1 / ln);
  const t = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const U = unit(cross(N, t)), W = cross(N, U);
  const xy = pts.map((p) => { const d = sub(p, c); return [dot(d, U), dot(d, W)]; });
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
  for (const [x, y] of xy) {
    const row = [x, y, 1], z = -(x * x + y * y);
    for (let i = 0; i < 3; i++) { r[i] += row[i] * z; for (let j = 0; j < 3; j++) M[i][j] += row[i] * row[j]; }
  }
  const sol = solve3(M, r);
  if (!sol) return null;
  const [D, E, F] = sol, cx = -D / 2, cy = -E / 2, rad2 = cx * cx + cy * cy - F;
  if (!(rad2 > 0)) return null;
  const radius = Math.sqrt(rad2);
  let err = 0;
  for (const [x, y] of xy) err += (Math.hypot(x - cx, y - cy) - radius) ** 2;
  return { center: addv(c, addv(mul(U, cx), mul(W, cy))), radius, normal: N, rms: Math.sqrt(err / n) };
}

// Geometria de um .ol lido por loadOL (lib/ol.js), sem unir vértices: { pos (m), edges }, os vértices das
// faces e depois os das arestas, como part_geometry de tools/pvs_spools.py (os dois lados leem igual).
export function geomFromOL(ol) {
  let n = 0;
  for (const g of ol.groups) for (const p of g.pos) n += p.length;
  for (const e of Object.values(ol.edges || {})) n += e.pos.length;
  const pos = new Float32Array(n), edges = [];
  let o = 0;
  for (const g of ol.groups) for (const p of g.pos) { pos.set(p, o); o += p.length; }
  for (const e of Object.values(ol.edges || {})) {
    const base = o / 3;
    pos.set(e.pos, o); o += e.pos.length;
    for (const i of e.segs) edges.push(i + base);
  }
  return { pos, edges: Uint32Array.from(edges) };
}

// ------------------------------------------------------------------ arestas da malha
const WELD_MM = 0.02; // vértices de aresta a menos disto são o mesmo

// Vértices das arestas (mm, unidos) e segmentos sem repetição. geom: { pos (m), edges (pares de índices) }.
export function edgeGraph(geom) {
  const P = geom && geom.pos, E = geom && geom.edges, V = [], S = [];
  if (!P || !E || !E.length) return { V, S };
  const grid = new Map(), remap = new Map(), cell = 2 * WELD_MM;
  const vid = (i) => {
    const j = remap.get(i);
    if (j !== undefined) return j;
    const p = [P[3 * i] * 1000, P[3 * i + 1] * 1000, P[3 * i + 2] * 1000];
    const k = [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const l = grid.get(`${k[0] + dx},${k[1] + dy},${k[2] + dz}`);
      if (l) for (const q of l) {
        const w = V[q];
        if (Math.abs(w[0] - p[0]) <= WELD_MM && Math.abs(w[1] - p[1]) <= WELD_MM && Math.abs(w[2] - p[2]) <= WELD_MM) { remap.set(i, q); return q; }
      }
    }
    const q = V.length;
    V.push(p);
    const key = `${k[0]},${k[1]},${k[2]}`;
    let l = grid.get(key);
    if (!l) grid.set(key, (l = []));
    l.push(q);
    remap.set(i, q);
    return q;
  };
  const seen = new Set();
  for (let s = 0; s < E.length / 2; s++) {
    const a = vid(E[2 * s]), b = vid(E[2 * s + 1]);
    if (a === b) continue;
    const key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    if (seen.has(key)) continue;
    seen.add(key);
    S.push(a < b ? [a, b] : [b, a]);
  }
  return { V, S };
}

const CORNER = Math.cos(55 * RAD); // uma cadeia quebra onde vira mais que isto (octógono: 45°; sextavado: 60°)

// Cadeias de segmentos: quebram onde o vértice não tem exatamente dois segmentos ou faz canto.
export function chains(V, S) {
  const adj = new Map();
  S.forEach(([a, b], k) => {
    let l = adj.get(a); if (!l) adj.set(a, (l = [])); l.push([b, k]);
    l = adj.get(b); if (!l) adj.set(b, (l = [])); l.push([a, k]);
  });
  const isBreak = (v) => {
    const l = adj.get(v);
    if (l.length !== 2) return true;
    const d1 = sub(V[v], V[l[0][0]]), d2 = sub(V[l[1][0]], V[v]), l1 = vlen(d1), l2 = vlen(d2);
    return !(l1 > 0 && l2 > 0) || dot(d1, d2) / (l1 * l2) < CORNER;
  };
  const used = new Uint8Array(S.length), out = [];
  const walk = (v, k) => {
    const ch = [v];
    let cur = v;
    for (;;) {
      used[k] = 1;
      const [a, b] = S[k], nxt = a === cur ? b : a;
      ch.push(nxt);
      if (nxt === v || isBreak(nxt)) return ch;
      const l = adj.get(nxt), k2 = l[0][1] !== k ? l[0][1] : l[1][1];
      if (used[k2]) return ch;
      cur = nxt; k = k2;
    }
  };
  for (const [v, l] of adj) if (isBreak(v)) for (const [, k] of l) if (!used[k]) out.push(walk(v, k));
  for (let k = 0; k < S.length; k++) if (!used[k]) out.push(walk(S[k][0], k));
  return out;
}

// Arcos de círculo (centro, eixo, raio, ângulo em graus) e trechos retos das cadeias.
export function arcsAndLines(V, chs) {
  const arcs = [], lines = [];
  for (const ch of chs) {
    let pts = ch.map((i) => V[i]);
    const closed = ch[0] === ch[ch.length - 1];
    if (closed) pts = pts.slice(0, -1);
    if (pts.length >= 2 && !closed) {
      const a = pts[0], b = pts[pts.length - 1], d = sub(b, a), L = vlen(d);
      if (L > 0) {
        const u = mul(d, 1 / L);
        let dev = 0;
        for (const p of pts) { const w = sub(p, a); dev = Math.max(dev, vlen(sub(w, mul(u, dot(w, u))))); }
        if (dev <= Math.max(0.002 * L, 0.01)) { lines.push({ a, b, d: u, len: L }); continue; }
      }
    }
    if (pts.length < 3) continue;
    const f = fitCircle(pts);
    if (!f || !(f.radius >= 0.5 && f.radius <= 5000)) continue;
    const r = f.radius, c = f.center, n = f.normal, tol = Math.max(0.05 * r, 0.02);
    if (f.rms > tol) continue;
    let off = 0;
    for (const p of pts) off = Math.max(off, Math.abs(dot(sub(p, c), n)));
    if (off > tol) continue;
    const ring = closed ? [...pts, pts[0]] : pts;
    let ang = 0;
    for (let k = 0; k + 1 < ring.length; k++) { const u = sub(ring[k], c), w = sub(ring[k + 1], c); ang += Math.atan2(vlen(cross(u, w)), dot(u, w)); }
    arcs.push({ c, n, r, ang: ang * DEG });
  }
  return { arcs, lines };
}

const PAR = Math.sin(2 * RAD); // eixos paralelos: até 2°

// Círculos completos (bordas): arcos de mesmo centro, eixo e raio somando 300° ou mais.
export function ringsOf(arcs) {
  const groups = [];
  for (const a of [...arcs].sort((x, y) => y.r - x.r)) {
    const tol = Math.max(0.02 * a.r, 0.1);
    const g = groups.find((q) => vlen(sub(q.c, a.c)) < tol && Math.abs(q.r - a.r) < 0.05 * q.r && vlen(cross(q.n, a.n)) < PAR);
    if (g) { const w = g.ang + a.ang; g.c = mul(addv(mul(g.c, g.ang), mul(a.c, a.ang)), 1 / w); g.ang = w; }
    else groups.push({ c: [...a.c], n: unit(a.n), r: a.r, ang: a.ang });
  }
  return groups.filter((g) => g.ang >= 300);
}

// ------------------------------------------------------------------ linha de centro
// O fio (linha de centro do CAD nas arestas): {"i,j": vértices do fio de i até j} para as estações ligadas
// sem passar por outra estação.
export function wirePairs(V, S, St, R) {
  const tol = Math.max(0.05 * R, 0.3), sv = [];
  for (const s of St) {
    let best = -1, bd = tol;
    V.forEach((v, k) => { const d = Math.abs(v[0] - s.c[0]) + Math.abs(v[1] - s.c[1]) + Math.abs(v[2] - s.c[2]); if (d < bd) { best = k; bd = d; } });
    sv.push(best);
  }
  const owner = new Map();
  sv.forEach((v, k) => { if (v >= 0) owner.set(v, k); });
  const out = new Map();
  if (owner.size < 2) return out;
  const adj = new Map();
  for (const [a, b] of S) {
    let l = adj.get(a); if (!l) adj.set(a, (l = [])); l.push(b);
    l = adj.get(b); if (!l) adj.set(b, (l = [])); l.push(a);
  }
  sv.forEach((v0, k) => {
    if (v0 < 0) return;
    const prev = new Map([[v0, -1]]), queue = [v0];
    for (let qi = 0; qi < queue.length && prev.size < 20000; qi++) {
      const v = queue[qi];
      for (const w of adj.get(v) || []) {
        if (prev.has(w)) continue;
        prev.set(w, v);
        const o = owner.get(w);
        if (o !== undefined && o !== k) {
          const key = `${Math.min(k, o)},${Math.max(k, o)}`;
          if (k < o && !out.has(key)) {
            const path = [];
            for (let x = w; x !== -1; x = prev.get(x)) path.push(x);
            out.set(key, path.reverse());
          }
          continue;
        }
        queue.push(w);
      }
    }
  });
  return out;
}

const U_TURN = Math.cos(150 * RAD); // curva de mais de 150° (retorno em U): dois cantos, não um

// Trechos retos de um caminho do fio: [[ponto, direção, índice no caminho]] com pelo menos max(R, 2) mm.
function wireRuns(V, path, R) {
  const runs = [], cos1 = Math.cos(RAD);
  let k = 0;
  while (k + 1 < path.length) {
    const a = V[path[k]], d = unit(sub(V[path[k + 1]], a));
    let m = k + 1;
    while (m + 1 < path.length && dot(unit(sub(V[path[m + 1]], V[path[m]])), d) > cos1) m++;
    if (vlen(sub(V[path[m]], a)) >= Math.max(R, 2)) runs.push([a, d, k]);
    k = m;
  }
  return runs;
}

// Ponto médio entre os pontos mais próximos de duas retas (c + t·d).
function intersect(c1, d1, c2, d2) {
  const b = dot(d1, d2), w0 = sub(c1, c2), d = dot(d1, w0), e = dot(d2, w0), den = 1 - b * b;
  if (den < 1e-12) return null;
  const t = (b * e - d) / den, u = (e - b * d) / den;
  return mul(addv(addv(c1, mul(d1, t)), addv(c2, mul(d2, u))), 0.5);
}

// Cantos entre dois trechos retos do fio. Até 150°: o cruzamento dos eixos. Retorno em U (mais de 150°): os eixos
// quase não se cruzam, então são dois cantos, nos pontos dos eixos à altura do ponto mais avançado da curva (como
// duas curvas de 90° num isométrico).
function turnCorners(V, path, [c1, d1, k1], [c2, d2, k2]) {
  if (dot(d1, d2) > U_TURN) { const K = intersect(c1, d1, c2, d2); return K ? [K] : []; }
  let arc = path.slice(Math.min(k1, k2), Math.max(k1, k2) + 1).map((v) => V[v]);
  if (!arc.length) arc = [c1, c2];
  const a1 = Math.max(...arc.map((p) => dot(sub(p, c1), d1))), a2 = Math.min(...arc.map((p) => dot(sub(p, c2), d2)));
  return [addv(c1, mul(d1, a1)), addv(c2, mul(d2, a2))];
}

// Ligações entre estações (bordas do tubo): cada lado (0: +d, 1: -d) com a estação mais próxima, se a
// escolha for mútua. Reta: eixos paralelos e alinhados. Curva: eixos que se cruzam (vértice K, ângulo θ,
// tangentes T1 e T2; Rb = T / tan(θ/2)). Sem o fio: a curva precisa de tangentes iguais, e uma curva cujo
// vértice é o meio de um trecho reto é descartada (num tê, a borda do ramal e as da linha parecem uma
// curva). Pares ligados pelo fio: basta os eixos se cruzarem (com tangentes diferentes, a curva usa a
// menor e o resto é reta); se nem isso, os cantos saem dos trechos retos do próprio fio ("fio").
export function linkStations(S, R, wire = new Map(), V = null) {
  const tolP = Math.max(0.06 * R, 0.5), OD = 2 * R;
  const best = S.map(() => [null, null]);
  const offer = (i, s, cand) => { const b = best[i][s]; if (!b || cand.cost < b.cost) best[i][s] = cand; };
  const straight = [], mids = S.map(() => []);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const A = S[i], B = S[j];
    if (vlen(cross(A.d, B.d)) >= PAR) continue;
    const v = sub(B.c, A.c), along = dot(v, A.d), perp = vlen(sub(v, mul(A.d, along)));
    if (perp > tolP || Math.abs(along) < tolP) continue;
    straight.push({ i, j, si: along > 0 ? 0 : 1, sj: dot(v, B.d) < 0 ? 0 : 1, cost: Math.abs(along), kind: "reta" });
    const m = mul(addv(A.c, B.c), 0.5);
    mids[i].push(m); mids[j].push(m);
  }
  const isTee = (i, K) => mids[i].some((m) => vlen(sub(m, K)) < tolP);
  for (const c of straight) { offer(c.i, c.si, c); offer(c.j, c.sj, c); }
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const A = S[i], B = S[j];
    if (vlen(cross(A.d, B.d)) < PAR) continue;
    const wired = wire.has(`${i},${j}`);
    const b = dot(A.d, B.d), w0 = sub(A.c, B.c), d1 = dot(A.d, w0), e1 = dot(B.d, w0), den = 1 - b * b;
    const t = (b * e1 - d1) / den, u = (e1 - b * d1) / den;
    const Pa = addv(A.c, mul(A.d, t)), Pb = addv(B.c, mul(B.d, u));
    if (vlen(sub(Pa, Pb)) > tolP) continue;
    const T1 = Math.abs(t), T2 = Math.abs(u);
    if (!wired && (Math.min(T1, T2) < tolP || Math.abs(T1 - T2) > Math.max(0.04 * Math.max(T1, T2), tolP))) continue;
    const K = mul(addv(Pa, Pb), 0.5), vin = unit(sub(K, A.c)), vout = unit(sub(B.c, K));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(vin, vout))));
    if (th < RAD || th > (wired ? 150 : 179) * RAD) continue;
    const T = wired ? Math.min(T1, T2) : (T1 + T2) / 2, Rb = T / Math.tan(th / 2);
    if (Rb > (wired ? 300 : 30) * OD || (!wired && Rb < 0.4 * OD)) continue;
    if (!wired && (isTee(i, K) || isTee(j, K))) continue;
    const O = addv(K, mul(unit(sub(vout, vin)), Rb / Math.cos(th / 2))); // centro da curva
    const cand = { i, j, si: t > 0 ? 0 : 1, sj: u > 0 ? 0 : 1, cost: Rb * th + Math.abs(T1 - T2), reta: Math.abs(T1 - T2),
      firme: Math.abs(T1 - T2) <= Math.max(0.04 * Math.max(T1, T2), tolP) && th >= 10 * RAD,
      kind: "curva", K, Rb, th, O, pn: unit(cross(vin, vout)) };
    offer(i, cand.si, cand); offer(j, cand.sj, cand);
  }
  // pares do fio que não viraram reta nem curva: cantos pelo fio
  for (const [key, path] of wire) {
    const [i, j] = key.split(",").map(Number);
    if ([0, 1].some((s) => best[i][s] && (best[i][s].i === i ? best[i][s].j : best[i][s].i) === j)) continue;
    const A = S[i], B = S[j];
    if (path.length < 2) continue;
    const dA = dot(sub(V[path[1]], A.c), A.d) >= 0 ? A.d : mul(A.d, -1);
    const dB = dot(sub(B.c, V[path[path.length - 2]]), B.d) >= 0 ? B.d : mul(B.d, -1);
    const runs = [[A.c, dA, 0], ...wireRuns(V, path, R), [B.c, dB, path.length - 1]];
    const merged = [runs[0]];
    for (const r of runs.slice(1)) { const q = merged[merged.length - 1][1]; if (vlen(cross(q, r[1])) >= PAR || dot(q, r[1]) < 0) merged.push(r); }
    const corners = [];
    for (let k = 0; k + 1 < merged.length; k++) corners.push(...turnCorners(V, path, merged[k], merged[k + 1]));
    let length = 0;
    for (let k = 0; k + 1 < path.length; k++) length += vlen(sub(V[path[k + 1]], V[path[k]]));
    const cand = { i, j, si: dot(dA, A.d) > 0 ? 0 : 1, sj: dot(mul(dB, -1), B.d) > 0 ? 0 : 1, cost: length, kind: "fio", corners };
    offer(i, cand.si, cand); offer(j, cand.sj, cand);
  }
  const links = [];
  for (let i = 0; i < S.length; i++) for (const s of [0, 1]) {
    const c = best[i][s];
    if (c && c.i === i && best[c.j][c.sj] === c) links.push(c);
  }
  return links;
}

// Caminhos: listas de estações ligadas, com a ligação entre cada par e o lado livre de cada ponta.
function paths(S, links) {
  const adj = S.map(() => [null, null]);
  for (const l of links) { adj[l.i][l.si] = [l.j, l.sj, l]; adj[l.j][l.sj] = [l.i, l.si, l]; }
  const used = new Uint8Array(S.length), out = [];
  const walk = (start, free) => {
    const st = [start], lk = [], ends = [free];
    used[start] = 1;
    let cur = start, side = 1 - free;
    for (;;) {
      const a = adj[cur][side];
      if (!a || used[a[0]]) { ends.push(side); break; }
      lk.push(a[2]); st.push(a[0]); used[a[0]] = 1;
      cur = a[0]; side = 1 - a[1];
    }
    return { st, lk, ends, dev: lk.reduce((s, l) => s + l.cost, 0) };
  };
  for (let i = 0; i < S.length; i++) if (!used[i]) {
    const free = !adj[i][0] ? 0 : !adj[i][1] ? 1 : -1;
    if (free >= 0) out.push(walk(i, free));
  }
  for (let i = 0; i < S.length; i++) if (!used[i]) out.push(walk(i, 0));
  return out;
}

// Raio do tubo num grupo de anéis: o que mais se repete (mediana dos que ficam a até 0,5%); no empate, o maior. Anéis deformados
// pela triangulação (vértices fora do círculo) não puxam o valor.
function tubeRadius(grp) {
  let best = 0, bc = -1;
  for (const g of grp) {
    const band = grp.filter((q) => Math.abs(q.r - g.r) <= Math.max(0.005 * g.r, 0.03)).map((q) => q.r), m = median(band);
    if (band.length > bc || (band.length === bc && m > best)) { best = m; bc = band.length; }
  }
  return best;
}

// O tubo: entre os grupos de bordas de raio parecido (até 6%), o que forma o caminho mais comprido.
export function tubeOf(rings, V = null, Sedges = null) {
  let best = null;
  const rs = [...rings].sort((a, b) => a.r - b.r), groups = [];
  let cur = [];
  for (const g of rs) { if (cur.length && g.r > cur[0].r * 1.06) { groups.push(cur); cur = []; } cur.push(g); }
  if (cur.length) groups.push(cur);
  for (const grp of groups) {
    const R = tubeRadius(grp), tol = Math.max(0.05 * R, 0.3), S = [];
    for (const g of grp) if (!S.some((s) => vlen(sub(s.c, g.c)) < tol && vlen(cross(s.d, g.n)) < PAR)) S.push({ c: g.c, d: g.n, r: g.r });
    if (S.length < 2) continue;
    const wire = V ? wirePairs(V, Sedges, S, R) : new Map();
    const P = paths(S, linkStations(S, R, wire, V)).filter((p) => p.st.length > 1).sort((a, b) => b.dev - a.dev);
    if (!P.length) continue;
    if (!best || P[0].dev > best.paths[0].dev) best = { R, S, paths: P };
  }
  return best;
}

// Arredondamento e números como no Python (meio para cima; milhar com ponto, decimal com vírgula).
export const rnd = (v, d) => { const k = 10 ** d, r = Math.floor(v * k + 0.5) / k; return r === 0 ? 0 : r; };
export function fmtMM(v) {
  let s = rnd(v, 1).toFixed(1);
  if (s.endsWith(".0")) s = s.slice(0, -2);
  let [ip, dp] = s.split(".");
  const neg = ip.startsWith("-");
  ip = ip.replace("-", "");
  const g = [];
  while (ip.length > 3) { g.unshift(ip.slice(-3)); ip = ip.slice(0, -3); }
  g.unshift(ip);
  return (neg ? "-" : "") + g.join(".") + (dp ? "," + dp : "");
}
const fmtPt = (p) => `(${p.map(fmtMM).join("; ")})`;

// Polilinha de cantos vivos de um caminho: pontas = centros das bordas das pontas; cada curva vira o ponto
// de cruzamento dos eixos dos trechos vizinhos. Curvas seguidas com o mesmo centro e raio (uma curva partida
// em duas faces) viram um canto só, até 150° (um retorno em U fica com dois cantos); ligações pelo fio trazem os
// próprios cantos.
function polyline(S, path, R) {
  const { st, lk } = path;
  const fwd = (k) => lk[k].i === st[k];
  const cornersOf = (k) => (fwd(k) ? lk[k].corners : [...lk[k].corners].reverse());
  const dirs = st.map((si, k) => {
    const d = S[si].d, c = S[si].c;
    let ref;
    if (k + 1 < st.length) {
      const l = lk[k];
      ref = sub(S[st[k + 1]].c, c);
      if (l.kind === "curva") ref = sub(l.K, c);
      else if (l.kind === "fio" && l.corners.length) ref = sub(cornersOf(k)[0], c);
    } else {
      const l = lk[k - 1];
      ref = sub(c, S[st[k - 1]].c);
      if (l.kind === "curva") ref = sub(c, l.K);
      else if (l.kind === "fio" && l.corners.length) { const cs = cornersOf(k - 1); ref = sub(c, cs[cs.length - 1]); }
    }
    return dot(d, ref) >= 0 ? d : mul(d, -1);
  });
  const pts = [S[st[0]].c], corners = [];
  let dev = 0, k = 0;
  while (k < lk.length) {
    const l = lk[k];
    dev += l.cost;
    if (l.kind === "reta") { k++; continue; }
    if (l.kind === "fio") { for (const K of cornersOf(k)) { pts.push(K); corners.push({ Rb: 0, th: 0 }); } k++; continue; }
    let m = k;
    while (m + 1 < lk.length && lk[m + 1].kind === "curva") {
      const p = lk[m], q = lk[m + 1];
      if (vlen(sub(p.O, q.O)) < Math.max(0.1 * R, 1) && Math.abs(p.Rb - q.Rb) < 0.03 * q.Rb && vlen(cross(p.pn, q.pn)) < PAR &&
          lk.slice(k, m + 2).reduce((s, x) => s + x.th, 0) <= 150 * RAD) { m++; dev += q.cost; }
      else break;
    }
    const i = st[k], j = st[m + 1];
    const K = (m > k ? intersect(S[i].c, dirs[k], S[j].c, dirs[m + 1]) : lk[k].K) || lk[k].K;
    pts.push(K);
    const part = lk.slice(k, m + 1), th = part.reduce((s, x) => s + x.th, 0);
    corners.push({ Rb: median(part.map((x) => x.Rb)), th, firme: part.some((x) => x.firme) || (m > k && th >= 10 * RAD) });
    k = m + 1;
  }
  pts.push(S[st[st.length - 1]].c);
  return { pts, corners, dev, dirs };
}

function segDist(p, a, b) {
  const ab = sub(b, a), L2 = dot(ab, ab), t = L2 === 0 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
  return vlen(sub(p, addv(a, mul(ab, t))));
}

// O que há na ponta (centro c da borda, direção de saída o): a conexão (vértices mais largos que o tubo em
// volta da ponta), quanto ela avança além da borda, o Ø máximo, se tem sextavado, e o tipo estimado.
// back: até onde olhar para trás (o começo da curva vizinha), para não pegar a própria curva.
function endInfo(P, lines, pts, e, c, o, R, back) {
  const OD = 2 * R, reach = Math.max(4 * OD, 60), rad = Math.max(5 * R + 10, 3 * OD);
  back = Math.min(reach, Math.max(back, 0));
  const legs = [];
  for (let k = 0; k + 1 < pts.length; k++) legs.push([pts[k], pts[k + 1]]);
  const own = e === 0 ? 0 : legs.length - 1;
  let ahead = 0, behind = 0, rmax = 0;
  for (const p of P) {
    const v = sub(p, c), a = dot(v, o);
    if (a < -back || a > reach) continue;
    const rr = vlen(sub(v, mul(o, a)));
    if (rr > rad) continue;
    if (a < 0 && legs.some(([x, y], k) => k !== own && segDist(p, x, y) < 1.3 * R)) continue; // outro trecho do tubo
    if (a > ahead && a > 0.05) ahead = a;
    if (rr > 1.2 * R) { rmax = Math.max(rmax, rr); if (a < 0) behind = Math.max(behind, -a); }
  }
  let hexa = 0;
  const apothems = [];
  for (const ln of lines) {
    if (Math.abs(dot(ln.d, o)) > 0.05) continue;
    const v = sub(mul(addv(ln.a, ln.b), 0.5), c), a = dot(v, o);
    if (a < -back || a > reach) continue;
    const ap = vlen(sub(v, mul(o, a)));
    if (R * 1.1 < ap && ap < rad && Math.abs(ln.len - (2 * ap) / Math.sqrt(3)) < 0.2 * ap) apothems.push(ap);
  }
  for (const ap of apothems) if (apothems.filter((q) => Math.abs(q - ap) < 0.03 * ap).length >= 4) hexa = Math.max(hexa, 2 * ap);
  let tipo = "", nota = "";
  const has = rmax > 1.2 * R;
  if (has) {
    if (hexa) { tipo = "bra"; nota = `conector com porca sextavada (sextavado ${fmtMM(hexa)} mm, Ø máx. ${fmtMM(2 * rmax)} mm): tipo estimado brasagem`; }
    else if (2 * rmax >= 1.6 * OD) {
      if (ahead <= Math.max(0.35 * OD, 3) && behind > ahead) { tipo = "flSO"; nota = `flange (Ø ${fmtMM(2 * rmax)} mm) com o tubo entrando nele: tipo estimado sobreposto (SO)`; }
      else { tipo = "flWN"; nota = `flange (Ø ${fmtMM(2 * rmax)} mm): tipo estimado de pescoço (WN)`; }
    } else nota = `conexão não identificada (Ø máx. ${fmtMM(2 * rmax)} mm)`;
  }
  return { conn: tipo, nota, diametro: has ? 2 * rmax : 0, sextavado: hexa, avanco: has ? ahead : 0, face: has ? addv(c, mul(o, ahead)) : [...c] };
}

// Linha de centro de um spool (uma peça) pela malha. geom: { pos (m), edges }; box: caixa envolvente
// [x0, y0, z0, x1, y1, z1] em metros (opcional; sem ela, a da malha).
// -> { pts [mm], od, rD, developed, bends, corners (um por canto de pts), ends: [{ c, d, conn, nota, … }], avisos }
export function centerline(geom, box = null) {
  const avisos = [];
  const empty = { pts: [], od: 0, rD: 0, developed: 0, bends: [], corners: [], ends: [null, null], avisos };
  if (!geom || !geom.pos) { avisos.push("Peça sem geometria legível."); return empty; }
  const { V, S } = edgeGraph(geom);
  const { arcs, lines } = arcsAndLines(V, chains(V, S));
  const tube = tubeOf(ringsOf(arcs), V, S);
  if (!tube) { avisos.push("Não foi possível achar a linha de centro: a peça não tem bordas circulares de tubo ligadas."); return empty; }
  const { R, S: St, paths: P } = tube;
  const A = geom.pos, PP = [];
  for (let i = 0; i < A.length; i += 3) PP.push([A[i] * 1000, A[i + 1] * 1000, A[i + 2] * 1000]);
  const walk = (main) => {
    const { pts, corners, dev, dirs } = polyline(St, main, R);
    const ends = [0, 1].map((e) => {
      const k = e === 0 ? 0 : main.st.length - 1, c = St[main.st[k]].c, o = e === 0 ? mul(dirs[k], -1) : dirs[k];
      // até o começo da curva vizinha (ponto de tangência), ou a outra ponta
      let back = vlen(sub(e === 0 ? pts[1] : pts[pts.length - 2], c));
      if (pts.length > 2) { const b = e === 0 ? corners[0] : corners[corners.length - 1]; back -= b.Rb > 0 ? b.Rb * Math.tan(b.th / 2) : 3 * R; }
      return { ...endInfo(PP, lines, pts, e, c, o, R, back - 0.5), c, d: o };
    });
    return { pts, corners, dev, dirs, ends };
  };
  let main = P[0];
  let { pts, corners, dev, ends } = walk(main);
  // Flange de pescoço (WN): o pescoço tem o Ø do tubo; a borda achada é o fim do cone do flange e a solda
  // (onde o tubo começa) é a próxima borda, logo depois, numa reta curta seguida de outra reta.
  {
    let st = [...main.st], lk = [...main.lk];
    const neck = (l, m) => l.kind === "reta" && l.cost < 0.35 * 2 * R && m && m.kind === "reta";
    const cut = [false, false];
    if (lk.length >= 3 && ends[0].conn === "flWN" && neck(lk[0], lk[1])) { st = st.slice(1); lk = lk.slice(1); cut[0] = true; }
    if (lk.length >= 3 && ends[1].conn === "flWN" && neck(lk[lk.length - 1], lk[lk.length - 2])) { st = st.slice(0, -1); lk = lk.slice(0, -1); cut[1] = true; }
    if (cut[0] || cut[1]) {
      const trimmed = { ...main, st, lk, dev: lk.reduce((s, l) => s + l.cost, 0) };
      const res = walk(trimmed);
      if ([0, 1].every((e) => !cut[e] || res.ends[e].conn === "flWN")) { main = trimmed; ({ pts, corners, dev, ends } = res); }
    }
  }
  // como nos documentos de fabricação: o spool começa pela ponta mais baixa (Z)
  if (pts.length > 1 && pts[0][2] > pts[pts.length - 1][2] + 0.5) { pts = [...pts].reverse(); corners = [...corners].reverse(); ends = [...ends].reverse(); }
  const bends = corners.filter((b) => b.Rb > 0);
  for (const o of P.slice(1)) if (o.dev >= 2 * R)
    avisos.push(`Ramal ou trecho fora da linha principal: ${fmtMM(o.dev)} mm a partir de ${fmtPt(St[o.st[0]].c)} (só a linha principal entra no isométrico).`);
  // rD: raio de curvatura ÷ Ø externo (só as curvas firmes: tangentes iguais e 10° ou mais). É o raio geral do
  // isométrico; cada curva leva também o seu raio (corners[k].Rb, 0 quando não se sabe).
  let rs = bends.filter((b) => b.firme).map((b) => b.Rb / (2 * R));
  if (!rs.length) rs = bends.map((b) => b.Rb / (2 * R));
  const rD = rs.length ? median(rs) : 0;
  // caixa envolvente: o tubo (polilinha ± raio, conexões até a face) tem de cobrir a peça
  if (!box) {
    box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < A.length; i += 3) for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], A[i + a]); box[3 + a] = Math.max(box[3 + a], A[i + a]); }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of [...pts, ...ends.map((en) => en.face)]) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  let folga = 0;
  for (const en of ends) folga = Math.max(folga, en.diametro / 2);
  folga = Math.max(folga, R) + Math.max(0.5 * R, 5);
  const falta = [];
  "XYZ".split("").forEach((eixo, a) => {
    const b0 = box[a] * 1000, b1 = box[3 + a] * 1000;
    if (lo[a] - b0 > folga || b1 - hi[a] > folga) falta.push(`${eixo} ${fmtMM(lo[a])}..${fmtMM(hi[a])} (peça ${fmtMM(b0)}..${fmtMM(b1)})`);
  });
  if (falta.length) avisos.push(`A linha de centro não cobre a peça toda (caixa envolvente): ${falta.join("; ")}. Confira no modelo.`);
  return { pts, od: 2 * R, rD, developed: dev, bends, corners, ends, avisos };
}

// ------------------------------------------------------------------ isométrico (formato do Vladimir, v4)
const blankEnd = (balao) => ({ balao, tag: "", bra: false, coords: true, conn: { tipo: "", lib: "", p: {} } });
const CONN_DESC = { bra: "CONECTOR COM PORCA (BRASAGEM)", flSO: "FLANGE SOBREPOSTO", flWN: "FLANGE DE PESCOÇO" };
// Conector com porca (brasagem): nos documentos a ponta fica além do fim do tubo, na face de vedação. Essa
// distância (mm) vem do catálogo do conector e não está no modelo (o conector é um bloco simplificado):
// por Ø externo, dos documentos conferidos. Ø fora da tabela: a ponta fica no fim do tubo, com aviso.
export const BRA_A = { 36: 8 }; // OD36: documento do P4148188 (cota 8; coordenadas das pontas conferidas)

// Um spool (de findSpools) + a geometria da peça -> registro do pacote.
export function spoolRecord(spool, geom, { modelo = "", assinatura = "", gerado = new Date().toISOString(), box = null } = {}) {
  const cl = centerline(geom, box);
  const avisos = [...cl.avisos];
  for (const o of spool.outras || []) if (/REDUC|\bTEE\b|\bT[ÊE]\b|FLANGE|ELBOW|CURVA/i.test(o)) avisos.push(`Peça separada na mesma linha: ${o} (não entra no isométrico).`);
  const { pts, od } = cl;
  const ends = { ini: blankEnd(""), fim: blankEnd("") }, pontas = [];
  const ipts = [...pts]; // pontos do isométrico: no flange de pescoço, a ponta é a face do flange (como no documento)
  ["ini", "fim"].forEach((w, e) => {
    const en = cl.ends[e];
    if (!en) return;
    ends[w].conn.tipo = en.conn;
    if (en.nota) avisos.push(`Ponta ${e === 0 ? "inicial" : "final"}: ${en.nota} (estimado pela geometria; confira).`);
    pontas.push({ ponto: en.c.map((v) => rnd(v, 1)), direcao: en.d.map((v) => rnd(v, 4)), face: en.face.map((v) => rnd(v, 1)),
      conexao: { tipo: en.conn, diametro: rnd(en.diametro, 1), avanco: rnd(en.avanco, 1), sextavado: rnd(en.sextavado, 1) } });
    if (en.conn === "flWN" && en.avanco > 0 && pts.length) {
      ipts[e === 0 ? 0 : ipts.length - 1] = en.face;
      ends[w].conn.p = { A: rnd(en.avanco, 1) }; // face de vedação → solda (o isométrico desconta no corte)
    } else if (en.conn === "bra" && pts.length) {
      const A = BRA_A[Math.round(od)];
      if (A) {
        ipts[e === 0 ? 0 : ipts.length - 1] = addv(en.c, mul(en.d, A));
        ends[w].conn.p = { A }; // face de vedação → fim do tubo
      } else avisos.push(`Ponta ${e === 0 ? "inicial" : "final"}: conector de brasagem OD${fmtMM(od)} sem a distância até a face de vedação na tabela; a ponta ficou no fim do tubo.`);
    }
  });
  const bom = [];
  if (od) {
    const odTxt = fmtMM(od).replace(/\./g, "");
    bom.push({ item: "1", desc: `TUBO OD${odTxt}`, nd: "", ref: "", len: `${rnd(cl.developed / 1000, 3).toFixed(3)} M` });
    const conns = new Map(), keys = {}, item = {};
    cl.ends.forEach((en, e) => { if (en && en.conn) { const k = `${CONN_DESC[en.conn] || en.conn} OD${odTxt}`; conns.set(k, (conns.get(k) || 0) + 1); keys[e] = k; } });
    for (const [k, n] of conns) { item[k] = String(bom.length + 1); bom.push({ item: item[k], desc: `${k} (PELA GEOMETRIA)`, nd: "", ref: "", len: String(n) }); }
    // balões = número do item da lista: o tubo é o 1; cada ponta, o item da sua conexão
    ["ini", "fim"].forEach((w, e) => { if (keys[e]) ends[w].balao = item[keys[e]]; });
  }
  const linha = spool.linha;
  const iso = {
    header: { item: spool.item, issue: "", line: linha, idno: linha.replace(/^LPR-/i, ""), wp: "", tp: "", cat: "", partName: spool.nome,
      partIssue: "", date: "", paint: "", insul: "", program: "", serial: "", serialIssue: "", obs: "", bendAlert: false },
    bom,
    od: rnd(od, 1),
    rD: cl.rD ? rnd(cl.rD, 2) : 2.5,
    lmin: "",
    start: pts.length ? { x: rnd(ipts[0][0] / 1000, 4), y: rnd(ipts[0][1] / 1000, 4), z: rnd(ipts[0][2] / 1000, 4) } : { x: "", y: "", z: "" },
    // segs[k] = ponto final do trecho k; r = raio (mm) da curva no começo do trecho (canto pts[k])
    segs: pts.length > 1 ? ipts.slice(1).map((p, k) => {
      const s = { src: "pt", x: rnd(p[0], 1), y: rnd(p[1], 1), z: rnd(p[2], 1) }, Rb = k > 0 ? cl.corners[k - 1].Rb : 0;
      if (Rb > 0) s.r = rnd(Rb, 1);
      return s;
    }) : [{ src: "lg", len: "", ang: "", to: "" }],
    ends,
    balaoTubo: od ? "1" : "",
    opts: { bendLabels: true, legDims: true, hatch: true, ptNums: false, ptCoords: false, bendZ: true },
    v: 4,
    origem: { spool: spool.id, modelo, gerado, desenvolvido: rnd(cl.developed, 1),
      curvas: cl.bends.map((b) => ({ raio: rnd(b.Rb, 1), angulo: rnd(b.th * DEG, 1) })), pontas },
  };
  return { id: spool.id, nome: spool.nome, linha, bigrama: spool.bigrama, secao: spool.secao, modelo,
    pvs: { assinatura, nos: [spool.node], nomes: [spool.nome] }, props: { ...spool.props }, avisos, iso };
}

export function spoolsPackage(records, { modelo = "", programa = "Visualizador PVS", gerado = new Date().toISOString() } = {}) {
  return { formato: SPOOL_FORMAT, versao: SPOOL_VERSION, origem: { modelo, gerado, programa }, spools: records };
}

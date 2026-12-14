// Spools de tubulação: do modelo (árvore + propriedades + geometria das peças) para o formato de
// isométrico do sistema do Vladimir (viewer/isometrico/, formato "isometrico-spools"). Sem DOM: usado
// pela interface (ui/spools.js) e pelos testes; tools/pvs_spools.py faz o mesmo em Python.
//
// Identificação. Um item de tubulação tem no código, logo depois das duas letras do bigrama, o número 5
// (LPR-EW5…, DV5…). O código vem de part_objectid ("LPR/LPR-EW50012") ou da primeira palavra do nome.
// Spool = montagem com código de tubulação que não tem outra montagem com código de tubulação abaixo
// dela (assim, linha > spool > peças vira um spool por montagem do meio); uma peça solta com código de
// tubulação, fora de qualquer montagem dessas, é um spool de uma peça só.
//
// Geometria (linha de centro). O tubo é uma linha só, com curvas (como no isométrico do Vladimir):
//   1. as arestas circulares das peças (bordas dos tubos e das curvas) dão círculos: centro, raio, eixo;
//   2. os círculos com o raio externo do tubo são "estações" da linha de centro (sem repetir);
//   3. cada lado de uma estação se liga à estação mais próxima naquele lado: na mesma reta (trecho
//      reto) ou cujo eixo cruza o dela a distâncias iguais (curva: o ponto de cruzamento é o vértice,
//      a distância é a tangente T e o raio de curvatura R = T / tan(θ/2));
//   4. as ligações formam caminhos; o mais comprido é a linha do isométrico, os outros (ramais, trechos
//      de outro diâmetro) vão para os avisos;
//   5. nas pontas, a linha vai até a face da peça da ponta (ex.: face do flange), e o tipo de conexão da
//      ponta sai da descrição dessa peça.
// Peças sem arestas: um tubo reto é ajustado pelos vértices (eixo principal).
//
// Unidades: o modelo está em metros; aqui tudo é feito em mm. No isométrico, start em METROS e os
// pontos (segs) em MM, absolutos (coordenadas do modelo).
import { edgeChains, fitCircle } from "./geom.js";

export const SPOOL_FORMAT = "isometrico-spools";
export const SPOOL_VERSION = 1;

// ------------------------------------------------------------------ códigos e propriedades
const PIPE = /^(?:LPR-[^A-Za-z0-9]*)?([A-Za-z]{2})5\d/i;

// O código de um item: part_objectid sem o prefixo "LPR/", senão a primeira palavra do nome.
export function codeOf(objectId, name) {
  let code = String(objectId || "").trim();
  const slash = code.lastIndexOf("/");
  if (slash >= 0) code = code.slice(slash + 1);
  if (!code) code = String(name || "").split(" - ")[0];
  return code.trim().split(/\s+/)[0] || "";
}
export function pipeBigrama(code) {
  const m = PIPE.exec(code || "");
  return m ? m[1].toUpperCase() : "";
}

// Propriedades: busca por vários nomes possíveis (o modelo mistura inglês, francês e português).
const KEYS = {
  desc: /^(description|descri[çc][ãa]o|designation|d[ée]signation|libell?e|denomina[çc][ãa]o)$/i,
  material: /^(material|mat[ée]riau|mat[ée]rial)$/i,
  section: /^(section|se[çc][ãa]o|profil[e]?|size|dimens[ãa]o)$/i,
  thickness: /^(thickness|espessura|[ée]paisseur|wall.?thickness)$/i,
  od: /^(od|outside.?diameter|outer.?diameter|di[âa]metro.?externo|diam[eè]tre.?ext[ée]rieur)$/i,
  length: /^(length|comprimento|longueur)$/i,
  weight: /^(unit.?weight|peso.?unit[áa]rio|poids.?unitaire|weight|peso|poids)$/i,
  line: /^(line|linha|ligne|line.?n(umber|o|º)?|pipe.?line|n[ºo°]?.?(da.?)?linha)$/i,
  ref: /^(reference|refer[êe]ncia|r[ée]f[ée]rence|part.?number|item.?code|c[óo]digo|code.?article)$/i,
  rev: /^(revision|revis[ãa]o|rev|issue|indice|indice.?de.?r[ée]vision)$/i,
  paint: /^(paint|pintura|peinture)$/i,
  insul: /^(insulation|isolamento|isolation|calorifuge)$/i,
  wp: /^(working.?pressure|press[ãa]o.?de.?(trabalho|opera[çc][ãa]o)|pression.?de.?service|design.?pressure)$/i,
  tp: /^(test.?pressure|press[ãa]o.?de.?teste|pression.?d.?[ée]preuve)$/i,
};
export function pick(props, what) {
  const re = KEYS[what];
  for (const k of Object.keys(props || {})) if (re.test(k.trim()) && String(props[k]).trim()) return String(props[k]).trim();
  return "";
}
export function numberOf(v) {
  const m = /[-+]?\d+(?:[.,]\d+)?/.exec(String(v ?? ""));
  return m ? parseFloat(m[0].replace(",", ".")) : NaN;
}
// Ø externo e espessura (mm) a partir de Section ("60.3x3.91", "Ø 60,3 X 3,9", "TUBE 60.3*3.9 mm"),
// OD e Thickness.
export function sizeFromProps(props) {
  let od = numberOf(pick(props, "od")), t = numberOf(pick(props, "thickness"));
  const sec = pick(props, "section") + " " + pick(props, "desc");
  const m = /(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*[x×X*]\s*(\d+(?:[.,]\d+)?)/.exec(sec);
  if (m) {
    const a = parseFloat(m[1].replace(",", ".")), b = parseFloat(m[2].replace(",", "."));
    if (!(od > 0) && a > b) od = a;
    if (!(t > 0) && a > b) t = b;
  }
  if (!(od > 0)) { const d = /[Øø⌀]\s*(\d+(?:[.,]\d+)?)/.exec(sec); if (d) od = parseFloat(d[1].replace(",", ".")); }
  return { od: od >= 3 && od <= 3000 ? od : 0, t: t > 0 && t < 200 ? t : 0 };
}
// comprimento em metros (o valor pode vir com ou sem unidade; sem unidade, mais de 20 é mm)
export function lengthM(v) {
  const s = String(v ?? "").toLowerCase(), n = numberOf(s);
  if (!(n > 0)) return 0;
  if (/mm\b/.test(s)) return n / 1000;
  if (/\bm\b/.test(s)) return n;
  return n > 20 ? n / 1000 : n;
}
export function kindOf(desc) {
  const d = String(desc || "").toLowerCase();
  if (/flange|flang|bride/.test(d)) return "flange";
  if (/\bt[êe]e?\b|\btee\b|\bt[ée] /.test(d)) return "tee";
  if (/redu[çcz]|r[ée]duction|reducer/.test(d)) return "reducer";
  if (/cotovelo|elbow|coude|\bcurva\b|\bbend\b/.test(d)) return "elbow";
  if (/tubo|pipe|tube|\btubing\b/.test(d)) return "pipe";
  return "other";
}
// tipo de conexão do isométrico pela descrição da peça da ponta ("" = ponta lisa / solda de topo)
export function connOf(desc) {
  const d = String(desc || "").toLowerCase();
  if (/flange|flang|bride/.test(d)) {
    if (/blind|cego|pleine/.test(d)) return { tipo: "flBL" };
    if (/slip.?on|\bso\b|sobreposto|plate|[àa] plat/.test(d)) return { tipo: "flSO" };
    if (/socket|\bsw\b|encaixe|emboîter|emboiter/.test(d)) return { tipo: "flSW" };
    if (/weld.?neck|\bwn\b|pesco[çc]o|[àa] collerette|collerette/.test(d)) return { tipo: "flWN" };
    return { tipo: "flWN", aviso: "tipo de flange não identificado na descrição; usado flange de pescoço (WN)" };
  }
  if (/uni[ãa]o|union|raccord union/.test(d)) return { tipo: "thU" };
  if (/ermeto|anel.?cortante|cutting.?ring|din.?2353|iso.?8434|bague coupante/.test(d)) return { tipo: "erm" };
  if (/straub/.test(d)) return { tipo: "stb" };
  if (/victaulic|ranhur|groov|rainur/.test(d)) return { tipo: "grv" };
  if (/brasag|braz|brasure/.test(d)) return { tipo: "bra" };
  if (/cravad|prensad|press.?fit|lokring|pyplok|sertir/.test(d)) return { tipo: "crv" };
  if (/rosc|thread|npt|bsp|filet/.test(d)) return { tipo: "thM" };
  return { tipo: "" };
}

// ------------------------------------------------------------------ spools na árvore
// tree: { names, parent, part, p0, p1, props: { keys, vals, start, kv } } (ordem DFS, como no visualizador).
// nodes: limitar aos spools dentro (ou em volta) destes nós; vazio = o modelo todo.
export function findSpools(tree, { nodes = null } = {}) {
  const N = tree.names.length, P = tree.props;
  const oi = P.keys.indexOf("part_objectid");
  const propsOf = (n) => { const o = {}; for (let i = P.start[n]; i < P.start[n + 1]; i++) o[P.keys[P.kv[2 * i]]] = P.vals[P.kv[2 * i + 1]]; return o; };
  const code = new Array(N), big = new Array(N);
  for (let n = 0; n < N; n++) {
    let id = "";
    if (oi >= 0) for (let i = P.start[n]; i < P.start[n + 1]; i++) if (P.kv[2 * i] === oi) id = P.vals[P.kv[2 * i + 1]];
    code[n] = codeOf(id, tree.names[n]);
    big[n] = pipeBigrama(code[n]);
  }
  const isAsm = (n) => tree.part[n] < 0 && tree.p1[n] > tree.p0[n];
  const pipeAsm = (n) => !!big[n] && isAsm(n);
  // last[n]: último nó da subárvore de n (ordem DFS); below[n]: há montagem de tubulação abaixo de n
  const last = new Int32Array(N), below = new Uint8Array(N);
  for (let n = 0; n < N; n++) last[n] = n;
  for (let n = N - 1; n > 0; n--) {
    const p = tree.parent[n];
    if (p < 0) continue;
    if (last[n] > last[p]) last[p] = last[n];
    if (pipeAsm(n) || below[n]) below[p] = 1;
  }
  const inAsm = new Uint8Array(N);
  for (let n = 0; n < N; n++) { const p = tree.parent[n]; if (p >= 0) inAsm[n] = inAsm[p] || (pipeAsm(p) ? 1 : 0); }
  const sel = nodes && nodes.length ? [...nodes] : null;
  const wanted = (s) => !sel || sel.some((n) => (s >= n && s <= last[n]) || (n >= s && n <= last[s]));
  const out = [];
  for (let n = 0; n < N; n++) {
    const isSpool = (pipeAsm(n) && !below[n]) || (!!big[n] && tree.part[n] >= 0 && !inAsm[n]);
    if (!isSpool || !wanted(n)) continue;
    // peças (folhas) do spool
    const leaves = [];
    for (let m = n; m <= last[n]; m++) if (tree.part[m] >= 0) leaves.push(m);
    // seção: o item logo abaixo de "Tubulações" (ou o pai do spool)
    let secao = "";
    for (let a = n, p = tree.parent[n]; p >= 0; a = p, p = tree.parent[p]) {
      if (/tubula/i.test(tree.names[p])) { secao = a === n ? "" : tree.names[a]; break; }
    }
    if (!secao && tree.parent[n] >= 0 && !big[tree.parent[n]]) secao = tree.names[tree.parent[n]];
    // linha: propriedade, montagem de tubulação acima (a linha), ou o código sem o sufixo do spool
    const props = propsOf(n);
    let linha = pick(props, "line");
    if (!linha) for (let p = tree.parent[n]; p >= 0 && !linha; p = tree.parent[p]) if (big[p] && code[p] !== code[n]) linha = code[p];
    if (!linha) linha = code[n].replace(/[-_.#]\d{1,3}$/, "");
    out.push({ node: n, last: last[n], id: code[n] || tree.names[n], nome: tree.names[n], bigrama: big[n], linha, secao, props,
      leaves: leaves.map((m) => ({ node: m, part: tree.part[m], name: tree.names[m], code: code[m], props: propsOf(m) })) });
  }
  // ids repetidos (o mesmo código em dois lugares): -2, -3…
  const seen = new Map();
  for (const s of out) { const k = seen.get(s.id) || 0; seen.set(s.id, k + 1); if (k) s.id = `${s.id}-${k + 1}`; }
  return out;
}

// ------------------------------------------------------------------ geometria: vetores (mm)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addv = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const PAR = Math.sin(1.5 * Math.PI / 180); // eixos paralelos: até 1,5°

// Círculos das arestas de uma peça: [{ c, r, n }] (mm). geom: { pos (m), edges (índices em pos) }.
export function circlesOf(geom) {
  const out = [];
  if (!geom || !geom.edges || !geom.edges.length) return out;
  const P = geom.pos, V = (i) => [P[3 * i] * 1000, P[3 * i + 1] * 1000, P[3 * i + 2] * 1000];
  for (const ch of edgeChains(geom.edges)) {
    const pts = ch.map(V);
    if (pts.length > 2 && ch[0] === ch[ch.length - 1]) pts.pop();
    if (pts.length < 5) continue;
    const f = fitCircle(pts);
    if (!f || !(f.radius > 0.5) || f.rms > Math.max(0.01 * f.radius, 0.05)) continue;
    let arc = 0;
    for (let k = 1; k < ch.length; k++) arc += len(sub(V(ch[k]), V(ch[k - 1])));
    if (arc < 0.45 * Math.PI * f.radius) continue; // menos de ~80° de arco: pouco para confiar
    out.push({ c: f.center, r: f.radius, n: f.normal });
  }
  return out;
}

// Tubo reto pelos vértices (peça sem arestas): eixo principal, raio mediano. null se não parece tubo.
export function straightFit(geom) {
  const P = geom && geom.pos;
  if (!P || P.length < 18) return null;
  const n = P.length / 3, m = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) m[a] += P[3 * i + a] * 1000 / n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    const d = [P[3 * i] * 1000 - m[0], P[3 * i + 1] * 1000 - m[1], P[3 * i + 2] * 1000 - m[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  let v = [1, 1, 1];
  for (let k = 0; k < 60; k++) v = unit([dot(C[0], v), dot(C[1], v), dot(C[2], v)]);
  let lo = Infinity, hi = -Infinity;
  const rad = [];
  for (let i = 0; i < n; i++) {
    const d = [P[3 * i] * 1000 - m[0], P[3 * i + 1] * 1000 - m[1], P[3 * i + 2] * 1000 - m[2]], a = dot(d, v);
    lo = Math.min(lo, a); hi = Math.max(hi, a);
    rad.push(len(sub(d, mul(v, a))));
  }
  const r = Math.max(...rad);
  if (!(r > 0.5) || hi - lo < 2 * r) return null;
  return { a: addv(m, mul(v, lo)), b: addv(m, mul(v, hi)), d: v, r };
}

// Une círculos iguais (mesmo centro, mesmo eixo, mesmo raio).
function dedupe(list, tol) {
  const out = [];
  for (const c of list) {
    const o = out.find((q) => len(sub(q.c, c.c)) < tol && Math.abs(q.r - c.r) < tol && len(cross(q.n, c.n)) < PAR);
    if (!o) out.push({ ...c, k: 1 });
    else { o.c = mul(addv(mul(o.c, o.k), c.c), 1 / (o.k + 1)); o.k++; }
  }
  return out;
}

// Raio externo do tubo quando as propriedades não dizem: o raio com mais estações (empate: o maior).
function guessRadius(circles) {
  const groups = [];
  for (const c of circles) {
    const g = groups.find((q) => Math.abs(q.r - c.r) < Math.max(0.02 * q.r, 0.3));
    if (g) g.list.push(c); else groups.push({ r: c.r, list: [c] });
  }
  let best = null;
  for (const g of groups) {
    g.score = dedupe(g.list, Math.max(0.02 * g.r, 0.2)).length;
    if (!best || g.score > best.score || (g.score === best.score && g.r > best.r)) best = g;
  }
  return best ? median(best.list.map((c) => c.r)) : 0;
}

// Ligações entre estações: cada lado (0: +d, 1: -d) com a estação mais próxima, se a escolha for mútua.
// Num tê, a borda do ramal e as da linha principal parecem uma curva (eixos que se cruzam a distâncias
// iguais): uma curva cujo vértice é o meio de um trecho reto de uma das duas estações é descartada.
function linkStations(S, R) {
  const tolP = Math.max(0.05 * R, 1), OD = 2 * R;
  const best = S.map(() => [null, null]);
  const offer = (i, s, cand) => { const b = best[i][s]; if (!b || cand.cost < b.cost) best[i][s] = cand; };
  const straight = [], mids = S.map(() => []);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const A = S[i], B = S[j];
    if (len(cross(A.d, B.d)) >= PAR) continue;
    const v = sub(B.c, A.c), along = dot(v, A.d), perp = len(sub(v, mul(A.d, along)));
    if (perp > tolP || Math.abs(along) < tolP) continue;
    straight.push({ i, j, si: along > 0 ? 0 : 1, sj: dot(v, B.d) < 0 ? 0 : 1, cost: Math.abs(along), kind: "reta" });
    const m = mul(addv(A.c, B.c), 0.5);
    mids[i].push(m); mids[j].push(m);
  }
  const isTee = (i, K) => mids[i].some((m) => len(sub(m, K)) < tolP);
  for (const c of straight) { offer(c.i, c.si, c); offer(c.j, c.sj, c); }
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const A = S[i], B = S[j];
    if (len(cross(A.d, B.d)) < PAR) continue;
    // curva: os dois eixos se cruzam (pontos mais próximos) a distâncias iguais das estações
    const b = dot(A.d, B.d), w0 = sub(A.c, B.c), d1 = dot(A.d, w0), e1 = dot(B.d, w0), den = 1 - b * b;
    const t = (b * e1 - d1) / den, u = (e1 - b * d1) / den;
    const Pa = addv(A.c, mul(A.d, t)), Pb = addv(B.c, mul(B.d, u));
    if (len(sub(Pa, Pb)) > tolP) continue;
    const T1 = Math.abs(t), T2 = Math.abs(u);
    if (Math.abs(T1 - T2) > Math.max(0.03 * Math.max(T1, T2), tolP) || T1 < tolP) continue;
    const K = mul(addv(Pa, Pb), 0.5);
    const vin = unit(sub(K, A.c)), vout = unit(sub(B.c, K));
    const th = Math.acos(Math.max(-1, Math.min(1, dot(vin, vout))));
    if (th < 1 * Math.PI / 180 || th > 179 * Math.PI / 180) continue;
    const Rb = ((T1 + T2) / 2) / Math.tan(th / 2);
    if (Rb < 0.4 * OD || Rb > 30 * OD) continue;
    if (isTee(i, K) || isTee(j, K)) continue;
    const cand = { i, j, si: t > 0 ? 0 : 1, sj: u > 0 ? 0 : 1, cost: Rb * th, kind: "curva", K, Rb, th };
    offer(i, cand.si, cand); offer(j, cand.sj, cand);
  }
  const links = [];
  for (let i = 0; i < S.length; i++) for (const s of [0, 1]) {
    const c = best[i][s];
    if (c && c.i === i && best[c.j][c.sj] === c) links.push(c);
  }
  return links;
}

// Caminhos: listas de estações ligadas, com a ligação entre cada par.
function paths(S, links) {
  const adj = S.map(() => [null, null]); // por lado: { to, side, link }
  for (const l of links) { adj[l.i][l.si] = { to: l.j, side: l.sj, link: l }; adj[l.j][l.sj] = { to: l.i, side: l.si, link: l }; }
  const used = new Uint8Array(S.length), out = [];
  const walk = (start, fromSide) => {
    // fromSide: o lado livre da primeira estação (a ponta); anda pelo outro lado
    const st = [start], lk = [], ends = [fromSide];
    used[start] = 1;
    let cur = start, side = 1 - fromSide;
    for (;;) {
      const a = adj[cur][side];
      if (!a || used[a.to]) { ends.push(side); break; }
      lk.push(a.link); st.push(a.to); used[a.to] = 1;
      cur = a.to; side = 1 - a.side;
    }
    return { st, lk, ends };
  };
  for (let i = 0; i < S.length; i++) if (!used[i]) {
    const free = !adj[i][0] ? 0 : !adj[i][1] ? 1 : -1;
    if (free >= 0) out.push(walk(i, free));
  }
  for (let i = 0; i < S.length; i++) if (!used[i]) out.push(walk(i, 0)); // ciclos (raro)
  return out;
}

const r1 = (v) => Math.round(v * 10) / 10;
const fmtMM = (v) => r1(v).toLocaleString("pt-BR");
const fmtPt = (p) => `(${p.map((v) => fmtMM(v)).join("; ")})`;

// Linha de centro de um spool.
//   parts: [{ geom: {pos, edges} | null, desc, kind }]  (pos em metros)
//   od: Ø externo pelas propriedades (mm; 0 = descobrir pela geometria)
// -> { pts: [[x,y,z] mm], od, t, rD, developed, ends: [{part}, {part}], avisos }
export function centerline(parts, { od = 0 } = {}) {
  const avisos = [];
  const circ = [], fits = [];
  parts.forEach((p, k) => {
    const cs = circlesOf(p.geom);
    for (const c of cs) circ.push({ ...c, part: k });
    if (!cs.length && p.geom && p.kind !== "flange") { const f = straightFit(p.geom); if (f) fits.push({ ...f, part: k }); }
  });
  const pipeParts = new Set(parts.map((p, k) => (p.kind === "pipe" ? k : -1)).filter((k) => k >= 0));
  let R = od / 2;
  if (!(R > 0)) {
    const own = circ.filter((c) => pipeParts.has(c.part));
    R = guessRadius(own.length ? own : circ);
    if (!(R > 0) && fits.length) R = median(fits.map((f) => f.r));
  } else {
    const g = guessRadius(circ.filter((c) => pipeParts.has(c.part)));
    if (g > 0 && Math.abs(g - R) > Math.max(0.02 * R, 0.5)) avisos.push(`Ø externo pelas propriedades ${fmtMM(2 * R)} mm, pela geometria ${fmtMM(2 * g)} mm: usado o das propriedades.`);
  }
  if (!(R > 0)) return { pts: [], od: od || 0, t: 0, rD: 0, developed: 0, ends: [null, null], avisos: [...avisos, "Não foi possível achar a linha de centro: as peças não têm arestas circulares nem forma de tubo reto."] };
  const tolR = Math.max(0.03 * R, 0.3), tolC = Math.max(0.02 * R, 0.2);
  const rims = circ.filter((c) => Math.abs(c.r - R) <= tolR);
  // espessura: círculo concêntrico menor (parede interna)
  const ts = [];
  for (const c of rims) {
    let rin = 0;
    for (const q of circ) if (q.r < c.r - 0.2 && q.r > 0.5 * c.r && len(sub(q.c, c.c)) < tolC && len(cross(q.n, c.n)) < PAR) rin = Math.max(rin, q.r);
    if (rin) ts.push(c.r - rin);
  }
  const S = dedupe(rims, tolC).map((c) => ({ c: c.c, d: unit(c.n) }));
  for (const f of fits) if (Math.abs(f.r - R) <= tolR) {
    for (const c of [f.a, f.b]) if (!S.some((s) => len(sub(s.c, c)) < tolC)) S.push({ c, d: f.d });
  }
  if (S.length < 2) return { pts: [], od: 2 * R, t: median(ts) || 0, rD: 0, developed: 0, ends: [null, null], avisos: [...avisos, "Não foi possível achar a linha de centro: menos de duas bordas de tubo com o Ø externo."] };
  const links = linkStations(S, R);
  const P = paths(S, links).map((w) => {
    let dev = 0;
    const pts = [S[w.st[0]].c];
    w.lk.forEach((l) => { dev += l.cost; if (l.kind === "curva") pts.push(l.K); });
    pts.push(S[w.st[w.st.length - 1]].c);
    return { ...w, dev, pts };
  }).filter((w) => w.st.length > 1).sort((a, b) => b.dev - a.dev);
  if (!P.length) return { pts: [], od: 2 * R, t: median(ts) || 0, rD: 0, developed: 0, ends: [null, null], avisos: [...avisos, "As bordas de tubo encontradas não se ligam numa linha (verifique a geometria das peças)."] };
  const main = P[0];
  for (const o of P.slice(1)) {
    const a = S[o.st[0]].c;
    avisos.push(`Ramal ou trecho à parte de ${fmtMM(o.dev)} mm a partir de ${fmtPt(a)} não entra no isométrico (o isométrico é uma linha só).`);
  }
  // pontas: até a face da peça da ponta (flange etc.), na direção de saída
  const pts = main.pts.map((p) => [...p]);
  const endInfo = [0, 1].map((e) => {
    const si = e === 0 ? main.st[0] : main.st[main.st.length - 1], side = main.ends[e];
    const c = S[si].c, o = side === 0 ? S[si].d : mul(S[si].d, -1);
    let ext = 0, who = -1;
    const lim = Math.max(4 * 2 * R, 100), rlim = 1.5 * R; // a face (ex.: do flange) tem vértices perto do furo
    parts.forEach((p, k) => {
      const Q = p.geom && p.geom.pos;
      if (!Q) return;
      for (let i = 0; i < Q.length; i += 3) {
        const v = [Q[i] * 1000 - c[0], Q[i + 1] * 1000 - c[1], Q[i + 2] * 1000 - c[2]], a = dot(v, o);
        if (a <= ext || a > lim) continue;
        if (len(sub(v, mul(o, a))) > rlim) continue;
        ext = a; who = k;
      }
    });
    if (ext > 0.5) { const q = addv(c, mul(o, ext)); if (e === 0) pts[0] = q; else pts[pts.length - 1] = q; }
    // peça da ponta: a que levou a ponta mais longe, ou a mais próxima da ponta
    if (who < 0) {
      let bestD = Infinity;
      parts.forEach((p, k) => {
        const Q = p.geom && p.geom.pos;
        if (!Q) return;
        for (let i = 0; i < Q.length; i += 3) {
          const d = len([Q[i] * 1000 - c[0], Q[i + 1] * 1000 - c[1], Q[i + 2] * 1000 - c[2]]);
          if (d < bestD && (p.kind !== "pipe" || d < bestD - 1)) { bestD = d; who = k; }
        }
      });
      if (bestD > Math.max(2 * R, 5)) who = -1;
    }
    return { part: who, ext };
  });
  const bends = main.lk.filter((l) => l.kind === "curva");
  const rs = bends.map((l) => l.Rb / (2 * R));
  let rD = rs.length ? median(rs) : 0;
  if (rs.length > 1 && Math.max(...rs) - Math.min(...rs) > 0.05 * rD) avisos.push(`Curvas com raios diferentes (${[...new Set(rs.map((x) => fmtMM(x * 2 * R)))].join(", ")} mm): usado o raio mediano ${fmtMM(rD * 2 * R)} mm.`);
  const developed = main.dev + endInfo[0].ext + endInfo[1].ext;
  return { pts, od: 2 * R, t: median(ts) || 0, rD, developed, ends: endInfo, avisos };
}

// ------------------------------------------------------------------ isométrico (formato do Vladimir, v4)
const rnd = (v, d) => { const k = 10 ** d, r = Math.round(v * k) / k; return Object.is(r, -0) ? 0 : r; };
const blankEnd = (balao) => ({ balao, tag: "", bra: false, coords: true, conn: { tipo: "", lib: "", p: {} } });

// Lista de materiais: peças agrupadas por descrição, referência, seção e material.
export function bomOf(leaves) {
  const rows = new Map();
  for (const l of leaves) {
    const desc0 = pick(l.props, "desc") || l.name.split(" - ").slice(1).join(" - ") || l.name;
    const mat = pick(l.props, "material"), sec = pick(l.props, "section");
    const desc = [desc0, sec && !desc0.includes(sec) ? sec : "", mat && !desc0.includes(mat) ? mat : ""].filter(Boolean).join(" ");
    const ref = pick(l.props, "ref") || "";
    const key = [desc, ref].join("\u0001");
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { desc, ref, nd: "", n: 0, m: 0, pipe: kindOf(desc0) === "pipe" }));
    r.n++;
    r.m += lengthM(pick(l.props, "length"));
    if (!r.nd) {
      const dn = /\bDN\s*(\d+)/i.exec(desc + " " + sec);
      const { od } = sizeFromProps(l.props);
      r.nd = dn ? dn[1] : od ? String(rnd(od, 1)) : "";
    }
  }
  return [...rows.values()].map((r, i) => ({ item: String(i + 1), desc: r.desc.toUpperCase(), nd: r.nd, ref: r.ref,
    len: r.pipe && r.m > 0 ? `${r.m.toFixed(3)} M` : String(r.n) }));
}

// Um spool (de findSpools) + as geometrias das peças (na ordem de spool.leaves; null = sem geometria).
export function spoolRecord(spool, geoms, { modelo = "", assinatura = "", gerado = new Date().toISOString() } = {}) {
  const avisos = [];
  const parts = spool.leaves.map((l, k) => {
    const desc = pick(l.props, "desc") || l.name;
    return { geom: geoms[k] || null, desc, kind: kindOf(desc), leaf: l };
  });
  const missing = parts.filter((p) => !p.geom).length;
  if (missing) avisos.push(`${missing} de ${parts.length} peça(s) sem geometria legível.`);
  // Ø e espessura: propriedades do spool, senão das peças de tubo, senão de qualquer peça
  let size = sizeFromProps(spool.props);
  if (!size.od) for (const p of [...parts.filter((q) => q.kind === "pipe"), ...parts]) { const s = sizeFromProps(p.leaf.props); if (s.od) { size = s; break; } }
  const cl = centerline(parts, { od: size.od });
  avisos.push(...cl.avisos);
  const od = size.od || cl.od;
  const t = size.t || cl.t;
  if (size.t && cl.t && Math.abs(size.t - cl.t) > 0.3) avisos.push(`Espessura pelas propriedades ${fmtMM(size.t)} mm, pela geometria ${fmtMM(cl.t)} mm.`);
  const kinds = new Set(parts.map((p) => p.kind));
  if (kinds.has("reducer")) avisos.push("O spool tem redução: o isométrico usa um diâmetro só.");
  if (kinds.has("tee") && !cl.avisos.some((a) => a.startsWith("Ramal"))) avisos.push("O spool tem tê: confira se o ramal precisa de um isométrico próprio.");
  // material: do spool ou da peça de tubo mais comum
  const matOf = (pr) => pick(pr, "material");
  const material = matOf(spool.props) || parts.map((p) => (p.kind === "pipe" ? matOf(p.leaf.props) : "")).find(Boolean) || "";
  const pts = cl.pts;
  const ends = { ini: blankEnd("1"), fim: blankEnd("2") };
  ["ini", "fim"].forEach((w, e) => {
    const k = cl.ends[e]?.part;
    if (k == null || k < 0) return;
    const c = connOf(parts[k].desc);
    ends[w].conn.tipo = c.tipo;
    ends[w].tag = parts[k].leaf.code !== spool.id ? parts[k].leaf.code : "";
    if (c.tipo === "bra") ends[w].bra = true;
    if (c.aviso) avisos.push(`Ponta ${e === 0 ? "inicial" : "final"}: ${c.aviso}.`);
  });
  const props = { ...spool.props };
  if (material && !pick(props, "material")) props.Material = material;
  const iso = {
    header: { item: spool.id, issue: pick(spool.props, "rev"), line: spool.linha, idno: "", wp: pick(spool.props, "wp"), tp: pick(spool.props, "tp"), cat: "",
      partName: spool.nome, partIssue: "", date: "", paint: pick(spool.props, "paint"), insul: pick(spool.props, "insul"),
      program: "", serial: "", serialIssue: "", obs: "", bendAlert: false },
    bom: bomOf(spool.leaves),
    od: rnd(od || 0, 2), rD: cl.rD ? rnd(cl.rD, 3) : 2.5, lmin: "",
    start: pts.length ? { x: rnd(pts[0][0] / 1000, 4), y: rnd(pts[0][1] / 1000, 4), z: rnd(pts[0][2] / 1000, 4) } : { x: "", y: "", z: "" },
    segs: pts.length > 1 ? pts.slice(1).map((p) => ({ src: "pt", x: rnd(p[0], 1), y: rnd(p[1], 1), z: rnd(p[2], 1) })) : [{ src: "lg", len: "", ang: "", to: "" }],
    ends,
    opts: { bendLabels: true, legDims: true, hatch: true, ptNums: false, ptCoords: false, bendZ: true },
    v: 4,
    origem: { spool: spool.id, modelo, gerado, espessura: t ? rnd(t, 2) : "", material, desenvolvido: rnd(cl.developed || 0, 1) },
  };
  return {
    id: spool.id, nome: spool.nome, linha: spool.linha, bigrama: spool.bigrama, secao: spool.secao, modelo,
    pvs: { assinatura, nos: [spool.node, ...spool.leaves.map((l) => l.node)], nomes: [spool.nome] },
    props, avisos, iso,
  };
}

export function spoolsPackage(records, { modelo = "", programa = "Visualizador PVS", gerado = new Date().toISOString() } = {}) {
  return { formato: SPOOL_FORMAT, versao: SPOOL_VERSION, origem: { modelo, gerado, programa }, spools: records };
}

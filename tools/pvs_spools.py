"""Spools de tubulação de um modelo Creo View (.pvs + .ol) no formato de isométrico do sistema do
Vladimir ("isometrico-spools"), o mesmo que "Exportar spools" do visualizador gera.
Espelho de viewer/lib/spools.js (mesma lógica, mesmos nomes; ver os comentários de lá).

    python tools/pvs_spools.py "X:\\...\\Maquete SBR\\SBR.pvs"                 -> spools-SBR.json ao lado do .pvs
    python tools/pvs_spools.py SBR.pvs -o saida.json --filtro LPR-KT5         só os spools cujo código ou linha contém o texto
    python tools/pvs_spools.py SBR.pvs --inspecionar [--filtro DV5] [-n 40]   mostra a árvore dos spools (para conferir)
    python tools/pvs_spools.py SBR.pvs --processos 8                          usa 8 processos (padrão: núcleos - 1)
Os .ol são procurados na pasta do .pvs (e subpastas).
"""
import argparse
import datetime
import json
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from pvs import PVS  # noqa: E402

SPOOL_FORMAT = "isometrico-spools"
SPOOL_VERSION = 1
VERSION = "1.8.0"  # a mesma de viewer/ui/util.js (conferido em desktop/test/version.test.js)

# ------------------------------------------------------------------ spools na árvore
SPOOL_NAME = re.compile(r"\bSPOOL\b", re.I)
LINE = re.compile(r"^LPR-([A-Za-z]{2})5\d{3,}", re.I)


def code_of(object_id, name):
    """O código de um item: part_objectid sem o prefixo ("PRODUIT/", "LPR/"), senão a primeira palavra do nome."""
    code = str(object_id or "").strip()
    slash = code.rfind("/")
    if slash >= 0:
        code = code[slash + 1:]
    if not code:
        code = str(name or "").split(" - ")[0]
    parts = code.strip().split()
    return parts[0] if parts else ""


def item_of(code):
    """Número do item no isométrico: o código sem o prefixo da empresa (SMB-P4161453 -> P4161453)."""
    return re.sub(r"^[A-Za-z]{2,4}-(?=[A-Za-z]?\d)", "", code or "")


def line_bigrama(code):
    m = LINE.match(code or "")
    return m.group(1).upper() if m else ""


def find_spools(tree, nodes=None):
    """Spools = peças com "SPOOL" no nome (no SBR: "SMB-P… - PIPING SPOOL DEFINED BY INTEGRATION").
    A linha é o item acima com código de tubulação (LPR-XX5…), o pacote é o item acima da linha, a seção é
    o item logo abaixo da raiz. nodes: só os spools dentro destes nós (ou que sejam eles); vazio = todos."""
    names, parent, part = tree["names"], tree["parent"], tree["part"]
    P = tree["props"]
    N = len(names)
    oi = P["keys"].index("part_objectid") if "part_objectid" in P["keys"] else -1

    def props_of(n):
        o = {}
        for i in range(P["start"][n], P["start"][n + 1]):
            o[P["keys"][P["kv"][2 * i]]] = P["vals"][P["kv"][2 * i + 1]]
        return o

    def objid(n):
        if oi >= 0:
            for i in range(P["start"][n], P["start"][n + 1]):
                if P["kv"][2 * i] == oi:
                    return P["vals"][P["kv"][2 * i + 1]]
        return ""

    sel = set(nodes) if nodes else None
    kids = None
    out = []
    for n in range(N):
        if part[n] < 0 or not SPOOL_NAME.search(names[n]):
            continue
        anc = []
        p = parent[n]
        while p >= 0:
            anc.append(p)
            p = parent[p]
        if sel is not None and n not in sel and not any(a in sel for a in anc):
            continue
        line_node, linha, big = -1, "", ""
        for a in anc:
            c = code_of(objid(a), names[a])
            if LINE.match(c):
                line_node, linha, big = a, c, line_bigrama(c)
                break
        secao = names[anc[-2]] if len(anc) >= 2 else ""
        grupo = names[anc[-3]] if len(anc) >= 3 else ""
        pacote = ""
        if line_node >= 0 and parent[line_node] >= 0 and parent[line_node] != anc[-1]:
            pacote = names[parent[line_node]]
        code = code_of(objid(n), names[n])
        props = {"pacote": pacote, "grupo": grupo}
        props.update(props_of(n))
        # outras peças da linha (reduções, braçadeiras…): só os nomes, para os avisos
        outras = []
        if line_node >= 0:
            if kids is None:
                kids = {}
                for k in range(N):
                    if parent[k] >= 0:
                        kids.setdefault(parent[k], []).append(k)
            outras = [names[k] for k in kids.get(line_node, []) if k != n and part[k] >= 0]
        out.append({"node": n, "part": part[n], "id": code or names[n], "item": item_of(code) or names[n],
                    "nome": names[n], "linha": linha, "linhaNode": line_node, "bigrama": big, "secao": secao,
                    "props": props, "outras": outras})
    seen = {}
    for s in out:
        k = seen.get(s["id"], 0)
        seen[s["id"]] = k + 1
        if k:
            s["id"] = "%s-%d" % (s["id"], k + 1)
    return out


# ------------------------------------------------------------------ vetores (mm)
def sub(a, b): return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
def addv(a, b): return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
def mul(a, k): return [a[0] * k, a[1] * k, a[2] * k]
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def vlen(a): return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def unit(a):
    ln = vlen(a) or 1.0
    return [a[0] / ln, a[1] / ln, a[2] / ln]


def median(a):
    if not a:
        return float("nan")
    s = sorted(a)
    h = len(s) // 2
    return s[h] if len(s) % 2 else (s[h - 1] + s[h]) / 2


def _solve3(M, r):
    A = [list(M[i]) + [r[i]] for i in range(3)]
    for i in range(3):
        p = max(range(i, 3), key=lambda k: abs(A[k][i]))
        if abs(A[p][i]) < 1e-18:
            return None
        A[i], A[p] = A[p], A[i]
        for k in range(3):
            if k == i:
                continue
            f = A[k][i] / A[i][i]
            for j in range(i, 4):
                A[k][j] -= f * A[i][j]
    return [A[0][3] / A[0][0], A[1][3] / A[1][1], A[2][3] / A[2][2]]


def fit_circle(pts):
    """Como fitCircle de viewer/lib/geom.js: plano pela normal do polígono, ajuste de Kåsa no plano."""
    n = len(pts)
    if n < 3:
        return None
    c = [sum(p[k] for p in pts) / n for k in range(3)]
    N = [0.0, 0.0, 0.0]
    for i in range(n):
        u, v = sub(pts[i], c), sub(pts[(i + 1) % n], c)
        N = addv(N, cross(u, v))
    ln = vlen(N)
    if ln < 1e-12:
        return None
    N = mul(N, 1 / ln)
    t = [1, 0, 0] if abs(N[0]) < 0.9 else [0, 1, 0]
    U = unit(cross(N, t))
    W = cross(N, U)
    xy = []
    for p in pts:
        d = sub(p, c)
        xy.append((dot(d, U), dot(d, W)))
    M = [[0.0] * 3 for _ in range(3)]
    r = [0.0] * 3
    for x, y in xy:
        row, z = (x, y, 1.0), -(x * x + y * y)
        for i in range(3):
            r[i] += row[i] * z
            for j in range(3):
                M[i][j] += row[i] * row[j]
    sol = _solve3(M, r)
    if not sol:
        return None
    D, E, F = sol
    cx, cy = -D / 2, -E / 2
    rad2 = cx * cx + cy * cy - F
    if not rad2 > 0:
        return None
    radius = math.sqrt(rad2)
    err = sum((math.hypot(x - cx, y - cy) - radius) ** 2 for x, y in xy)
    center = addv(c, addv(mul(U, cx), mul(W, cy)))
    return {"center": center, "radius": radius, "normal": N, "rms": math.sqrt(err / n)}


# ------------------------------------------------------------------ arestas da malha
WELD_MM = 0.02  # vértices de aresta a menos disto são o mesmo


def edge_graph(geom):
    """Vértices das arestas (mm, unidos) e segmentos sem repetição (cada aresta do CAD vem uma vez por face)."""
    P, E = geom.get("pos"), geom.get("edges")
    V, S = [], []
    if P is None or E is None or not len(E):
        return V, S
    grid, remap = {}, {}
    cell = 2 * WELD_MM

    def vid(i):
        j = remap.get(i)
        if j is not None:
            return j
        p = [P[3 * i] * 1000, P[3 * i + 1] * 1000, P[3 * i + 2] * 1000]
        k = (math.floor(p[0] / cell), math.floor(p[1] / cell), math.floor(p[2] / cell))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for q in grid.get((k[0] + dx, k[1] + dy, k[2] + dz), ()):
                        w = V[q]
                        if abs(w[0] - p[0]) <= WELD_MM and abs(w[1] - p[1]) <= WELD_MM and abs(w[2] - p[2]) <= WELD_MM:
                            remap[i] = q
                            return q
        q = len(V)
        V.append(p)
        grid.setdefault(k, []).append(q)
        remap[i] = q
        return q

    seen = set()
    for s in range(len(E) // 2):
        a, b = vid(int(E[2 * s])), vid(int(E[2 * s + 1]))
        if a == b:
            continue
        key = (a, b) if a < b else (b, a)
        if key in seen:
            continue
        seen.add(key)
        S.append(key)
    return V, S


CORNER = math.cos(math.radians(55))  # uma cadeia quebra onde vira mais que isto (octógono: 45°; sextavado: 60°)


def chains(V, S):
    """Cadeias de segmentos: quebram onde o vértice não tem exatamente dois segmentos ou faz canto."""
    adj = {}
    for k, (a, b) in enumerate(S):
        adj.setdefault(a, []).append((b, k))
        adj.setdefault(b, []).append((a, k))

    def is_break(v):
        lst = adj[v]
        if len(lst) != 2:
            return True
        d1, d2 = sub(V[v], V[lst[0][0]]), sub(V[lst[1][0]], V[v])
        l1, l2 = vlen(d1), vlen(d2)
        return not (l1 > 0 and l2 > 0) or dot(d1, d2) / (l1 * l2) < CORNER

    used = [False] * len(S)
    out = []

    def walk(v, k):
        ch, cur = [v], v
        while True:
            used[k] = True
            a, b = S[k]
            nxt = b if a == cur else a
            ch.append(nxt)
            if nxt == v or is_break(nxt):
                return ch
            k2 = adj[nxt][0][1] if adj[nxt][0][1] != k else adj[nxt][1][1]
            if used[k2]:
                return ch
            cur, k = nxt, k2

    for v in adj:
        if is_break(v):
            for _, k in adj[v]:
                if not used[k]:
                    out.append(walk(v, k))
    for k in range(len(S)):
        if not used[k]:
            out.append(walk(S[k][0], k))
    return out


def arcs_and_lines(V, chs):
    """Arcos de círculo (centro, eixo, raio, ângulo em graus) e trechos retos das cadeias."""
    arcs, lines = [], []
    for ch in chs:
        pts = [V[i] for i in ch]
        closed = ch[0] == ch[-1]
        if closed:
            pts = pts[:-1]
        if len(pts) >= 2 and not closed:
            a, b = pts[0], pts[-1]
            d = sub(b, a)
            L = vlen(d)
            if L > 0:
                u = mul(d, 1 / L)
                dev = max(vlen(sub(sub(p, a), mul(u, dot(sub(p, a), u)))) for p in pts)
                if dev <= max(0.002 * L, 0.01):
                    lines.append({"a": a, "b": b, "d": u, "len": L})
                    continue
        if len(pts) < 3:
            continue
        f = fit_circle(pts)
        if not f or not 0.5 <= f["radius"] <= 5000:
            continue
        r, c, n = f["radius"], f["center"], f["normal"]
        tol = max(0.05 * r, 0.02)
        if f["rms"] > tol or max(abs(dot(sub(p, c), n)) for p in pts) > tol:
            continue
        ring = pts + [pts[0]] if closed else pts
        ang = 0.0
        for p, q in zip(ring[:-1], ring[1:]):
            u, w = sub(p, c), sub(q, c)
            ang += math.atan2(vlen(cross(u, w)), dot(u, w))
        arcs.append({"c": c, "n": n, "r": r, "ang": math.degrees(ang)})
    return arcs, lines


PAR = math.sin(math.radians(2))  # eixos paralelos: até 2°


def rings_of(arcs):
    """Círculos completos (bordas): arcos de mesmo centro, eixo e raio somando 300° ou mais.
    O raio é o maior dos arcos: os vértices de borda que não caem no círculo ficam dentro dele."""
    groups = []
    for a in sorted(arcs, key=lambda a: -a["r"]):
        tol = max(0.02 * a["r"], 0.1)
        for g in groups:
            if vlen(sub(g["c"], a["c"])) < tol and abs(g["r"] - a["r"]) < 0.05 * g["r"] and vlen(cross(g["n"], a["n"])) < PAR:
                w = g["ang"] + a["ang"]
                g["c"] = mul(addv(mul(g["c"], g["ang"]), mul(a["c"], a["ang"])), 1 / w)
                g["ang"] = w
                break
        else:
            groups.append({"c": list(a["c"]), "n": unit(a["n"]), "r": a["r"], "ang": a["ang"]})
    return [g for g in groups if g["ang"] >= 300]


# ------------------------------------------------------------------ linha de centro
def wire_pairs(V, S_edges, St, R):
    """A linha de centro do CAD, quando vem nas arestas: um fio que passa pelos centros das bordas do tubo.
    -> {(i, j): vértices do fio de i até j} para as estações ligadas pelo fio sem passar por outra estação
    (o fio diz quem é vizinho de quem)."""
    tol = max(0.05 * R, 0.3)
    sv = []
    for s in St:
        best, bd = -1, tol
        for k, v in enumerate(V):
            d = abs(v[0] - s["c"][0]) + abs(v[1] - s["c"][1]) + abs(v[2] - s["c"][2])
            if d < bd:
                best, bd = k, d
        sv.append(best)
    owner = {v: k for k, v in enumerate(sv) if v >= 0}
    out = {}
    if len(owner) < 2:
        return out
    adj = {}
    for a, b in S_edges:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    for k, v0 in enumerate(sv):
        if v0 < 0:
            continue
        prev, queue = {v0: -1}, [v0]
        qi = 0
        while qi < len(queue) and len(prev) < 20000:
            v = queue[qi]
            qi += 1
            for w in adj.get(v, ()):
                if w in prev:
                    continue
                prev[w] = v
                o = owner.get(w)
                if o is not None and o != k:
                    if k < o and (k, o) not in out:
                        path, x = [], w
                        while x != -1:
                            path.append(x)
                            x = prev[x]
                        out[(k, o)] = path[::-1]
                    continue
                queue.append(w)
    return out


U_TURN = math.cos(math.radians(150))  # curva de mais de 150° (retorno em U): dois cantos, não um


def wire_runs(V, path, R):
    """Trechos retos de um caminho do fio: [(ponto, direção, índice no caminho)] com pelo menos max(R, 2) mm."""
    runs, k = [], 0
    while k + 1 < len(path):
        a = V[path[k]]
        d = unit(sub(V[path[k + 1]], a))
        m = k + 1
        while m + 1 < len(path) and dot(unit(sub(V[path[m + 1]], V[path[m]])), d) > math.cos(math.radians(1)):
            m += 1
        if vlen(sub(V[path[m]], a)) >= max(R, 2.0):
            runs.append((a, d, k))
        k = m
    return runs


def _turn_corners(V, path, r1, r2):
    """Cantos entre dois trechos retos do fio. Até 150°: o cruzamento dos eixos. Retorno em U (mais de 150°):
    os eixos quase não se cruzam, então são dois cantos, nos pontos dos eixos à altura do ponto mais avançado
    da curva (como duas curvas de 90° num isométrico)."""
    (c1, d1, k1), (c2, d2, k2) = r1, r2
    if dot(d1, d2) > U_TURN:
        K = _intersect(c1, d1, c2, d2)
        return [K] if K is not None else []
    arc = [V[v] for v in path[min(k1, k2):max(k1, k2) + 1]] or [c1, c2]
    a1 = max(dot(sub(p, c1), d1) for p in arc)
    a2 = min(dot(sub(p, c2), d2) for p in arc)
    return [addv(c1, mul(d1, a1)), addv(c2, mul(d2, a2))]


def link_stations(S, R, wire=None, V=None):
    """Ligações entre estações (bordas do tubo): cada lado (0: +d, 1: -d) com a estação mais próxima, se a
    escolha for mútua. Reta: eixos paralelos e alinhados. Curva: eixos que se cruzam (vértice K, ângulo θ,
    tangentes T1 e T2; raio de curvatura Rb = T / tan(θ/2)).
    Sem o fio: a curva precisa de tangentes iguais (borda nas duas pontas da curva), e uma curva cujo vértice
    é o meio de um trecho reto é descartada (num tê, a borda do ramal e as da linha parecem uma curva).
    Pares ligados pelo fio (wire): basta os eixos se cruzarem; com tangentes diferentes (faltou a borda do
    começo da curva) a curva usa a menor e o resto é reta. Se nem isso (faltam bordas no meio), os cantos
    saem dos trechos retos do próprio fio ("fio")."""
    wire = wire or {}
    tolP, OD = max(0.06 * R, 0.5), 2 * R
    best = [[None, None] for _ in S]

    def offer(i, s, cand):
        b = best[i][s]
        if b is None or cand["cost"] < b["cost"]:
            best[i][s] = cand

    straight, mids = [], [[] for _ in S]
    for i in range(len(S)):
        for j in range(i + 1, len(S)):
            A, B = S[i], S[j]
            if vlen(cross(A["d"], B["d"])) >= PAR:
                continue
            v = sub(B["c"], A["c"])
            along = dot(v, A["d"])
            perp = vlen(sub(v, mul(A["d"], along)))
            if perp > tolP or abs(along) < tolP:
                continue
            straight.append({"i": i, "j": j, "si": 0 if along > 0 else 1, "sj": 0 if dot(v, B["d"]) < 0 else 1,
                             "cost": abs(along), "kind": "reta"})
            m = mul(addv(A["c"], B["c"]), 0.5)
            mids[i].append(m)
            mids[j].append(m)

    def is_tee(i, K):
        return any(vlen(sub(m, K)) < tolP for m in mids[i])

    for c in straight:
        offer(c["i"], c["si"], c)
        offer(c["j"], c["sj"], c)
    for i in range(len(S)):
        for j in range(i + 1, len(S)):
            A, B = S[i], S[j]
            if vlen(cross(A["d"], B["d"])) < PAR:
                continue
            wired = (i, j) in wire
            b = dot(A["d"], B["d"])
            w0 = sub(A["c"], B["c"])
            d1, e1, den = dot(A["d"], w0), dot(B["d"], w0), 1 - b * b
            t, u = (b * e1 - d1) / den, (e1 - b * d1) / den
            Pa, Pb = addv(A["c"], mul(A["d"], t)), addv(B["c"], mul(B["d"], u))
            if vlen(sub(Pa, Pb)) > tolP:
                continue
            T1, T2 = abs(t), abs(u)
            if not wired and (min(T1, T2) < tolP or abs(T1 - T2) > max(0.04 * max(T1, T2), tolP)):
                continue
            K = mul(addv(Pa, Pb), 0.5)
            vin, vout = unit(sub(K, A["c"])), unit(sub(B["c"], K))
            th = math.acos(max(-1.0, min(1.0, dot(vin, vout))))
            if th < math.radians(1) or th > math.radians(150 if wired else 179):
                continue
            T = min(T1, T2) if wired else (T1 + T2) / 2
            Rb = T / math.tan(th / 2)
            if Rb > (300 if wired else 30) * OD or (not wired and Rb < 0.4 * OD):
                continue
            if not wired and (is_tee(i, K) or is_tee(j, K)):
                continue
            O = addv(K, mul(unit(sub(vout, vin)), Rb / math.cos(th / 2)))  # centro da curva
            cand = {"i": i, "j": j, "si": 0 if t > 0 else 1, "sj": 0 if u > 0 else 1,
                    "cost": Rb * th + abs(T1 - T2), "reta": abs(T1 - T2),
                    "firme": abs(T1 - T2) <= max(0.04 * max(T1, T2), tolP) and th >= math.radians(10),
                    "kind": "curva", "K": K, "Rb": Rb, "th": th, "O": O, "pn": unit(cross(vin, vout))}
            offer(i, cand["si"], cand)
            offer(j, cand["sj"], cand)
    # pares do fio que não viraram reta nem curva: cantos pelo fio
    for (i, j), path in wire.items():
        if any(best[i][s] is not None and best[i][s]["j" if best[i][s]["i"] == i else "i"] == j for s in (0, 1)):
            continue
        A, B = S[i], S[j]
        if len(path) < 2:
            continue
        dA = A["d"] if dot(sub(V[path[1]], A["c"]), A["d"]) >= 0 else mul(A["d"], -1)
        dB = B["d"] if dot(sub(B["c"], V[path[-2]]), B["d"]) >= 0 else mul(B["d"], -1)
        runs = [(A["c"], dA, 0)] + wire_runs(V, path, R) + [(B["c"], dB, len(path) - 1)]
        merged = [runs[0]]
        for r in runs[1:]:
            if vlen(cross(merged[-1][1], r[1])) >= PAR or dot(merged[-1][1], r[1]) < 0:
                merged.append(r)
        corners = []
        for r1, r2 in zip(merged[:-1], merged[1:]):
            corners += _turn_corners(V, path, r1, r2)
        length = sum(vlen(sub(V[q], V[p])) for p, q in zip(path[:-1], path[1:]))
        cand = {"i": i, "j": j, "si": 0 if dot(dA, A["d"]) > 0 else 1, "sj": 0 if dot(mul(dB, -1), B["d"]) > 0 else 1,
                "cost": length, "kind": "fio", "corners": corners}
        offer(i, cand["si"], cand)
        offer(j, cand["sj"], cand)
    links = []
    for i in range(len(S)):
        for s in (0, 1):
            c = best[i][s]
            if c is not None and c["i"] == i and best[c["j"]][c["sj"]] is c:
                links.append(c)
    return links


def paths(S, links):
    """Caminhos: listas de estações ligadas, com a ligação entre cada par e o lado livre de cada ponta."""
    adj = [[None, None] for _ in S]
    for l in links:
        adj[l["i"]][l["si"]] = (l["j"], l["sj"], l)
        adj[l["j"]][l["sj"]] = (l["i"], l["si"], l)
    used = [False] * len(S)
    out = []

    def walk(start, free):
        st, lk, ends = [start], [], [free]
        used[start] = True
        cur, side = start, 1 - free
        while True:
            a = adj[cur][side]
            if a is None or used[a[0]]:
                ends.append(side)
                break
            lk.append(a[2])
            st.append(a[0])
            used[a[0]] = True
            cur, side = a[0], 1 - a[1]
        return {"st": st, "lk": lk, "ends": ends, "dev": sum(l["cost"] for l in lk)}

    for i in range(len(S)):
        if not used[i]:
            free = 0 if adj[i][0] is None else 1 if adj[i][1] is None else -1
            if free >= 0:
                out.append(walk(i, free))
    for i in range(len(S)):
        if not used[i]:
            out.append(walk(i, 0))
    return out


def tube_radius(grp):
    """Raio do tubo num grupo de anéis: o que mais se repete (mediana dos que ficam a até 0,5%); no empate,
    o maior. Anéis
    deformados pela triangulação (vértices fora do círculo) não puxam o valor."""
    best, bc = 0.0, -1
    for g in grp:
        band = [q["r"] for q in grp if abs(q["r"] - g["r"]) <= max(0.005 * g["r"], 0.03)]
        m = median(band)
        if len(band) > bc or (len(band) == bc and m > best):
            best, bc = m, len(band)
    return best


def tube_of(rings, V=None, S_edges=None):
    """O tubo: entre os grupos de bordas de raio parecido (até 6%), o que forma o caminho mais comprido."""
    best = None
    rs = sorted(rings, key=lambda g: g["r"])
    groups, cur = [], []
    for g in rs:
        if cur and g["r"] > cur[0]["r"] * 1.06:
            groups.append(cur)
            cur = []
        cur.append(g)
    if cur:
        groups.append(cur)
    for grp in groups:
        R = tube_radius(grp)
        tol = max(0.05 * R, 0.3)
        S = []
        for g in grp:
            if not any(vlen(sub(s["c"], g["c"])) < tol and vlen(cross(s["d"], g["n"])) < PAR for s in S):
                S.append({"c": g["c"], "d": g["n"], "r": g["r"]})
        if len(S) < 2:
            continue
        wire = wire_pairs(V, S_edges, S, R) if V is not None else {}
        links = link_stations(S, R, wire, V)
        P = sorted((p for p in paths(S, links) if len(p["st"]) > 1), key=lambda p: -p["dev"])
        if not P:
            continue
        if best is None or P[0]["dev"] > best["paths"][0]["dev"]:
            best = {"R": R, "S": S, "paths": P}
    return best


def r1(v):
    return math.floor(v * 10 + 0.5) / 10


def fmt_mm(v):
    s = "%.1f" % r1(v)
    s = s[:-2] if s.endswith(".0") else s
    ip, _, dp = s.partition(".")
    neg = ip.startswith("-")
    ip = ip.lstrip("-")
    groups = []
    while len(ip) > 3:
        groups.insert(0, ip[-3:])
        ip = ip[:-3]
    groups.insert(0, ip)
    return ("-" if neg else "") + ".".join(groups) + ("," + dp if dp else "")


def fmt_pt(p):
    return "(%s)" % "; ".join(fmt_mm(v) for v in p)


def _intersect(c1, d1, c2, d2):
    """Ponto médio entre os pontos mais próximos de duas retas (c + t·d)."""
    b = dot(d1, d2)
    w0 = sub(c1, c2)
    d, e, den = dot(d1, w0), dot(d2, w0), 1 - b * b
    if den < 1e-12:
        return None
    t, u = (b * e - d) / den, (e - b * d) / den
    return mul(addv(addv(c1, mul(d1, t)), addv(c2, mul(d2, u))), 0.5)


def polyline(S, path, R):
    """Polilinha de cantos vivos de um caminho: pontas = centros das bordas das pontas; cada curva vira o
    ponto de cruzamento dos eixos dos trechos vizinhos. Curvas seguidas com o mesmo centro e raio (uma curva
    partida em duas faces) viram um canto só, até 150° (um retorno em U fica com dois cantos); ligações pelo
    fio trazem os próprios cantos.
    -> (pontos, cantos [{Rb, th} ou {Rb: 0} sem raio conhecido], desenvolvido, direções das estações)"""
    st, lk = path["st"], path["lk"]

    def fwd(k):  # a ligação k vai de st[k] para st[k+1] no sentido em que foi criada?
        return lk[k]["i"] == st[k]

    def corners_of(k):
        cs = lk[k]["corners"]
        return cs if fwd(k) else cs[::-1]

    dirs = []
    for k, si in enumerate(st):
        d, c = S[si]["d"], S[si]["c"]
        if k + 1 < len(st):
            l = lk[k]
            ref = sub(S[st[k + 1]]["c"], c)
            if l["kind"] == "curva":
                ref = sub(l["K"], c)
            elif l["kind"] == "fio" and l["corners"]:
                ref = sub(corners_of(k)[0], c)
        else:
            l = lk[k - 1]
            ref = sub(c, S[st[k - 1]]["c"])
            if l["kind"] == "curva":
                ref = sub(c, l["K"])
            elif l["kind"] == "fio" and l["corners"]:
                ref = sub(c, corners_of(k - 1)[-1])
        dirs.append(d if dot(d, ref) >= 0 else mul(d, -1))
    pts = [S[st[0]]["c"]]
    corners, dev = [], 0.0
    k = 0
    while k < len(lk):
        l = lk[k]
        dev += l["cost"]
        if l["kind"] == "reta":
            k += 1
            continue
        if l["kind"] == "fio":
            for K in corners_of(k):
                pts.append(K)
                corners.append({"Rb": 0, "th": 0})
            k += 1
            continue
        # curva (e as seguintes do mesmo centro e raio)
        m = k
        while m + 1 < len(lk) and lk[m + 1]["kind"] == "curva":
            p, q = lk[m], lk[m + 1]
            if vlen(sub(p["O"], q["O"])) < max(0.1 * R, 1.0) and abs(p["Rb"] - q["Rb"]) < 0.03 * q["Rb"] \
                    and vlen(cross(p["pn"], q["pn"])) < PAR \
                    and sum(lk[x]["th"] for x in range(k, m + 2)) <= math.radians(150):
                m += 1
                dev += q["cost"]
            else:
                break
        i, j = st[k], st[m + 1]
        K = _intersect(S[i]["c"], dirs[k], S[j]["c"], dirs[m + 1]) if m > k else lk[k]["K"]
        if K is None:
            K = lk[k]["K"]
        pts.append(K)
        th = sum(lk[x]["th"] for x in range(k, m + 1))
        corners.append({"Rb": median([lk[x]["Rb"] for x in range(k, m + 1)]), "th": th,
                        "firme": any(lk[x]["firme"] for x in range(k, m + 1)) or (m > k and th >= math.radians(10))})
        k = m + 1
    pts.append(S[st[-1]]["c"])
    return pts, corners, dev, dirs


def _seg_dist(p, a, b):
    ab = sub(b, a)
    L2 = dot(ab, ab)
    t = 0 if L2 == 0 else max(0.0, min(1.0, dot(sub(p, a), ab) / L2))
    return vlen(sub(p, addv(a, mul(ab, t))))


def end_info(P, lines, pts, e, c, o, R, back):
    """O que há na ponta (centro c da borda, direção de saída o): a conexão (vértices mais largos que o tubo
    em volta da ponta), quanto ela avança além da borda, o Ø máximo, se tem sextavado, e o tipo estimado.
    back: até onde olhar para trás (o começo da curva vizinha), para não pegar a própria curva."""
    OD = 2 * R
    reach, rad = max(4 * OD, 60.0), max(5 * R + 10, 3 * OD)
    back = min(reach, max(back, 0.0))
    legs = list(zip(pts[:-1], pts[1:]))
    own = 0 if e == 0 else len(legs) - 1
    ahead, behind, rmax = 0.0, 0.0, 0.0
    for p in P:
        v = sub(p, c)
        a = dot(v, o)
        if a < -back or a > reach:
            continue
        rr = vlen(sub(v, mul(o, a)))
        if rr > rad:
            continue
        # vértice de outro trecho do próprio tubo: fora
        if a < 0 and any(_seg_dist(p, x, y) < 1.3 * R for k, (x, y) in enumerate(legs) if k != own):
            continue
        if a > ahead and a > 0.05:
            ahead = a
        if rr > 1.2 * R:
            rmax = max(rmax, rr)
            if a < 0:
                behind = max(behind, -a)
    hexa = 0.0
    apothems = []
    for ln in lines:
        if abs(dot(ln["d"], o)) > 0.05:
            continue
        m = mul(addv(ln["a"], ln["b"]), 0.5)
        v = sub(m, c)
        a = dot(v, o)
        if a < -back or a > reach:
            continue
        ap = vlen(sub(v, mul(o, a)))
        if R * 1.1 < ap < rad and abs(ln["len"] - 2 * ap / math.sqrt(3)) < 0.2 * ap:
            apothems.append(ap)
    for ap in apothems:
        if sum(1 for q in apothems if abs(q - ap) < 0.03 * ap) >= 4:
            hexa = max(hexa, 2 * ap)
    tipo, nota = "", ""
    if rmax > 1.2 * R:
        if hexa:
            tipo = "bra"
            nota = "conector com porca sextavada (sextavado %s mm, Ø máx. %s mm): tipo estimado brasagem" % (
                fmt_mm(hexa), fmt_mm(2 * rmax))
        elif 2 * rmax >= 1.6 * OD:
            if ahead <= max(0.35 * OD, 3.0) and behind > ahead:
                tipo = "flSO"
                nota = "flange (Ø %s mm) com o tubo entrando nele: tipo estimado sobreposto (SO)" % fmt_mm(2 * rmax)
            else:
                tipo = "flWN"
                nota = "flange (Ø %s mm): tipo estimado de pescoço (WN)" % fmt_mm(2 * rmax)
        else:
            nota = "conexão não identificada (Ø máx. %s mm)" % fmt_mm(2 * rmax)
    face = addv(c, mul(o, ahead)) if rmax > 1.2 * R else list(c)
    return {"conn": tipo, "nota": nota, "diametro": 2 * rmax if rmax > 1.2 * R else 0, "sextavado": hexa,
            "avanco": ahead if rmax > 1.2 * R else 0, "face": face}


def centerline(geom, box=None):
    """Linha de centro de um spool (uma peça) pela malha. geom: {pos (m), edges}; box: caixa envolvente
    [x0, y0, z0, x1, y1, z1] em metros (opcional; sem ela, a da malha).
    -> {pts [mm], od, rD, developed, bends, ends [{c, d, conn, nota, …}], avisos}"""
    avisos = []
    empty = {"pts": [], "od": 0, "rD": 0, "developed": 0, "bends": [], "corners": [], "ends": [None, None], "avisos": avisos}
    if not geom or geom.get("pos") is None:
        avisos.append("Peça sem geometria legível.")
        return empty
    V, S = edge_graph(geom)
    arcs, lines = arcs_and_lines(V, chains(V, S))
    tube = tube_of(rings_of(arcs), V, S)
    if not tube:
        avisos.append("Não foi possível achar a linha de centro: a peça não tem bordas circulares de tubo ligadas.")
        return empty
    R, St, P = tube["R"], tube["S"], tube["paths"]
    Pall = geom["pos"]
    PP = [[Pall[i] * 1000, Pall[i + 1] * 1000, Pall[i + 2] * 1000] for i in range(0, len(Pall), 3)]

    def walk(main):
        pts, corners, dev, dirs = polyline(St, main, R)
        ends = []
        for e in (0, 1):
            k = 0 if e == 0 else len(main["st"]) - 1
            c = St[main["st"][k]]["c"]
            o = mul(dirs[k], -1) if e == 0 else dirs[k]
            # até o começo da curva vizinha (ponto de tangência), ou a outra ponta
            nb = pts[1] if e == 0 else pts[-2]
            back = vlen(sub(nb, c))
            if len(pts) > 2:
                b = corners[0] if e == 0 else corners[-1]
                back -= b["Rb"] * math.tan(b["th"] / 2) if b["Rb"] > 0 else 3 * R
            info = end_info(PP, lines, pts, e, c, o, R, back - 0.5)
            info.update({"c": c, "d": o})
            ends.append(info)
        return pts, corners, dev, dirs, ends

    main = P[0]
    pts, corners, dev, dirs, ends = walk(main)
    # Flange de pescoço (WN): o pescoço tem o Ø do tubo; a borda achada é o fim do cone do flange e a solda
    # (onde o tubo começa) é a próxima borda, logo depois, numa reta curta seguida de outra reta.
    st, lk = list(main["st"]), list(main["lk"])
    neck = lambda l, m: l["kind"] == "reta" and l["cost"] < 0.35 * 2 * R and m is not None and m["kind"] == "reta"
    cut = [False, False]
    if len(lk) >= 3 and ends[0]["conn"] == "flWN" and neck(lk[0], lk[1]):
        st, lk, cut[0] = st[1:], lk[1:], True
    if len(lk) >= 3 and ends[1]["conn"] == "flWN" and neck(lk[-1], lk[-2]):
        st, lk, cut[1] = st[:-1], lk[:-1], True
    if any(cut):
        trimmed = dict(main, st=st, lk=lk, dev=sum(l["cost"] for l in lk))
        res = walk(trimmed)
        if all(res[4][e]["conn"] == "flWN" for e in (0, 1) if cut[e]):
            main = trimmed
            pts, corners, dev, dirs, ends = res
    # como nos documentos de fabricação: o spool começa pela ponta mais baixa (Z)
    if len(pts) > 1 and pts[0][2] > pts[-1][2] + 0.5:
        pts, corners, ends = pts[::-1], corners[::-1], ends[::-1]
    bends = [b for b in corners if b["Rb"] > 0]
    for o in P[1:]:
        if o["dev"] >= 2 * R:
            avisos.append("Ramal ou trecho fora da linha principal: %s mm a partir de %s (só a linha principal entra no isométrico)."
                          % (fmt_mm(o["dev"]), fmt_pt(St[o["st"][0]]["c"])))
    # rD: raio de curvatura ÷ Ø externo
    # (só as curvas firmes: tangentes iguais e 10° ou mais; nas outras o raio é mal definido). É o raio geral
    # do isométrico; cada curva leva também o seu raio (corners[k]["Rb"], 0 quando não se sabe).
    rs = [b["Rb"] / (2 * R) for b in bends if b["firme"]] or [b["Rb"] / (2 * R) for b in bends]
    rD = median(rs) if rs else 0
    # caixa envolvente: o tubo (polilinha ± raio, conexões até a face) tem de cobrir a peça
    if box is None:
        box = [min(Pall[0::3]), min(Pall[1::3]), min(Pall[2::3]), max(Pall[0::3]), max(Pall[1::3]), max(Pall[2::3])]
    lo, hi = [float("inf")] * 3, [float("-inf")] * 3
    for p in pts + [en["face"] for en in ends]:
        for a in range(3):
            lo[a] = min(lo[a], p[a])
            hi[a] = max(hi[a], p[a])
    folga = 0.0
    for en in ends:
        folga = max(folga, en["diametro"] / 2)
    folga = max(folga, R) + max(0.5 * R, 5.0)
    falta = []
    for a, eixo in enumerate("XYZ"):
        b0, b1 = box[a] * 1000, box[3 + a] * 1000
        if lo[a] - b0 > folga or b1 - hi[a] > folga:
            falta.append("%s %s..%s (peça %s..%s)" % (eixo, fmt_mm(lo[a]), fmt_mm(hi[a]), fmt_mm(b0), fmt_mm(b1)))
    if falta:
        avisos.append("A linha de centro não cobre a peça toda (caixa envolvente): %s. Confira no modelo." % "; ".join(falta))
    return {"pts": pts, "od": 2 * R, "rD": rD, "developed": dev, "bends": bends, "corners": corners, "ends": ends,
            "avisos": avisos}


# ------------------------------------------------------------------ isométrico (formato do Vladimir, v4)
def rnd(v, d):
    """Arredonda como Math.round do JS (meio para cima), para os dois lados darem o mesmo arquivo."""
    k = 10 ** d
    r = math.floor(v * k + 0.5) / k
    return 0 if r == 0 else r


def blank_end(balao):
    return {"balao": balao, "tag": "", "bra": False, "coords": True, "conn": {"tipo": "", "lib": "", "p": {}}}


CONN_DESC = {"bra": "CONECTOR COM PORCA (BRASAGEM)", "flSO": "FLANGE SOBREPOSTO", "flWN": "FLANGE DE PESCOÇO"}
# Conector com porca (brasagem): nos documentos a ponta fica além do fim do tubo, na face de vedação. Essa
# distância (mm) vem do catálogo do conector e não está no modelo (o conector é um bloco simplificado):
# por Ø externo, dos documentos conferidos. Ø fora da tabela: a ponta fica no fim do tubo, com aviso.
BRA_A = {36: 8.0}  # OD36: documento do P4148188 (cota 8; coordenadas das pontas conferidas)


def _segs(pts, corners):
    """segs[k] = ponto final do trecho k; r = raio (mm) da curva no começo do trecho (canto pts[k])."""
    out = []
    for k, p in enumerate(pts[1:]):
        s = {"src": "pt", "x": rnd(p[0], 1), "y": rnd(p[1], 1), "z": rnd(p[2], 1)}
        Rb = corners[k - 1]["Rb"] if k > 0 else 0
        if Rb > 0:
            s["r"] = rnd(Rb, 1)
        out.append(s)
    return out


def spool_record(spool, geom, modelo="", assinatura="", gerado=None, box=None):
    """Um spool (de find_spools) + a geometria da peça -> registro do pacote."""
    gerado = gerado or datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    cl = centerline(geom, box)
    avisos = list(cl["avisos"])
    for o in spool.get("outras", []):
        if re.search(r"REDUC|\bTEE\b|\bT[ÊE]\b|FLANGE|ELBOW|CURVA", o, re.I):
            avisos.append("Peça separada na mesma linha: %s (não entra no isométrico)." % o)
    pts, od = cl["pts"], cl["od"]
    ends = {"ini": blank_end(""), "fim": blank_end("")}
    pontas = []
    ipts = list(pts)  # pontos do isométrico: no flange de pescoço, a ponta é a face do flange (como no documento)
    for e, w in enumerate(("ini", "fim")):
        en = cl["ends"][e]
        if not en:
            continue
        ends[w]["conn"]["tipo"] = en["conn"]
        if en["nota"]:
            avisos.append("Ponta %s: %s (estimado pela geometria; confira)." % ("inicial" if e == 0 else "final", en["nota"]))
        pontas.append({"ponto": [rnd(v, 1) for v in en["c"]], "direcao": [rnd(v, 4) for v in en["d"]],
                       "face": [rnd(v, 1) for v in en["face"]],
                       "conexao": {"tipo": en["conn"], "diametro": rnd(en["diametro"], 1), "avanco": rnd(en["avanco"], 1),
                                   "sextavado": rnd(en["sextavado"], 1)}})
        if en["conn"] == "flWN" and en["avanco"] > 0 and pts:
            ipts[0 if e == 0 else -1] = en["face"]
            ends[w]["conn"]["p"] = {"A": rnd(en["avanco"], 1)}  # face de vedação → solda (o isométrico desconta no corte)
        elif en["conn"] == "bra" and pts:
            A = BRA_A.get(int(round(od)))
            if A:
                ipts[0 if e == 0 else -1] = addv(en["c"], mul(en["d"], A))
                ends[w]["conn"]["p"] = {"A": A}  # face de vedação → fim do tubo
            else:
                avisos.append("Ponta %s: conector de brasagem OD%s sem a distância até a face de vedação na tabela; a ponta "
                              "ficou no fim do tubo." % ("inicial" if e == 0 else "final", fmt_mm(od)))
    bom = []
    if od:
        bom.append({"item": "1", "desc": "TUBO OD%s" % fmt_mm(od).replace(".", ""), "nd": "", "ref": "",
                    "len": "%.3f M" % rnd(cl["developed"] / 1000, 3)})
        conns, keys = {}, {}
        for e, en in enumerate(cl["ends"]):
            if en and en["conn"]:
                k = CONN_DESC.get(en["conn"], en["conn"]) + " OD%s" % fmt_mm(od).replace(".", "")
                conns[k] = conns.get(k, 0) + 1
                keys[e] = k
        item = {}
        for k, n in conns.items():
            item[k] = str(len(bom) + 1)
            bom.append({"item": item[k], "desc": k + " (PELA GEOMETRIA)", "nd": "", "ref": "", "len": str(n)})
        # balões = número do item da lista: o tubo é o 1; cada ponta, o item da sua conexão
        for e, w in enumerate(("ini", "fim")):
            if e in keys:
                ends[w]["balao"] = item[keys[e]]
    linha = spool["linha"]
    iso = {
        "header": {"item": spool["item"], "issue": "", "line": linha, "idno": re.sub(r"^LPR-", "", linha, flags=re.I),
                   "wp": "", "tp": "", "cat": "", "partName": spool["nome"], "partIssue": "", "date": "", "paint": "",
                   "insul": "", "program": "", "serial": "", "serialIssue": "", "obs": "", "bendAlert": False},
        "bom": bom,
        "od": rnd(od, 1),
        "rD": rnd(cl["rD"], 2) if cl["rD"] else 2.5,
        "lmin": "",
        "start": {"x": rnd(ipts[0][0] / 1000, 4), "y": rnd(ipts[0][1] / 1000, 4), "z": rnd(ipts[0][2] / 1000, 4)}
        if pts else {"x": "", "y": "", "z": ""},
        "segs": _segs(ipts, cl["corners"]) if len(pts) > 1 else [{"src": "lg", "len": "", "ang": "", "to": ""}],
        "ends": ends,
        "balaoTubo": "1" if od else "",
        "opts": {"bendLabels": True, "legDims": True, "hatch": True, "ptNums": False, "ptCoords": False, "bendZ": True},
        "v": 4,
        "origem": {"spool": spool["id"], "modelo": modelo, "gerado": gerado, "desenvolvido": rnd(cl["developed"], 1),
                   "curvas": [{"raio": rnd(b["Rb"], 1), "angulo": rnd(math.degrees(b["th"]), 1)} for b in cl["bends"]],
                   "pontas": pontas},
    }
    return {"id": spool["id"], "nome": spool["nome"], "linha": linha, "bigrama": spool["bigrama"], "secao": spool["secao"],
            "modelo": modelo, "pvs": {"assinatura": assinatura, "nos": [spool["node"]], "nomes": [spool["nome"]]},
            "props": dict(spool["props"]), "avisos": avisos, "iso": iso}


def spools_package(records, modelo="", programa="Visualizador PVS " + VERSION, gerado=None):
    gerado = gerado or datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    return {"formato": SPOOL_FORMAT, "versao": SPOOL_VERSION, "origem": {"modelo": modelo, "gerado": gerado, "programa": programa},
            "spools": records}


# ------------------------------------------------------------------ modelo em disco
def model_tree(pvs_path):
    """Árvore no mesmo formato e ordem do visualizador (buildTree de viewer/lib/pvs.js), com as caixas."""
    from build import flatten_tree
    p = PVS(pvs_path)
    comps = p.components
    roots = p.roots()
    root = roots[0] if roots else len(comps) - 1
    names, parents, part_of, ends, shapes, node_comp, part_comp = flatten_tree(comps, root)
    p0, running = [0] * len(names), 0
    for n in range(len(names)):
        p0[n] = running
        if part_of[n] >= 0:
            running += 1
    keys, key_ix, vals, val_ix, start, kv = [], {}, [], {}, [0], []
    for ci in node_comp:
        for k, v in comps[ci].get("props", {}).items():
            if k not in key_ix:
                key_ix[k] = len(keys)
                keys.append(k)
            if v not in val_ix:
                val_ix[v] = len(vals)
                vals.append(v)
            kv += [key_ix[k], val_ix[v]]
        start.append(len(kv) // 2)
    boxes = [comps[ci].get("bbox") for ci in part_comp]
    return {"names": names, "parent": parents, "part": part_of, "p0": p0, "p1": ends, "shapes": shapes, "boxes": boxes,
            "props": {"keys": keys, "vals": vals, "start": start, "kv": kv}}


def signature(name, shapes):
    """app.modelSignature: nome, número de peças e FNV-1a dos nomes dos arquivos (unidades UTF-16)."""
    h = 2166136261
    for s in shapes:
        b = s.encode("utf-16-le")
        for i in range(0, len(b), 2):
            h = ((h ^ (b[i] | (b[i + 1] << 8))) * 16777619) & 0xFFFFFFFF
    return "%s:%d:%x" % (name, len(shapes), h)


class OLFiles:
    """Acha o .ol de uma peça na pasta do modelo (nome do arquivo, sem diferenciar maiúsculas)."""

    def __init__(self, base):
        self.base = base
        self.index = None

    def find(self, shape):
        direct = os.path.join(self.base, shape)
        if os.path.isfile(direct):
            return direct
        if self.index is None:
            self.index = {}
            for d, _, files in os.walk(self.base):
                for f in files:
                    if f.lower().endswith(".ol"):
                        self.index.setdefault(f.lower(), os.path.join(d, f))
        return self.index.get(os.path.basename(shape.replace("\\", "/")).lower())


def part_geometry(path):
    """{pos (m, lista plana), edges (índices em pos)} de um .ol: vértices das faces e das arestas."""
    from ol import load_ol
    mesh, _ = load_ol(path, with_edges=True)
    pos = []
    for (_, _), (ps, _, _) in mesh.groups.items():
        for a in ps:
            pos.extend(a.reshape(-1).tolist())
    edges = []
    for _, (pts, segs) in (mesh.edges or {}).items():
        base = len(pos) // 3
        pos.extend(pts.reshape(-1).tolist())
        edges.extend((segs.reshape(-1) + base).tolist())
    return {"pos": pos, "edges": edges}


def _one(args):
    spool, path, name, sig, gerado, box = args
    g, err = None, ""
    if path:
        try:
            g = part_geometry(path)
        except Exception as e:  # peça ilegível: segue sem ela (vai para os avisos)
            err = "%s: %s" % (os.path.basename(path), e)
    rec = spool_record(spool, g, modelo=name, assinatura=sig, gerado=gerado, box=box)
    if not path:
        rec["avisos"].insert(0, "Arquivo .ol da peça não encontrado.")
    elif err:
        rec["avisos"].insert(0, "Arquivo .ol ilegível (%s)." % err)
    return rec


def export(pvs_path, out_path=None, filtro="", processos=None, log=print):
    tree = model_tree(pvs_path)
    name = os.path.basename(pvs_path)
    sig = signature(name, tree["shapes"])
    spools = [s for s in find_spools(tree) if not filtro or filtro.lower() in (s["id"] + " " + s["linha"]).lower()]
    files = OLFiles(os.path.dirname(os.path.abspath(pvs_path)))
    gerado = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    jobs = [(s, files.find(tree["shapes"][s["part"]]), name, sig, gerado, tree["boxes"][s["part"]]) for s in spools]
    for s in spools:  # a lista de outras peças só serve para os avisos
        s["outras"] = s.get("outras", [])
    processos = processos or max(1, (os.cpu_count() or 2) - 1)
    recs = []
    if processos > 1 and len(jobs) > 50:
        from multiprocessing import Pool
        with Pool(processos) as pool:
            for k, rec in enumerate(pool.imap(_one, jobs, chunksize=16)):
                recs.append(rec)
                if (k + 1) % 500 == 0 or k + 1 == len(jobs):
                    log("spools: %d/%d" % (k + 1, len(jobs)))
    else:
        for k, j in enumerate(jobs):
            recs.append(_one(j))
            if (k + 1) % 100 == 0 or k + 1 == len(jobs):
                log("spools: %d/%d" % (k + 1, len(jobs)))
    pk = spools_package(recs, modelo=name, gerado=gerado)
    out_path = out_path or os.path.join(os.path.dirname(os.path.abspath(pvs_path)), "spools-%s.json" % re.sub(r"\.pvs$", "", name, flags=re.I))
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(pk, f, ensure_ascii=False, indent=1)
    # para conferir: avisos além das notas de conexão estimada das pontas
    warn = sum(1 for r in recs if any(not a.startswith("Ponta ") for a in r["avisos"]))
    log("%d spool(s) em %s (%d para conferir: veja os avisos)" % (len(recs), out_path, warn))
    return pk


def inspect(pvs_path, filtro="", n=30, log=print):
    """Mostra os spools na árvore: caminho, linha, pacote, seção, propriedades e as outras peças da linha."""
    tree = model_tree(pvs_path)
    names, parent = tree["names"], tree["parent"]
    spools = [s for s in find_spools(tree) if not filtro or filtro.lower() in (s["id"] + " " + s["linha"]).lower()]
    log("%d nós, %d peças; %d spool(s)%s" % (len(names), len(tree["shapes"]), len(spools),
                                              " contendo '%s'" % filtro if filtro else ""))
    count = {}
    for s in spools:
        count[s["secao"]] = count.get(s["secao"], 0) + 1
    log("por seção: " + ", ".join("%s %d" % kv for kv in sorted(count.items())))
    big = {}
    for s in spools:
        big[s["bigrama"]] = big.get(s["bigrama"], 0) + 1
    log("por bigrama: " + ", ".join("%s %d" % kv for kv in sorted(big.items(), key=lambda kv: -kv[1])))
    for s in spools[:n]:
        path = []
        p = parent[s["node"]]
        while p >= 0:
            path.append(names[p])
            p = parent[p]
        log("\n== %s  (nó %d; linha %s; seção %s)\n   caminho: %s\n   arquivo: %s" % (
            s["nome"], s["node"], s["linha"] or "-", s["secao"] or "-", " / ".join(reversed(path)), tree["shapes"][s["part"]]))
        for k, v in s["props"].items():
            log("   %s = %s" % (k, v))
        for o in s["outras"]:
            log("   - na linha: %s" % o)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Spools de tubulação de um modelo .pvs no formato do isométrico")
    ap.add_argument("pvs")
    ap.add_argument("-o", "--saida", help="arquivo .json (padrão: spools-<modelo>.json ao lado do .pvs)")
    ap.add_argument("--filtro", default="", help="só spools cujo código ou linha contém este texto")
    ap.add_argument("--inspecionar", action="store_true", help="mostra a árvore e as propriedades em vez de exportar")
    ap.add_argument("-n", type=int, default=30, help="quantos spools mostrar ao inspecionar")
    ap.add_argument("--processos", type=int, default=0, help="processos em paralelo (padrão: núcleos - 1)")
    a = ap.parse_args(argv)
    if a.inspecionar:
        inspect(a.pvs, a.filtro, a.n)
    else:
        export(a.pvs, a.saida, a.filtro, a.processos or None)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()

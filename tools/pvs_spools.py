"""Spools de tubulação de um modelo Creo View (.pvs + .ol) no formato de isométrico do sistema do
Vladimir ("isometrico-spools"), o mesmo que o botão "Spools do modelo" do visualizador gera.
Espelho de viewer/lib/spools.js (mesma lógica; ver os comentários de lá).

    python tools/pvs_spools.py "X:\\...\\Maquete SBR\\SBR.pvs"                 -> spools-SBR.json ao lado do .pvs
    python tools/pvs_spools.py SBR.pvs -o saida.json --filtro EW5             só os spools cujo código contém EW5
    python tools/pvs_spools.py SBR.pvs --inspecionar [--filtro EW5] [-n 40]   mostra a árvore e as propriedades
                                                                            dos itens de tubulação (para conferir)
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
VERSION = "1.7.0"

# ------------------------------------------------------------------ códigos e propriedades
PIPE = re.compile(r"^(?:LPR-[^A-Za-z0-9]*)?([A-Za-z]{2})5\d", re.I)


def code_of(object_id, name):
    code = str(object_id or "").strip()
    slash = code.rfind("/")
    if slash >= 0:
        code = code[slash + 1:]
    if not code:
        code = str(name or "").split(" - ")[0]
    parts = code.strip().split()
    return parts[0] if parts else ""


def pipe_bigrama(code):
    m = PIPE.match(code or "")
    return m.group(1).upper() if m else ""


KEYS = {
    "desc": r"^(description|descri[çc][ãa]o|designation|d[ée]signation|libell?e|denomina[çc][ãa]o)$",
    "material": r"^(material|mat[ée]riau|mat[ée]rial)$",
    "section": r"^(section|se[çc][ãa]o|profil[e]?|size|dimens[ãa]o)$",
    "thickness": r"^(thickness|espessura|[ée]paisseur|wall.?thickness)$",
    "od": r"^(od|outside.?diameter|outer.?diameter|di[âa]metro.?externo|diam[eè]tre.?ext[ée]rieur)$",
    "length": r"^(length|comprimento|longueur)$",
    "weight": r"^(unit.?weight|peso.?unit[áa]rio|poids.?unitaire|weight|peso|poids)$",
    "line": r"^(line|linha|ligne|line.?n(umber|o|º)?|pipe.?line|n[ºo°]?.?(da.?)?linha)$",
    "ref": r"^(reference|refer[êe]ncia|r[ée]f[ée]rence|part.?number|item.?code|c[óo]digo|code.?article)$",
    "rev": r"^(revision|revis[ãa]o|rev|issue|indice|indice.?de.?r[ée]vision)$",
    "paint": r"^(paint|pintura|peinture)$",
    "insul": r"^(insulation|isolamento|isolation|calorifuge)$",
    "wp": r"^(working.?pressure|press[ãa]o.?de.?(trabalho|opera[çc][ãa]o)|pression.?de.?service|design.?pressure)$",
    "tp": r"^(test.?pressure|press[ãa]o.?de.?teste|pression.?d.?[ée]preuve)$",
}
KEYS = {k: re.compile(v, re.I) for k, v in KEYS.items()}


def pick(props, what):
    for k, v in (props or {}).items():
        if KEYS[what].match(k.strip()) and str(v).strip():
            return str(v).strip()
    return ""


def number_of(v):
    m = re.search(r"[-+]?\d+(?:[.,]\d+)?", str(v if v is not None else ""))
    return float(m.group(0).replace(",", ".")) if m else float("nan")


def size_from_props(props):
    od, t = number_of(pick(props, "od")), number_of(pick(props, "thickness"))
    sec = pick(props, "section") + " " + pick(props, "desc")
    m = re.search(r"(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*[x×X*]\s*(\d+(?:[.,]\d+)?)", sec)
    if m:
        a, b = float(m.group(1).replace(",", ".")), float(m.group(2).replace(",", "."))
        if not od > 0 and a > b:
            od = a
        if not t > 0 and a > b:
            t = b
    if not od > 0:
        d = re.search(r"[Øø⌀]\s*(\d+(?:[.,]\d+)?)", sec)
        if d:
            od = float(d.group(1).replace(",", "."))
    return {"od": od if 3 <= od <= 3000 else 0, "t": t if 0 < t < 200 else 0}


def length_m(v):
    s = str(v if v is not None else "").lower()
    n = number_of(s)
    if not n > 0:
        return 0.0
    if re.search(r"mm\b", s):
        return n / 1000
    if re.search(r"\bm\b", s):
        return n
    return n / 1000 if n > 20 else n


def kind_of(desc):
    d = str(desc or "").lower()
    if re.search(r"flange|flang|bride", d):
        return "flange"
    if re.search(r"\bt[êe]e?\b|\btee\b|\bt[ée] ", d):
        return "tee"
    if re.search(r"redu[çcz]|r[ée]duction|reducer", d):
        return "reducer"
    if re.search(r"cotovelo|elbow|coude|\bcurva\b|\bbend\b", d):
        return "elbow"
    if re.search(r"tubo|pipe|tube|\btubing\b", d):
        return "pipe"
    return "other"


def conn_of(desc):
    d = str(desc or "").lower()
    if re.search(r"flange|flang|bride", d):
        if re.search(r"blind|cego|pleine", d):
            return {"tipo": "flBL"}
        if re.search(r"slip.?on|\bso\b|sobreposto|plate|[àa] plat", d):
            return {"tipo": "flSO"}
        if re.search(r"socket|\bsw\b|encaixe|emboîter|emboiter", d):
            return {"tipo": "flSW"}
        if re.search(r"weld.?neck|\bwn\b|pesco[çc]o|[àa] collerette|collerette", d):
            return {"tipo": "flWN"}
        return {"tipo": "flWN", "aviso": "tipo de flange não identificado na descrição; usado flange de pescoço (WN)"}
    for pat, tipo in ((r"uni[ãa]o|union|raccord union", "thU"),
                      (r"ermeto|anel.?cortante|cutting.?ring|din.?2353|iso.?8434|bague coupante", "erm"),
                      (r"straub", "stb"), (r"victaulic|ranhur|groov|rainur", "grv"), (r"brasag|braz|brasure", "bra"),
                      (r"cravad|prensad|press.?fit|lokring|pyplok|sertir", "crv"), (r"rosc|thread|npt|bsp|filet", "thM")):
        if re.search(pat, d):
            return {"tipo": tipo}
    return {"tipo": ""}


# ------------------------------------------------------------------ spools na árvore
def find_spools(tree, nodes=None):
    names, parent, part, p0, p1 = tree["names"], tree["parent"], tree["part"], tree["p0"], tree["p1"]
    P = tree["props"]
    N = len(names)
    keys = P["keys"]
    oi = keys.index("part_objectid") if "part_objectid" in keys else -1

    def props_of(n):
        return {keys[P["kv"][2 * i]]: P["vals"][P["kv"][2 * i + 1]] for i in range(P["start"][n], P["start"][n + 1])}

    code, big = [""] * N, [""] * N
    for n in range(N):
        oid = ""
        if oi >= 0:
            for i in range(P["start"][n], P["start"][n + 1]):
                if P["kv"][2 * i] == oi:
                    oid = P["vals"][P["kv"][2 * i + 1]]
        code[n] = code_of(oid, names[n])
        big[n] = pipe_bigrama(code[n])

    def is_asm(n):
        return part[n] < 0 and p1[n] > p0[n]

    def pipe_asm(n):
        return bool(big[n]) and is_asm(n)

    last, below = list(range(N)), [False] * N
    for n in range(N - 1, 0, -1):
        p = parent[n]
        if p < 0:
            continue
        last[p] = max(last[p], last[n])
        if pipe_asm(n) or below[n]:
            below[p] = True
    in_asm = [False] * N
    for n in range(N):
        p = parent[n]
        if p >= 0:
            in_asm[n] = in_asm[p] or pipe_asm(p)
    sel = list(nodes) if nodes else None

    def wanted(s):
        return not sel or any(n <= s <= last[n] or s <= n <= last[s] for n in sel)

    out = []
    for n in range(N):
        is_spool = (pipe_asm(n) and not below[n]) or (bool(big[n]) and part[n] >= 0 and not in_asm[n])
        if not is_spool or not wanted(n):
            continue
        leaves = [m for m in range(n, last[n] + 1) if part[m] >= 0]
        secao = ""
        a, p = n, parent[n]
        while p >= 0:
            if re.search("tubula", names[p], re.I):
                secao = "" if a == n else names[a]
                break
            a, p = p, parent[p]
        if not secao and parent[n] >= 0 and not big[parent[n]]:
            secao = names[parent[n]]
        props = props_of(n)
        linha = pick(props, "line")
        p = parent[n]
        while p >= 0 and not linha:
            if big[p] and code[p] != code[n]:
                linha = code[p]
            p = parent[p]
        if not linha:
            linha = re.sub(r"[-_.#]\d{1,3}$", "", code[n])
        out.append({"node": n, "last": last[n], "id": code[n] or names[n], "nome": names[n], "bigrama": big[n],
                    "linha": linha, "secao": secao, "props": props,
                    "leaves": [{"node": m, "part": part[m], "name": names[m], "code": code[m], "props": props_of(m)} for m in leaves]})
    seen = {}
    for s in out:
        k = seen.get(s["id"], 0)
        seen[s["id"]] = k + 1
        if k:
            s["id"] = "%s-%d" % (s["id"], k + 1)
    return out


# ------------------------------------------------------------------ geometria (mm)
def sub(a, b): return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
def addv(a, b): return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
def mul(a, k): return [a[0] * k, a[1] * k, a[2] * k]
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def vlen(a): return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def unit(a):
    ln = vlen(a) or 1.0
    return mul(a, 1 / ln)


def median(a):
    if not a:
        return float("nan")
    s = sorted(a)
    h = len(s) // 2
    return s[h] if len(s) % 2 else (s[h - 1] + s[h]) / 2


PAR = math.sin(1.5 * math.pi / 180)


def edge_chains(edges):
    """Cadeias de segmentos (listas de vértices), quebradas onde um vértice não tem exatamente dois."""
    adj = {}
    ns = len(edges) // 2
    for s in range(ns):
        a, b = edges[2 * s], edges[2 * s + 1]
        adj.setdefault(a, []).append((b, s))
        adj.setdefault(b, []).append((a, s))
    used = [False] * ns
    chains = []

    def walk(v, s0):
        chain, s, cur = [v], s0, v
        while True:
            used[s] = True
            nxt = edges[2 * s + 1] if edges[2 * s] == cur else edges[2 * s]
            chain.append(nxt)
            cur = nxt
            lst = adj[cur]
            if len(lst) != 2:
                break
            nx = lst[1] if lst[0][1] == s else lst[0]
            if used[nx[1]]:
                break
            s = nx[1]
        return chain

    for v, lst in adj.items():
        if len(lst) != 2:
            for _, s in lst:
                if not used[s]:
                    chains.append(walk(v, s))
    for s in range(ns):
        if not used[s]:
            chains.append(walk(edges[2 * s], s))
    return chains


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


def circles_of(geom):
    out = []
    if not geom or not geom.get("edges"):
        return out
    P = geom["pos"]

    def V(i):
        return [P[3 * i] * 1000, P[3 * i + 1] * 1000, P[3 * i + 2] * 1000]

    for ch in edge_chains(geom["edges"]):
        pts = [V(i) for i in ch]
        if len(pts) > 2 and ch[0] == ch[-1]:
            pts.pop()
        if len(pts) < 5:
            continue
        f = fit_circle(pts)
        if not f or not f["radius"] > 0.5 or f["rms"] > max(0.01 * f["radius"], 0.05):
            continue
        arc = sum(vlen(sub(V(ch[k]), V(ch[k - 1]))) for k in range(1, len(ch)))
        if arc < 0.45 * math.pi * f["radius"]:
            continue
        out.append({"c": f["center"], "r": f["radius"], "n": f["normal"]})
    return out


def straight_fit(geom):
    P = geom and geom.get("pos")
    if P is None or len(P) < 18:
        return None
    n = len(P) // 3
    pts = [[P[3 * i] * 1000, P[3 * i + 1] * 1000, P[3 * i + 2] * 1000] for i in range(n)]
    m = [sum(p[k] for p in pts) / n for k in range(3)]
    C = [[0.0] * 3 for _ in range(3)]
    for p in pts:
        d = sub(p, m)
        for a in range(3):
            for b in range(3):
                C[a][b] += d[a] * d[b]
    v = [1.0, 1.0, 1.0]
    for _ in range(60):
        v = unit([dot(C[0], v), dot(C[1], v), dot(C[2], v)])
    lo, hi, rad = float("inf"), float("-inf"), []
    for p in pts:
        d = sub(p, m)
        a = dot(d, v)
        lo, hi = min(lo, a), max(hi, a)
        rad.append(vlen(sub(d, mul(v, a))))
    r = max(rad)
    if not r > 0.5 or hi - lo < 2 * r:
        return None
    return {"a": addv(m, mul(v, lo)), "b": addv(m, mul(v, hi)), "d": v, "r": r}


def dedupe(lst, tol):
    out = []
    for c in lst:
        o = next((q for q in out if vlen(sub(q["c"], c["c"])) < tol and abs(q["r"] - c["r"]) < tol
                  and vlen(cross(q["n"], c["n"])) < PAR), None)
        if not o:
            out.append(dict(c, k=1))
        else:
            o["c"] = mul(addv(mul(o["c"], o["k"]), c["c"]), 1 / (o["k"] + 1))
            o["k"] += 1
    return out


def guess_radius(circles):
    groups = []
    for c in circles:
        g = next((q for q in groups if abs(q["r"] - c["r"]) < max(0.02 * q["r"], 0.3)), None)
        if g:
            g["list"].append(c)
        else:
            groups.append({"r": c["r"], "list": [c]})
    best = None
    for g in groups:
        g["score"] = len(dedupe(g["list"], max(0.02 * g["r"], 0.2)))
        if not best or g["score"] > best["score"] or (g["score"] == best["score"] and g["r"] > best["r"]):
            best = g
    return median([c["r"] for c in best["list"]]) if best else 0.0


def link_stations(S, R):
    tolP, OD = max(0.05 * R, 1), 2 * R
    best = [[None, None] for _ in S]

    def offer(i, s, cand):
        b = best[i][s]
        if not b or cand["cost"] < b["cost"]:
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
            b = dot(A["d"], B["d"])
            w0 = sub(A["c"], B["c"])
            d1, e1, den = dot(A["d"], w0), dot(B["d"], w0), 1 - b * b
            t, u = (b * e1 - d1) / den, (e1 - b * d1) / den
            Pa, Pb = addv(A["c"], mul(A["d"], t)), addv(B["c"], mul(B["d"], u))
            if vlen(sub(Pa, Pb)) > tolP:
                continue
            T1, T2 = abs(t), abs(u)
            if abs(T1 - T2) > max(0.03 * max(T1, T2), tolP) or T1 < tolP:
                continue
            K = mul(addv(Pa, Pb), 0.5)
            vin, vout = unit(sub(K, A["c"])), unit(sub(B["c"], K))
            th = math.acos(max(-1.0, min(1.0, dot(vin, vout))))
            if th < math.pi / 180 or th > 179 * math.pi / 180:
                continue
            Rb = ((T1 + T2) / 2) / math.tan(th / 2)
            if Rb < 0.4 * OD or Rb > 30 * OD:
                continue
            if is_tee(i, K) or is_tee(j, K):
                continue
            cand = {"i": i, "j": j, "si": 0 if t > 0 else 1, "sj": 0 if u > 0 else 1, "cost": Rb * th,
                    "kind": "curva", "K": K, "Rb": Rb, "th": th}
            offer(i, cand["si"], cand)
            offer(j, cand["sj"], cand)
    links = []
    for i in range(len(S)):
        for s in (0, 1):
            c = best[i][s]
            if c and c["i"] == i and best[c["j"]][c["sj"]] is c:
                links.append(c)
    return links


def paths(S, links):
    adj = [[None, None] for _ in S]
    for l in links:
        adj[l["i"]][l["si"]] = (l["j"], l["sj"], l)
        adj[l["j"]][l["sj"]] = (l["i"], l["si"], l)
    used = [False] * len(S)
    out = []

    def walk(start, from_side):
        st, lk, ends = [start], [], [from_side]
        used[start] = True
        cur, side = start, 1 - from_side
        while True:
            a = adj[cur][side]
            if not a or used[a[0]]:
                ends.append(side)
                break
            lk.append(a[2])
            st.append(a[0])
            used[a[0]] = True
            cur, side = a[0], 1 - a[1]
        return {"st": st, "lk": lk, "ends": ends}

    for i in range(len(S)):
        if not used[i]:
            free = 0 if not adj[i][0] else 1 if not adj[i][1] else -1
            if free >= 0:
                out.append(walk(i, free))
    for i in range(len(S)):
        if not used[i]:
            out.append(walk(i, 0))
    return out


def fmt_mm(v):
    r = round(v * 10) / 10
    s = ("%.1f" % r).rstrip("0").rstrip(".")
    ip, _, dp = s.partition(".")
    neg = ip.startswith("-")
    ip = ip.lstrip("-")
    ip = "{:,}".format(int(ip)).replace(",", ".")
    return ("-" if neg else "") + ip + ("," + dp if dp else "")


def fmt_pt(p):
    return "(" + "; ".join(fmt_mm(v) for v in p) + ")"


def centerline(parts, od=0):
    avisos, circ, fits = [], [], []
    for k, p in enumerate(parts):
        cs = circles_of(p["geom"])
        circ += [dict(c, part=k) for c in cs]
        if not cs and p["geom"] and p["kind"] != "flange":
            f = straight_fit(p["geom"])
            if f:
                fits.append(dict(f, part=k))
    pipe_parts = {k for k, p in enumerate(parts) if p["kind"] == "pipe"}
    R = od / 2
    if not R > 0:
        own = [c for c in circ if c["part"] in pipe_parts]
        R = guess_radius(own or circ)
        if not R > 0 and fits:
            R = median([f["r"] for f in fits])
    else:
        g = guess_radius([c for c in circ if c["part"] in pipe_parts])
        if g > 0 and abs(g - R) > max(0.02 * R, 0.5):
            avisos.append("Ø externo pelas propriedades %s mm, pela geometria %s mm: usado o das propriedades." % (fmt_mm(2 * R), fmt_mm(2 * g)))

    def fail(msg, od_=0.0, t=0.0):
        return {"pts": [], "od": od_, "t": t, "rD": 0, "developed": 0, "ends": [None, None], "avisos": avisos + [msg]}

    if not R > 0:
        return fail("Não foi possível achar a linha de centro: as peças não têm arestas circulares nem forma de tubo reto.", od or 0)
    tolR, tolC = max(0.03 * R, 0.3), max(0.02 * R, 0.2)
    rims = [c for c in circ if abs(c["r"] - R) <= tolR]
    ts = []
    for c in rims:
        rin = 0
        for q in circ:
            if c["r"] - 0.2 > q["r"] > 0.5 * c["r"] and vlen(sub(q["c"], c["c"])) < tolC and vlen(cross(q["n"], c["n"])) < PAR:
                rin = max(rin, q["r"])
        if rin:
            ts.append(c["r"] - rin)
    t_med = median(ts) if ts else 0.0
    S = [{"c": c["c"], "d": unit(c["n"])} for c in dedupe(rims, tolC)]
    for f in fits:
        if abs(f["r"] - R) <= tolR:
            for c in (f["a"], f["b"]):
                if not any(vlen(sub(s["c"], c)) < tolC for s in S):
                    S.append({"c": c, "d": f["d"]})
    if len(S) < 2:
        return fail("Não foi possível achar a linha de centro: menos de duas bordas de tubo com o Ø externo.", 2 * R, t_med)
    links = link_stations(S, R)
    P = []
    for w in paths(S, links):
        if len(w["st"]) < 2:
            continue
        dev = 0.0
        pts = [S[w["st"][0]]["c"]]
        for l in w["lk"]:
            dev += l["cost"]
            if l["kind"] == "curva":
                pts.append(l["K"])
        pts.append(S[w["st"][-1]]["c"])
        P.append(dict(w, dev=dev, pts=pts))
    P.sort(key=lambda w: -w["dev"])
    if not P:
        return fail("As bordas de tubo encontradas não se ligam numa linha (verifique a geometria das peças).", 2 * R, t_med)
    main = P[0]
    for o in P[1:]:
        avisos.append("Ramal ou trecho à parte de %s mm a partir de %s não entra no isométrico (o isométrico é uma linha só)."
                      % (fmt_mm(o["dev"]), fmt_pt(S[o["st"][0]]["c"])))
    pts = [list(p) for p in main["pts"]]
    end_info = []
    for e in (0, 1):
        si = main["st"][0] if e == 0 else main["st"][-1]
        side = main["ends"][e]
        c = S[si]["c"]
        o = S[si]["d"] if side == 0 else mul(S[si]["d"], -1)
        ext, who = 0.0, -1
        lim, rlim = max(8 * R, 100), 1.5 * R
        for k, p in enumerate(parts):
            Q = p["geom"] and p["geom"].get("pos")
            if Q is None:
                continue
            for i in range(0, len(Q), 3):
                v = [Q[i] * 1000 - c[0], Q[i + 1] * 1000 - c[1], Q[i + 2] * 1000 - c[2]]
                a = dot(v, o)
                if a <= ext or a > lim:
                    continue
                if vlen(sub(v, mul(o, a))) > rlim:
                    continue
                ext, who = a, k
        if ext > 0.5:
            q = addv(c, mul(o, ext))
            if e == 0:
                pts[0] = q
            else:
                pts[-1] = q
        if who < 0:
            best_d = float("inf")
            for k, p in enumerate(parts):
                Q = p["geom"] and p["geom"].get("pos")
                if Q is None:
                    continue
                for i in range(0, len(Q), 3):
                    d = vlen([Q[i] * 1000 - c[0], Q[i + 1] * 1000 - c[1], Q[i + 2] * 1000 - c[2]])
                    if d < best_d and (p["kind"] != "pipe" or d < best_d - 1):
                        best_d, who = d, k
            if best_d > max(2 * R, 5):
                who = -1
        end_info.append({"part": who, "ext": ext})
    bends = [l for l in main["lk"] if l["kind"] == "curva"]
    rs = [l["Rb"] / (2 * R) for l in bends]
    rD = median(rs) if rs else 0
    if len(rs) > 1 and max(rs) - min(rs) > 0.05 * rD:
        vals = []
        for x in rs:
            s = fmt_mm(x * 2 * R)
            if s not in vals:
                vals.append(s)
        avisos.append("Curvas com raios diferentes (%s mm): usado o raio mediano %s mm." % (", ".join(vals), fmt_mm(rD * 2 * R)))
    developed = main["dev"] + end_info[0]["ext"] + end_info[1]["ext"]
    return {"pts": pts, "od": 2 * R, "t": t_med, "rD": rD, "developed": developed, "ends": end_info, "avisos": avisos}


# ------------------------------------------------------------------ isométrico
def rnd(v, d):
    r = round(v * 10 ** d) / 10 ** d
    if r == 0:
        r = 0
    return int(r) if float(r).is_integer() else r


def blank_end(balao):
    return {"balao": balao, "tag": "", "bra": False, "coords": True, "conn": {"tipo": "", "lib": "", "p": {}}}


def bom_of(leaves):
    rows = {}
    for l in leaves:
        desc0 = pick(l["props"], "desc") or " - ".join(l["name"].split(" - ")[1:]) or l["name"]
        mat, sec = pick(l["props"], "material"), pick(l["props"], "section")
        desc = " ".join(x for x in (desc0, sec if sec and sec not in desc0 else "", mat if mat and mat not in desc0 else "") if x)
        ref = pick(l["props"], "ref")
        key = (desc, ref)
        r = rows.get(key)
        if not r:
            r = rows[key] = {"desc": desc, "ref": ref, "nd": "", "n": 0, "m": 0.0, "pipe": kind_of(desc0) == "pipe"}
        r["n"] += 1
        r["m"] += length_m(pick(l["props"], "length"))
        if not r["nd"]:
            dn = re.search(r"\bDN\s*(\d+)", desc + " " + sec, re.I)
            od = size_from_props(l["props"])["od"]
            r["nd"] = dn.group(1) if dn else str(rnd(od, 1)) if od else ""
    return [{"item": str(i + 1), "desc": r["desc"].upper(), "nd": r["nd"], "ref": r["ref"],
             "len": "%.3f M" % r["m"] if r["pipe"] and r["m"] > 0 else str(r["n"])} for i, r in enumerate(rows.values())]


def spool_record(spool, geoms, modelo="", assinatura="", gerado=None):
    gerado = gerado or datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    avisos = []
    parts = []
    for k, l in enumerate(spool["leaves"]):
        desc = pick(l["props"], "desc") or l["name"]
        parts.append({"geom": geoms[k] if k < len(geoms) else None, "desc": desc, "kind": kind_of(desc), "leaf": l})
    missing = sum(1 for p in parts if not p["geom"])
    if missing:
        avisos.append("%d de %d peça(s) sem geometria legível." % (missing, len(parts)))
    size = size_from_props(spool["props"])
    if not size["od"]:
        for p in [q for q in parts if q["kind"] == "pipe"] + parts:
            s = size_from_props(p["leaf"]["props"])
            if s["od"]:
                size = s
                break
    cl = centerline(parts, size["od"])
    avisos += cl["avisos"]
    od = size["od"] or cl["od"]
    t = size["t"] or cl["t"]
    if size["t"] and cl["t"] and abs(size["t"] - cl["t"]) > 0.3:
        avisos.append("Espessura pelas propriedades %s mm, pela geometria %s mm." % (fmt_mm(size["t"]), fmt_mm(cl["t"])))
    kinds = {p["kind"] for p in parts}
    if "reducer" in kinds:
        avisos.append("O spool tem redução: o isométrico usa um diâmetro só.")
    if "tee" in kinds and not any(a.startswith("Ramal") for a in cl["avisos"]):
        avisos.append("O spool tem tê: confira se o ramal precisa de um isométrico próprio.")
    material = pick(spool["props"], "material") or next((pick(p["leaf"]["props"], "material") for p in parts
                                                          if p["kind"] == "pipe" and pick(p["leaf"]["props"], "material")), "")
    pts = cl["pts"]
    ends = {"ini": blank_end("1"), "fim": blank_end("2")}
    for e, w in enumerate(("ini", "fim")):
        info = cl["ends"][e]
        k = info["part"] if info else -1
        if k is None or k < 0:
            continue
        c = conn_of(parts[k]["desc"])
        ends[w]["conn"]["tipo"] = c["tipo"]
        ends[w]["tag"] = parts[k]["leaf"]["code"] if parts[k]["leaf"]["code"] != spool["id"] else ""
        if c["tipo"] == "bra":
            ends[w]["bra"] = True
        if c.get("aviso"):
            avisos.append("Ponta %s: %s." % ("inicial" if e == 0 else "final", c["aviso"]))
    props = dict(spool["props"])
    if material and not pick(props, "material"):
        props["Material"] = material
    sp = spool["props"]
    iso = {
        "header": {"item": spool["id"], "issue": pick(sp, "rev"), "line": spool["linha"], "idno": "", "wp": pick(sp, "wp"),
                   "tp": pick(sp, "tp"), "cat": "", "partName": spool["nome"], "partIssue": "", "date": "",
                   "paint": pick(sp, "paint"), "insul": pick(sp, "insul"), "program": "", "serial": "", "serialIssue": "",
                   "obs": "", "bendAlert": False},
        "bom": bom_of(spool["leaves"]),
        "od": rnd(od or 0, 2), "rD": rnd(cl["rD"], 3) if cl["rD"] else 2.5, "lmin": "",
        "start": {"x": rnd(pts[0][0] / 1000, 4), "y": rnd(pts[0][1] / 1000, 4), "z": rnd(pts[0][2] / 1000, 4)} if pts else {"x": "", "y": "", "z": ""},
        "segs": [{"src": "pt", "x": rnd(p[0], 1), "y": rnd(p[1], 1), "z": rnd(p[2], 1)} for p in pts[1:]] if len(pts) > 1
        else [{"src": "lg", "len": "", "ang": "", "to": ""}],
        "ends": ends,
        "opts": {"bendLabels": True, "legDims": True, "hatch": True, "ptNums": False, "ptCoords": False, "bendZ": True},
        "v": 4,
        "origem": {"spool": spool["id"], "modelo": modelo, "gerado": gerado, "espessura": rnd(t, 2) if t else "",
                   "material": material, "desenvolvido": rnd(cl["developed"] or 0, 1)},
    }
    return {"id": spool["id"], "nome": spool["nome"], "linha": spool["linha"], "bigrama": spool["bigrama"], "secao": spool["secao"],
            "modelo": modelo, "pvs": {"assinatura": assinatura, "nos": [spool["node"]] + [l["node"] for l in spool["leaves"]], "nomes": [spool["nome"]]},
            "props": props, "avisos": avisos, "iso": iso}


def spools_package(records, modelo="", programa="Visualizador PVS " + VERSION, gerado=None):
    gerado = gerado or datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    return {"formato": SPOOL_FORMAT, "versao": SPOOL_VERSION, "origem": {"modelo": modelo, "gerado": gerado, "programa": programa}, "spools": records}


# ------------------------------------------------------------------ modelo em disco
def model_tree(pvs_path):
    """Árvore no mesmo formato e ordem do visualizador (buildTree de viewer/lib/pvs.js)."""
    from build import flatten_tree
    p = PVS(pvs_path)
    comps = p.components
    roots = p.roots()
    root = roots[0] if roots else len(comps) - 1
    names, parents, part_of, ends, shapes, node_comp, _ = flatten_tree(comps, root)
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
    return {"names": names, "parent": parents, "part": part_of, "p0": p0, "p1": ends, "shapes": shapes,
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
    """{pos (m, lista plana), edges (índices em pos)} de um .ol: faces + arestas, vértices das arestas unidos."""
    from ol import load_ol
    mesh, _ = load_ol(path, with_edges=True)
    pos = []
    for (_, _), (ps, _, _) in mesh.groups.items():
        for a in ps:
            pos.extend(a.reshape(-1).tolist())
    edges, ix = [], {}
    for _, (pts, segs) in (mesh.edges or {}).items():
        local = []
        for p in pts.tolist():
            key = (round(p[0] * 1e5), round(p[1] * 1e5), round(p[2] * 1e5))
            i = ix.get(key)
            if i is None:
                i = ix[key] = len(pos) // 3
                pos.extend(p)
            local.append(i)
        for a, b in segs.tolist():
            if local[a] != local[b]:
                edges += [local[a], local[b]]
    return {"pos": pos, "edges": edges}


def export(pvs_path, out_path=None, filtro="", log=print):
    tree = model_tree(pvs_path)
    name = os.path.basename(pvs_path)
    sig = signature(name, tree["shapes"])
    spools = [s for s in find_spools(tree) if not filtro or filtro.lower() in s["id"].lower()]
    files = OLFiles(os.path.dirname(os.path.abspath(pvs_path)))
    gerado = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    recs = []
    for k, s in enumerate(spools):
        geoms = []
        for l in s["leaves"]:
            f = files.find(tree["shapes"][l["part"]])
            g = None
            if f:
                try:
                    g = part_geometry(f)
                except Exception as e:  # peça ilegível: segue sem ela (vai para os avisos)
                    log("  %s: %s" % (f, e))
            geoms.append(g)
        recs.append(spool_record(s, geoms, modelo=name, assinatura=sig, gerado=gerado))
        if (k + 1) % 25 == 0 or k + 1 == len(spools):
            log("spools: %d/%d" % (k + 1, len(spools)))
    pk = spools_package(recs, modelo=name, gerado=gerado)
    out_path = out_path or os.path.join(os.path.dirname(os.path.abspath(pvs_path)), "spools-%s.json" % re.sub(r"\.pvs$", "", name, flags=re.I))
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(pk, f, ensure_ascii=False, indent=1)
    warn = sum(1 for r in recs if r["avisos"])
    log("%d spool(s) em %s (%d com avisos)" % (len(recs), out_path, warn))
    return pk


def inspect(pvs_path, filtro="", n=30, log=print):
    """Mostra como a tubulação está no modelo: caminho na árvore, código, propriedades e peças."""
    tree = model_tree(pvs_path)
    names, parent = tree["names"], tree["parent"]
    spools = [s for s in find_spools(tree) if not filtro or filtro.lower() in s["id"].lower()]
    log("%d nós, %d peças; %d spool(s) com código de tubulação (XX5…)%s" % (
        len(names), len(tree["shapes"]), len(spools), " contendo '%s'" % filtro if filtro else ""))
    by_big = {}
    for s in spools:
        by_big[s["bigrama"]] = by_big.get(s["bigrama"], 0) + 1
    log("por bigrama: " + ", ".join("%s %d" % kv for kv in sorted(by_big.items())))
    tub = [i for i, nm in enumerate(names) if re.search("tubula", nm, re.I)]
    for i in tub[:5]:
        kids = [k for k in range(len(names)) if parent[k] == i]
        log("'%s' (nó %d): %d filhos: %s" % (names[i], i, len(kids), ", ".join(names[k] for k in kids[:15])))
    for s in spools[:n]:
        path = []
        p = parent[s["node"]]
        while p >= 0:
            path.append(names[p])
            p = parent[p]
        log("\n== %s  (nó %d; linha %s; seção %s)\n   caminho: %s" % (s["nome"], s["node"], s["linha"], s["secao"] or "-", " / ".join(reversed(path))))
        for k, v in s["props"].items():
            log("   %s = %s" % (k, v))
        for l in s["leaves"][:12]:
            log("   - peça %s [%s]: %s" % (l["name"], tree["shapes"][l["part"]], "; ".join("%s=%s" % kv for kv in l["props"].items())))
        if len(s["leaves"]) > 12:
            log("   … e mais %d peça(s)" % (len(s["leaves"]) - 12))


def main(argv=None):
    ap = argparse.ArgumentParser(description="Spools de tubulação de um modelo .pvs no formato do isométrico")
    ap.add_argument("pvs")
    ap.add_argument("-o", "--saida", help="arquivo .json (padrão: spools-<modelo>.json ao lado do .pvs)")
    ap.add_argument("--filtro", default="", help="só spools cujo código contém este texto")
    ap.add_argument("--inspecionar", action="store_true", help="mostra a árvore e as propriedades em vez de exportar")
    ap.add_argument("-n", type=int, default=30, help="quantos spools mostrar ao inspecionar")
    a = ap.parse_args(argv)
    if a.inspecionar:
        inspect(a.pvs, a.filtro, a.n)
    else:
        export(a.pvs, a.saida, a.filtro)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    main()

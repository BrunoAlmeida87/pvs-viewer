"""Tests of the Python readers on small files written here (no real model needed).

    python -m unittest discover -s tools -p "test_*.py"

The same cases as desktop/test/ol.test.js and pvs.test.js: a damaged file must stop with an error,
never loop forever or grow without end; a valid file must read as before.
"""
import json
import math
import os
import signal
import struct
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from build import flatten_tree  # noqa: E402
from ol import load_ol  # noqa: E402
import pvs_spools as SP  # noqa: E402


# ------------------------------------------------------------ a small .ol file, written by hand
def rec(tag, payload, kids=None):
    """Record: u32 word (tag, bit 24 = has children), i32 payload length, payload, children, end mark."""
    out = struct.pack("<Ii", tag | (0x1000000 if kids is not None else 0), len(payload)) + payload
    if kids is not None:
        out += b"".join(kids) + struct.pack("<Ii", 0, 0)
    return out


def f32(*v):
    return struct.pack("<%df" % len(v), *v)


def u32s(*v):
    return struct.pack("<%dI" % len(v), *v)


def ol_file(sections):
    """'DIV-OL07BL', 8 bytes, u32 section count, {u32 id, u32 offset} per section, the sections."""
    head = 22 + len(sections) * 8
    table, off = b"", head
    for sid, data in sections:
        table += struct.pack("<II", sid, off)
        off += len(data)
    return b"DIV-OL07BL" + bytes(8) + struct.pack("<I", len(sections)) + table + b"".join(d for _, d in sections)


# one red material; one face: a 1 x 1 m square on z = 0 (two triangles, normals +z); one edge
MATERIAL = rec(5, f32(0, 0, 0) + f32(1, 0, 0) + bytes(28) + f32(1))
POOL = rec(0x16, b"\x01" + struct.pack("<I", 4) + f32(0, 0, 0, 0, 0, 1) + f32(1, 0, 0, 0, 0, 1)
           + f32(1, 1, 0, 0, 0, 1) + f32(0, 1, 0, 0, 0, 1),
           [rec(0x17, b"", [rec(0x18, struct.pack("<ii", 0, -1), [rec(0x1B, u32s(0, 1, 2, 0, 2, 3))])])])
FACE = rec(0x0D, struct.pack("<i", 0), [POOL])
EDGES = rec(0x16, b"\x00" + struct.pack("<I", 2) + f32(0, 0, 0) + f32(1, 0, 0),
            [rec(0x17, b"", [rec(0x18, struct.pack("<ii", 0, -1), [rec(0x1D, u32s(0, 1))])])])


def negative(data):
    """The same record with its length made negative (it points back at its own header)."""
    return data[:4] + struct.pack("<i", -8) + data[8:]


class TimeLimit:
    """Fails instead of hanging when the block takes longer than `seconds` (Unix only)."""

    def __init__(self, seconds):
        self.seconds = seconds

    def __enter__(self):
        if hasattr(signal, "SIGALRM"):
            def stop(*_):
                raise TimeoutError("não terminou em %d s (laço infinito?)" % self.seconds)
            self.old = signal.signal(signal.SIGALRM, stop)
            signal.alarm(self.seconds)

    def __exit__(self, *exc):
        if hasattr(signal, "SIGALRM"):
            signal.alarm(0)
            signal.signal(signal.SIGALRM, self.old)


class OLReader(unittest.TestCase):
    def load(self, data):
        fd, path = tempfile.mkstemp(suffix=".ol")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            with TimeLimit(5):
                return load_ol(path, with_edges=True)
        finally:
            os.remove(path)

    def test_valid_file(self):
        mesh, _ = self.load(ol_file([(0, MATERIAL), (1, FACE), (2, EDGES)]))
        self.assertEqual(list(mesh.groups), [((1.0, 0.0, 0.0, 1.0), "")])
        pos, nrm, tris = mesh.groups[((1.0, 0.0, 0.0, 1.0), "")]
        self.assertEqual(tris[0].tolist(), [[0, 1, 2], [0, 2, 3]])
        self.assertEqual(sorted(mesh.edges), [""])
        self.assertEqual(mesh.edges[""][1].tolist(), [[0, 1]])

    def test_negative_length_is_an_error_not_a_loop(self):
        with self.assertRaisesRegex(ValueError, "corrompido"):
            self.load(ol_file([(0, MATERIAL), (1, negative(FACE)), (2, EDGES)]))

    def test_damaged_edges_keep_the_faces(self):
        mesh, _ = self.load(ol_file([(0, MATERIAL), (1, FACE), (2, negative(EDGES))]))
        self.assertEqual(len(mesh.groups), 1)
        self.assertEqual(mesh.edges, {})


class Tree(unittest.TestCase):
    @staticmethod
    def comp(name, kids=(), shape=None):
        return {"name": name, "shape": shape, "children": [{"comp": k} for k in kids]}

    def test_a_part_used_twice_appears_twice(self):
        c = self.comp
        names, parents, part_of, ends, shapes, node_comp, part_comp = flatten_tree(
            [c("L", shape="l.ol"), c("A", [0, 0]), c("R", [1])], 2)
        self.assertEqual(names, ["R", "A", "L", "L"])
        self.assertEqual(parents, [-1, 0, 1, 1])
        self.assertEqual(part_of, [-1, -1, 0, 1])
        self.assertEqual(ends, [2, 2, 1, 2])
        self.assertEqual(shapes, ["l.ol", "l.ol"])

    def test_cycles_and_bad_references_are_errors(self):
        c = self.comp
        with TimeLimit(5):
            for comps, root in (([c("A", [0])], 0), ([c("A", [1]), c("B", [0]), c("R", [0])], 2)):
                with self.assertRaisesRegex(ValueError, "contém a si mesmo"):
                    flatten_tree(comps, root)
            with self.assertRaisesRegex(ValueError, "inexistente"):
                flatten_tree([c("A", [7]), c("R", [0])], 1)
            with self.assertRaisesRegex(ValueError, "sem componentes"):
                flatten_tree([], 0)


# ------------------------------------------------------------ spools (os mesmos casos de desktop/test/spools.test.js)
# Como nos .ol: vértices da superfície e arestas do CAD (bordas circulares nas pontas dos trechos retos,
# costura do cilindro, cada aresta repetida com vértices próprios) e, opcionalmente, o fio (linha de centro).
# Em mm aqui; a malha sai em metros.
def _frame(d):
    t = [1, 0, 0] if abs(d[0]) < 0.9 else [0, 1, 0]
    u = SP.unit(SP.cross(d, t))
    return u, SP.cross(d, u)


class _Mesh:
    def __init__(self, dup=True):
        self.pos, self.edges, self.dup = [], [], dup

    def pt(self, p):
        self.pos += list(p)
        return len(self.pos) // 3 - 1

    def edge(self, a, b):
        for _ in range(2 if self.dup else 1):
            i, j = self.pt(a), self.pt(b)
            self.edges += [i, j]

    def circle(self, c, d, r, n):
        u, w = _frame(d)
        return [SP.addv(c, SP.addv(SP.mul(u, r * math.cos(2 * math.pi * k / n)), SP.mul(w, r * math.sin(2 * math.pi * k / n))))
                for k in range(n)]

    def ring(self, c, d, r, n, edge=True):
        P = self.circle(c, d, r, n)
        for p in P:
            self.pt(p)
        if edge:
            for k in range(n):
                self.edge(P[k], P[(k + 1) % n])
        return P

    def poly(self, P):
        for k in range(len(P) - 1):
            self.edge(P[k], P[k + 1])

    def done(self):
        return {"pos": [v / 1000 for v in self.pos], "edges": self.edges}


def _spool(V, R=7, Rb=35, n=16, wire=False, drop=(), dup=True, conn=(None, None), branch=None):
    sub, add, mul, dot, unit = SP.sub, SP.addv, SP.mul, SP.dot, SP.unit
    m, ends, wp = _Mesh(dup), [V[0]], [V[0]]
    for k in range(1, len(V) - 1):
        d1, d2 = unit(sub(V[k], V[k - 1])), unit(sub(V[k + 1], V[k]))
        th = math.acos(max(-1, min(1, dot(d1, d2))))
        T = Rb * math.tan(th / 2)
        A, B = sub(V[k], mul(d1, T)), add(V[k], mul(d2, T))
        ends += [A, B]
        nn = unit(sub(d2, mul(d1, dot(d1, d2))))
        C = add(A, mul(nn, Rb))
        for s in range(9):
            a = th * s / 8
            p = add(C, add(mul(nn, -Rb * math.cos(a)), mul(d1, Rb * math.sin(a))))
            tan = unit(add(mul(d1, math.cos(a)), mul(nn, math.sin(a))))
            if 0 < s < 8:
                m.ring(p, tan, R, n, False)
            wp.append(p)
    ends.append(V[-1])
    wp.append(V[-1])
    for k in range(0, len(ends), 2):
        a, b = ends[k], ends[k + 1]
        d = unit(sub(b, a))
        Pa, Pb = m.ring(a, d, R, n, k not in drop), m.ring(b, d, R, n, k + 1 not in drop)
        m.edge(Pa[0], Pb[0])
    if wire:
        m.poly(wp)
    if branch:
        leg, L = branch
        a, b = ends[2 * leg], ends[2 * leg + 1]
        u, _ = _frame(unit(sub(b, a)))
        mid = mul(add(a, b), 0.5)
        s1 = add(mid, mul(u, L))
        m.ring(add(mid, mul(u, R)), u, R, n)
        m.ring(s1, u, R, n)
        if wire:
            m.poly([mid, s1])
    for e in (0, 1):
        kind = conn[e]
        if not kind:
            continue
        c = V[0] if e == 0 else V[-1]
        o = unit(sub(V[0], V[1]) if e == 0 else sub(V[-1], V[-2]))
        at = lambda a: add(c, mul(o, a))  # noqa: E731
        if kind == "porca":
            m.ring(at(-8), o, 1.3 * R, n)
            m.ring(at(2), o, 1.3 * R, n)
            for a in (4, 18):
                H = m.circle(at(a), o, (24.8 / 7) * R / math.sqrt(3), 6)
                m.poly(H + [H[0]])
            m.ring(at(22), o, 0.7 * R, n)
        elif kind == "so":
            m.ring(at(-12), o, 3.5 * R, n)
            m.ring(at(3), o, 3.5 * R, n)
            m.ring(at(3), o, 1.1 * R, n)
        elif kind == "wn":
            m.ring(at(5), o, 1.5 * R, n)
            m.ring(at(20), o, 3.5 * R, n)
            m.ring(at(35), o, 3.5 * R, n)
        elif kind == "pescoco":  # como no SBR: pescoço com o Ø do tubo da solda até 15 mm, cone, face a 59 mm
            m.ring(at(15), o, R, n)
            m.ring(at(33), o, 1.2 * R, n)
            m.ring(at(33), o, 2 * R, n)
            m.ring(at(59), o, 2 * R, n)
            m.ring(at(59), o, 1.4 * R, n)
    return m.done()


def _near(got, want, tol=0.05):
    return len(got) == len(want) and all(abs(v - w) <= tol for p, q in zip(got, want) for v, w in zip(p, q))


def _same_line(got, want, tol=0.05):
    return _near(got, want, tol) or _near(got, want[::-1], tol)


def _sbr_tree():
    names = ["SBR", "SEÇÃO 4", "TUBULAÇÃO", "SMB-0S04-OUT-1108 - Fitting of rigid piping bundle", "LPR-DV50103Y1 - LPR-DV50103Y1",
             "SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION", "SMB-SP0022125 - PIPING WELDING",
             "SMB-P0137237 - P235GH REDUCER OD38X2,6/26,9X2", "LPR-DT20003 - BOMBA"]
    vals = [names[4], "LPR/LPR-DV50103Y1", names[5], "PRODUIT/SMB-P4161453", names[7], "PRODUIT/SMB-P0137237"]
    return {"names": names, "parent": [-1, 0, 1, 2, 3, 4, 4, 4, 0], "part": [-1, -1, -1, -1, -1, 0, -1, 1, 2],
            "props": {"keys": ["libelle", "part_objectid"], "vals": vals, "start": [0, 0, 0, 0, 0, 2, 4, 4, 6, 6],
                      "kv": [0, 0, 1, 1, 0, 2, 1, 3, 0, 4, 1, 5]}}


class Spools(unittest.TestCase):
    def test_elbow(self):
        V = [[1000, 2000, 3000], [1400, 2000, 3000], [1400, 2300, 3000]]
        cl = SP.centerline(_spool(V))
        self.assertEqual(cl["avisos"], [])
        self.assertTrue(_same_line(cl["pts"], V), cl["pts"])
        self.assertAlmostEqual(cl["od"], 14, delta=0.01)
        self.assertAlmostEqual(cl["rD"], 2.5, delta=0.001)
        self.assertAlmostEqual(cl["developed"], 400 + 300 - 2 * 35 + 35 * math.pi / 2, delta=0.5)
        self.assertEqual([e["conn"] for e in cl["ends"]], ["", ""])

    def test_thin_octagon_no_duplicates(self):
        V = [[0, 0, 0], [0, 300, 0], [0, 300, 250], [200, 300, 250]]
        cl = SP.centerline(_spool(V, R=5.1, Rb=25, n=8, dup=False))
        self.assertEqual(cl["avisos"], [])
        self.assertTrue(_same_line(cl["pts"], V), cl["pts"])
        self.assertAlmostEqual(cl["od"], 10.2, delta=0.01)

    def test_wire_bridges_missing_ring(self):
        V = [[0, 0, 0], [500, 0, 0], [500, 400, 0], [500, 400, 300], [900, 800, 300]]
        sem = SP.centerline(_spool(V, R=18, Rb=90, drop=(3,)))
        self.assertTrue(any(a.startswith("Ramal") or "cobre" in a for a in sem["avisos"]), sem["avisos"])
        cl = SP.centerline(_spool(V, R=18, Rb=90, drop=(3,), wire=True))
        self.assertEqual(cl["avisos"], [])
        self.assertTrue(_same_line(cl["pts"], V, 0.1), cl["pts"])
        self.assertAlmostEqual(cl["rD"], 2.5, delta=0.001)

    def test_end_connections(self):
        V = [[0, 0, 0], [300, 0, 0], [300, 0, 200]]
        a = SP.centerline(_spool(V, conn=("porca", "so")))
        self.assertTrue(_same_line(a["pts"], V))
        ini, fim = a["ends"] if _near(a["pts"], V) else a["ends"][::-1]
        self.assertEqual(ini["conn"], "bra")
        self.assertAlmostEqual(ini["sextavado"], 24.8, delta=0.1)
        self.assertAlmostEqual(ini["avanco"], 22, delta=0.1)
        self.assertTrue(_near([ini["c"]], [V[0]], 0.01))
        self.assertEqual(fim["conn"], "flSO")
        self.assertAlmostEqual(fim["diametro"], 49, delta=0.1)
        b = SP.centerline(_spool(V, R=12.5, Rb=50, conn=(None, "wn")))
        ini, fim = b["ends"] if _near(b["pts"], V, 0.1) else b["ends"][::-1]
        self.assertEqual((ini["conn"], fim["conn"]), ("", "flWN"))
        self.assertEqual(a["avisos"], [])

    def test_weld_neck_flange(self):
        V = [[0, 0, 0], [1000, 0, 0], [1000, 0, 600]]
        geom = _spool(V, R=36.5, Rb=208, conn=("pescoco", "pescoco"))
        cl = SP.centerline(geom)
        self.assertTrue(_same_line(cl["pts"], V, 0.1), cl["pts"])
        self.assertEqual([(e["conn"], round(e["avanco"])) for e in cl["ends"]], [("flWN", 59), ("flWN", 59)])
        want = 1000 + 600 - 2 * 208 + 208 * math.pi / 2
        self.assertAlmostEqual(cl["developed"], want, delta=0.5)
        iso = SP.spool_record(SP.find_spools(_sbr_tree())[0], geom, gerado="x")["iso"]
        pts = [[iso["start"][k] * 1000 for k in "xyz"]] + [[p["x"], p["y"], p["z"]] for p in iso["segs"]]
        self.assertTrue(_near(pts, [[-59, 0, 0], V[1], [1000, 0, 659]], 0.1), pts)  # começa pela ponta mais baixa
        self.assertEqual([(iso["ends"][w]["conn"]["tipo"], iso["ends"][w]["conn"]["p"]["A"]) for w in ("ini", "fim")],
                         [("flWN", 59), ("flWN", 59)])
        self.assertEqual([iso["balaoTubo"], iso["ends"]["ini"]["balao"], iso["ends"]["fim"]["balao"]], ["1", "2", "2"])
        self.assertEqual(iso["bom"][0]["len"], "%.3f M" % (want / 1000))
        for W in (V, V[::-1]):  # desenhado num sentido ou no outro, começa pela ponta mais baixa
            c2 = SP.centerline(_spool(W, R=36.5, Rb=208, conn=("pescoco", "pescoco")))
            self.assertTrue(_near(c2["pts"], V, 0.1), c2["pts"])

    def test_tee_branch_goes_to_warnings(self):
        V = [[0, 0, 0], [800, 0, 0], [800, 0, 300]]
        cl = SP.centerline(_spool(V, R=12.5, Rb=50, wire=True, branch=(0, 150)))
        self.assertTrue(_same_line(cl["pts"], V, 0.1), cl["pts"])
        self.assertEqual(len([a for a in cl["avisos"] if a.startswith("Ramal")]), 1, cl["avisos"])

    def test_no_tube(self):
        cl = SP.centerline({"pos": [0, 0, 0, 1, 0, 0, 0, 1, 0], "edges": [0, 1, 1, 2]})
        self.assertEqual(cl["pts"], [])
        self.assertTrue(cl["avisos"][0].startswith("Não foi possível"))
        self.assertIn("sem geometria", SP.centerline(None)["avisos"][0])

    def test_find_spools_sbr(self):
        self.assertEqual(SP.code_of("PRODUIT/SMB-P4161453", "x"), "SMB-P4161453")
        self.assertEqual(SP.code_of("", "LPR-EW50016M2 - LPR-EW50016M2"), "LPR-EW50016M2")
        self.assertEqual(SP.item_of("SMB-P4161453"), "P4161453")
        self.assertEqual(SP.line_bigrama("LPR-DV50103Y1"), "DV")
        self.assertEqual(SP.line_bigrama("LPR-DT20003"), "")
        sp = SP.find_spools(_sbr_tree())
        self.assertEqual(len(sp), 1)
        s = sp[0]
        self.assertEqual([s["id"], s["item"], s["linha"], s["bigrama"], s["secao"], s["node"], s["part"]],
                         ["SMB-P4161453", "P4161453", "LPR-DV50103Y1", "DV", "SEÇÃO 4", 5, 0])
        self.assertEqual(s["props"], {"pacote": "SMB-0S04-OUT-1108 - Fitting of rigid piping bundle", "grupo": "TUBULAÇÃO",
                                      "libelle": "SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION",
                                      "part_objectid": "PRODUIT/SMB-P4161453"})
        self.assertEqual(s["outras"], ["SMB-P0137237 - P235GH REDUCER OD38X2,6/26,9X2"])
        self.assertEqual(len(SP.find_spools(_sbr_tree(), [4])), 1)
        self.assertEqual(len(SP.find_spools(_sbr_tree(), [8])), 0)

    def test_record_and_package(self):
        s = SP.find_spools(_sbr_tree())[0]
        V = [[52000, 1100, 5360], [52300, 1100, 5360], [52300, 1500, 5360]]
        rec = SP.spool_record(s, _spool(V, R=18, Rb=90, conn=("porca", None)), modelo="SBR.pvs",
                              assinatura="SBR.pvs:3:abc", gerado="2026-12-15T00:00:00Z")
        iso = rec["iso"]
        self.assertEqual([rec["id"], rec["linha"], rec["bigrama"], rec["secao"], rec["modelo"]],
                         ["SMB-P4161453", "LPR-DV50103Y1", "DV", "SEÇÃO 4", "SBR.pvs"])
        self.assertEqual(rec["pvs"], {"assinatura": "SBR.pvs:3:abc", "nos": [5], "nomes": ["SMB-P4161453 - PIPING SPOOL DEFINED BY INTEGRATION"]})
        self.assertEqual([iso["header"][k] for k in ("item", "line", "idno")], ["P4161453", "LPR-DV50103Y1", "DV50103Y1"])
        self.assertEqual((iso["od"], iso["rD"], iso["v"]), (36, 2.5, 4))
        pts = [[iso["start"][k] * 1000 for k in "xyz"]] + [[p["x"], p["y"], p["z"]] for p in iso["segs"]]
        self.assertTrue(all(p["src"] == "pt" for p in iso["segs"]))
        VB = [[51992, 1100, 5360], V[1], V[2]]  # brasagem OD36: a ponta fica 8 mm além do fim do tubo (BRA_A)
        self.assertTrue(_same_line(pts, VB, 0.1), pts)
        # raio de cada curva no começo do trecho seguinte (mm); o primeiro trecho não tem curva
        self.assertEqual([p.get("r") for p in iso["segs"]], [None, 90])
        ini, fim = (iso["ends"]["ini"], iso["ends"]["fim"]) if _near(pts, VB, 0.1) else (iso["ends"]["fim"], iso["ends"]["ini"])
        self.assertEqual((ini["conn"]["tipo"], ini["bra"], fim["conn"]["tipo"], ini["tag"]), ("bra", False, "", ""))
        self.assertEqual(ini["conn"]["p"], {"A": 8.0})
        L = 300 + 400 - 2 * 90 + 90 * math.pi / 2
        self.assertEqual([(b["item"], b["desc"], b["len"]) for b in iso["bom"]],
                         [("1", "TUBO OD36", "%.3f M" % (L / 1000)), ("2", "CONECTOR COM PORCA (BRASAGEM) OD36 (PELA GEOMETRIA)", "1")])
        self.assertEqual(len(iso["origem"]["pontas"]), 2)
        self.assertEqual(iso["origem"]["curvas"], [{"raio": 90, "angulo": 90}])
        self.assertTrue(any(a.startswith("Peça separada na mesma linha: SMB-P0137237") for a in rec["avisos"]))
        self.assertTrue(any("conector com porca sextavada" in a for a in rec["avisos"]))
        pk = SP.spools_package([rec], modelo="SBR.pvs", gerado="x")
        self.assertEqual(list(pk), ["formato", "versao", "origem", "spools"])
        self.assertEqual((pk["formato"], pk["versao"]), ("isometrico-spools", 1))
        vazio = SP.spool_record(s, None, modelo="SBR.pvs")
        self.assertEqual(vazio["iso"]["segs"], [{"src": "lg", "len": "", "ang": "", "to": ""}])
        self.assertTrue(any("sem geometria" in a for a in vazio["avisos"]))

    def test_number_format(self):
        self.assertEqual(SP.fmt_mm(52035.44), "52.035,4")
        self.assertEqual(SP.fmt_mm(14.0), "14")
        self.assertEqual(SP.fmt_mm(-1234.56), "-1.234,6")
        self.assertEqual(SP.rnd(2.345, 2), 2.35)

    def test_signature_matches_the_viewer(self):
        # app.modelSignature de ["a.ol", "ç.ol"] com o nome "M.pvs" (calculado no visualizador)
        self.assertEqual(SP.signature("M.pvs", ["a.ol", "ç.ol"]), "M.pvs:2:%x" % _fnv("a.olç.ol"))


def _fnv(s):
    h = 2166136261
    for ch in s:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


# ------------------------------------------------------------ paridade com o visualizador (JS)
FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tests", "fixtures", "spools-paridade.json")


def _differences(js, py, path="", out=None):
    """Diferenças entre o registro do JS e o do Python: textos e estrutura iguais, números até 1e-6 relativo."""
    out = [] if out is None else out
    if isinstance(js, dict) and isinstance(py, dict):
        for k in sorted(set(js) | set(py)):
            if k not in js or k not in py:
                out.append(f"{path}.{k}: só no {'JS' if k in js else 'Python'}")
            else:
                _differences(js[k], py[k], f"{path}.{k}", out)
    elif isinstance(js, list) and isinstance(py, list):
        if len(js) != len(py):
            out.append(f"{path}: {len(js)} itens no JS, {len(py)} no Python")
        for i, (a, b) in enumerate(zip(js, py)):
            _differences(a, b, f"{path}[{i}]", out)
    elif isinstance(js, (int, float)) and isinstance(py, (int, float)) and not isinstance(js, bool) and not isinstance(py, bool):
        if abs(js - py) > 1e-6 * max(1.0, abs(js)):
            out.append(f"{path}: JS {js}, Python {py}")
    elif js != py:
        out.append(f"{path}: JS {js!r}, Python {py!r}")
    return out


class SpoolsParity(unittest.TestCase):
    """tools/pvs_spools.py tem de dar o mesmo registro que viewer/lib/spools.js nas malhas de
    tests/fixtures/spools-paridade.json (gerado por desktop/test/helpers/make-spool-fixture.js)."""

    def test_same_record_as_the_viewer(self):
        with open(FIXTURE, encoding="utf-8") as f:
            doc = json.load(f)
        spool = SP.find_spools(doc["tree"])[0]
        o = doc["options"]
        self.assertGreaterEqual(len(doc["cases"]), 9)
        for case in doc["cases"]:
            with self.subTest(case["name"]):
                rec = SP.spool_record(spool, case["geom"], modelo=o["modelo"], assinatura=o["assinatura"], gerado=o["gerado"])
                diffs = _differences(case["record"], rec)
                self.assertEqual(diffs, [], "\n".join(diffs[:20]))


if __name__ == "__main__":
    unittest.main()

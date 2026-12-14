"""Tests of the Python readers on small files written here (no real model needed).

    python -m unittest discover -s tools -p "test_*.py"

The same cases as desktop/test/ol.test.js and pvs.test.js: a damaged file must stop with an error,
never loop forever or grow without end; a valid file must read as before.
"""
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
NR = 24
R_, T_ = 0.03015, 0.0039  # Ø 60,3 x 3,9 mm


def _frame(d):
    t = [1, 0, 0] if abs(d[0]) < 0.9 else [0, 1, 0]
    u = SP.unit(SP.cross(d, t))
    return u, SP.cross(d, u)


class _Mesh:
    def __init__(self):
        self.pos, self.edges = [], []

    def ring(self, c, d, r, edge):
        u, w = _frame(d)
        b = len(self.pos) // 3
        for k in range(NR):
            a = 2 * math.pi * k / NR
            self.pos += SP.addv(c, SP.addv(SP.mul(u, r * math.cos(a)), SP.mul(w, r * math.sin(a))))
        if edge:
            for k in range(NR):
                self.edges += [b + k, b + (k + 1) % NR]
        return b

    def done(self):
        return {"pos": self.pos, "edges": self.edges}


def _pipe(a, b, R=R_, T=T_):
    m, d = _Mesh(), SP.unit(SP.sub(b, a))
    for c in (a, b):
        m.ring(c, d, R, True)
        m.ring(c, d, R - T, True)
    return m.done()


def _bend(T1, K, T2, R=R_, T=T_, steps=8):
    m = _Mesh()
    d1, d2 = SP.unit(SP.sub(K, T1)), SP.unit(SP.sub(T2, K))
    n = SP.unit(SP.sub(d2, SP.mul(d1, SP.dot(d1, d2))))
    th = math.acos(max(-1, min(1, SP.dot(d1, d2))))
    Rb = SP.vlen(SP.sub(K, T1)) / math.tan(th / 2)
    C = SP.addv(T1, SP.mul(n, Rb))
    for s in range(steps + 1):
        a = th * s / steps
        p = SP.addv(C, SP.addv(SP.mul(n, -Rb * math.cos(a)), SP.mul(d1, Rb * math.sin(a))))
        tan = SP.unit(SP.addv(SP.mul(d1, math.cos(a)), SP.mul(n, math.sin(a))))
        edge = s in (0, steps)
        m.ring(p, tan, R, edge)
        if edge:
            m.ring(p, tan, R - T, True)
    return m.done()


def _flange(a, d, L, Rf, R=R_, T=T_):
    m, f = _Mesh(), SP.addv(a, SP.mul(d, L))
    m.ring(a, d, R, True)
    m.ring(SP.addv(a, SP.mul(d, L * 0.6)), d, Rf, True)
    m.ring(f, d, Rf, True)
    m.ring(f, d, R - T, True)
    return m.done()


def _route(V, Rb):
    parts, a = [], V[0]
    for k in range(1, len(V) - 1):
        d1, d2 = SP.unit(SP.sub(V[k], V[k - 1])), SP.unit(SP.sub(V[k + 1], V[k]))
        T = Rb * math.tan(math.acos(max(-1, min(1, SP.dot(d1, d2)))) / 2)
        T1, T2 = SP.sub(V[k], SP.mul(d1, T)), SP.addv(V[k], SP.mul(d2, T))
        parts += [{"geom": _pipe(a, T1), "kind": "pipe", "desc": "TUBO"}, {"geom": _bend(T1, V[k], T2), "kind": "elbow", "desc": "CURVA"}]
        a = T2
    parts.append({"geom": _pipe(a, V[-1]), "kind": "pipe", "desc": "TUBO"})
    return parts


class Spools(unittest.TestCase):
    def close(self, got, want, tol=0.002):
        g = [[v / 1000 for v in p] for p in got]

        def ok(w):
            return len(g) == len(w) and all(abs(v - w[i][k]) < tol for i, p in enumerate(g) for k, v in enumerate(p))
        self.assertTrue(ok(want) or ok(list(reversed(want))), g)

    def test_bend_and_flange(self):
        Rb = 3 * R_
        parts = [{"geom": _pipe([0, 0, 0], [1 - Rb, 0, 0]), "kind": "pipe", "desc": "TUBO"},
                 {"geom": _bend([1 - Rb, 0, 0], [1, 0, 0], [1, Rb, 0]), "kind": "elbow", "desc": "CURVA"},
                 {"geom": _pipe([1, Rb, 0], [1, 0.9, 0]), "kind": "pipe", "desc": "TUBO"},
                 {"geom": _flange([1, 0.9, 0], [0, 1, 0], 0.1, 0.0825), "kind": "flange", "desc": 'FLANGE WN 2" 150#'}]
        cl = SP.centerline(parts)
        self.assertEqual(cl["avisos"], [])
        self.assertAlmostEqual(cl["od"], 60.3, delta=0.1)
        self.assertAlmostEqual(cl["t"], 3.9, delta=0.1)
        self.assertAlmostEqual(cl["rD"], 1.5, delta=0.01)
        self.close(cl["pts"], [[0, 0, 0], [1, 0, 0], [1, 1, 0]])
        far = 1 if cl["pts"][0][1] < 500 else 0
        self.assertEqual(cl["ends"][far]["part"], 3)

    def test_tee_branch_goes_to_warnings(self):
        C = 0.0635
        tee = _Mesh()
        for c, d in (([-C, 0, 0], [1, 0, 0]), ([C, 0, 0], [1, 0, 0]), ([0, C, 0], [0, 1, 0])):
            tee.ring(c, d, R_, True)
            tee.ring(c, d, R_ - T_, True)
        parts = [{"geom": _pipe([-1, 0, 0], [-C, 0, 0]), "kind": "pipe", "desc": "TUBO"},
                 {"geom": tee.done(), "kind": "tee", "desc": "TE"},
                 {"geom": _pipe([C, 0, 0], [1, 0, 0]), "kind": "pipe", "desc": "TUBO"},
                 {"geom": _pipe([0, C, 0], [0, 0.4, 0]), "kind": "pipe", "desc": "TUBO"}]
        cl = SP.centerline(parts)
        self.close(cl["pts"], [[-1, 0, 0], [1, 0, 0]])
        self.assertEqual(len(cl["avisos"]), 1)
        self.assertTrue(cl["avisos"][0].startswith("Ramal"))

    def test_straight_without_edges(self):
        g = _pipe([0, 0, 1], [0, 0, 3])
        g["edges"] = []
        cl = SP.centerline([{"geom": g, "kind": "pipe", "desc": "TUBO"}], od=60.3)
        self.close(cl["pts"], [[0, 0, 1], [0, 0, 3]], tol=0.001)

    def test_3d_route_and_expansion_loop(self):
        for V in ([[0, 0, 0], [1, 0, 0], [1, 1, 0], [1, 1, 1.2], [2, 2, 1.2]],
                  [[0, 0, 0], [1, 0, 0], [1, 0, 0.6], [1.5, 0, 0.6], [1.5, 0, 0], [2.5, 0, 0]]):
            cl = SP.centerline(_route(V, 3 * R_))
            self.assertEqual(cl["avisos"], [])
            self.close(cl["pts"], V)
            self.assertAlmostEqual(cl["rD"], 1.5, delta=0.01)

    def test_tree_props_bom_and_package(self):
        self.assertEqual(SP.code_of("LPR/LPR-EW50012", "x"), "LPR-EW50012")
        self.assertEqual(SP.pipe_bigrama("DV5123"), "DV")
        self.assertEqual(SP.pipe_bigrama("LPR-DT20003"), "")
        self.assertEqual(SP.size_from_props({"Section": "TUBE 60,3 x 3,91"}), {"od": 60.3, "t": 3.91})
        self.assertEqual(SP.conn_of('FLANGE SLIP-ON 2"')["tipo"], "flSO")
        names = ["Modelo", "Tubulações", "Seção 1", "EW5001", "EW5001-01", "EW5001-01 - TUBO", "EW5001-01 - FLANGE",
                 "DV5123 - TUBO", "LPR-DT20003 - BOMBA"]
        tree = {"names": names, "parent": [-1, 0, 1, 2, 3, 4, 4, 2, 0], "part": [-1, -1, -1, -1, -1, 0, 1, 2, 3],
                "p0": [0, 0, 0, 0, 0, 0, 1, 2, 3], "p1": [4, 3, 3, 2, 2, 1, 2, 3, 4],
                "props": {"keys": ["Description", "Section", "Material", "Length"],
                          "vals": ["TUBO AÇO CARBONO", "60,3 x 3,91", "A106 GR.B", "1.9", 'FLANGE WN 2" 150#'],
                          "kv": [0, 0, 1, 1, 2, 2, 3, 3, 0, 4, 2, 2], "start": [0, 0, 0, 0, 0, 0, 4, 6, 6, 6]}}
        sp = SP.find_spools(tree)
        self.assertEqual([(s["id"], s["linha"], s["secao"], s["bigrama"], len(s["leaves"])) for s in sp],
                         [("EW5001-01", "EW5001", "Seção 1", "EW", 2), ("DV5123", "DV5123", "Seção 1", "DV", 1)])
        self.assertEqual([s["id"] for s in SP.find_spools(tree, nodes=[7])], ["DV5123"])
        rec = SP.spool_record(sp[0], [_pipe([0, 0, 0], [0.9, 0, 0]), _flange([0.9, 0, 0], [1, 0, 0], 0.1, 0.0825)],
                              modelo="SBR.pvs", assinatura="SBR.pvs:4:abc", gerado="x")
        self.assertEqual(rec["avisos"], [])
        iso = rec["iso"]
        self.assertEqual(iso["od"], 60.3)
        self.assertEqual(iso["origem"]["espessura"], 3.91)
        self.assertEqual(iso["start"], {"x": 0, "y": 0, "z": 0})
        self.assertEqual(iso["segs"], [{"src": "pt", "x": 1000, "y": 0, "z": 0}])
        self.assertEqual((iso["ends"]["ini"]["conn"]["tipo"], iso["ends"]["fim"]["conn"]["tipo"]), ("", "flWN"))
        self.assertEqual([(b["item"], b["desc"], b["len"]) for b in iso["bom"]],
                         [("1", "TUBO AÇO CARBONO 60,3 X 3,91 A106 GR.B", "1.900 M"), ("2", 'FLANGE WN 2" 150# A106 GR.B', "1")])
        self.assertEqual(rec["pvs"], {"assinatura": "SBR.pvs:4:abc", "nos": [4, 5, 6], "nomes": ["EW5001-01"]})
        self.assertEqual(SP.spools_package([rec], modelo="SBR.pvs")["formato"], "isometrico-spools")

    def test_signature_matches_the_viewer(self):
        # app.modelSignature de ["a.ol", "ç.ol"] com o nome "M.pvs" (calculado no visualizador)
        self.assertEqual(SP.signature("M.pvs", ["a.ol", "ç.ol"]), "M.pvs:2:%x" % _fnv("a.olç.ol"))


def _fnv(s):
    h = 2166136261
    for ch in s:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


if __name__ == "__main__":
    unittest.main()

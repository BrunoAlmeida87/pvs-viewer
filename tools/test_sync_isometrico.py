"""tools/sync_isometrico.py: os ajustes da cópia do isométrico (three.js local, sem manifesto nem service worker
próprios, ícone do visualizador) se aplicam uma vez cada, e uma página que mudou para de forma clara."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import sync_isometrico as S  # noqa: E402

UPSTREAM = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-192.png">
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
} }
</script>
</head>
<body>
<script type="module">
const x = 1;
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
</script>
</body>
</html>
"""


class Sync(unittest.TestCase):
    def test_adapts_the_copy(self):
        out = S.adapt(UPSTREAM, "abc1234 2026-12-01")
        self.assertIn("(commit abc1234 2026-12-01)", out.splitlines()[1])
        self.assertIn('"three": "../vendor/three.module.min.js"', out)
        self.assertIn('"three/addons/": "../vendor/addons/"', out)
        self.assertIn('href="../icon-192.png"', out)
        self.assertNotIn("manifest", out)
        self.assertNotIn("serviceWorker", out)

    def test_a_changed_page_stops(self):
        with self.assertRaises(SystemExit):
            S.adapt(UPSTREAM.replace('<link rel="apple-touch-icon" href="icon-192.png">', ""))

    def test_the_copy_in_the_repository_is_adapted(self):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "viewer", "isometrico", "index.html")
        with open(path, encoding="utf-8") as f:
            html = f.read()
        self.assertNotIn("https://cdn", html)
        self.assertNotIn('rel="manifest"', html)
        self.assertIn('href="../icon-192.png"', html)


if __name__ == "__main__":
    unittest.main()

"""Copia o Isométrico (github.com/BrunoAlmeida87/isometrico, fork do sistema do Vladimir Gianotti) para
viewer/isometrico/, onde ele abre como a aba "Isométrico" do visualizador.

Uso:
    python tools/sync_isometrico.py [pasta do isometrico]     (padrão: ../isometrico)

Ajustes feitos na cópia, para ela funcionar dentro do visualizador (no site, no celular e no .exe):
  * o three.js vem da pasta vendor/ do visualizador, e não da internet (o .exe só aceita os próprios scripts);
  * sem manifesto nem service worker próprios: o do visualizador já guarda a página para abrir sem internet.
"""
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DST = os.path.join(HERE, "..", "viewer", "isometrico")


def source_commit(src):
    """Commit do repositório do isométrico copiado (vazio se não for um repositório git)."""
    try:
        out = subprocess.run(["git", "-C", src, "log", "-1", "--format=%h %cs"], capture_output=True, text=True, check=True).stdout.strip()
        dirty = subprocess.run(["git", "-C", src, "status", "--porcelain", "index.html"], capture_output=True, text=True).stdout.strip()
        return out + (" + alterações não commitadas" if dirty else "")
    except (OSError, subprocess.CalledProcessError):
        return ""


def adapt(html, commit=""):
    rules = [
        # three.js local, o mesmo do visualizador
        (r'"three":\s*"https://[^"]+/three\.module\.js"', '"three": "../vendor/three.module.min.js"'),
        (r'"three/addons/":\s*"https://[^"]+/examples/jsm/"', '"three/addons/": "../vendor/addons/"'),
        # o manifesto e o service worker são os do visualizador
        (r'\s*<link rel="manifest"[^>]*>', ""),
        (r'\nif \("serviceWorker" in navigator[^\n]*', ""),
        # o ícone grande é o do visualizador (o isometrico/ só tem o icon.svg)
        (r'<link rel="apple-touch-icon" href="icon-192\.png">', '<link rel="apple-touch-icon" href="../icon-192.png">'),
    ]
    for pat, rep in rules:
        html, n = re.subn(pat, rep, html)
        if n != 1:
            raise SystemExit(f"isometrico/index.html mudou: o ajuste {pat!r} não se aplica mais")
    origin = f" (commit {commit})" if commit else ""
    head = f"<!-- Cópia de github.com/BrunoAlmeida87/isometrico{origin} feita por tools/sync_isometrico.py: não edite aqui. -->\n"
    return html.replace("<!DOCTYPE html>", "<!DOCTYPE html>\n" + head, 1) if html.startswith("<!DOCTYPE html>") else head + html


def main():
    src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "isometrico"))
    with open(os.path.join(src, "index.html"), encoding="utf-8") as f:
        html = adapt(f.read(), source_commit(src))
    os.makedirs(DST, exist_ok=True)
    with open(os.path.join(DST, "index.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    for name in ("icon.svg",):
        shutil.copyfile(os.path.join(src, name), os.path.join(DST, name))
    print("isometrico copiado de", src, "para", os.path.abspath(DST))


if __name__ == "__main__":
    main()

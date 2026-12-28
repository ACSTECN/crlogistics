"""Servidor local que imita o Netlify para testar a LP.
- URLs sem .html (/obrigado -> obrigado.html), 404.html para o resto
- aplica os headers do dist/_headers (inclusive a CSP)
- aceita POST dos formulários e grava em ferramentas/envios.log
  FALHAR=1 no ambiente faz todo POST responder 500 (para testar a mensagem de erro)
Uso: python ferramentas/servidor_teste.py [porta]
"""
import os, sys, urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent / "dist"
LOG = Path(__file__).resolve().parent / "envios.log"

def ler_headers():
    regras, atual = [], None
    for linha in (DIST / "_headers").read_text(encoding="utf-8").splitlines():
        if not linha.strip(): continue
        if not linha.startswith(" "):
            atual = (linha.strip(), []); regras.append(atual)
        else:
            k, v = linha.strip().split(":", 1); atual[1].append((k.strip(), v.strip()))
    return regras

def casa(padrao, caminho):
    return caminho.startswith(padrao[:-1]) if padrao.endswith("*") else caminho == padrao

class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml"}
    def __init__(self, *a, **k): super().__init__(*a, directory=str(DIST), **k)
    def end_headers(self):
        cam = urllib.parse.urlparse(self.path).path
        for padrao, hs in ([] if cam.startswith("/__moldura") else ler_headers()):
            if casa(padrao, cam):
                for k, v in hs:
                    if k.lower() in ("strict-transport-security",) or "upgrade-insecure" in v: v = v.replace("; upgrade-insecure-requests", "")
                    if k.lower() == "cache-control": continue
                    if k.lower() == "x-frame-options": continue          # o teste usa molduras do mesmo site
                    v = v.replace("frame-ancestors 'none'", "frame-ancestors 'self'")
                    self.send_header(k, v)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def send_head(self):
        cam = urllib.parse.urlparse(self.path).path
        if cam == "/__moldura":
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            w = q.get("w", ["390"])[0]; h = q.get("h", ["844"])[0]; u = q.get("u", ["/"])[0]
            corpo = f'<!doctype html><title>moldura {w}</title><body style="margin:0;background:#888"><iframe id="f" src="{u}" style="width:{w}px;height:{h}px;border:0;background:#fff"></iframe></body>'.encode()
            self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(corpo))); self.end_headers()
            from io import BytesIO; return BytesIO(corpo)
        alvo = DIST / cam.lstrip("/")
        if cam != "/" and not alvo.exists() and (DIST / (cam.lstrip("/") + ".html")).exists():
            self.path = cam + ".html"
        elif cam != "/" and not alvo.exists():
            corpo = (DIST / "404.html").read_bytes()
            self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(corpo))); self.end_headers()
            from io import BytesIO; return BytesIO(corpo)
        return super().send_head()
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); corpo = self.rfile.read(n).decode()
        dados = urllib.parse.parse_qs(corpo)
        if os.environ.get("FALHAR"):
            self.send_response(500); self.end_headers(); return
        with LOG.open("a", encoding="utf-8") as f: f.write(repr(dados) + "\n")
        if "text/html" in self.headers.get("Accept", "") and "fetch" not in self.headers.get("Sec-Fetch-Mode", ""):
            pass
        destino = "/obrigado" if self.headers.get("Sec-Fetch-Mode") == "navigate" else None
        if destino:
            self.send_response(303); self.send_header("Location", destino); self.end_headers()
        else:
            self.send_response(200); self.send_header("Content-Type", "text/plain"); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass

porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
print(f"http://localhost:{porta}  (dist: {DIST})", flush=True)
ThreadingHTTPServer(("127.0.0.1", porta), H).serve_forever()

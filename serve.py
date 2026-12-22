"""Servidor estatico sem cache para o Snow Tycoon.
Uso: python serve.py [porta]   (padrao 8090). Abra http://localhost:PORTA no navegador."""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
    os.chdir(os.path.dirname(os.path.abspath(__file__)))   # sempre serve a pasta do jogo, rode de onde rodar
    print(f"Snow Tycoon em http://localhost:{port}  (pasta: {os.getcwd()})")
    ThreadingHTTPServer(("", port), NoCache).serve_forever()

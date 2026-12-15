"""Prototipo usa e getta: serve i file statici e inoltra le richieste dei codici.

Nell'app vera questo lavoro lo fa Electron (nessun blocco CORS lato desktop).
"""
import http.server
import json
import os
import urllib.request

PORT = 5178
ROOT = os.path.dirname(os.path.abspath(__file__))
CODE_GAMES = {"hsr": "hkrpg", "zzz": "nap"}


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/codes/"):
            game = self.path.rsplit("/", 1)[-1]
            remote = CODE_GAMES.get(game)
            if not remote:
                return self._json(404, {"error": "gioco senza tracker"})
            try:
                req = urllib.request.Request(
                    f"https://hoyo-codes.seria.moe/codes?game={remote}",
                    headers={"User-Agent": "gacha-hub-prototype"},
                )
                with urllib.request.urlopen(req, timeout=10) as r:
                    data = json.load(r)
                return self._json(200, data)
            except Exception as e:  # fonte offline: il client mostra l'avviso
                return self._json(502, {"error": str(e)})
        if self.path.startswith("/api/mihomo/"):
            uid = self.path.rsplit("/", 1)[-1]
            if not uid.isdigit():
                return self._json(400, {"error": "UID non valido"})
            try:
                req = urllib.request.Request(
                    f"https://api.mihomo.me/sr_info_parsed/{uid}?lang=en",
                    headers={"User-Agent": "gacha-hub-prototype"},
                )
                with urllib.request.urlopen(req, timeout=20) as r:
                    return self._json(200, json.load(r))
            except urllib.error.HTTPError as e:
                return self._json(e.code, {"error": f"Mihomo ha risposto {e.code}"})
            except Exception as e:
                return self._json(502, {"error": str(e)})
        if self.path.startswith("/api/enka/"):
            parts = self.path.split("/")  # /api/enka/<hsr|zzz>/<uid>
            if len(parts) != 5 or parts[3] not in ("hsr", "zzz") or not parts[4].isdigit():
                return self._json(400, {"error": "UID non valido"})
            try:
                req = urllib.request.Request(
                    f"https://enka.network/api/{parts[3]}/uid/{parts[4]}",
                    headers={"User-Agent": "gacha-hub-prototype"},
                )
                with urllib.request.urlopen(req, timeout=15) as r:
                    return self._json(200, json.load(r))
            except urllib.error.HTTPError as e:
                return self._json(e.code, {"error": f"Enka ha risposto {e.code}"})
            except Exception as e:
                return self._json(502, {"error": str(e)})
        return super().do_GET()

    def _json(self, status, obj):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()

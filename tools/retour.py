#!/usr/bin/env python3
# Récepteur des choix de la page _choix.html : enregistre ce que l'utilisateur envoie dans _choix.json.
import http.server, json, os, time

DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class H(http.server.BaseHTTPRequestHandler):
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0))
        data = json.loads(self.rfile.read(n) or b'{}')
        data['recu'] = time.strftime('%Y-%m-%d %H:%M:%S')
        for name in ('_choix.json', time.strftime('_choix-%H%M%S.json')):
            with open(os.path.join(DIR, name), 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, indent=1)
        self.send_response(200); self.cors(); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a):
        pass

http.server.ThreadingHTTPServer(('127.0.0.1', 8481), H).serve_forever()

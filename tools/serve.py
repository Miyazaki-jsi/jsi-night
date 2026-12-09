#!/usr/bin/env python3
# 自分のパソコンで見るための簡易サーバー（キャッシュなし）。
# 使い方: プロジェクトの一番上のフォルダで  python3 tools/serve.py  → http://127.0.0.1:8777/
# iPhone など同じWi-Fiの端末から見るとき:  python3 tools/serve.py 8777 lan
import http.server, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a): pass
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
host = '0.0.0.0' if 'lan' in sys.argv[2:] else '127.0.0.1'
http.server.ThreadingHTTPServer((host, port), H).serve_forever()

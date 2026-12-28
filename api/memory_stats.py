from http.server import BaseHTTPRequestHandler
import json, os, urllib.request

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
        key = os.environ.get("SUPABASE_KEY", "").strip()
        total, status = 0, "offline"
        if url and key:
            h = {"apikey": key, "Prefer": "count=exact"}
            if key.startswith("eyJ"):
                h["Authorization"] = f"Bearer {key}"
            try:
                req = urllib.request.Request(f"{url}/rest/v1/dnyanx_logs?select=id&limit=1", headers=h)
                with urllib.request.urlopen(req, timeout=5) as r:
                    cr = r.headers.get("Content-Range", "")
                    if "/" in cr and cr.split("/")[-1].isdigit():
                        total = int(cr.split("/")[-1])
                    status = "connected"
            except Exception:
                status = "error"
        data = json.dumps({"total_logs": total, "db": status}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

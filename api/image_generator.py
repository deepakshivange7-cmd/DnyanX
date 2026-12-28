from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import urllib.request, urllib.error, os, json, base64, re

MODELS = [
    "@cf/black-forest-labs/flux-1-schnell",
    "@cf/stabilityai/stable-diffusion-xl-base-1.0",
]

def detect_mime(data):
    if data[:2] == b"\xff\xd8": return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP": return "image/webp"
    return "image/png"

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        qs = parse_qs(urlparse(self.path).query)
        prompt = (qs.get("p") or [""])[0].strip()[:400]
        if not prompt:
            self._err(400, "Missing prompt")
            return

        raw_acc = os.environ.get("CF_ACCOUNT_ID", "").strip()
        m = re.search(r"[0-9a-fA-F]{32}", raw_acc)
        acc = m.group(0) if m else raw_acc
        tok = os.environ.get("CF_API_TOKEN", "").strip()
        if not (acc and tok):
            self._err(500, f"Missing CF env (acc={bool(acc)}, tok={bool(tok)})")
            return

        last_err = "Cloudflare failed"
        for model in MODELS:
            url = f"https://api.cloudflare.com/client/v4/accounts/{acc}/ai/run/{model}"
            payload = {"prompt": prompt, "steps": 4} if "flux" in model else {"prompt": prompt}
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {tok}",
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0",
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=25) as r:
                    raw = r.read()
                    if r.headers.get("Content-Type", "").startswith("image/"):
                        img = raw
                    else:
                        j = json.loads(raw.decode("utf-8", "ignore"))
                        b64 = (j.get("result") or {}).get("image")
                        img = base64.b64decode(b64) if b64 else None
                if img and len(img) > 500:
                    self.send_response(200)
                    self.send_header("Content-Type", detect_mime(img))
                    self.send_header("Cache-Control", "no-store, max-age=0")
                    self.send_header("Access-Control-Allow-Origin", "*")
                    self.end_headers()
                    self.wfile.write(img)
                    return
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", "ignore")[:220]
                last_err = f"{model} HTTP {e.code}: {body}"
            except Exception as e:
                last_err = f"{model}: {str(e)[:150]}"

        self._err(502, last_err)

    def _err(self, code, msg):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps({"error": msg}).encode("utf-8"))

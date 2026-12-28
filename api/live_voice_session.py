"""
DnyanX Live — Zero-Trust Ephemeral Token API (Beginner-Friendly Structure)
STEP 1: Receive POST request from browser (public/live.js)
STEP 2: Set strict 10-minute expiry & single-use (uses: 1) rule
STEP 3: Mint short-lived WebSocket token on server (main API key stays hidden)
STEP 4: Return only temporary ws_url to browser
"""
import json
import os
import urllib.request
import urllib.error
import urllib.parse
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        """Helper to send a clean JSON HTTP response."""
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        """Handles browser CORS preflight check."""
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self):
        # STEP 1: Read hidden server API key from Vercel Secrets
        api_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
        if not api_key:
            return self._send(500, {"error": "DnyanX Live key not configured"})

        # STEP 2: Create 10-minute, single-use token expiry payload
        now = datetime.now(timezone.utc)
        payload = json.dumps({
            "uses": 1,
            "expireTime": (now + timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "newSessionExpireTime": (now + timedelta(minutes=2)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }).encode("utf-8")

        # STEP 3: Request temporary token server-to-server
        req = urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/auth_tokens",
            data=payload,
            headers={
                "x-goog-api-key": api_key,
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                data = json.loads(r.read().decode("utf-8"))
            tok = data.get("name") or ""
            if not tok:
                return self._send(502, {"error": "DnyanX Live token unavailable"})

            # STEP 4: Return only the temporary WebSocket URL to browser
            ws_url = (
                "wss://generativelanguage.googleapis.com/ws/"
                "google.ai.generativelanguage.v1beta.GenerativeService."
                "BidiGenerateContentConstrained?access_token=" + urllib.parse.quote(tok, safe="/")
            )
            return self._send(200, {"ws_url": ws_url, "model": "models/gemini-4-live"})
        except urllib.error.HTTPError as e:
            return self._send(502, {"error": f"DnyanX Live HTTP {e.code}"})
        except Exception:
            return self._send(502, {"error": "DnyanX Live connection failed"})

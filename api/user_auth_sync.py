# DnyanX AI - Email OTP Signup, Password Login, Reset & Per-User Cloud Chats
import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import urllib.request
from http.server import BaseHTTPRequestHandler


def get_secret():
    secret = (os.environ.get("AUTH_SECRET") or os.environ.get("OTP_MAIL_URL") or "").strip()
    if not secret:
        raise RuntimeError("AUTH_SECRET is not configured on the server.")
    return secret.encode("utf-8")


def call_sheet_hook(payload):
    hook = (os.environ.get("OTP_MAIL_URL") or "").strip()
    if not hook:
        raise RuntimeError("OTP_MAIL_URL is not set in Vercel.")
    req = urllib.request.Request(
        hook,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read().decode("utf-8", errors="ignore")
        try:
            return json.loads(raw)
        except Exception:
            return {"ok": r.status in (200, 201, 302)}


# Step 1: Secure password hashing (PBKDF2-SHA256 + random salt)
def hash_password(password, salt_hex=None):
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100000)
    return f"{salt.hex()}${dk.hex()}"


def check_password(password, stored):
    if not stored or "$" not in stored:
        return False
    salt_hex, _ = stored.split("$", 1)
    return hmac.compare_digest(hash_password(password, salt_hex), stored)


# Step 2: Signed OTP challenge (expires in 5 minutes)
def sign_challenge(email, name, pw_hash, otp, exp, purpose="signup"):
    msg = f"{purpose}|{email}|{name}|{pw_hash}|{otp}|{exp}".encode("utf-8")
    sig = hmac.new(get_secret(), msg, hashlib.sha256).hexdigest()
    blob = json.dumps({"purpose": purpose, "email": email, "name": name, "pw": pw_hash, "exp": exp, "sig": sig}).encode("utf-8")
    return base64.urlsafe_b64encode(blob).decode("utf-8").rstrip("=")


def verify_challenge(challenge, email, otp):
    try:
        pad = "=" * (-len(challenge) % 4)
        data = json.loads(base64.urlsafe_b64decode(challenge + pad).decode("utf-8"))
        if data.get("email") != email:
            return False, None, "Email does not match."
        if int(time.time()) > int(data.get("exp", 0)):
            return False, None, "OTP expired. Please request a new code."
        purpose = data.get("purpose", "signup")
        name = data.get("name", "")
        pw_hash = data.get("pw", "")
        expected = hmac.new(
            get_secret(),
            f"{purpose}|{email}|{name}|{pw_hash}|{otp}|{data['exp']}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(expected, data.get("sig", "")):
            return False, None, "Wrong 6-digit OTP."
        return True, data, "OK"
    except Exception:
        return False, None, "Invalid OTP session."


# Step 3: Signed session token for private per-user cloud chat sync
def sign_session(email):
    return hmac.new(get_secret(), f"sess|{email}".encode("utf-8"), hashlib.sha256).hexdigest()


def verify_session(email, token):
    return bool(token) and hmac.compare_digest(sign_session(email), str(token))


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_GET(self):
        self._send(405, {"error": "Use POST."})

    def do_OPTIONS(self):
        self._send(200, {"ok": True})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > 2 * 1024 * 1024:
                return self._send(413, {"error": "Request too large."})
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(body, dict):
                return self._send(400, {"error": "Invalid JSON."})
        except Exception:
            return self._send(400, {"error": "Invalid JSON."})

        action = str(body.get("action") or "").strip().lower()
        email = str(body.get("email") or "").strip().lower()
        name = str(body.get("name") or "").strip()[:60]
        password = str(body.get("password") or "").strip()
        purpose = str(body.get("purpose") or "signup").strip().lower()
        if purpose not in ("signup", "forgot"):
            purpose = "signup"

        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return self._send(400, {"error": "Enter a valid email address."})

        try:
            # Login with Email + Password
            if action == "login":
                if len(password) < 4:
                    return self._send(400, {"error": "Enter your password."})
                res = call_sheet_hook({"action": "get_user", "email": email})
                user = res.get("user") if isinstance(res, dict) else None
                if not user:
                    return self._send(401, {"error": "Account not found. Please Create Account first."})
                if not check_password(password, user.get("password_hash", "")):
                    return self._send(401, {"error": "Wrong password. Please try again."})
                user_email = str(user.get("email") or email).strip().lower()
                user_name = str(user.get("name") or user_email.split("@")[0] or "User")[:60]
                return self._send(200, {
                    "ok": True,
                    "user": {"name": user_name, "email": user_email, "session": sign_session(user_email)},
                })

            # Signup / Reset Step 1: Send 6-digit OTP
            if action == "send_otp":
                if purpose != "forgot" and len(name) < 2:
                    return self._send(400, {"error": "Enter your full name."})
                if len(password) < 4:
                    return self._send(400, {"error": "Create a password (at least 4 characters)."})
                otp = f"{secrets.randbelow(900000) + 100000}"
                exp = int(time.time()) + 300
                pw_hash = hash_password(password)
                mail_name = name or email.split("@")[0] or "User"
                call_sheet_hook({"to": email, "name": mail_name, "otp": otp})
                challenge = sign_challenge(email, mail_name, pw_hash, otp, exp, purpose)
                return self._send(200, {"ok": True, "challenge": challenge, "message": f"6-digit OTP sent to {email}."})

            # Signup / Reset Step 2: Verify OTP & save account in Google Sheet
            if action == "verify_otp":
                otp = re.sub(r"\D", "", str(body.get("otp") or ""))
                challenge = str(body.get("challenge") or "").strip()
                if len(otp) != 6:
                    return self._send(400, {"error": "Enter the 6-digit OTP."})
                ok, data, msg = verify_challenge(challenge, email, otp)
                if not ok:
                    return self._send(401, {"error": msg})
                saved_name = data["name"]
                if data.get("purpose") == "forgot":
                    try:
                        existing = call_sheet_hook({"action": "get_user", "email": email})
                        ex_user = existing.get("user") if isinstance(existing, dict) else None
                        if ex_user and ex_user.get("name"):
                            saved_name = str(ex_user["name"])[:60]
                    except Exception:
                        pass
                call_sheet_hook({
                    "action": "save_user",
                    "name": saved_name,
                    "email": email,
                    "password_hash": data["pw"],
                })
                return self._send(200, {
                    "ok": True,
                    "user": {"name": saved_name, "email": email, "session": sign_session(email)},
                })

            # Cloud Chat Sync: Save user chats to their private Drive JSON file
            if action == "save_chats":
                if not verify_session(email, body.get("session")):
                    return self._send(401, {"error": "Please sign in again."})
                raw_chats = body.get("chats") if isinstance(body.get("chats"), list) else []
                clean_chats = []
                for c in raw_chats[:40]:
                    if not isinstance(c, dict):
                        continue
                    msgs = []
                    raw_msgs = c.get("messages") if isinstance(c.get("messages"), list) else []
                    for m in raw_msgs[-80:]:
                        if not isinstance(m, dict):
                            continue
                        img = str(m.get("imgUrl") or "")
                        if img.startswith("data:"):
                            img = ""
                        role = str(m.get("role") or "user").lower()
                        if role in ("ai", "assistant", "model"):
                            role = "model"
                        else:
                            role = "user"
                        fl = m.get("fileLabel")
                        msgs.append({
                            "role": role,
                            "text": str(m.get("text") or "")[:12000],
                            "imgUrl": img if img.startswith(("https://", "http://")) else None,
                            "fileLabel": str(fl)[:120] if fl else None,
                            "rag": int(m.get("rag") or 0) if str(m.get("rag") or 0).isdigit() else 0,
                        })
                    raw_folder = str(c.get("folder") or "").strip()[:24]
                    safe_folder = re.sub(r"[^a-zA-Z0-9 _-]", "", raw_folder)
                    clean_chats.append({
                        "id": str(c.get("id") or f"ch_{int(time.time() * 1000)}"),
                        "title": str(c.get("title") or "New chat")[:60],
                        "pinned": bool(c.get("pinned")),
                        "folder": safe_folder,
                        "messages": msgs,
                    })
                res = call_sheet_hook({"action": "save_chats", "email": email, "chats": clean_chats})
                return self._send(200, {"ok": True}) if (isinstance(res, dict) and res.get("ok")) else self._send(502, {"error": "Cloud save failed."})

            # Cloud Chat Sync: Load user chats from their private Drive JSON file
            if action == "load_chats":
                if not verify_session(email, body.get("session")):
                    return self._send(401, {"error": "Please sign in again."})
                res = call_sheet_hook({"action": "load_chats", "email": email})
                chats_out = res.get("chats") if isinstance(res, dict) and isinstance(res.get("chats"), list) else []
                return self._send(200, {"ok": True, "chats": chats_out})

            return self._send(400, {"error": "Unknown action."})
        except Exception as e:
            return self._send(502, {"error": f"Auth error: {str(e)[:120]}"})

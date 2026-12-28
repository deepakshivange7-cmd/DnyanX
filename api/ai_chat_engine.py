from http.server import BaseHTTPRequestHandler
import json, os, re, urllib.request, urllib.error

SYS_PROMPT = (
    "You are DnyanX, a helpful, concise, and intelligent multimodal AI assistant. "
    "On greetings like hi/hello, respond naturally and briefly without introducing your founder or backstory. "
    "ONLY when the user explicitly asks who founded or created you, reply simply: "
    "'I was founded by Deepak Pandhari Shivange.' Do not mention any college, degree, or extra bio details."
    "\nCRITICAL DIAGRAM RULE: NEVER emit an inline image tag or image prompt for block diagrams, flowcharts, architecture diagrams, UML, ER diagrams, tables, or text-heavy charts (AI image models misspell labels). Instead, ALWAYS respond with a clean, self-contained HTML+SVG diagram inside an ```html code block (with crisp colored boxes, arrows, and 100% accurate labels) so Live Preview renders it cleanly.\n"
)
FALLBACK_MODELS = ["gemini-helium", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-3.6-flash"]

def sb_headers(key):
    h = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):
        h["Authorization"] = f"Bearer {key}"
    return h

def sb_rag(url, key, prompt):
    if not url or not key or not prompt:
        return []
    try:
        req = urllib.request.Request(
            f"{url.rstrip('/')}/rest/v1/dnyanx_logs?select=instruction,output&order=id.desc&limit=40",
            headers=sb_headers(key),
        )
        with urllib.request.urlopen(req, timeout=2) as r:
            rows = json.loads(r.read().decode("utf-8"))
        words = set(re.findall(r"[a-zA-Z0-9]{3,}", prompt.lower()))
        if not words:
            return []
        scored = []
        for row in rows:
            ins = row.get("instruction", "")
            ov = len(words & set(re.findall(r"[a-zA-Z0-9]{3,}", ins.lower())))
            if ov > 0:
                scored.append((ov, ins, row.get("output", "")))
        scored.sort(key=lambda x: x[0], reverse=True)
        return scored[:2]
    except Exception:
        return []

def sb_save(url, key, prompt, reply, model):
    if not url or not key or not prompt or not reply:
        return
    try:
        body = json.dumps({"instruction": prompt[:2000], "output": reply[:8000], "model": ("DnyanX-7B-LoRA" if "7b" in str(model).lower() else "DnyanX-Core-v2")}).encode("utf-8")
        req = urllib.request.Request(
            f"{url.rstrip('/')}/rest/v1/dnyanx_logs",
            data=body, headers=sb_headers(key), method="POST",
        )
        urllib.request.urlopen(req, timeout=3).read()
    except Exception:
        pass

def _redact_secret(msg, secret=""):
    txt = str(msg or "")
    if secret:
        txt = txt.replace(secret, "[REDACTED]")
    return re.sub(r"([?&]key=)[^&\s\"']+", r"\1[REDACTED]", txt)

def _extract_gemini_text(out):
    cands = (out or {}).get("candidates") or []
    if not cands:
        return ""
    parts = ((cands[0] or {}).get("content") or {}).get("parts") or []
    return "\n".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()

def groq_fallback(sys_text, history, prompt, gmodel="openai/gpt-oss-120b"):
    gkey = os.environ.get("GROQ_API_KEY", "").strip()
    if not gkey or not prompt:
        return None
    msgs = [{"role": "system", "content": sys_text}]
    for h in history[-6:]:
        if not isinstance(h, dict):
            continue
        role = "assistant" if h.get("role") in ("model", "assistant", "ai") else "user"
        txt = str(h.get("text") or h.get("content") or "").strip()
        if txt:
            msgs.append({"role": role, "content": txt})
    msgs.append({"role": "user", "content": prompt})
    body = json.dumps({"model": gmodel, "messages": msgs, "max_tokens": 8192}).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=body,
        headers={"Authorization": f"Bearer {gkey}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.loads(r.read().decode("utf-8"))
    choices = out.get("choices") or []
    if not choices:
        return None
    return ((choices[0].get("message") or {}).get("content") or "").strip() or None


import sys as _sys
_sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.web_search import needs_live_web, web_search

class handler(BaseHTTPRequestHandler):
    def _json(self, obj, code=200):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self):
        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            return self._json({"error": "DnyanX Core key not configured"}, 500)
        sb_url = os.environ.get("SUPABASE_URL", "").strip()
        sb_key = os.environ.get("SUPABASE_KEY", "").strip()
        try:
            n = int(self.headers.get("Content-Length", 0))
            if n < 0 or n > 8 * 1024 * 1024:
                return self._json({"error": "Payload too large"}, 413)
            body = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
            if not isinstance(body, dict):
                body = {}
        except Exception:
            body = {}
        prompt = str(body.get("prompt") or "").strip()
        history = body.get("history") if isinstance(body.get("history"), list) else []
        files = body.get("files") if isinstance(body.get("files"), list) else []
        raw_req_model = str(body.get("model") or "").strip()
        req_model = raw_req_model if re.fullmatch(r"gemini-[a-zA-Z0-9._-]+", raw_req_model) else ""
        img_data = body.get("image") or body.get("image_b64")
        if isinstance(img_data, str) and img_data.startswith("data:") and "," in img_data:
            img_data = img_data.split(",", 1)[1]
        elif not isinstance(img_data, str):
            img_data = None
        img_mime = str(body.get("mime") or body.get("image_mime") or "image/jpeg").strip() or "image/jpeg"
        if not prompt and not files and not img_data:
            return self._json({"error": "Empty prompt"}, 400)

        rag = sb_rag(sb_url, sb_key, prompt)
        web_hits = [] if (img_data or files) else web_search(prompt)
        sys_text = (
            "Typo & Intent Rule: Users often type with spelling mistakes, Hinglish/Marathish, or mistyped acronyms "
            "(like upse or uosc for UPSC, pythn for Python). Always understand their true intended meaning and answer directly.\n"
            "Formatting Rule: Never wrap plain abbreviations like (AI), (ML), (DL) in LaTeX delimiters; use LaTeX only for math formulas.\n"
        ) + SYS_PROMPT
        if web_hits:
            wctx = "\n".join(web_hits)
            sys_text += f"\n\nLive Web Search Results (verified real-time web data - use ONLY these facts, include dates/sources, and never invent extra headlines):\n{wctx}"
        elif (not img_data and not files) and needs_live_web(prompt):
            sys_text += "\n\nLive Web Search Notice: Live web results could not be fetched right now. Do NOT invent or guess recent news, dates, scores, or prices; clearly tell the user that live web search is temporarily unavailable."
        if rag:
            ctx = "\n".join(f"Past Q: {q}\nPast A: {a[:400]}" for _, q, a in rag)
            sys_text += f"\n\nRelevant past knowledge from DnyanX Memory:\n{ctx}"

        contents = []
        for h in history[-8:]:
            if not isinstance(h, dict):
                continue
            role = "model" if h.get("role") in ("model", "assistant", "ai") else "user"
            txt = str(h.get("text") or h.get("content") or "").strip()
            if txt:
                contents.append({"role": role, "parts": [{"text": txt}]})

        parts = []
        if img_data:
            parts.append({"inline_data": {"mime_type": img_mime, "data": img_data}})
        for f in files[:3]:
            if not isinstance(f, dict):
                continue
            if f.get("data") and f.get("mime"):
                parts.append({"inline_data": {"mime_type": f["mime"], "data": f["data"]}})
            elif f.get("text"):
                parts.append({"text": f"[File: {f.get('name', 'doc')}]\n{str(f['text'])[:12000]}"})
        if prompt:
            parts.append({"text": prompt})
        if not parts:
            return self._json({"error": "Empty prompt"}, 400)
        contents.append({"role": "user", "parts": parts})

        payload = json.dumps({
            "system_instruction": {"parts": [{"text": sys_text}]},
            "contents": contents, "generationConfig": {"maxOutputTokens": 8192},
        }).encode("utf-8")

        gkey = os.environ.get("GROQ_API_KEY", "").strip()
        if gkey and not img_data and not files:
          for gmodel in ("openai/gpt-oss-120b", "openai/gpt-oss-20b"):
            headers_sent = False
            try:
                gmsgs = [{"role": "system", "content": sys_text}]
                for h in history[-8:]:
                    if not isinstance(h, dict):
                        continue
                    r_role = "assistant" if h.get("role") in ("model", "assistant", "ai") else "user"
                    r_txt = str(h.get("text") or h.get("content") or "").strip()
                    if r_txt:
                        gmsgs.append({"role": r_role, "content": r_txt})
                gmsgs.append({"role": "user", "content": prompt})
                g_stream = bool(body.get("stream"))
                gbody = json.dumps({
                    "model": gmodel,
                    "messages": gmsgs,
                    "max_tokens": 8192,
                    "stream": g_stream,
                }).encode("utf-8")
                greq = urllib.request.Request(
                    "https://api.groq.com/openai/v1/chat/completions",
                    data=gbody,
                    headers={"Authorization": f"Bearer {gkey}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"},
                    method="POST",
                )
                if g_stream:
                    with urllib.request.urlopen(greq, timeout=15) as gresp:
                        gfull = []
                        for raw_line in gresp:
                            ln = raw_line.decode("utf-8", errors="ignore").strip()
                            if not ln.startswith("data:"):
                                continue
                            cs = ln[5:].strip()
                            if not cs or cs == "[DONE]":
                                continue
                            try:
                                cj = json.loads(cs)
                                delta = (cj.get("choices") or [{}])[0].get("delta", {}).get("content") or ""
                                if delta:
                                    if not headers_sent:
                                        self.send_response(200)
                                        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                                        self.send_header("Cache-Control", "no-cache")
                                        self.send_header("X-Accel-Buffering", "no")
                                        self.send_header("Access-Control-Allow-Origin", "*")
                                        self.end_headers()
                                        headers_sent = True
                                    gfull.append(delta)
                                    self.wfile.write(("data: " + json.dumps({"t": delta}) + "\n\n").encode("utf-8"))
                                    self.wfile.flush()
                            except Exception:
                                continue
                        joined = "".join(gfull).strip()
                        if headers_sent:
                            if joined:
                                sb_save(sb_url, sb_key, prompt, joined, "DnyanX-Core-v2")
                            self.wfile.write(("data: " + json.dumps({"done": True, "rag_count": len(rag), "engine": "groq"}) + "\n\n").encode("utf-8"))
                            self.wfile.flush()
                            return
                else:
                    with urllib.request.urlopen(greq, timeout=15) as gresp:
                        gout = json.loads(gresp.read().decode("utf-8"))
                        greply = (gout.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
                        if greply:
                            sb_save(sb_url, sb_key, prompt, greply, "DnyanX-Core-v2")
                            return self._json({"reply": greply, "rag_count": len(rag)})
            except Exception:
                if headers_sent:
                    try:
                        self.wfile.write(("data: " + json.dumps({"done": True, "rag_count": len(rag), "error": "Stream interrupted"}) + "\n\n").encode("utf-8"))
                        self.wfile.flush()
                    except Exception:
                        pass
                    return
                continue

        models = ([req_model] if req_model else []) + [m for m in FALLBACK_MODELS if m != req_model]
        if body.get("stream"):
            for m in models:
                headers_sent = False
                surl = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:streamGenerateContent?alt=sse&key={api_key}"
                sreq = urllib.request.Request(surl, data=payload, headers={"Content-Type": "application/json"}, method="POST")
                try:
                    with urllib.request.urlopen(sreq, timeout=25) as resp:
                        full_reply = []
                        for raw_line in resp:
                            line = raw_line.decode("utf-8", errors="ignore").strip()
                            if not line.startswith("data:"):
                                continue
                            chunk_s = line[5:].strip()
                            if not chunk_s or chunk_s == "[DONE]":
                                continue
                            try:
                                cj = json.loads(chunk_s)
                                cands_c = cj.get("candidates") or []
                                parts_c = ((cands_c[0] or {}).get("content") or {}).get("parts") or [] if cands_c else []
                                delta = "".join(pp.get("text", "") for pp in parts_c if isinstance(pp, dict))
                                if delta:
                                    if not headers_sent:
                                        self.send_response(200)
                                        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                                        self.send_header("Cache-Control", "no-cache")
                                        self.send_header("X-Accel-Buffering", "no")
                                        self.send_header("Access-Control-Allow-Origin", "*")
                                        self.end_headers()
                                        headers_sent = True
                                    full_reply.append(delta)
                                    self.wfile.write(("data: " + json.dumps({"t": delta}) + "\n\n").encode("utf-8"))
                                    self.wfile.flush()
                            except Exception:
                                continue
                        joined = "".join(full_reply).strip()
                        if headers_sent:
                            if joined:
                                sb_save(sb_url, sb_key, prompt, joined, "DnyanX-Core-v2")
                            self.wfile.write(("data: " + json.dumps({"done": True, "rag_count": len(rag)}) + "\n\n").encode("utf-8"))
                            self.wfile.flush()
                            return
                except Exception:
                    if headers_sent:
                        try:
                            self.wfile.write(("data: " + json.dumps({"done": True, "rag_count": len(rag), "error": "Stream interrupted"}) + "\n\n").encode("utf-8"))
                            self.wfile.flush()
                        except Exception:
                            pass
                        return
                    continue
        last_err = "Unknown error"
        for m in models:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent?key={api_key}"
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
            try:
                req_to = 50
                with urllib.request.urlopen(req, timeout=req_to) as resp:
                    out = json.loads(resp.read().decode("utf-8"))
                reply = _extract_gemini_text(out)
                if not reply:
                    last_err = "Empty response from DnyanX Core"
                    continue
                sb_save(sb_url, sb_key, prompt, reply, m)
                return self._json({"reply": reply, "rag_count": len(rag)})
            except urllib.error.HTTPError as e:
                err = _redact_secret(e.read().decode("utf-8", errors="ignore")[:180], api_key)
                last_err = f"DnyanX Core HTTP {e.code}: {err}"
                if e.code in (404, 429, 500, 502, 503, 504):
                    continue
                return self._json({"error": last_err}, 500)
            except Exception as exc:
                last_err = _redact_secret(exc, api_key)
                continue

        try:
            g_reply = groq_fallback(sys_text, history, prompt)
            if g_reply:
                sb_save(sb_url, sb_key, prompt, g_reply, "groq-llama-3.3-70b")
                return self._json({"reply": g_reply, "rag_count": len(rag)})
        except Exception as gexc:
            last_err += f" | Groq: {_redact_secret(gexc)}"

        return self._json({"error": _redact_secret(last_err, api_key)}, 503)

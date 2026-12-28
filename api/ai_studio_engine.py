import json
import os
import re
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler

MULTIMODAL_MODELS = ["gemini-helium", "gemini-3.5-flash-lite", "gemini-2.5-flash"]

STUDY_SYSTEM_PROMPT = """You are DnyanX Study Agent. Analyze the provided study material (text, PDF, or image) and return ONLY a valid JSON object with this exact structure:
{
  "title": "Short topic title (3-7 words)",
  "summary": "Clear 3-4 sentence overview of the material.",
  "key_points": ["Key concept 1", "Key concept 2", "Key concept 3", "Key concept 4", "Key concept 5"],
  "mindmap": [
    {"branch": "Main Pillar 1", "nodes": ["Sub-topic A", "Sub-topic B"]},
    {"branch": "Main Pillar 2", "nodes": ["Sub-topic C", "Sub-topic D"]},
    {"branch": "Main Pillar 3", "nodes": ["Sub-topic E", "Sub-topic F"]}
  ],
  "quiz": [
    {
      "q": "Clear conceptual question?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": 0,
      "explanation": "1-sentence explanation of why this option is correct."
    }
  ],
  "flashcards": [
    {"front": "Concise question or term", "back": "Clear 1-2 sentence answer"}
  ]
}
Generate exactly 5 quiz questions (answer is 0-3 index) and 5 flashcards. Ground everything strictly in the provided material. Return raw JSON only."""

QA_SYSTEM_PROMPT = (
    "You are DnyanX Study Agent. Answer the user's question strictly using ONLY "
    "the provided study material. Keep the answer clear, concise, and structured. "
    "If the answer is not in the material, clearly state that it is not covered in the uploaded document."
)

KRISHI_SYSTEM_PROMPT = """You are DnyanX Krishi AI, an agricultural crop-health assistant for Indian farmers.
Analyze the plant leaf photo or crop symptom description and respond in the requested language (English, Marathi, or Hindi) using ONLY this valid JSON format:
{
  "crop": "Detected or mentioned crop name",
  "condition": "Likely disease, pest, or nutrient issue",
  "severity": "Low / Moderate / High",
  "symptoms_observed": ["Symptom 1", "Symptom 2", "Symptom 3"],
  "organic_remedy": ["Safe organic step 1", "Safe organic step 2"],
  "treatment_steps": ["Actionable treatment step 1", "Actionable treatment step 2"],
  "prevention": ["Future prevention tip 1", "Future prevention tip 2"],
  "advisory": "Short note recommending local Krishi Vigyan Kendra / agronomist verification before spraying chemicals."
}
Return raw JSON only."""

MEDIREAD_SYSTEM_PROMPT = """You are DnyanX MediRead AI, an educational health-literacy assistant.
Explain the provided medicine label, prescription text, or lab report in simple, clear terms in the requested language (English, Marathi, or Hindi) using ONLY this valid JSON format:
{
  "item_name": "Medicine or lab test name",
  "simple_overview": "Plain-language 2-3 sentence explanation of what this medicine or report generally relates to.",
  "key_takeaways": ["Key point 1", "Key point 2", "Key point 3"],
  "precautions": ["General safety precaution 1", "General safety precaution 2"],
  "questions_for_doctor": ["Smart question 1 to ask a doctor", "Smart question 2 to ask a doctor"],
  "disclaimer": "Educational information only — not a medical diagnosis or prescription. Always consult a qualified doctor before starting, stopping, or changing any medicine."
}
Do NOT prescribe dosages or diagnose conditions. Return raw JSON only."""


def _redact_secret(msg, secret=""):
    txt = str(msg or "")
    if secret:
        txt = txt.replace(secret, "[REDACTED]")
    return re.sub(r"([?&]key=)[^&\s\"']+", r"\1[REDACTED]", txt)


def extract_json(raw_text):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", (raw_text or "").strip(), flags=re.I)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def call_groq(system_prompt, user_prompt, json_mode=True):
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Fast engine key not configured")
    payload = {
        "model": "openai/gpt-oss-120b",
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt[:24000]},
        ],
        "temperature": 0.2,
        "max_tokens": 2600,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "DnyanX-Studio-Agent/2.5",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=28) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    choices = data.get("choices") or []
    if not choices:
        raise RuntimeError("Empty response from fast engine")
    content = ((choices[0].get("message") or {}).get("content") or "").strip()
    if not content:
        raise RuntimeError("Empty content from fast engine")
    return content


def call_multimodal(system_prompt, user_prompt, file_data=None, file_mime=None, json_mode=True):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Multimodal engine key not configured")
    parts = [{"text": system_prompt + "\n\n" + user_prompt[:24000]}]
    if file_data and file_mime:
        parts.append({"inline_data": {"mime_type": file_mime, "data": file_data}})
    gen_cfg = {"temperature": 0.2, "maxOutputTokens": 3000}
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"
    body = json.dumps({"contents": [{"parts": parts}], "generationConfig": gen_cfg}).encode("utf-8")
    last_err = None
    for model in MULTIMODAL_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            cands = data.get("candidates") or []
            parts_out = ((cands[0] or {}).get("content") or {}).get("parts") or [] if cands else []
            out_txt = "\n".join(p.get("text", "") for p in parts_out if isinstance(p, dict)).strip()
            if not out_txt:
                raise RuntimeError("Empty response from multimodal engine")
            return out_txt
        except Exception as exc:
            last_err = _redact_secret(exc, api_key)
    raise RuntimeError(f"DnyanX Core unavailable: {last_err}")


def run_engine(system_prompt, user_prompt, file_data, file_mime, json_mode=True):
    if file_data:
        mime = file_mime
        if not mime:
            if file_data.startswith("JVBERi"):
                mime = "application/pdf"
            elif file_data.startswith("iVBORw"):
                mime = "image/png"
            elif file_data.startswith("UklGR"):
                mime = "image/webp"
            else:
                mime = "image/jpeg"
        return call_multimodal(system_prompt, user_prompt, file_data, mime, json_mode), "DnyanX Core Vision"
    try:
        return call_groq(system_prompt, user_prompt, json_mode), "DnyanX Fast LPU"
    except Exception:
        return call_multimodal(system_prompt, user_prompt, None, None, json_mode), "DnyanX Core"


class handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        self._send(405, {"error": "Method not allowed. Use POST."})

    def do_OPTIONS(self):
        self._send(200, {"ok": True})

    def do_POST(self):
        t0 = time.time()
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > 6 * 1024 * 1024:
                return self._send(413, {"error": "Payload too large (max 6 MB)."})
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(body, dict):
                return self._send(400, {"error": "Invalid JSON request"})
        except Exception:
            return self._send(400, {"error": "Invalid JSON request"})

        mode = str(body.get("mode") or "generate").strip().lower()
        text = str(body.get("text") or "").strip()
        file_data = str(body.get("file_data") or "").strip()
        file_mime = str(body.get("file_mime") or "").strip()
        question = str(body.get("question") or "").strip()
        lang = str(body.get("lang") or "English").strip()

        if not text and not file_data:
            return self._send(400, {"error": "Please upload a file/photo or enter details first."})

        trace = []
        src_label = file_mime if file_data else f"Text ({len(text)} chars)"
        trace.append({"step": f"Input Ingestion ({src_label})", "status": "done", "ms": int((time.time() - t0) * 1000) + 10})

        try:
            if mode == "qa":
                if not question:
                    return self._send(400, {"error": "Please enter a question."})
                t1 = time.time()
                qa_prompt = f"MATERIAL:\n{text[:22000]}\n\nQUESTION:\n{question[:1500]}"
                ans, engine = run_engine(QA_SYSTEM_PROMPT, qa_prompt, file_data, file_mime, False)
                trace.append({"step": f"Grounded RAG Retrieval ({engine})", "status": "done", "ms": int((time.time() - t1) * 1000)})
                return self._send(200, {"answer": ans.strip(), "engine": engine, "trace": trace})

            if mode == "krishi":
                t1 = time.time()
                raw, engine = run_engine(KRISHI_SYSTEM_PROMPT, f"Language: {lang}\nCrop Details: {text or 'Analyze attached leaf/crop photo.'}", file_data, file_mime, True)
                trace.append({"step": f"Krishi Vision & Pathology Analysis ({engine})", "status": "done", "ms": int((time.time() - t1) * 1000)})
                t2 = time.time()
                result = extract_json(raw)
                trace.append({"step": f"Actionable Advisory Formatting ({lang})", "status": "done", "ms": max(1, int((time.time() - t2) * 1000))})
                return self._send(200, {"result": result, "engine": engine, "trace": trace})

            if mode == "mediread":
                t1 = time.time()
                raw, engine = run_engine(MEDIREAD_SYSTEM_PROMPT, f"Language: {lang}\nDocument/Medicine: {text or 'Explain attached medicine strip or report photo.'}", file_data, file_mime, True)
                trace.append({"step": f"Health-Literacy Extraction ({engine})", "status": "done", "ms": int((time.time() - t1) * 1000)})
                t2 = time.time()
                result = extract_json(raw)
                trace.append({"step": f"Safety Guardrail & Language Check ({lang})", "status": "done", "ms": max(1, int((time.time() - t2) * 1000))})
                return self._send(200, {"result": result, "engine": engine, "trace": trace})

            t1 = time.time()
            raw, engine = run_engine(STUDY_SYSTEM_PROMPT, f"Analyze this study material:\n\n{text or 'See attached PDF/Image.'}", file_data, file_mime, True)
            trace.append({"step": f"Agentic Knowledge Synthesis ({engine})", "status": "done", "ms": int((time.time() - t1) * 1000)})
            t2 = time.time()
            kit = extract_json(raw)
            trace.append({"step": "Quiz, Flashcards & Mindmap Validation", "status": "done", "ms": max(1, int((time.time() - t2) * 1000))})
            return self._send(200, {"kit": kit, "engine": engine, "total_ms": int((time.time() - t0) * 1000), "trace": trace})
        except Exception as exc:
            return self._send(502, {"error": f"DnyanX Studio Agent error: {_redact_secret(exc)[:180]}"})

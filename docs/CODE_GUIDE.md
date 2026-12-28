# DnyanX AI — Simple Beginner Code Guide

- `api/chat.py` — Main AI brain: routes fast text to Groq LPU, routes Photo/PDF to DnyanX Core multimodal chain, adds Live Web Search + Supabase RAG.
- `core/web_search.py` — Fetches real-time news/facts via Tavily API with anti-hallucination safety.
- `api/live_token.py` — Creates a 10-minute single-use WebSocket token for DnyanX Live so real API keys stay hidden.
- `api/image.py` — Generates AI images using Cloudflare Workers AI FLUX.1.
- `api/stats.py` — Returns live chat log count from Supabase PostgreSQL.
- `public/index.html` — Core chat interface (Markdown, KaTeX math, Mermaid diagrams).
- `public/live.css` & `public/live.js` — DnyanX Live full-screen Voice Agent, Live Camera, Duplex WebSocket, echo-gate, and chat history auto-save.
- `training/dnyanx_qlora_metrics.json` — Custom 1.5B QLoRA fine-tuning metrics (loss 2.58 -> 0.107).
- `vercel.json` — Sets 60-second serverless timeout limit.

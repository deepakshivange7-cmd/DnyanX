# DnyanX AI — Multimodal Assistant Platform

Live App: https://dnyanx.vercel.app
Event: AI-mind '26 — Intercollegiate Project Expo & Competition (26 Dec 2026)
Team: Team DnyanX (3 Members) | Founder: Deepak Pandhari Shivange

## Architecture Overview
- **Backend (`api/`):** Zero-dependency Python serverless functions (`0.06 MB` bundle) supporting live SSE streaming (`chat.py`), watermark-free FLUX.1 image generation via Cloudflare Workers AI (`image.py`), and live memory stats (`stats.py`).
- **Frontend (`public/`):** Obsidian Glass UI in pure HTML/CSS/JS with live KaTeX textbook math rendering, Mermaid flowcharts, client-side Canvas image compression, Copy, Retry, and Export to Docs.
- **Memory & RAG:** Supabase PostgreSQL (`public.dnyanx_logs`) with Row Level Security (RLS) and live context retrieval.
- **Offline Cluster:** Local distributed inference via `llama.cpp` RPC (`ggml-rpc-server`, port `50052`) across laptops and Android Termux.

## Custom 4-bit QLoRA Fine-Tuning Results
| Metric | Verified Value |
| :--- | :--- |
| Base Model | Qwen/Qwen2.5-1.5B-Instruct |
| Method | 4-bit NF4 QLoRA (PEFT) |
| Trainable Parameters | 2,179,072 (~0.14%) |
| Epochs | 15 |
| Training Time (T4 GPU) | 32 seconds |
| Training Loss Drop | 2.58 -> 0.107 |
| Next Scale Target | 7B / 14B Low-VRAM QLoRA |

"""
DnyanX AI — Live Web Search Module (Beginner-Friendly Structure)
STEP 1: Check if user asked for live/recent info (needs_live_web)
STEP 2: Load hidden TAVILY_API_KEY from Vercel Environment Secrets
STEP 3: Send POST request to Tavily API (fast mode, 12s timeout)
STEP 4: Return top 5 clean headlines with date & URL (or [] safely on error)
"""
import json
import os
import re
import urllib.request

# STEP 1: Keywords that need fresh real-time web results
LIVE_WEB_KEYS = (
    "today", "latest", "news", "current", "recent", "price", "rate",
    "weather", "score", "match", "election", "stock", "nifty", "gold",
    "bitcoin", "2026", "now", "update", "taaza", "aaj", "batmya", "khabar",
)
_LIVE_WEB_RE = re.compile(r"\b(?:" + "|".join(re.escape(k) for k in LIVE_WEB_KEYS) + r")\b", re.I)


def needs_live_web(prompt: str) -> bool:
    """Returns True only if the prompt needs live internet data."""
    q = (prompt or "").lower()
    return bool(_LIVE_WEB_RE.search(q))


def web_search(prompt: str):
    """Fetches top 5 verified live web results using Tavily Search API."""
    # Skip web search for normal math/coding chats to stay fast
    if not needs_live_web(prompt):
        return []

    # STEP 2: Read encrypted API key safely (never hardcoded in code)
    key = os.environ.get("TAVILY_API_KEY", "").strip()
    if not key:
        return []

    try:
        # STEP 3: Build JSON request body and call Tavily API
        q = prompt.strip()[:250]
        is_news = any(
            k in q.lower()
            for k in ("news", "latest", "today", "aaj", "batmya", "khabar", "update")
        )
        body = json.dumps({
            "query": q,
            "search_depth": "fast",
            "max_results": 5,
            "topic": "news" if is_news else "general",
            "include_published_date": True,
        }).encode("utf-8")

        req = urllib.request.Request(
            "https://api.tavily.com/search",
            data=body,
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=12) as r:
            data = json.loads(r.read().decode("utf-8"))

        # STEP 4: Format top 5 results cleanly for the AI prompt
        items = []
        for it in (data.get("results") or [])[:5]:
            title = (it.get("title") or "").strip()
            url = (it.get("url") or "").strip()
            pub = (it.get("published_date") or "").strip()[:16]
            snip = (it.get("content") or "").strip().replace("\n", " ")[:220]
            if title:
                meta = f" ({pub})" if pub else ""
                items.append(f"- {title}{meta}: {snip} [Source: {url}]")
        return items
    except Exception:
        # Safe fallback: return empty list so anti-hallucination guard runs
        return []

// DnyanX AI — Modular Pro Features:
// 1. Private / Local AI Mode Toggle (Cloud vs OpenAI-compatible Local Endpoint)
// 2. Live Code Preview Sandbox (compact Preview button next to Copy)
// 3. Smart Quick-Action Chips below AI replies
// 4. Chat Search (title + content) + Pin & Folders (local + Drive sync)
// 5. 1-Tap Export (.md / Print-to-PDF) for Active Chat & AI Studio Quiz/Flashcards
(function () {
  if (window.__dxProFeaturesLoaded) return;
  window.__dxProFeaturesLoaded = true;

  const PRIV_KEY = "dnyanx_private_mode_v1";
  const DEFAULT_ENDPOINT = "http://127.0.0.1:11434/v1/chat/completions";
  const DEFAULT_MODEL = "deepseek-r1:1.5b";
  const FOLDERS = ["", "Study", "Coding", "Notes"];

  let privCfg = { enabled: false, endpoint: DEFAULT_ENDPOINT, model: DEFAULT_MODEL };
  let activeFolderFilter = "All";
  let activeSearchQuery = "";

  function loadPrivCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(PRIV_KEY) || "null");
      if (raw && typeof raw === "object") {
        privCfg = {
          enabled: Boolean(raw.enabled),
          endpoint: typeof raw.endpoint === "string" && raw.endpoint.trim() ? raw.endpoint.trim() : DEFAULT_ENDPOINT,
          model: typeof raw.model === "string" && raw.model.trim() ? raw.model.trim() : DEFAULT_MODEL,
        };
      }
    } catch (e) {}
  }
  function savePrivCfg() {
    try { localStorage.setItem(PRIV_KEY, JSON.stringify(privCfg)); } catch (e) {}
    syncPrivUI();
  }
  function isValidEndpoint(url) {
    try {
      const u = new URL(url);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch (e) {
      return false;
    }
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]
    ));
  }
  function toast(msg) {
    let t = document.getElementById("dx-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "dx-toast";
      t.style.cssText = "position:fixed;bottom:86px;left:50%;transform:translateX(-50%);background:#14151a;color:#e5e7eb;border:1px solid rgba(56,189,248,0.35);padding:8px 14px;border-radius:999px;font-size:12.5px;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,0.6);transition:opacity .25s;max-width:90vw;text-align:center;";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = "1";
    clearTimeout(t._tm);
    t._tm = setTimeout(() => { t.style.opacity = "0"; }, 2400);
  }
  function downloadText(filename, content, mime) {
    const u = URL.createObjectURL(new Blob([content], { type: mime || "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
  function openPrintSheet(title, bodyHtml) {
    const w = window.open("", "_blank");
    if (!w) { toast("Popup blocked — allow popups to print PDF."); return; }
    w.opener = null;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(title)}</title><style>` +
      `body{font-family:system-ui,-apple-system,sans-serif;max-width:800px;margin:24px auto;padding:0 18px;color:#111827;line-height:1.58}` +
      `.hdr{border-bottom:2px solid #2563eb;padding-bottom:10px;margin-bottom:18px}` +
      `.hdr h1{margin:0;font-size:20px;color:#1e3a8a}` +
      `.hdr p{margin:4px 0 0;font-size:12px;color:#475569}` +
      `.msg{margin:0 0 14px;padding:11px 14px;border-radius:10px;border:1px solid #e2e8f0;page-break-inside:avoid}` +
      `.msg.u{background:#f1f5f9}.msg.m{background:#ffffff}` +
      `.role{font-size:11px;font-weight:700;text-transform:uppercase;color:#2563eb;margin-bottom:5px}` +
      `pre{background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px;overflow-x:auto;font-size:12px;white-space:pre-wrap;word-break:break-word}` +
      `.txt{white-space:pre-wrap;word-break:break-word;font-size:13.5px}` +
      `h2{font-size:16px;margin:18px 0 8px;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:4px}` +
      `.item{margin:8px 0;padding:8px 10px;border:1px solid #e2e8f0;border-radius:8px;page-break-inside:avoid}` +
      `</style></head><body>` +
      `<div class="hdr"><h1>${escHtml(title)}</h1><p>Exported from DnyanX AI • ${escHtml(new Date().toLocaleString())}</p></div>` +
      bodyHtml +
      `</body></html>`
    );
    w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 250);
  }

  loadPrivCfg();

  // =========================================================================
  // 1. PRIVATE / LOCAL AI MODE TOGGLE
  // =========================================================================
  const hdrTools = document.querySelector(".dx-hdr-tools") || document.querySelector("header");
  let privBtn = null;
  if (hdrTools && !document.getElementById("dx-priv-btn")) {
    privBtn = document.createElement("button");
    privBtn.id = "dx-priv-btn";
    privBtn.className = "dx-pill-btn";
    privBtn.type = "button";
    privBtn.title = "Private / Local AI Mode";
    const themeBtn = document.getElementById("dx-theme-btn");
    if (themeBtn && themeBtn.parentNode === hdrTools) hdrTools.insertBefore(privBtn, themeBtn);
    else hdrTools.appendChild(privBtn);
  }

  const comp = document.querySelector("footer .comp");
  const privBanner = document.createElement("div");
  privBanner.id = "dx-priv-banner";
  const privBannerTxt = document.createElement("span");
  const privSwitchBtn = document.createElement("button");
  privSwitchBtn.type = "button";
  privSwitchBtn.textContent = "Switch to Cloud";
  privSwitchBtn.onclick = () => {
    privCfg.enabled = false;
    savePrivCfg();
    toast("Switched to Cloud Mode");
  };
  privBanner.append(privBannerTxt, privSwitchBtn);
  if (comp) comp.insertBefore(privBanner, comp.firstChild);

  const privModal = document.createElement("div");
  privModal.id = "dx-priv-modal";
  privModal.innerHTML =
    `<div class="dx-pro-card">` +
      `<div class="dx-pro-head"><h3>🔒 Private / Local AI Mode</h3><button class="dx-pro-close" id="dx-priv-close" type="button">✕</button></div>` +
      `<div class="dx-pro-toggle-row">` +
        `<button class="dx-pro-mode cloud" id="dx-mode-cloud" type="button">☁️ Cloud Mode</button>` +
        `<button class="dx-pro-mode" id="dx-mode-local" type="button">🔒 Local AI</button>` +
      `</div>` +
      `<label class="dx-pro-label" for="dx-priv-ep">OpenAI-Compatible Endpoint URL</label>` +
      `<input class="dx-pro-input" id="dx-priv-ep" type="url" placeholder="${DEFAULT_ENDPOINT}" />` +
      `<label class="dx-pro-label" for="dx-priv-model">Model Name</label>` +
      `<input class="dx-pro-input" id="dx-priv-model" type="text" placeholder="${DEFAULT_MODEL}" />` +
      `<p class="dx-pro-hint" id="dx-priv-status">Routes prompts directly from your browser to your self-hosted server (e.g., Ollama). For browser access, start Ollama with <code>OLLAMA_ORIGINS="*" ollama serve</code>.</p>` +
      `<div class="dx-pro-actions">` +
        `<button class="dx-pro-btn" id="dx-priv-test" type="button">Test Endpoint</button>` +
        `<button class="dx-pro-btn primary" id="dx-priv-save" type="button">Save Settings</button>` +
      `</div>` +
    `</div>`;
  document.body.appendChild(privModal);

  const elModeCloud = document.getElementById("dx-mode-cloud");
  const elModeLocal = document.getElementById("dx-mode-local");
  const elEp = document.getElementById("dx-priv-ep");
  const elModel = document.getElementById("dx-priv-model");
  const elStatus = document.getElementById("dx-priv-status");
  let draftEnabled = privCfg.enabled;

  function syncDraftButtons() {
    elModeCloud.classList.toggle("active", !draftEnabled);
    elModeLocal.classList.toggle("active", draftEnabled);
  }
  function openPrivModal() {
    draftEnabled = privCfg.enabled;
    elEp.value = privCfg.endpoint;
    elModel.value = privCfg.model;
    elStatus.textContent = "Routes prompts directly from your browser to your self-hosted server (e.g., Ollama). For browser access, run: OLLAMA_ORIGINS=\"*\" ollama serve";
    syncDraftButtons();
    privModal.classList.add("open");
  }
  function syncPrivUI() {
    if (privBtn) {
      privBtn.classList.toggle("on-priv", privCfg.enabled);
      privBtn.textContent = privCfg.enabled ? "🔒 Local" : "🔒";
      privBtn.title = privCfg.enabled
        ? `Private Mode ON (${privCfg.model}) — tap to configure`
        : "Switch to Private / Local AI Mode";
    }
    privBanner.classList.toggle("show", privCfg.enabled);
    if (privCfg.enabled) {
      privBannerTxt.textContent = `🔒 Private Local Mode • ${privCfg.model}`;
    }
  }

  if (privBtn) privBtn.onclick = openPrivModal;
  document.getElementById("dx-priv-close").onclick = () => privModal.classList.remove("open");
  privModal.addEventListener("click", (e) => { if (e.target === privModal) privModal.classList.remove("open"); });
  elModeCloud.onclick = () => { draftEnabled = false; syncDraftButtons(); };
  elModeLocal.onclick = () => { draftEnabled = true; syncDraftButtons(); };

  document.getElementById("dx-priv-save").onclick = () => {
    const ep = elEp.value.trim() || DEFAULT_ENDPOINT;
    const mod = elModel.value.trim() || DEFAULT_MODEL;
    if (draftEnabled && !isValidEndpoint(ep)) {
      elStatus.textContent = "Please enter a valid http:// or https:// endpoint URL.";
      return;
    }
    privCfg = { enabled: draftEnabled, endpoint: ep, model: mod };
    savePrivCfg();
    privModal.classList.remove("open");
    toast(privCfg.enabled ? `🔒 Private Mode ON (${privCfg.model})` : "☁️ Cloud Mode active");
  };

  document.getElementById("dx-priv-test").onclick = async () => {
    const ep = elEp.value.trim() || DEFAULT_ENDPOINT;
    const mod = elModel.value.trim() || DEFAULT_MODEL;
    if (!isValidEndpoint(ep)) {
      elStatus.textContent = "Invalid URL — must start with http:// or https://";
      return;
    }
    elStatus.textContent = "⏳ Testing local endpoint...";
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await rawFetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: mod, messages: [{ role: "user", content: "Reply with: OK" }], max_tokens: 16, stream: false }),
        signal: ctl.signal,
      });
      clearTimeout(tm);
      if (!r.ok) {
        elStatus.textContent = `⚠️ Server responded with HTTP ${r.status}. Check model name "${mod}" and endpoint path.`;
        return;
      }
      elStatus.textContent = `✅ Connected to ${mod}! Tap Save Settings to activate.`;
    } catch (err) {
      clearTimeout(tm);
      const isMixed = window.location.protocol === "https:" && ep.startsWith("http:");
      elStatus.textContent = isMixed
        ? "⚠️ Blocked or unreachable: HTTPS pages often block http:// local endpoints (mixed content) unless using localhost/tunnel with CORS enabled."
        : "⚠️ Could not reach endpoint. Make sure Ollama/server is running with CORS allowed (OLLAMA_ORIGINS=\"*\").";
    }
  };

  syncPrivUI();

  // Intercept /api/ai_chat_engine when Private Mode is ON
  const rawFetch = window.fetch.bind(window);
  if (!window.__dxPrivFetchPatched) {
    window.__dxPrivFetchPatched = true;
    window.fetch = async function (input, init) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (!privCfg.enabled || !url.includes("/api/ai_chat_engine") || !init || typeof init.body !== "string") {
        return rawFetch(input, init);
      }
      let reqBody = {};
      try { reqBody = JSON.parse(init.body); } catch (e) { return rawFetch(input, init); }
      const ep = privCfg.endpoint;
      if (!isValidEndpoint(ep)) {
        return new Response(JSON.stringify({
          error: "Invalid Local AI endpoint URL. Open 🔒 Private Mode settings to fix it or switch to Cloud Mode.",
        }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      const messages = [];
      (Array.isArray(reqBody.history) ? reqBody.history : []).slice(-8).forEach((h) => {
        if (!h || !h.text) return;
        const r = (h.role === "model" || h.role === "assistant" || h.role === "ai") ? "assistant" : "user";
        messages.push({ role: r, content: String(h.text) });
      });
      if (reqBody.image_b64 && reqBody.image_mime && String(reqBody.image_mime).startsWith("image/")) {
        messages.push({
          role: "user",
          content: [
            { type: "text", text: String(reqBody.prompt || "Analyze this image.") },
            { type: "image_url", image_url: { url: `data:${reqBody.image_mime};base64,${reqBody.image_b64}` } },
          ],
        });
      } else {
        messages.push({ role: "user", content: String(reqBody.prompt || "") });
      }
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 60000);
      try {
        const res = await rawFetch(ep, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: privCfg.model, messages, stream: false }),
          signal: ctl.signal,
        });
        clearTimeout(tm);
        const rawTxt = await res.text();
        let data = {};
        try { data = JSON.parse(rawTxt); } catch (e) {}
        if (!res.ok) {
          const msg = (data.error && (data.error.message || data.error)) || `HTTP ${res.status}`;
          return new Response(JSON.stringify({
            error: `Local AI error (${msg}). Check endpoint "${ep}", model "${privCfg.model}", or switch back to Cloud Mode.`,
          }), { status: 502, headers: { "Content-Type": "application/json" } });
        }
        let reply =
          (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) ||
          (data.message && data.message.content) ||
          data.response ||
          "";
        reply = String(reply).replace(/<think>([\s\S]*?)<\/think>/gi, (_, inner) => {
          const t = inner.trim();
          return t ? `### Thinking\n${t}\n\n` : "";
        }).trim();
        if (!reply) reply = "Local model returned an empty response.";
        return new Response(JSON.stringify({ reply, rag_count: 0, local: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      } catch (err) {
        clearTimeout(tm);
        const reason = err && err.name === "AbortError"
          ? "Local AI request timed out (60s)."
          : `Could not reach local AI endpoint (${ep}). Ensure Ollama/server is running with CORS enabled (OLLAMA_ORIGINS="*").`;
        return new Response(JSON.stringify({
          error: `${reason} You can tap "Switch to Cloud" above to keep chatting.`,
        }), { status: 503, headers: { "Content-Type": "application/json" } });
      }
    };
  }

  // =========================================================================
  // 2. LIVE CODE PREVIEW SANDBOX (compact button inside .codehead next to Copy)
  // =========================================================================
  function getPreviewModal() {
    let modal = document.getElementById("dx-canvas-modal");
    let frame = document.getElementById("dx-canvas-frame");
    if (!modal || !frame) {
      modal = document.createElement("div");
      modal.id = "dx-canvas-modal";
      modal.innerHTML =
        `<div class="dx-canvas-box">` +
          `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #334155;">` +
            `<strong style="font-size:14px;">✨ DnyanX Live Code Preview</strong>` +
            `<button id="dx-canvas-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">✕</button>` +
          `</div>` +
          `<iframe id="dx-canvas-frame" sandbox="allow-scripts" style="flex:1;border:none;background:#fff;"></iframe>` +
        `</div>`;
      document.body.appendChild(modal);
      frame = document.getElementById("dx-canvas-frame");
      document.getElementById("dx-canvas-close").onclick = () => {
        frame.srcdoc = "";
        modal.classList.remove("open");
      };
    }
    // Strictly enforce sandbox without allow-same-origin
    frame.setAttribute("sandbox", "allow-scripts");
    return { modal, frame };
  }

  function buildPreviewDoc(code, lang) {
    const l = (lang || "").toLowerCase();
    const raw = String(code || "");
    if (/^(html|htm|svg|xml)$/.test(l) || /(<!doctype|<html|<body|<div|<svg|<canvas)/i.test(raw)) {
      if (/<html\b/i.test(raw)) return raw;
      return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;margin:14px;color:#111827;background:#fff}svg{max-width:100%;height:auto}</style></head><body>${raw}</body></html>`;
    }
    if (l === "css") {
      return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;margin:16px;background:#fff;color:#111827}${raw}</style></head><body><div class="box card container"><h3>CSS Live Preview</h3><p>Sample paragraph for previewing your styles.</p><button>Sample Button</button></div></body></html>`;
    }
    // JavaScript snippet: capture console.log cleanly inside sandbox
    const safeJs = raw.replace(/<\/script/gi, "<\\/script");
    return `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:ui-monospace,monospace;font-size:13px;margin:14px;background:#0f172a;color:#e2e8f0;white-space:pre-wrap}</style></head><body><div id="out"></div><script>(function(){var out=document.getElementById("out");function log(){var s=Array.prototype.slice.call(arguments).map(function(x){try{return typeof x==="object"?JSON.stringify(x,null,2):String(x);}catch(e){return String(x);}}).join(" ");var d=document.createElement("div");d.textContent=s;out.appendChild(d);}console.log=log;console.info=log;console.warn=function(){log.apply(null,["[warn]"].concat(Array.prototype.slice.call(arguments)));};console.error=function(){log.apply(null,["[error]"].concat(Array.prototype.slice.call(arguments)));};try{${safeJs}}catch(err){log("Error:",err&&err.message?err.message:err);}})();<\/script></body></html>`;
  }

  function enhanceCodeHeaders() {
    document.querySelectorAll(".codebox").forEach((box) => {
      if (box.dataset.dxHeadPrev) return;
      const head = box.querySelector(".codehead");
      const codeEl = box.querySelector("pre code");
      if (!head || !codeEl) return;
      const langSpan = head.querySelector("span");
      const lang = ((langSpan && langSpan.textContent) || "").trim().toLowerCase();
      const txt = codeEl.textContent || "";
      const isWeb = /^(html|htm|css|js|javascript|svg|xml)$/.test(lang) ||
        /(<!doctype|<html|<div|<svg|<canvas|<style)/i.test(txt);
      if (!isWeb) return;
      box.dataset.dxHeadPrev = "1";
      const pre = box.querySelector("pre");
      if (pre) pre.dataset.dxPrev = "1"; // prevent duplicate button from power_features.js
      const oldBelow = box.querySelector(".dx-preview-btn");
      if (oldBelow) oldBelow.remove();

      const copyBtn = head.querySelector("button");
      const acts = document.createElement("span");
      acts.className = "dx-head-acts";
      const pvBtn = document.createElement("button");
      pvBtn.type = "button";
      pvBtn.className = "dx-head-preview";
      pvBtn.textContent = "▶ Preview";
      pvBtn.onclick = () => {
        const { modal, frame } = getPreviewModal();
        frame.srcdoc = buildPreviewDoc(codeEl.textContent || "", lang);
        modal.classList.add("open");
      };
      if (copyBtn) {
        head.insertBefore(acts, copyBtn);
        acts.append(pvBtn, copyBtn);
      } else {
        acts.appendChild(pvBtn);
        head.appendChild(acts);
      }
    });
  }

  // =========================================================================
  // 3. SMART QUICK-ACTION CHIPS BELOW COMPLETED AI REPLIES
  // =========================================================================
  const CHIPS = [
    { label: "मराठीत सांगा", makePrompt: (ctx) => `खालील उत्तर सोप्या मराठी भाषेत समजावून सांगा:\n\n${ctx}` },
    { label: "2-Mark Ans", makePrompt: (ctx) => `Rewrite this answer for a 2-mark exam question: 3-4 crisp bullet points plus 1 short example.\n\n${ctx}` },
    { label: "MCQ Banav", makePrompt: (ctx) => `Create 3 quick multiple-choice questions (MCQs) with 4 options, correct answer, and 1-line explanation based on this answer:\n\n${ctx}` },
    { label: "SVG Diagram", makePrompt: (ctx) => `Create a clean, self-contained HTML+SVG diagram inside an \`\`\`html code block illustrating the key concept from this answer:\n\n${ctx}` },
  ];

  function getCleanReplySnippet(row) {
    const rawTa = row.querySelector("textarea[hidden]");
    if (rawTa && rawTa.value) return rawTa.value.trim().slice(0, 2200);
    const slot = row.querySelector(".md-slot");
    return ((slot && slot.innerText) || "").trim().slice(0, 2200);
  }

  function sendFollowUp(text) {
    const p = document.getElementById("prompt");
    if (!p) return;
    p.value = text;
    p.dispatchEvent(new Event("input", { bubbles: true }));
    if (typeof window.send === "function") window.send();
    else {
      const sb = document.getElementById("send");
      if (sb) sb.click();
    }
  }

  function attachChips() {
    const msgs = document.getElementById("msgs");
    if (!msgs) return;
    msgs.querySelectorAll(".row:not(.u)").forEach((row) => {
      if (row.dataset.dxChips) return;
      if (row.querySelector(".dots")) return;
      const bubble = row.querySelector(".bubble-b");
      const slot = row.querySelector(".md-slot");
      if (!bubble || !slot) return;
      if (slot.style && slot.style.whiteSpace === "pre-wrap") return; // still streaming
      if (!row.querySelector(".acts")) return; // completed messages always have .acts
      row.dataset.dxChips = "1";

      const wrap = document.createElement("div");
      wrap.className = "dx-chips-row";
      CHIPS.forEach((chip) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "dx-chip";
        b.textContent = chip.label;
        b.onclick = () => {
          const snippet = getCleanReplySnippet(row);
          if (!snippet) return;
          sendFollowUp(chip.makePrompt(snippet));
        };
        wrap.appendChild(b);
      });
      bubble.appendChild(wrap);
    });
  }

  // =========================================================================
  // 4. CHAT SEARCH (TITLE + CONTENT) + PIN & FOLDERS
  // =========================================================================
  const chatList = document.getElementById("chatList");
  if (chatList && chatList.parentNode) {
    // Ensure search input exists (voice_mic_pro.js usually creates it)
    let searchEl = document.getElementById("dx-chat-search");
    if (!searchEl) {
      searchEl = document.createElement("input");
      searchEl.id = "dx-chat-search";
      searchEl.type = "search";
      searchEl.placeholder = "🔍 Search chats...";
      chatList.parentNode.insertBefore(searchEl, chatList);
    } else {
      searchEl.placeholder = "🔍 Search titles & messages...";
    }

    // Add folder filter bar
    if (!document.getElementById("dx-folder-bar")) {
      const fBar = document.createElement("div");
      fBar.id = "dx-folder-bar";
      ["All", "Pinned", "Study", "Coding", "Notes"].forEach((name) => {
        const p = document.createElement("button");
        p.type = "button";
        p.className = "dx-f-pill" + (name === "All" ? " active" : "");
        p.textContent = name === "Pinned" ? "📌 Pinned" : name;
        p.onclick = () => {
          activeFolderFilter = name;
          fBar.querySelectorAll(".dx-f-pill").forEach((x) => x.classList.remove("active"));
          p.classList.add("active");
          if (typeof window.renderList === "function") window.renderList();
        };
        fBar.appendChild(p);
      });
      chatList.parentNode.insertBefore(fBar, chatList);
    }

    searchEl.oninput = () => {
      activeSearchQuery = searchEl.value.trim().toLowerCase();
      if (typeof window.renderList === "function") window.renderList();
    };

    // Replace renderList with pin/folder/content-search aware renderer (safe DOM APIs)
    if (typeof window.renderList === "function" && !window.__dxProListPatched) {
      window.__dxProListPatched = true;
      window.renderList = function () {
        const el = document.getElementById("chatList");
        if (!el || typeof chats === "undefined") return;
        el.innerHTML = "";

        const q = activeSearchQuery;
        const filtered = chats
          .map((c, idx) => ({ c, idx }))
          .filter(({ c }) => {
            if (!c) return false;
            if (activeFolderFilter === "Pinned" && !c.pinned) return false;
            if (["Study", "Coding", "Notes"].includes(activeFolderFilter) && c.folder !== activeFolderFilter) return false;
            if (!q) return true;
            if ((c.title || "").toLowerCase().includes(q)) return true;
            if ((c.folder || "").toLowerCase().includes(q)) return true;
            return (Array.isArray(c.messages) ? c.messages : []).some((m) =>
              m && typeof m.text === "string" && m.text.toLowerCase().includes(q)
            );
          })
          .sort((a, b) => {
            const pa = a.c.pinned ? 1 : 0;
            const pb = b.c.pinned ? 1 : 0;
            if (pa !== pb) return pb - pa;
            return a.idx - b.idx;
          });

        if (!filtered.length) {
          const empty = document.createElement("div");
          empty.style.cssText = "padding:12px 10px;font-size:12px;color:#71717A";
          empty.textContent = chats.length ? "No matching chats" : "No saved chats yet";
          el.appendChild(empty);
          return;
        }

        filtered.forEach(({ c }) => {
          const item = document.createElement("div");
          item.className = "c-item" + (c.id === activeId ? " active" : "") + (c.pinned ? " pinned-item" : "");
          item.onclick = () => { if (typeof window.openChat === "function") window.openChat(c.id); };

          const title = document.createElement("span");
          title.className = "c-title";
          title.textContent = (c.pinned ? "📌 " : "") + (c.title || "New chat");

          const meta = document.createElement("span");
          meta.className = "c-meta";

          const tag = document.createElement("span");
          tag.className = "c-tag";
          tag.title = "Change folder";
          tag.textContent = c.folder || "+Tag";
          tag.style.opacity = c.folder ? "1" : "0.55";
          tag.onclick = (ev) => {
            ev.stopPropagation();
            const nextIdx = (FOLDERS.indexOf(c.folder || "") + 1) % FOLDERS.length;
            c.folder = FOLDERS[nextIdx];
            if (typeof window.saveChats === "function") window.saveChats();
            window.renderList();
            toast(c.folder ? `Moved to ${c.folder}` : "Folder tag removed");
          };

          const pinBtn = document.createElement("button");
          pinBtn.type = "button";
          pinBtn.className = "c-act" + (c.pinned ? " pinned" : "");
          pinBtn.title = c.pinned ? "Unpin chat" : "Pin chat";
          pinBtn.textContent = "★";
          pinBtn.onclick = (ev) => {
            ev.stopPropagation();
            c.pinned = !c.pinned;
            if (typeof window.saveChats === "function") window.saveChats();
            window.renderList();
          };

          const del = document.createElement("button");
          del.type = "button";
          del.className = "c-del";
          del.title = "Delete chat";
          del.textContent = "✕";
          del.onclick = (ev) => {
            ev.stopPropagation();
            if (typeof window.delChat === "function") window.delChat(c.id);
          };

          meta.append(tag, pinBtn, del);
          item.append(title, meta);
          el.appendChild(item);
        });
      };
      window.renderList();
    }
  }

  // =========================================================================
  // 5. 1-TAP EXPORT (.md / Print-to-PDF) FOR ACTIVE CHAT & AI STUDIO
  // =========================================================================
  function getActiveChat() {
    if (typeof chats === "undefined" || !Array.isArray(chats)) return null;
    if (typeof activeId !== "undefined" && activeId) {
      return chats.find((x) => x && x.id === activeId) || null;
    }
    return null;
  }

  function exportChatMd() {
    const c = getActiveChat();
    if (!c || !Array.isArray(c.messages) || !c.messages.length) {
      toast("No messages in the active chat to export.");
      return;
    }
    const lines = [
      `# ${c.title || "DnyanX Chat"}`,
      "",
      `> Exported from DnyanX AI on ${new Date().toLocaleString()}${c.folder ? ` • Folder: ${c.folder}` : ""}`,
      "",
      "---",
      "",
    ];
    c.messages.forEach((m) => {
      lines.push(m.role === "user" ? "### You" : "### DnyanX");
      lines.push("");
      if (m.fileLabel) lines.push(`*Attachment:* ${m.fileLabel}\n`);
      lines.push(String(m.text || ""));
      lines.push("", "---", "");
    });
    const safeName = (c.title || "DnyanX_Chat").replace(/[^\w\-]+/g, "_").slice(0, 40) || "DnyanX_Chat";
    downloadText(`${safeName}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
    toast("📄 Downloaded Markdown (.md)");
  }

  function exportChatPrint() {
    const c = getActiveChat();
    if (!c || !Array.isArray(c.messages) || !c.messages.length) {
      toast("No messages in the active chat to print.");
      return;
    }
    const html = c.messages.map((m) => {
      const isU = m.role === "user";
      const safe = escHtml(m.text || "");
      return `<div class="msg ${isU ? "u" : "m"}"><div class="role">${isU ? "You" : "DnyanX AI"}</div><div class="txt">${safe}</div></div>`;
    }).join("");
    openPrintSheet(`DnyanX — ${c.title || "Chat Export"}`, html);
  }

  function exportStudioMd() {
    const kit = typeof window.__dxGetStudioKit === "function" ? window.__dxGetStudioKit() : null;
    if (!kit) { toast("Run Study Studio first to export quiz/flashcards."); return; }
    const out = [`# ${kit.title || "DnyanX Study Kit"}`, "", kit.summary || "", ""];
    if (Array.isArray(kit.key_points) && kit.key_points.length) {
      out.push("## Key Concepts", ...kit.key_points.map((p) => `- ${p}`), "");
    }
    if (Array.isArray(kit.quiz) && kit.quiz.length) {
      out.push("## Quiz");
      kit.quiz.forEach((q, i) => {
        out.push(`\n**Q${i + 1}. ${q.q || ""}**`);
        (q.options || []).forEach((o, oi) => out.push(`- ${String.fromCharCode(65 + oi)}. ${o}`));
        const ansIdx = Number(q.answer);
        if (!Number.isNaN(ansIdx) && (q.options || [])[ansIdx]) {
          out.push(`> **Answer:** ${String.fromCharCode(65 + ansIdx)}. ${q.options[ansIdx]}${q.explanation ? ` — ${q.explanation}` : ""}`);
        }
      });
      out.push("");
    }
    if (Array.isArray(kit.flashcards) && kit.flashcards.length) {
      out.push("## Flashcards");
      kit.flashcards.forEach((fc, i) => {
        out.push(`\n**${i + 1}. ${fc.front || ""}**\n${fc.back || ""}`);
      });
      out.push("");
    }
    const safeName = (kit.title || "DnyanX_Study_Kit").replace(/[^\w\-]+/g, "_").slice(0, 40) || "DnyanX_Study_Kit";
    downloadText(`${safeName}.md`, out.join("\n"), "text/markdown;charset=utf-8");
    toast("📄 Downloaded Study Kit (.md)");
  }

  function exportStudioPrint() {
    const kit = typeof window.__dxGetStudioKit === "function" ? window.__dxGetStudioKit() : null;
    if (!kit) { toast("Run Study Studio first to print quiz/flashcards."); return; }
    let html = `<h2>Summary</h2><div class="item">${escHtml(kit.summary || "")}</div>`;
    if (Array.isArray(kit.key_points) && kit.key_points.length) {
      html += `<h2>Key Concepts</h2><ul>${kit.key_points.map((p) => `<li>${escHtml(p)}</li>`).join("")}</ul>`;
    }
    if (Array.isArray(kit.quiz) && kit.quiz.length) {
      html += `<h2>Quiz</h2>` + kit.quiz.map((q, i) => {
        const opts = (q.options || []).map((o, oi) => `<div>${String.fromCharCode(65 + oi)}. ${escHtml(o)}</div>`).join("");
        const ansIdx = Number(q.answer);
        const ans = !Number.isNaN(ansIdx) && (q.options || [])[ansIdx]
          ? `<div style="margin-top:4px;font-weight:600;color:#065f46">Answer: ${String.fromCharCode(65 + ansIdx)}. ${escHtml(q.options[ansIdx])}</div>`
          : "";
        return `<div class="item"><strong>Q${i + 1}. ${escHtml(q.q || "")}</strong>${opts}${ans}<div style="font-size:12px;color:#475569">${escHtml(q.explanation || "")}</div></div>`;
      }).join("");
    }
    if (Array.isArray(kit.flashcards) && kit.flashcards.length) {
      html += `<h2>Flashcards</h2>` + kit.flashcards.map((fc, i) =>
        `<div class="item"><strong>${i + 1}. ${escHtml(fc.front || "")}</strong><div style="margin-top:4px">${escHtml(fc.back || "")}</div></div>`
      ).join("");
    }
    openPrintSheet(`DnyanX Study Kit — ${kit.title || "Notes"}`, html);
  }

  // Export modal + sidebar trigger
  const exportModal = document.createElement("div");
  exportModal.id = "dx-export-modal";
  exportModal.innerHTML =
    `<div class="dx-pro-card">` +
      `<div class="dx-pro-head"><h3>📥 Export Chat</h3><button class="dx-pro-close" id="dx-exp-close" type="button">✕</button></div>` +
      `<p class="dx-pro-hint" style="margin:0 0 10px;">Download the active chat as a clean Markdown file or open a print-to-PDF sheet.</p>` +
      `<div class="dx-pro-actions">` +
        `<button class="dx-pro-btn primary" id="dx-exp-md" type="button">📄 Export .md</button>` +
        `<button class="dx-pro-btn" id="dx-exp-print" type="button">🖨 Print / PDF</button>` +
      `</div>` +
    `</div>`;
  document.body.appendChild(exportModal);
  document.getElementById("dx-exp-close").onclick = () => exportModal.classList.remove("open");
  exportModal.addEventListener("click", (e) => { if (e.target === exportModal) exportModal.classList.remove("open"); });
  document.getElementById("dx-exp-md").onclick = () => { exportModal.classList.remove("open"); exportChatMd(); };
  document.getElementById("dx-exp-print").onclick = () => { exportModal.classList.remove("open"); exportChatPrint(); };

  const sidebar = document.querySelector("aside, nav.sidebar, #sidebar, .sidebar");
  if (sidebar && !document.getElementById("dx-export-sb-btn")) {
    const expBtn = document.createElement("button");
    expBtn.id = "dx-export-sb-btn";
    expBtn.className = "dx-sb-btn";
    expBtn.type = "button";
    expBtn.textContent = "📥 Export Chat (.md / PDF)";
    expBtn.onclick = () => {
      if (typeof window.toggleSb === "function") window.toggleSb(false);
      exportModal.classList.add("open");
    };
    const privSbBtn = document.createElement("button");
    privSbBtn.id = "dx-priv-sb-btn";
    privSbBtn.className = "dx-sb-btn";
    privSbBtn.type = "button";
    privSbBtn.textContent = "🔒 Private / Local AI Mode";
    privSbBtn.onclick = () => {
      if (typeof window.toggleSb === "function") window.toggleSb(false);
      openPrivModal();
    };
    const authBtn = document.getElementById("dx-auth-btn");
    if (authBtn && authBtn.parentNode === sidebar) {
      sidebar.insertBefore(expBtn, authBtn);
      sidebar.insertBefore(privSbBtn, authBtn);
    } else {
      sidebar.append(expBtn, privSbBtn);
    }
  }

  // Inject Study Studio Quiz/Flashcards export buttons
  const studioRes = document.getElementById("dx-study-results");
  if (studioRes && !document.getElementById("dx-studio-export-bar")) {
    const bar = document.createElement("div");
    bar.id = "dx-studio-export-bar";
    const mdBtn = document.createElement("button");
    mdBtn.type = "button";
    mdBtn.className = "dx-study-btn";
    mdBtn.textContent = "📄 Export Kit (.md)";
    mdBtn.onclick = exportStudioMd;
    const prBtn = document.createElement("button");
    prBtn.type = "button";
    prBtn.className = "dx-study-btn";
    prBtn.textContent = "🖨 Print Quiz / Flashcards";
    prBtn.onclick = exportStudioPrint;
    bar.append(mdBtn, prBtn);
    studioRes.insertBefore(bar, studioRes.firstChild);
  }

  // Run lightweight observer for Preview button + Quick-Action Chips
  function runEnhancers() {
    enhanceCodeHeaders();
    attachChips();
  }
  runEnhancers();
  let enhT = null;
  new MutationObserver(() => {
    clearTimeout(enhT);
    enhT = setTimeout(runEnhancers, 220);
  }).observe(document.body, { childList: true, subtree: true });
})();

// DnyanX AI - Clean Unified UI: Deep Think, Temp Chat, Custom Instructions, Canvas Preview & Read Aloud
(function () {
  if (window.__dxPowerLoaded) return;
  window.__dxPowerLoaded = true;

  const INST_KEY = "dnyanx_custom_instructions";
  let deepThink = false;
  let tempChat = false;

  // Step 1: Clean minimal styling (hide floating Studio pill & manual Live EN/HI/MR buttons)
  const st = document.createElement("style");
  st.textContent = `
    #dx-study-fab { display: none !important; }
    .dxl-langs { display: none !important; }
    .dx-hdr-tools { display: flex; align-items: center; gap: 6px; margin-left: auto; flex-shrink: 0; }
    .dx-pill-btn {
      background: #18181b; color: #d4d4d8; border: 1px solid rgba(255,255,255,0.12);
      border-radius: 999px; padding: 5px 10px; font-size: 12px; font-weight: 600;
      cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;
    }
    @media (max-width: 420px) {
      header { gap: 6px !important; padding: 0 10px !important; }
      .dx-hdr-tools { gap: 4px; }
      .dx-pill-btn { padding: 4px 8px; font-size: 11px; }
      .logo { font-size: 14px !important; gap: 6px !important; }
    }
    .dx-pill-btn.on-think { background: rgba(59,130,246,0.2); color: #93c5fd; border-color: #3b82f6; }
    .dx-pill-btn.on-temp { background: rgba(168,85,247,0.22); color: #d8b4fe; border-color: #a855f7; }
    .dx-sb-btn {
      width: calc(100% - 16px); margin: 4px 8px;
      background: #18181b; color: #e4e4e7;
      border: 1px solid rgba(255,255,255,0.1); border-radius: 12px;
      padding: 9px 12px; font-size: 13px; font-weight: 600;
      cursor: pointer; text-align: left;
    }
    #dx-inst-modal, #dx-canvas-modal {
      display: none; position: fixed; inset: 0; z-index: 10070;
      background: rgba(2,6,23,0.88); justify-content: center; align-items: center; padding: 14px;
      font-family: system-ui, sans-serif; color: #fff;
    }
    #dx-inst-modal.open, #dx-canvas-modal.open { display: flex; }
    .dx-inst-card {
      width: 100%; max-width: 390px; background: #0f172a;
      border: 1px solid #334155; border-radius: 16px; padding: 20px;
    }
    .dx-canvas-box {
      width: 100%; max-width: 900px; height: 86vh; background: #0f172a;
      border: 1px solid #334155; border-radius: 16px; display: flex; flex-direction: column; overflow: hidden;
    }
    .dx-preview-btn {
      display: inline-flex; align-items: center; gap: 4px; margin: 6px 0 2px;
      background: #2563eb; color: #fff; border: none; border-radius: 8px;
      padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .dx-tts-mini {
      background: none; border: 1px solid rgba(255,255,255,0.12); color: #a1a1aa;
      border-radius: 8px; padding: 3px 8px; font-size: 12px; cursor: pointer; margin-top: 6px;
    }
    .dx-tts-mini:hover { color: #fff; border-color: #38bdf8; }
    .dx-tbl-wrap { overflow-x: auto; margin: 12px 0; border: 1px solid #27272a; border-radius: 12px; }
    .dx-tbl { width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; }
    .dx-tbl th { background: #18181b; color: #f4f4f5; padding: 9px 11px; border-bottom: 1px solid #3f3f46; font-weight: 700; }
    .dx-tbl td { padding: 8px 11px; border-bottom: 1px solid #27272a; color: #d4d4d8; vertical-align: top; }
    .dx-tbl tr:last-child td { border-bottom: none; }

  `;
  document.head.appendChild(st);

  // Step 2: Header tools -> "⚡ Instant / 🧠 Think" + "🕵️ Temp"
  const header = document.querySelector("header");
  if (header) {
    const wrap = document.createElement("div");
    wrap.className = "dx-hdr-tools";
    wrap.innerHTML = `
      <button id="dx-think-btn" class="dx-pill-btn" type="button" title="Toggle Instant / Deep Think">⚡ Instant</button>
      <button id="dx-temp-btn" class="dx-pill-btn" type="button" title="Temporary Chat (Not Saved)">🕵️</button>
    `;
    header.appendChild(wrap);

    const thinkBtn = document.getElementById("dx-think-btn");
    const tempBtn = document.getElementById("dx-temp-btn");

    thinkBtn.onclick = () => {
      deepThink = !deepThink;
      thinkBtn.textContent = deepThink ? "🧠 Think" : "⚡ Instant";
      thinkBtn.classList.toggle("on-think", deepThink);
    };

    tempBtn.onclick = () => {
      tempChat = !tempChat;
      tempBtn.textContent = tempChat ? "🕵️ Temp ON" : "🕵️";
      tempBtn.classList.toggle("on-temp", tempChat);
      if (tempChat && typeof window.newChat === "function") window.newChat();
    };
  }

  // Step 3: Clean Sidebar -> Only "⚙️ Custom Instructions" above Sign in
  const sidebar = document.querySelector("aside, nav.sidebar, #sidebar, .sidebar");
  const authBtn = document.getElementById("dx-auth-btn");
  if (sidebar) {
    const instBtn = document.createElement("button");
    instBtn.className = "dx-sb-btn";
    instBtn.type = "button";
    instBtn.textContent = "⚙️ Custom Instructions";
    instBtn.onclick = () => {
      try { document.getElementById("dx-inst-text").value = localStorage.getItem(INST_KEY) || ""; } catch (e) { document.getElementById("dx-inst-text").value = ""; }
      document.getElementById("dx-inst-modal").classList.add("open");
      if (typeof window.toggleSb === "function") window.toggleSb(false);
    };
    if (authBtn && authBtn.parentNode === sidebar) sidebar.insertBefore(instBtn, authBtn);
    else sidebar.appendChild(instBtn);
  }

  // Step 4: Custom Instructions Modal
  const modal = document.createElement("div");
  modal.id = "dx-inst-modal";
  modal.innerHTML = `
    <div class="dx-inst-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-size:16px;">⚙️ Custom Instructions</h3>
        <button id="dx-inst-close" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">✕</button>
      </div>
      <p style="margin:0 0 10px;color:#94a3b8;font-size:12.5px;">Set your preferred answer style (language, tone, bullet format):</p>
      <textarea id="dx-inst-text" rows="4" placeholder="Example: Explain step-by-step in simple Marathi or English."
        style="width:100%;box-sizing:border-box;background:#020617;color:#fff;border:1px solid #334155;border-radius:10px;padding:10px;font-size:13.5px;"></textarea>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button id="dx-inst-save" style="flex:1;padding:10px;border:none;border-radius:10px;background:#fff;color:#0f172a;font-weight:700;cursor:pointer;">Save</button>
        <button id="dx-inst-clear" style="padding:10px 14px;border:1px solid #334155;border-radius:10px;background:#1e293b;color:#cbd5e1;font-weight:600;cursor:pointer;">Clear</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  document.getElementById("dx-inst-close").onclick = () => modal.classList.remove("open");
  document.getElementById("dx-inst-save").onclick = () => {
    try { localStorage.setItem(INST_KEY, document.getElementById("dx-inst-text").value.trim()); } catch (e) {}
    modal.classList.remove("open");
  };
  document.getElementById("dx-inst-clear").onclick = () => {
    try { localStorage.removeItem(INST_KEY); } catch (e) {}
    document.getElementById("dx-inst-text").value = "";
    modal.classList.remove("open");
  };

  // Step 5: Live Canvas Preview Modal (run HTML/CSS/JS code blocks live)
  const canvasModal = document.createElement("div");
  canvasModal.id = "dx-canvas-modal";
  canvasModal.innerHTML = `
    <div class="dx-canvas-box">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #334155;">
        <strong style="font-size:14px;">✨ DnyanX Live Canvas Preview</strong>
        <button id="dx-canvas-close" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">✕</button>
      </div>
      <iframe id="dx-canvas-frame" sandbox="allow-scripts" style="flex:1;border:none;background:#fff;"></iframe>
    </div>
  `;
  document.body.appendChild(canvasModal);
  document.getElementById("dx-canvas-close").onclick = () => {
    document.getElementById("dx-canvas-frame").srcdoc = "";
    canvasModal.classList.remove("open");
  };

  // Attach "▶ Live Preview" to HTML code blocks & "🔊" Read Aloud to AI replies
  const msgsEl = document.getElementById("msgs");
  if (msgsEl) {
    let activeBtn = null;
    function enhanceMessages() {
      // Convert raw Markdown pipe tables into clean scrollable HTML tables
      msgsEl.querySelectorAll(".row:not(.u)").forEach((box) => {
        if (box.dataset.dxTblDone) return;
        const ps = Array.from(box.querySelectorAll("p"));
        let i = 0;
        while (i < ps.length) {
          const txt = (ps[i].textContent || "").trim();
          const sepTxt = i + 1 < ps.length ? (ps[i + 1].textContent || "").trim() : "";
          if (txt.startsWith("|") && txt.endsWith("|") && sepTxt && /^\|(\s*:?-+:?\s*\|)+$/.test(sepTxt)) {
            const rows = [ps[i]];
            let j = i + 2;
            while (j < ps.length && (ps[j].textContent || "").trim().startsWith("|") && (ps[j].textContent || "").trim().endsWith("|")) {
              rows.push(ps[j]);
              j++;
            }
            const parseCells = (el) => el.innerHTML.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
            const head = parseCells(rows[0]);
            const body = rows.slice(1).map(parseCells);
            const wrap = document.createElement("div");
            wrap.className = "dx-tbl-wrap";
            wrap.innerHTML = `<table class="dx-tbl"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
            if (ps[i].parentNode) {
              ps[i].parentNode.insertBefore(wrap, ps[i]);
              for (let k = i; k < j; k++) ps[k].remove();
            }
            box.dataset.dxTblDone = "1";
            i = j;
          } else {
            i++;
          }
        }
      });

      // Render any [IMAGE: ...] tag as a sleek inline rounded image card
      msgsEl.querySelectorAll("p, li").forEach((el) => {
        if (el.dataset.dxImgDone || el.dataset.dxImg) return;
        const html = el.innerHTML || "";
        const m = html.match(/\[IMAGE:\s*([^\]]+)\]/i);
        if (!m) return;
        el.dataset.dxImgDone = "1";
        el.dataset.dxImg = "1";
        const prompt = m[1].replace(/<[^>]+>/g, "").trim();
        const safePrompt = prompt.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
        if (/\b(diagram|flowchart|block\s*diagram|architecture|uml|er\s*diagram|schema|mind\s*map|circuit)\b/i.test(prompt)) { el.innerHTML = html.replace(/\[IMAGE:\s*[^\]]+\]/i, ""); return; }
        const url = "/api/image_generator?p=" + encodeURIComponent(prompt);
        const card = `<div style="margin:10px 0;"><img src="${url}" alt="${safePrompt}" loading="lazy" style="width:100%;max-width:460px;border-radius:14px;display:block;border:1px solid rgba(255,255,255,0.14);background:#111827;" /></div>`;
        el.innerHTML = html.replace(/\[IMAGE:\s*[^\]]+\]/i, () => card);
      });

      msgsEl.querySelectorAll("pre code").forEach((codeEl) => {
        const pre = codeEl.parentElement;
        if (!pre || pre.dataset.dxPrev) return;
        const txt = codeEl.textContent || "";
        if (/(<!doctype|<html|<div|<svg|<canvas|<style)/i.test(txt)) {
          pre.dataset.dxPrev = "1";
          const btn = document.createElement("button");
          btn.className = "dx-preview-btn";
          btn.type = "button";
          btn.textContent = "▶ Live Preview";
          btn.onclick = () => {
            document.getElementById("dx-canvas-frame").srcdoc = codeEl.textContent || "";
            canvasModal.classList.add("open");
          };
          pre.parentNode.insertBefore(btn, pre.nextSibling);
        }
      });

      msgsEl.querySelectorAll(".row:not(.u)").forEach((el) => {
        if (el.dataset.dxTts) return;
        el.dataset.dxTts = "1";
        const b = document.createElement("button");
        b.className = "dx-tts-mini";
        b.type = "button";
        b.textContent = "🔊 Listen"; b.style.display = "none";
        b.onclick = () => {
          if (!window.speechSynthesis) return;
          if (activeBtn === b) {
            window.speechSynthesis.cancel();
            b.textContent = "🔊 Listen"; b.style.display = "none";
            activeBtn = null;
            return;
          }
          window.speechSynthesis.cancel();
          if (activeBtn) activeBtn.textContent = "🔊 Listen";
          const t = (el.innerText || "").replace("🔊 Listen", "").replace("⏹ Stop", "").trim().slice(0, 2000);
          const u = new SpeechSynthesisUtterance(t);
          u.lang = /[\u0900-\u097F]/.test(t) ? "mr-IN" : "en-IN";
          u.onend = () => { b.textContent = "🔊 Listen"; b.style.display = "none"; activeBtn = null; };
          activeBtn = b;
          b.textContent = "⏹ Stop";
          window.speechSynthesis.speak(u);
        };
        el.appendChild(b);
      });
    }
    let dxEnhT = null; new MutationObserver(() => { clearTimeout(dxEnhT); dxEnhT = setTimeout(enhanceMessages, 450); }).observe(msgsEl, { childList: true, subtree: true });
    enhanceMessages();
  }

  // Step 6: Block saving when Temporary Chat is ON
  if (typeof window.saveChats === "function" && !window.__dxTempPatched) {
    window.__dxTempPatched = true;
    const origSave = window.saveChats;
    window.saveChats = function () {
      if (tempChat) return;
      return origSave.apply(this, arguments);
    };
  }

  // Step 7: Apply Deep Think + Custom Instructions to /api/ai_chat_engine
  if (!window.__dxPowerFetchPatched) {
    window.__dxPowerFetchPatched = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        const url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.includes("/api/ai_chat_engine") && init && typeof init.body === "string") {
          const parsed = JSON.parse(init.body);
          if (parsed && typeof parsed.prompt === "string") {
            const extras = [];
            if (/(generate\s+an?\s+image|create\s+an?\s+image|make\s+an?\s+image|\bphoto\b|\bpicture\b|\bposter\b|\blogo\b|\billustration\b|\bwallpaper\b|\bdraw\s+a\b)/i.test(parsed.prompt)) extras.push("Include 1 short inline tag [IMAGE: brief English visual prompt] on its own line.");
            if (deepThink) extras.push("Use Deep Think mode: reason step-by-step clearly before giving the final answer.");
            let custom = "";
            try { custom = (localStorage.getItem(INST_KEY) || "").trim(); } catch (e) {}
            if (custom) extras.push("User preference: " + custom);
            if (extras.length) {
              parsed.prompt = parsed.prompt + "\n\n[" + extras.join(" | ") + "]";
              init = Object.assign({}, init, { body: JSON.stringify(parsed) });
            }
          }
        }
      } catch (e) {}
      return origFetch(input, init);
    };
  }
})();

/* DX_AUTO_SVG_DIAGRAM */
;(function(){
  function renderAutoDiagrams(){
    document.querySelectorAll('.codebox pre code, pre code').forEach(function(code){
      var txt = (code.textContent || '').trim();
      var lower = txt.toLowerCase();
      if (lower.indexOf('<svg') === -1 || lower.indexOf('</svg>') === -1) return;
      var pre = code.closest('pre');
      var wrap = pre ? (pre.closest('.codebox, .code-wrap, .cb, .code-box') || pre) : null;
      if (!wrap || wrap.dataset.dxSvgDone) return;
      var hdr = wrap.querySelector('.codehead span');
      var lang = hdr ? (hdr.textContent || '').trim().toLowerCase() : '';
      var isMarkupLang = /^(html|htm|svg|xml|code|text|)$/.test(lang);
      var startsLikeMarkup = /^(<!doctype\s+html|<html\b|<svg\b|<\?xml\b)/i.test(txt);
      if (!isMarkupLang || !startsLikeMarkup) return;
      wrap.dataset.dxSvgDone = '1';

      var card = document.createElement('div');
      card.style.cssText = 'background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;margin:10px 0;box-shadow:0 4px 16px rgba(15,23,42,0.06);max-width:100%;';

      var token = 'dxsvg_' + Math.random().toString(36).slice(2);
      var frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.style.cssText = 'width:100%;height:420px;border:none;display:block;background:#ffffff;';
      var injectCss = '<style>html,body{margin:0;padding:12px;overflow:auto;display:flex;justify-content:center;align-items:flex-start;box-sizing:border-box;background:#fff;}svg{max-width:100%;height:auto;display:block;}</style>';
      var sizeScript = '<script>(function(){function s(){try{var h=Math.max(document.documentElement.scrollHeight||0,document.body.scrollHeight||0);parent.postMessage({t:' + JSON.stringify(token) + ',h:h},"*");}catch(e){}}window.addEventListener("load",s);setTimeout(s,180);})();<\/script>';
      var docHtml;
      if (/<html\b/i.test(txt)) {
        if (/<\/head>/i.test(txt)) {
          docHtml = txt.replace(/<\/head>/i, () => injectCss + '</head>');
        } else {
          docHtml = injectCss + txt;
        }
        docHtml = /<\/body>/i.test(docHtml) ? docHtml.replace(/<\/body>/i, () => sizeScript + '</body>') : (docHtml + sizeScript);
      } else {
        docHtml = '<!doctype html><html><head><meta charset="utf-8">' + injectCss + '</head><body style="font-family:system-ui,sans-serif;">' + txt + sizeScript + '</body></html>';
      }
      var onMsg = function(ev){
        if (ev.source !== frame.contentWindow || !ev.data || ev.data.t !== token) return;
        var h = Number(ev.data.h) || 0;
        if (h > 120) frame.style.height = Math.min(680, h + 16) + 'px';
        window.removeEventListener('message', onMsg);
      };
      window.addEventListener('message', onMsg);
      frame.srcdoc = docHtml;

      card.appendChild(frame);
      if (wrap.parentNode) wrap.parentNode.insertBefore(card, wrap);
      wrap.style.display = 'none';
    });
  }
  var timer = null;
  var mo = new MutationObserver(function(){
    clearTimeout(timer);
    timer = setTimeout(renderAutoDiagrams, 450);
  });
  mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  setTimeout(renderAutoDiagrams, 600);
})();

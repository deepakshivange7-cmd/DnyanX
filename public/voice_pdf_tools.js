// DnyanX AI - Studio Plus: Listen Aloud (EN/MR/HI) & Save PDF Report
(function () {
  const overlay = document.getElementById("dx-study-overlay");
  if (!overlay || document.getElementById("dx-studio-tools")) return;

  const elStudyRes = document.getElementById("dx-study-results");
  const elDomainOut = document.getElementById("dx-domain-output");
  const elLang = document.getElementById("dx-study-lang");
  if (!elStudyRes || !elDomainOut || !elStudyRes.parentNode) return;

  // Step 1: Add Listen Aloud + Save PDF toolbar above results
  const tools = document.createElement("div");
  tools.id = "dx-studio-tools";
  tools.style.cssText = "display:none;gap:8px;flex-wrap:wrap;margin:10px 0 6px;";
  tools.innerHTML = `
    <button id="dx-speak-btn" class="dx-study-btn">🔊 Listen Aloud</button>
    <button id="dx-pdf-btn" class="dx-study-btn">🖨 Save PDF Report</button>
  `;
  elStudyRes.parentNode.insertBefore(tools, elStudyRes);

  const speakBtn = document.getElementById("dx-speak-btn");
  const pdfBtn = document.getElementById("dx-pdf-btn");
  let speaking = false;

  function stopSpeech() {
    speaking = false;
    speakBtn.textContent = "🔊 Listen Aloud";
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
  }

  function getActiveOutput() {
    if (elDomainOut.style.display !== "none" && elDomainOut.innerText.trim()) {
      return { title: "DnyanX AI Report", html: elDomainOut.innerHTML, text: elDomainOut.innerText.trim() };
    }
    const activePanel = elStudyRes.querySelector(".dx-panel.active");
    if (elStudyRes.style.display !== "none" && activePanel && activePanel.innerText.trim()) {
      return { title: "DnyanX Study Report", html: activePanel.innerHTML, text: activePanel.innerText.trim() };
    }
    return null;
  }

  function refreshToolbar() {
    tools.style.display = getActiveOutput() ? "flex" : "none";
  }

  const obs = new MutationObserver(refreshToolbar);
  obs.observe(elStudyRes, { attributes: true, childList: true, subtree: true });
  obs.observe(elDomainOut, { attributes: true, childList: true, subtree: true });

  // Step 2: Multilingual Voice Reader (Marathi / Hindi / English)
  speakBtn.addEventListener("click", () => {
    if (speaking) return stopSpeech();
    const out = getActiveOutput();
    if (!out || !window.speechSynthesis) return;
    stopSpeech();
    const langVal = (elLang && elLang.value) || "English";
    const langCode = langVal === "Marathi" ? "mr-IN" : (langVal === "Hindi" ? "hi-IN" : "en-IN");
    const u = new SpeechSynthesisUtterance(out.text.slice(0, 2500));
    u.lang = langCode;
    u.rate = 0.98;
    u.onend = stopSpeech;
    u.onerror = stopSpeech;
    speaking = true;
    speakBtn.textContent = "⏹ Stop Audio";
    window.speechSynthesis.speak(u);
  });

  // Step 3: 1-Click Branded PDF Report
  pdfBtn.addEventListener("click", () => {
    const out = getActiveOutput();
    if (!out) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.opener = null;
    const safeTitle = String(out.title || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
    w.document.write(`<!doctype html><html><head><title>${safeTitle}</title><style>
      body{font-family:system-ui,sans-serif;max-width:780px;margin:28px auto;padding:0 18px;color:#0f172a;line-height:1.55;}
      .hdr{border-bottom:2px solid #2563eb;padding-bottom:10px;margin-bottom:16px;}
      .hdr h1{margin:0;font-size:20px;color:#1e3a8a;}
      .hdr p{margin:4px 0 0;font-size:12px;color:#64748b;}
      .dx-card,div{color:#0f172a !important;background:#ffffff !important;border-color:#cbd5e1 !important;}
    </style></head><body>
      <div class="hdr"><h1>DnyanX AI — ${safeTitle}</h1>
      <p>Generated on dnyanx.vercel.app • ${new Date().toLocaleString()}</p></div>
      <div>${out.html}</div>
    </body></html>`);
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 250);
  });

  const closeBtn = document.getElementById("dx-study-close");
  if (closeBtn) closeBtn.addEventListener("click", stopSpeech);
})();

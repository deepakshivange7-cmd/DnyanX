// DnyanX AI - White Light/Dark Theme & Universal App Install (Android, iOS, Laptop)
(function () {
  if (window.__dxThemeInstallLoaded) return;
  window.__dxThemeInstallLoaded = true;

  const THEME_KEY = "dnyanx_theme";
  let theme = "light";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") theme = saved;
  } catch (e) {}

  // Step 1: Crisp White (Light) theme styles
  const st = document.createElement("style");
  st.textContent = `
    body.dx-light {
      background: #ffffff !important;
      color: #0f172a !important;
    }
    body.dx-light header {
      background: rgba(255,255,255,0.95) !important;
      border-bottom: 1px solid #e2e8f0 !important;
      color: #0f172a !important;
    }
    body.dx-light header *, body.dx-light .menu-btn {
      color: #0f172a !important;
    }
    body.dx-light aside {
      background: #f8fafc !important;
      border-right: 1px solid #e2e8f0 !important;
      color: #0f172a !important;
    }
    body.dx-light .c-item { color: #1e293b !important; }
    body.dx-light .c-item:hover, body.dx-light .c-item.active { background: #e2e8f0 !important; }
    body.dx-light #dx-chat-search {
      background: #ffffff !important; color: #0f172a !important; border-color: #cbd5e1 !important;
    }
    body.dx-light .dx-sb-btn, body.dx-light #dx-auth-btn {
      background: #ffffff !important; color: #0f172a !important; border-color: #cbd5e1 !important;
    }
    body.dx-light .dx-pill-btn {
      background: #f1f5f9 !important; color: #0f172a !important; border-color: #cbd5e1 !important;
    }
    body.dx-light .dx-pill-btn.on-think {
      background: #dbeafe !important; color: #1d4ed8 !important; border-color: #3b82f6 !important;
    }
    body.dx-light .dx-pill-btn.on-temp {
      background: #f3e8ff !important; color: #7e22ce !important; border-color: #a855f7 !important;
    }
    body.dx-light footer {
      background: linear-gradient(transparent, #ffffff 28%) !important;
    }
    body.dx-light footer .box, body.dx-light .box {
      background: #ffffff !important;
      border: 1px solid #cbd5e1 !important;
      box-shadow: 0 4px 18px rgba(15,23,42,0.08) !important;
    }
    body.dx-light #prompt { color: #0f172a !important; }
    body.dx-light #prompt::placeholder { color: #64748b !important; }
    body.dx-light #send { background: #0f172a !important; color: #ffffff !important; }
    body.dx-light .bubble-u {
      background: #f1f5f9 !important; color: #0f172a !important; border: 1px solid #e2e8f0 !important;
    }
    body.dx-light .row:not(.u) { color: #0f172a !important; }
    body.dx-light .dx-tbl-wrap { border-color: #cbd5e1 !important; }
    body.dx-light .dx-tbl th { background: #f1f5f9 !important; color: #0f172a !important; border-bottom-color: #cbd5e1 !important; }
    body.dx-light .dx-tbl td { background: #ffffff !important; color: #1e293b !important; border-bottom-color: #e2e8f0 !important; }
    body.dx-light .dx-tts-mini { color: #475569 !important; border-color: #cbd5e1 !important; }
    body.dx-light #hero, body.dx-light #hero h1, body.dx-light #hero p { color: #0f172a !important; }
    body.dx-light pre, body.dx-light pre code { color: #e2e8f0 !important; }
  `;
  document.head.appendChild(st);

  function applyTheme(t) {
    theme = t === "dark" ? "dark" : "light";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.body.classList.toggle("dx-light", theme === "light");
    document.body.classList.toggle("dark", theme === "dark");
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "light" ? "#ffffff" : "#09090B");
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
    const btn = document.getElementById("dx-theme-btn");
    if (btn) btn.textContent = theme === "light" ? "🌙" : "☀️";
  }

  // Step 2: Header Light / Dark toggle button
  const hdrTools = document.querySelector(".dx-hdr-tools") || document.querySelector("header");
  if (hdrTools && !document.getElementById("dx-theme-btn")) {
    const tBtn = document.createElement("button");
    tBtn.id = "dx-theme-btn";
    tBtn.className = "dx-pill-btn";
    tBtn.type = "button";
    tBtn.title = "Switch Light / Dark Mode";
    tBtn.onclick = () => applyTheme(theme === "light" ? "dark" : "light");
    hdrTools.appendChild(tBtn);
  }
  applyTheme(theme);

  // Step 3: Install DnyanX App button (Android, iOS Safari, Windows/Mac Laptop)
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
  });

  const sidebar = document.querySelector("aside, nav.sidebar, #sidebar, .sidebar");
  const authBtn = document.getElementById("dx-auth-btn");
  if (sidebar && !document.getElementById("dx-install-btn")) {
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (!isStandalone) {
      const iBtn = document.createElement("button");
      iBtn.id = "dx-install-btn";
      iBtn.className = "dx-sb-btn";
      iBtn.type = "button";
      iBtn.textContent = "📲 Install DnyanX App";
      iBtn.onclick = async () => {
        if (deferredPrompt) {
          try {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
          } catch (e) {}
          deferredPrompt = null;
          return;
        }
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        if (isIOS) {
          alert("Install DnyanX on iPhone / iPad:\n1. Tap Share (⬆️) in Safari\n2. Tap 'Add to Home Screen'");
        } else {
          alert("Install DnyanX on Android or Laptop:\nOpen browser menu (⋮) and click 'Install app'.");
        }
      };
      if (authBtn && authBtn.parentNode === sidebar) sidebar.insertBefore(iBtn, authBtn);
      else sidebar.appendChild(iBtn);
    }
  }
})();

;(function(){if(document.getElementById('dx-light-fix'))return;const s=document.createElement('style');s.id='dx-light-fix';s.textContent='\n/* DX_LIGHT_CONTRAST_FIX */\nbody.dx-light .row:not(.u),\nbody.dx-light .row:not(.u) .bubble-b,\nbody.dx-light .row:not(.u) .md-slot,\nbody.dx-light .row:not(.u) p,\nbody.dx-light .row:not(.u) li,\nbody.dx-light .row:not(.u) span:not(.rag):not(.dx-wm-badge):not(.dx-brand),\nbody.dx-light .row:not(.u) strong,\nbody.dx-light .row:not(.u) b,\nbody.dx-light .row:not(.u) h1,\nbody.dx-light .row:not(.u) h2,\nbody.dx-light .row:not(.u) h3,\nbody.dx-light .msg:not(.u),\nbody.dx-light .ai {\n  color: #111827 !important;\n}\nbody.dx-light .row:not(.u) :not(pre) > code {\n  background: #f1f5f9 !important;\n  color: #0f172a !important;\n  border: 1px solid #cbd5e1 !important;\n}\nbody.dx-light .row:not(.u) pre,\nbody.dx-light .row:not(.u) pre code {\n  background: #0f172a !important;\n  color: #f8fafc !important;\n}\nbody.dx-light .row:not(.u) .dx-media-foot *,\nbody.dx-light .row:not(.u) .dx-wm-badge,\nbody.dx-light .row:not(.u) .dx-wm-badge *,\nbody.dx-light .row:not(.u) .codehead,\nbody.dx-light .row:not(.u) .codehead *,\nbody.dx-light .row:not(.u) .dx-code-bar,\nbody.dx-light .row:not(.u) .dx-code-bar *,\nbody.dx-light .row:not(.u) .dx-dl-btn,\nbody.dx-light .row:not(.u) .dx-preview-btn {\n  color: #f8fafc !important;\n}\nheader button, .topbar button, .hdr button {\n  white-space: nowrap !important;\n}\n';document.head.appendChild(s);})();

;(function(){if(document.getElementById('dx-code-fix'))return;const s=document.createElement('style');s.id='dx-code-fix';s.textContent='\n/* DX_WIDE_CODE_FIX */\n#feed { overflow-x: hidden !important; }\n.row:not(.u) {\n  max-width: 100% !important;\n  align-items: flex-start !important;\n}\n.row:not(.u) > .bubble-b,\n.row:not(.u) .msg,\n.row:not(.u) .body,\n.row:not(.u) .txt,\n.row:not(.u) .content {\n  flex: 1 1 0% !important;\n  min-width: 0 !important;\n  max-width: 100% !important;\n}\n.row:not(.u) pre {\n  width: 100% !important;\n  max-width: 100% !important;\n  box-sizing: border-box !important;\n  overflow-x: auto !important;\n  padding: 12px 14px !important;\n  margin: 10px 0 !important;\n  border-radius: 10px !important;\n  text-align: left !important;\n  -webkit-overflow-scrolling: touch !important;\n}\n.row:not(.u) pre code {\n  display: block !important;\n  font-size: 12.5px !important;\n  line-height: 1.55 !important;\n  white-space: pre !important;\n  text-align: left !important;\n  background: transparent !important;\n  border: none !important;\n  padding: 0 !important;\n}\n.row:not(.u) .code-wrap,\n.row:not(.u) .cb,\n.row:not(.u) .code-box {\n  width: 100% !important;\n  max-width: 100% !important;\n  margin: 10px 0 !important;\n}\n.row:not(.u) .code-hdr,\n.row:not(.u) .code-hdr *,\n.row:not(.u) .cb-hdr,\n.row:not(.u) .cb-hdr *,\n.row:not(.u) .code-top,\n.row:not(.u) .code-top * {\n  color: #e2e8f0 !important;\n}\n@media (max-width: 640px) {\n  .row:not(.u) {\n    gap: 8px !important;\n    padding-left: 8px !important;\n    padding-right: 8px !important;\n  }\n}\n';document.head.appendChild(s);})();

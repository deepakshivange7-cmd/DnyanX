// DnyanX AI - Modern Pill Input Bar (+ | Ask DnyanX | Mic | Live Wave / Send) & Chat Search
(function () {
  if (window.__dxMicProLoaded) return;
  window.__dxMicProLoaded = true;

  const box = document.querySelector("footer .box") || document.querySelector(".box");
  const micBtn = document.getElementById("micBtn");
  const promptEl = document.getElementById("prompt");
  const sendBtn = document.getElementById("send");
  const liveFab = document.getElementById("dxLiveFab");
  const chatList = document.getElementById("chatList");

  // Step 1: Sleek pill styling + pulsing mic + blue Live Wave button
  const st = document.createElement("style");
  st.textContent = `
    footer .box, .box {
      border-radius: 28px !important;
      padding: 6px 8px 6px 10px !important;
      gap: 6px !important;
      align-items: center !important;
    }
    @keyframes dxPulse {
      0% { box-shadow: 0 0 0 0 rgba(239,68,68,0.65); }
      70% { box-shadow: 0 0 0 10px rgba(239,68,68,0); }
      100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
    }
    #micBtn.mic-on {
      animation: dxPulse 1.2s infinite;
      border-radius: 999px;
    }
    #dx-live-circle {
      width: 36px; height: 36px; border-radius: 999px; border: none;
      background: #2563eb; color: #ffffff;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; flex-shrink: 0;
      box-shadow: 0 2px 10px rgba(37,99,235,0.45);
      transition: transform 0.15s ease, background 0.15s ease;
    }
    #dx-live-circle:active { transform: scale(0.93); }
    #dxLiveFab { display: none !important; }
    #dx-chat-search {
      width: calc(100% - 16px); margin: 4px 8px 8px; box-sizing: border-box;
      background: #09090b; color: #f4f4f5; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 10px; padding: 7px 10px; font-size: 12.5px; outline: none;
    }
    #dx-chat-search:focus { border-color: #38bdf8; }
  `;
  document.head.appendChild(st);

  // Step 2: Rearrange bar -> [ + ] [ Ask DnyanX ] [ 🎙 Mic ] [ 🔵 Live Wave / ⬆ Send ]
  if (box && micBtn && promptEl && sendBtn) {
    // Replace paperclip icon with clean "+" icon
    const attachBtn = box.querySelector("button[onclick*=\"file\"]");
    if (attachBtn) {
      attachBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`;
    }

    promptEl.placeholder = "Ask DnyanX";

    // Move Mic button to the right of the text box, right before Send
    box.insertBefore(micBtn, sendBtn);

    // Add blue circular Live Voice Wave button (opens DnyanX Live)
    const liveCircle = document.createElement("button");
    liveCircle.id = "dx-live-circle";
    liveCircle.type = "button";
    liveCircle.title = "DnyanX Live Voice & Camera";
    liveCircle.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>`;
    liveCircle.onclick = () => { if (liveFab) liveFab.click(); };
    box.appendChild(liveCircle);

    function syncActionButton() {
      const hasText = promptEl.value.trim().length > 0;
      const attBar = document.getElementById("attBar");
      const hasAtt = attBar && attBar.style.display && attBar.style.display !== "none" && attBar.innerText.trim().length > 0;
      if (hasText || hasAtt) {
        sendBtn.style.display = "flex";
        liveCircle.style.display = "none";
      } else {
        sendBtn.style.display = "none";
        liveCircle.style.display = "flex";
      }
    }

    promptEl.addEventListener("input", syncActionButton);
    sendBtn.addEventListener("click", () => setTimeout(syncActionButton, 80));
    setInterval(syncActionButton, 350);
    syncActionButton();

    // Step 3: Live streaming voice dictation on Mic button
    let activeRec = null;
    let isListening = false;
    let baseText = "";

    window.toggleMic = function () {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        alert("Voice typing works best in Chrome on Android or Desktop.");
        return;
      }
      if (isListening && activeRec) {
        activeRec.stop();
        return;
      }
      baseText = promptEl.value.trim();
      activeRec = new SR();
      activeRec.lang = "en-IN";
      activeRec.interimResults = true;
      activeRec.continuous = false;

      activeRec.onstart = () => {
        isListening = true;
        micBtn.classList.add("mic-on");
        promptEl.placeholder = "Listening...";
      };
      activeRec.onresult = (ev) => {
        let spoken = "";
        for (let i = 0; i < ev.results.length; i++) {
          if (ev.results[i] && ev.results[i][0]) spoken += ev.results[i][0].transcript;
        }
        promptEl.value = (baseText ? baseText + " " : "") + spoken.trim();
        promptEl.style.height = "auto";
        promptEl.style.height = Math.min(promptEl.scrollHeight, 130) + "px";
        syncActionButton();
        promptEl.focus();
      };
      activeRec.onerror = () => {
        isListening = false;
        micBtn.classList.remove("mic-on");
        promptEl.placeholder = "Ask DnyanX";
      };
      activeRec.onend = () => {
        isListening = false;
        micBtn.classList.remove("mic-on");
        promptEl.placeholder = "Ask DnyanX";
      };
      try {
        activeRec.start();
      } catch (e) {
        isListening = false;
        micBtn.classList.remove("mic-on");
        promptEl.placeholder = "Ask DnyanX";
      }
    };
  }

  // Step 4: Instant Sidebar Chat Search
  if (chatList && !document.getElementById("dx-chat-search")) {
    const search = document.createElement("input");
    search.id = "dx-chat-search";
    search.type = "search";
    search.placeholder = "🔍 Search chats...";
    search.oninput = () => {
      const q = search.value.trim().toLowerCase();
      chatList.querySelectorAll(".c-item").forEach((item) => {
        const txt = (item.textContent || "").toLowerCase();
        item.style.display = !q || txt.includes(q) ? "" : "none";
      });
    };
    chatList.parentNode.insertBefore(search, chatList);
  }
})();

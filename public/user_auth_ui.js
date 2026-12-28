// DnyanX AI - Sign In, Create Account, Forgot Password & Per-User Cloud Chat Sync
(function () {
  if (document.getElementById("dx-auth-btn")) return;

  const STORAGE_KEY = "dnyanx_user";
  const CHAT_KEY = "dnyanx_chats_v1";
  const DELETED_KEY = "dnyanx_deleted_chats_v1";
  const PENDING_KEY = "dnyanx_pending_sync_v1";
  let mode = "login";
  let otpSent = false;
  let challenge = "";
  let savedUser = null;
  let syncTimer = null;

  function loadDeletedIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(DELETED_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr.map(String) : []);
    } catch (e) {
      return new Set();
    }
  }

  function saveDeletedIds(idSet) {
    try {
      localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(idSet).slice(-200)));
    } catch (e) {}
  }

  function markChatDeleted(id) {
    if (!id) return;
    const set = loadDeletedIds();
    set.add(String(id));
    saveDeletedIds(set);
  }

  function setPendingSync(flag) {
    try {
      if (flag) localStorage.setItem(PENDING_KEY, "1");
      else localStorage.removeItem(PENDING_KEY);
    } catch (e) {}
  }

  function hasPendingSync() {
    try { return localStorage.getItem(PENDING_KEY) === "1"; } catch (e) { return false; }
  }

  // Step 1: Safe user storage
  function getUser() {
    if (savedUser) return savedUser;
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function saveUser(user) {
    savedUser = user;
    if (user) {
      const text = JSON.stringify({ name: user.name, email: user.email, session: user.session || "" });
      try { localStorage.setItem(STORAGE_KEY, text); } catch (e) {}
      try { sessionStorage.setItem(STORAGE_KEY, text); } catch (e) {}
    } else {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
    }
    updateUI();
  }

  // Step 2: Per-user Cloud Chat Sync (Google Drive JSON via /api/user_auth_sync)
  function mergeChats(cloudList, localList, deletedIds) {
    const deleted = deletedIds instanceof Set ? deletedIds : loadDeletedIds();
    const byId = new Map();
    const put = (c) => {
      if (!c || !c.id || deleted.has(String(c.id))) return;
      const msgs = Array.isArray(c.messages) ? c.messages : [];
      const prev = byId.get(c.id);
      const prevMsgs = prev && Array.isArray(prev.messages) ? prev.messages : [];
      const hasPinned = typeof c.pinned === "boolean";
      const hasFolder = typeof c.folder === "string";
      const mergedMeta = {
        pinned: hasPinned ? c.pinned : Boolean(prev && prev.pinned),
        folder: hasFolder ? c.folder : (prev && typeof prev.folder === "string" ? prev.folder : ""),
      };
      if (!prev || msgs.length >= prevMsgs.length) {
        byId.set(c.id, Object.assign({}, prev || {}, c, mergedMeta, { messages: msgs }));
      } else if (hasPinned || hasFolder) {
        byId.set(c.id, Object.assign({}, prev, mergedMeta));
      }
    };
    (Array.isArray(cloudList) ? cloudList : []).forEach(put);
    (Array.isArray(localList) ? localList : []).forEach(put);
    return Array.from(byId.values()).slice(0, 40);
  }

  async function loadCloudChats(user) {
    if (!user || !user.email || !user.session) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    try {
      const res = await fetch("/api/user_auth_sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "load_chats", email: user.email, session: user.session }),
      });
      if (!res.ok) return;
      const rawTxt = await res.text();
      let data = {};
      try { data = JSON.parse(rawTxt); } catch (e) { return; }
      if (!Array.isArray(data.chats)) return;
      if (typeof chats !== "undefined") {
        const deleted = loadDeletedIds();
        const cloudHadDeleted = data.chats.some((c) => c && c.id && deleted.has(String(c.id)));
        const merged = mergeChats(data.chats, chats, deleted);
        if (merged.length > 0 || cloudHadDeleted) {
          chats = merged;
          try { localStorage.setItem(CHAT_KEY, JSON.stringify(chats.slice(0, 40))); } catch (e) {}
          if (typeof renderList === "function") renderList();
        }
        if (cloudHadDeleted || hasPendingSync()) {
          scheduleCloudSave();
        }
      }
    } catch (e) {
      // Offline or transient network error — keep local chats intact
    }
  }

  function scheduleCloudSave() {
    const user = getUser();
    if (!user || !user.email || !user.session || typeof chats === "undefined") return;
    setPendingSync(true);
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      const curUser = getUser();
      if (!curUser || !curUser.email || !curUser.session || typeof chats === "undefined") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const deletedSnapshot = Array.from(loadDeletedIds());
      try {
        const deleted = new Set(deletedSnapshot);
        const light = chats.filter((c) => c && c.id && !deleted.has(String(c.id))).slice(0, 40).map((c) => ({
          id: c.id,
          title: c.title,
          pinned: Boolean(c.pinned),
          folder: typeof c.folder === "string" ? c.folder.slice(0, 24) : "",
          messages: (Array.isArray(c.messages) ? c.messages : []).slice(-80).map((m) => ({
            role: m.role,
            text: m.text,
            imgUrl: m.imgUrl && !String(m.imgUrl).startsWith("data:") ? m.imgUrl : null,
            fileLabel: m.fileLabel || null,
            rag: m.rag || 0,
          })),
        }));
        const res = await fetch("/api/user_auth_sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save_chats", email: curUser.email, session: curUser.session, chats: light }),
        });
        if (!res.ok) return;
        const rawTxt = await res.text();
        let data = {};
        try { data = JSON.parse(rawTxt); } catch (e) { return; }
        if (data && data.ok) {
          setPendingSync(false);
          if (deletedSnapshot.length) {
            const current = loadDeletedIds();
            deletedSnapshot.forEach((id) => current.delete(id));
            saveDeletedIds(current);
          }
        }
      } catch (e) {
        // Keep PENDING_KEY set so we retry automatically when back online
      }
    }, 1200);
  }

  window.addEventListener("online", () => {
    const u = getUser();
    if (!u || !u.session) return;
    if (hasPendingSync()) scheduleCloudSave();
    else loadCloudChats(u);
  });

  if (typeof window.delChat === "function" && !window.__dxDelChatPatched) {
    window.__dxDelChatPatched = true;
    const origDel = window.delChat;
    window.delChat = function (id) {
      markChatDeleted(id);
      return origDel.apply(this, arguments);
    };
  }

  if (typeof window.saveChats === "function" && !window.__dxChatsPatched) {
    window.__dxChatsPatched = true;
    const origSave = window.saveChats;
    window.saveChats = function () {
      const r = origSave.apply(this, arguments);
      scheduleCloudSave();
      return r;
    };
  }

  // Step 3: Clean dark styling
  const style = document.createElement("style");
  style.textContent = `
    #dx-auth-btn {
      width: calc(100% - 16px); margin: 8px;
      background: #111c33; color: #f8fafc;
      border: 1px solid #334155; border-radius: 12px;
      padding: 10px 12px; font-size: 13px; font-weight: 600;
      cursor: pointer; text-align: left;
    }
    #dx-auth-btn.dx-float {
      position: fixed; bottom: 14px; left: 14px; width: auto; margin: 0; z-index: 9000;
    }
    #dx-auth-box {
      display: none; position: fixed; inset: 0; z-index: 10060;
      background: rgba(2, 6, 23, 0.85);
      justify-content: center; align-items: center; padding: 16px;
      font-family: system-ui, sans-serif; color: #fff;
    }
    #dx-auth-box.open { display: flex; }
    .dx-card {
      width: 100%; max-width: 370px; background: #0f172a;
      border: 1px solid #334155; border-radius: 16px; padding: 22px;
    }
    .dx-tabs { display: flex; gap: 8px; margin: 12px 0; }
    .dx-tab {
      flex: 1; padding: 8px; border-radius: 10px; border: 1px solid #334155;
      background: #1e293b; color: #cbd5e1; font-weight: 600; cursor: pointer; font-size: 13px;
    }
    .dx-tab.active { background: #2563eb; color: #fff; border-color: #3b82f6; }
    .dx-input {
      width: 100%; box-sizing: border-box; background: #020617; color: #fff;
      border: 1px solid #334155; border-radius: 10px;
      padding: 10px 12px; font-size: 14px; margin-bottom: 10px;
    }
    .dx-btn {
      width: 100%; padding: 10px; border: none; border-radius: 10px;
      background: #ffffff; color: #0f172a; font-weight: 700;
      font-size: 14px; cursor: pointer;
    }
    .dx-btn:disabled { opacity: 0.6; }
    .dx-link {
      display: block; width: 100%; margin-top: 10px; padding: 0;
      background: none; border: none; color: #93c5fd; font-size: 12.5px;
      cursor: pointer; text-align: right;
    }
  `;
  document.head.appendChild(style);

  // Step 4: Sidebar Sign-In button
  const topBtn = document.createElement("button");
  topBtn.id = "dx-auth-btn";
  const sidebar = document.querySelector("aside, nav.sidebar, #sidebar, .sidebar, [id*='sidebar'], [class*='sidebar']");
  if (sidebar) sidebar.appendChild(topBtn);
  else { topBtn.classList.add("dx-float"); document.body.appendChild(topBtn); }

  const box = document.createElement("div");
  box.id = "dx-auth-box";
  box.innerHTML = `
    <div class="dx-card">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h3 style="margin:0;" id="dx-title">Sign in to DnyanX</h3>
        <button id="dx-close" style="background:none;border:none;color:#94a3b8;font-size:18px;cursor:pointer;">✕</button>
      </div>
      <div id="dx-profile" style="display:none;margin-top:14px;">
        <p style="margin:0;font-weight:700;" id="dx-p-name"></p>
        <p style="margin:4px 0 6px;color:#94a3b8;font-size:13px;" id="dx-p-email"></p>
        <p style="margin:0 0 14px;color:#86efac;font-size:12px;">☁ Cloud chat sync active</p>
        <button id="dx-logout" class="dx-btn" style="background:#1e293b;color:#fff;">Sign out</button>
      </div>
      <div id="dx-form">
        <div class="dx-tabs" id="dx-tabs">
          <button class="dx-tab active" data-mode="login">Sign in</button>
          <button class="dx-tab" data-mode="signup">Create account</button>
        </div>
        <input id="dx-name" class="dx-input" placeholder="Full name" style="display:none;" />
        <input id="dx-email" class="dx-input" type="email" placeholder="Email address" />
        <input id="dx-pass" class="dx-input" type="password" placeholder="Password" />
        <input id="dx-otp" class="dx-input" maxlength="6" placeholder="6-digit email OTP"
               style="display:none;text-align:center;letter-spacing:5px;font-weight:700;" />
        <button id="dx-submit" class="dx-btn">Sign in</button>
        <button id="dx-forgot" class="dx-link">Forgot password?</button>
        <button id="dx-back" class="dx-link" style="display:none;text-align:center;">← Back to Sign in</button>
        <p id="dx-info" style="color:#86efac;font-size:12.5px;margin:8px 0 0;"></p>
        <p id="dx-error" style="color:#fca5a5;font-size:12.5px;margin:6px 0 0;"></p>
      </div>
    </div>
  `;
  document.body.appendChild(box);

  const elTabs = document.getElementById("dx-tabs");
  const elName = document.getElementById("dx-name");
  const elEmail = document.getElementById("dx-email");
  const elPass = document.getElementById("dx-pass");
  const elOtp = document.getElementById("dx-otp");
  const elSubmit = document.getElementById("dx-submit");
  const elForgot = document.getElementById("dx-forgot");
  const elBack = document.getElementById("dx-back");
  const elInfo = document.getElementById("dx-info");
  const elError = document.getElementById("dx-error");

  function updateUI() {
    const user = getUser();
    if (user && user.email) {
      topBtn.textContent = "👤 " + (user.name || user.email).split(" ")[0];
      document.getElementById("dx-title").textContent = "Account";
      document.getElementById("dx-profile").style.display = "block";
      document.getElementById("dx-form").style.display = "none";
      document.getElementById("dx-p-name").textContent = user.name || "User";
      document.getElementById("dx-p-email").textContent = user.email;
    } else {
      topBtn.textContent = "👤 Sign in";
      document.getElementById("dx-title").textContent =
        mode === "login" ? "Sign in to DnyanX" : (mode === "forgot" ? "Reset password" : "Create account");
      document.getElementById("dx-profile").style.display = "none";
      document.getElementById("dx-form").style.display = "block";
    }
  }

  function resetFields() {
    otpSent = false;
    challenge = "";
    elInfo.textContent = "";
    elError.textContent = "";
    elOtp.style.display = "none";
    elOtp.value = "";
    elEmail.disabled = false;
    elTabs.style.display = mode === "forgot" ? "none" : "flex";
    elName.style.display = mode === "signup" ? "block" : "none";
    elPass.style.display = "block";
    elPass.value = "";
    elPass.placeholder =
      mode === "forgot" ? "New password (min 4 chars)" :
      (mode === "signup" ? "Create password (min 4 chars)" : "Password");
    elSubmit.textContent =
      mode === "login" ? "Sign in" :
      (mode === "forgot" ? "Send reset OTP" : "Send verification OTP");
    elForgot.style.display = mode === "login" ? "block" : "none";
    elBack.style.display = mode === "forgot" ? "block" : "none";
    updateUI();
  }

  box.querySelectorAll(".dx-tab").forEach((tab) => {
    tab.onclick = () => {
      box.querySelectorAll(".dx-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      mode = tab.dataset.mode;
      resetFields();
    };
  });

  elForgot.onclick = () => { mode = "forgot"; resetFields(); };
  elBack.onclick = () => {
    mode = "login";
    box.querySelectorAll(".dx-tab").forEach((t) => t.classList.toggle("active", t.dataset.mode === "login"));
    resetFields();
  };

  topBtn.onclick = () => { updateUI(); box.classList.add("open"); };
  document.getElementById("dx-close").onclick = () => box.classList.remove("open");
  document.getElementById("dx-logout").onclick = () => {
    clearTimeout(syncTimer);
    setPendingSync(false);
    try { localStorage.removeItem(DELETED_KEY); } catch (e) {}
    saveUser(null);
    try { localStorage.removeItem(CHAT_KEY); } catch (e) {}
    if (typeof chats !== "undefined") { chats = []; }
    if (typeof newChat === "function") newChat();
    else if (typeof renderList === "function") renderList();
    mode = "login";
    resetFields();
    box.classList.remove("open");
  };

  // Step 5: Auth submit handler
  elSubmit.onclick = async () => {
    elError.textContent = "";
    elInfo.textContent = "";
    elSubmit.disabled = true;
    try {
      const action = mode === "login" ? "login" : (otpSent ? "verify_otp" : "send_otp");
      const emailVal = elEmail.value.trim();
      const nameVal = mode === "forgot" ? (emailVal.split("@")[0] || "User") : elName.value.trim();

      const res = await fetch("/api/user_auth_sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: action,
          purpose: mode === "forgot" ? "forgot" : "signup",
          name: nameVal,
          email: emailVal,
          password: elPass.value,
          otp: elOtp.value.trim(),
          challenge: challenge,
        }),
      });
      const rawTxt = await res.text();
      let data = {};
      try { data = JSON.parse(rawTxt); } catch (e) { data = { error: "Server HTTP " + res.status }; }
      if (!res.ok || data.error) throw new Error(data.error || "Request failed");

      if (action === "send_otp") {
        otpSent = true;
        challenge = data.challenge || "";
        elName.style.display = "none";
        elPass.style.display = "none";
        elEmail.disabled = true;
        elOtp.style.display = "block";
        elInfo.textContent = data.message || "OTP sent to your email.";
        elSubmit.textContent = mode === "forgot" ? "Verify & Reset Password" : "Verify & Create Account";
      } else {
        saveUser(data.user);
        mode = "login";
        resetFields();
        box.classList.remove("open");
        loadCloudChats(data.user);
      }
    } catch (err) {
      elError.textContent = err.message;
    } finally {
      elSubmit.disabled = false;
    }
  };

  // Step 6: Pass user_name to /api/ai_chat_engine
  if (!window.__dxAuthFetchPatched) {
    window.__dxAuthFetchPatched = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      try {
        const url = typeof input === "string" ? input : (input && input.url) || "";
        const u = getUser();
        if (u && u.name && url.includes("/api/ai_chat_engine") && init && typeof init.body === "string") {
          const parsed = JSON.parse(init.body);
          if (!parsed.user_name) {
            parsed.user_name = u.name;
            if (typeof parsed.prompt === "string" && !parsed.prompt.includes("[Signed-in user:")) parsed.prompt = parsed.prompt + `\n\n[Signed-in user: ${u.name} (${u.email}). Use their name naturally if asked; never mention this note.]`;
            init = Object.assign({}, init, { body: JSON.stringify(parsed) });
          }
        }
      } catch (e) {}
      return origFetch(input, init);
    };
  }

  // Step 7: Auto-load cloud chats when opening the app while already signed in
  resetFields();
  const existing = getUser();
  if (existing && existing.session) loadCloudChats(existing);
})();

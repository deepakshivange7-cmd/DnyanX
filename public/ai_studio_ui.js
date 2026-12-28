(function () {
  if (document.getElementById("dx-study-fab")) return;

  const SAMPLES = {
    study: `Machine Learning Fundamentals (B.Sc. AI & ML):
1. Supervised Learning uses labeled datasets (X, y) for Regression and Classification (Logistic Regression, SVM, Random Forest).
2. Bias-Variance Tradeoff: High Bias causes Underfitting; High Variance causes Overfitting.
3. Regularization: L1 (Lasso) promotes sparsity; L2 (Ridge) shrinks weights smoothly.
4. Transformer Self-Attention: Attention(Q, K, V) = softmax((Q * K^T) / sqrt(d_k)) * V. Scaling prevents vanishing softmax gradients.
5. QLoRA freezes a 4-bit quantized base LLM and trains tiny low-rank adapter matrices, cutting GPU memory by over 70%.`,
    krishi: `Crop: Tomato (Maharashtra farm, post-monsoon humidity).
Observed symptoms: Dark brown concentric target-like spots on older lower leaves, yellowing edges around spots, and gradual leaf drop over the last 4 days.`,
    mediread: `Lab Report / Medicine Summary:
1. HbA1c: 6.1% (Reference: Normal <5.7%, Prediabetes 5.7-6.4%, Diabetes >=6.5%)
2. Vitamin D (25-OH): 16 ng/mL (Reference: Sufficient 30-100 ng/mL)
3. Medicine listed on strip: Cholecalciferol 60,000 IU softgel capsule (weekly supplement).`
  };

  const PLACEHOLDERS = {
    study: "Paste college notes, syllabus, or upload a PDF/handwritten photo above...",
    krishi: "Upload a crop leaf photo above OR describe crop name & leaf symptoms...",
    mediread: "Upload a medicine strip / lab report photo above OR paste report values..."
  };

  let activeMode = "study";
  let uploadedData = "";
  let uploadedMime = "";
  let currentKit = null;
  let fcIndex = 0;
  let quizScore = 0;
  let quizAnswered = {};

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const fab = document.createElement("button");
  fab.id = "dx-study-fab";
  fab.textContent = "🚀 AI Studio";
  document.body.appendChild(fab);

  const overlay = document.createElement("div");
  overlay.id = "dx-study-overlay";
  overlay.innerHTML = `
    <div class="dx-study-modal">
      <div class="dx-study-head">
        <div>
          <h2>🚀 DnyanX Real-World AI Studio</h2>
          <div class="dx-study-sub">3-in-1 Agentic Super-App for Bharat • Study RAG • Krishi Crop Doctor • MediRead Explainer</div>
        </div>
        <button class="dx-study-close" id="dx-study-close">✕ Close</button>
      </div>
      <div class="dx-mode-bar">
        <button class="dx-mode-pill active" data-mode="study">🎓 Study Studio</button>
        <button class="dx-mode-pill" data-mode="krishi">🌾 Krishi AI</button>
        <button class="dx-mode-pill" data-mode="mediread">💊 MediRead AI</button>
      </div>
      <div class="dx-study-controls">
        <label class="dx-study-btn" style="cursor:pointer;">
          📄 Upload Photo / PDF
          <input type="file" id="dx-study-file" accept=".pdf,.txt,image/*" style="display:none;" />
        </label>
        <button class="dx-study-btn" id="dx-study-sample">⚡ Load Demo Sample</button>
        <select id="dx-study-lang" class="dx-select" style="display:none;">
          <option value="English">English</option>
          <option value="Marathi">मराठी (Marathi)</option>
          <option value="Hindi">हिंदी (Hindi)</option>
        </select>
        <button class="dx-study-btn primary" id="dx-study-run">🚀 Run Agent</button>
        <span id="dx-study-file-label" style="font-size:12px;color:#93c5fd;"></span>
      </div>
      <textarea id="dx-study-text" placeholder="${PLACEHOLDERS.study}"></textarea>
      <div id="dx-study-trace" class="dx-trace-box" style="display:none;"></div>
      <div id="dx-study-error" style="color:#fca5a5;font-size:13px;margin:8px 0;display:none;"></div>
      <div id="dx-study-results" style="display:none;">
        <div class="dx-tabs">
          <button class="dx-tab active" data-tab="summary">📝 Summary & Map</button>
          <button class="dx-tab" data-tab="quiz">🧠 Quiz (<span id="dx-q-score">0/5</span>)</button>
          <button class="dx-tab" data-tab="flashcards">🃏 Flashcards</button>
          <button class="dx-tab" data-tab="qa">💬 Doc Q&A</button>
        </div>
        <div class="dx-panel active" id="dx-p-summary"></div>
        <div class="dx-panel" id="dx-p-quiz"></div>
        <div class="dx-panel" id="dx-p-flashcards"></div>
        <div class="dx-panel" id="dx-p-qa">
          <div class="dx-qa-row">
            <input type="text" id="dx-qa-input" placeholder="Ask any question grounded in this document..." />
            <button class="dx-study-btn primary" id="dx-qa-ask">Ask</button>
          </div>
          <div id="dx-qa-output" class="dx-card" style="display:none;white-space:pre-wrap;font-size:13.5px;line-height:1.55;"></div>
        </div>
      </div>
      <div id="dx-domain-output" style="display:none;"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  const elText = document.getElementById("dx-study-text");
  const elFile = document.getElementById("dx-study-file");
  const elFileLabel = document.getElementById("dx-study-file-label");
  const elLang = document.getElementById("dx-study-lang");
  const elRun = document.getElementById("dx-study-run");
  const elTrace = document.getElementById("dx-study-trace");
  const elErr = document.getElementById("dx-study-error");
  const elStudyRes = document.getElementById("dx-study-results");
  const elDomainOut = document.getElementById("dx-domain-output");

  fab.addEventListener("click", () => overlay.classList.add("open"));
  document.getElementById("dx-study-close").addEventListener("click", () => overlay.classList.remove("open"));
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });

  overlay.querySelectorAll(".dx-mode-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      overlay.querySelectorAll(".dx-mode-pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      activeMode = pill.dataset.mode;
      elText.placeholder = PLACEHOLDERS[activeMode];
      elLang.style.display = activeMode === "study" ? "none" : "inline-block";
      elErr.style.display = "none";
      elTrace.style.display = "none";
      elStudyRes.style.display = "none";
      elDomainOut.style.display = "none";
    });
  });

  document.getElementById("dx-study-sample").addEventListener("click", () => {
    uploadedData = "";
    uploadedMime = "";
    elFileLabel.textContent = "Loaded Demo Sample";
    elText.value = SAMPLES[activeMode];
  });

  const MAX_B64_CHARS = 3500000; // ~2.6 MB binary, safely under Vercel's 4.5 MB limit after JSON overhead
  const MAX_BODY_BYTES = 4400000;

  function compressImageDataUrl(dataUrl, mime) {
    return new Promise((resolve, reject) => {
      const idx0 = dataUrl.indexOf(",");
      const rawB64 = idx0 >= 0 ? dataUrl.slice(idx0 + 1) : dataUrl;
      if (!mime || !mime.startsWith("image/")) {
        if (rawB64.length > MAX_B64_CHARS + 400000) {
          return reject(new Error("PDF is too large after base64 encoding (max ~2.9 MB)."));
        }
        return resolve({ data: rawB64, mime: mime || "application/pdf" });
      }
      if (rawB64.length <= 450000) {
        return resolve({ data: rawB64, mime });
      }
      const img = new Image();
      img.onload = () => {
        const steps = [
          { max: 1024, q: 0.82 },
          { max: 1024, q: 0.72 },
          { max: 1024, q: 0.6 },
          { max: 800, q: 0.6 },
          { max: 640, q: 0.5 },
          { max: 480, q: 0.45 },
        ];
        const c = document.createElement("canvas");
        const ctx = c.getContext("2d");
        for (const s of steps) {
          let w = img.width, h = img.height;
          if (w > s.max || h > s.max) {
            if (w > h) { h = Math.round((h * s.max) / w); w = s.max; }
            else { w = Math.round((w * s.max) / h); h = s.max; }
          }
          c.width = Math.max(1, w);
          c.height = Math.max(1, h);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          const out = c.toDataURL("image/jpeg", s.q);
          const idx = out.indexOf(",");
          const b64 = idx >= 0 ? out.slice(idx + 1) : out;
          if (b64.length <= MAX_B64_CHARS) {
            return resolve({ data: b64, mime: "image/jpeg" });
          }
        }
        reject(new Error("Image is too large to compress under 4.5 MB. Please crop or pick a smaller photo."));
      };
      img.onerror = () => {
        if (rawB64.length > MAX_B64_CHARS) {
          return reject(new Error("Could not compress image under 4.5 MB."));
        }
        resolve({ data: rawB64, mime: mime || "image/jpeg" });
      };
      img.src = dataUrl;
    });
  }

  elFile.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const isImg = file.type && file.type.startsWith("image/");
    const maxRawBytes = isImg ? 10 * 1024 * 1024 : 2.9 * 1024 * 1024;
    if (file.size > maxRawBytes) {
      uploadedData = "";
      uploadedMime = "";
      elFileLabel.textContent = "";
      elErr.textContent = isImg
        ? "Please upload an image smaller than 10 MB."
        : "PDF must be smaller than 2.9 MB (stays under Vercel's 4.5 MB limit after encoding).";
      elErr.style.display = "block";
      e.target.value = "";
      return;
    }
    elErr.style.display = "none";
    elFileLabel.textContent = "Attached: " + file.name;
    const reader = new FileReader();
    reader.onerror = () => {
      uploadedData = "";
      uploadedMime = "";
      elFileLabel.textContent = "";
      elErr.textContent = "Could not read file.";
      elErr.style.display = "block";
    };
    if (file.type === "text/plain") {
      reader.onload = () => { elText.value = String(reader.result || ""); uploadedData = ""; uploadedMime = ""; };
      reader.readAsText(file);
    } else {
      reader.onload = async () => {
        try {
          const res = String(reader.result || "");
          const comp = await compressImageDataUrl(res, file.type || "application/pdf");
          uploadedData = comp.data;
          uploadedMime = comp.mime;
        } catch (err) {
          uploadedData = "";
          uploadedMime = "";
          elFileLabel.textContent = "";
          elErr.textContent = err.message || "File exceeds 4.5 MB limit.";
          elErr.style.display = "block";
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = "";
  });

  overlay.querySelectorAll(".dx-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      overlay.querySelectorAll(".dx-tab").forEach((b) => b.classList.remove("active"));
      overlay.querySelectorAll(".dx-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("dx-p-" + btn.dataset.tab).classList.add("active");
    });
  });

  function renderTrace(steps, running) {
    elTrace.style.display = "block";
    elTrace.innerHTML =
      `<div style="font-weight:700;color:#38bdf8;margin-bottom:4px;">⚡ Agentic Execution Trace ${running ? "(Running...)" : "(Completed)"}</div>` +
      steps.map((s) => `<div class="dx-trace-row"><span>✓ ${esc(s.step)}</span><span>${s.ms ? s.ms + " ms" : "..."}</span></div>`).join("");
  }

  function renderList(title, items) {
    if (!items || !items.length) return "";
    return `<div style="margin-top:10px;"><strong style="font-size:13px;color:#93c5fd;">${esc(title)}</strong><ul style="margin:5px 0 0;padding-left:18px;font-size:13px;line-height:1.5;">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
  }

  function renderKrishi(r) {
    elDomainOut.style.display = "block";
    elDomainOut.innerHTML = `
      <div class="dx-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <h3 style="margin:0;color:#f8fafc;">🌾 ${esc(r.crop || "Crop Analysis")} — ${esc(r.condition || "")}</h3>
          <span class="dx-badge">Severity: ${esc(r.severity || "Check")}</span>
        </div>
        ${renderList("Symptoms Observed", r.symptoms_observed)}
        ${renderList("Organic Remedies", r.organic_remedy)}
        ${renderList("Treatment Steps", r.treatment_steps)}
        ${renderList("Future Prevention", r.prevention)}
        <div class="dx-warn">📌 ${esc(r.advisory || "Verify with local Krishi Vigyan Kendra before chemical spraying.")}</div>
      </div>`;
  }

  function renderMediRead(r) {
    elDomainOut.style.display = "block";
    elDomainOut.innerHTML = `
      <div class="dx-card">
        <h3 style="margin:0 0 8px;color:#f8fafc;">💊 ${esc(r.item_name || "Health Literacy Summary")}</h3>
        <p style="margin:0 0 8px;font-size:13.5px;line-height:1.55;color:#cbd5e1;">${esc(r.simple_overview || "")}</p>
        ${renderList("Key Takeaways", r.key_takeaways)}
        ${renderList("General Precautions", r.precautions)}
        ${renderList("Questions to Ask Your Doctor", r.questions_for_doctor)}
        <div class="dx-warn">⚕️ ${esc(r.disclaimer || "Educational information only — not a medical diagnosis. Always consult a qualified doctor.")}</div>
      </div>`;
  }

  function renderSummary(kit) {
    const pts = (kit.key_points || []).map((p) => `<li>${esc(p)}</li>`).join("");
    const branches = (kit.mindmap || []).map((b) => {
      const nodes = (b.nodes || []).map((n) => `<li>${esc(n)}</li>`).join("");
      return `<div class="dx-mm-branch"><h4>${esc(b.branch)}</h4><ul>${nodes}</ul></div>`;
    }).join("");
    document.getElementById("dx-p-summary").innerHTML = `
      <div class="dx-card">
        <h3 style="margin:0 0 8px;color:#f8fafc;">${esc(kit.title || "Study Overview")}</h3>
        <p style="margin:0 0 10px;font-size:13.5px;line-height:1.55;color:#cbd5e1;">${esc(kit.summary || "")}</p>
        <strong style="font-size:13px;color:#93c5fd;">Key Concepts:</strong>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;line-height:1.5;">${pts}</ul>
      </div>
      <div class="dx-card">
        <strong style="font-size:13.5px;color:#f8fafc;">🗺️ Concept Mindmap</strong>
        <div class="dx-mm-grid">${branches}</div>
      </div>`;
  }

  function renderQuiz(kit) {
    const qs = kit.quiz || [];
    quizScore = 0;
    quizAnswered = {};
    document.getElementById("dx-q-score").textContent = `0/${qs.length}`;
    const container = document.getElementById("dx-p-quiz");
    if (!qs.length) { container.innerHTML = "<div class='dx-card'>No quiz questions generated.</div>"; return; }
    container.innerHTML = qs.map((item, qi) => {
      const opts = (item.options || []).map((opt, oi) =>
        `<button class="dx-q-opt" data-qi="${qi}" data-oi="${oi}">${String.fromCharCode(65 + oi)}. ${esc(opt)}</button>`
      ).join("");
      return `<div class="dx-card" id="dx-qcard-${qi}"><div style="font-weight:600;font-size:14px;">Q${qi + 1}. ${esc(item.q)}</div>${opts}<div class="dx-q-exp" id="dx-qexp-${qi}" style="display:none;"></div></div>`;
    }).join("");

    container.querySelectorAll(".dx-q-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qi = Number(btn.dataset.qi);
        const oi = Number(btn.dataset.oi);
        if (quizAnswered[qi]) return;
        quizAnswered[qi] = true;
        const item = qs[qi];
        const correctIdx = Number(item.answer);
        const card = document.getElementById("dx-qcard-" + qi);
        card.querySelectorAll(".dx-q-opt").forEach((b) => {
          const idx = Number(b.dataset.oi);
          if (idx === correctIdx) b.classList.add("correct");
          else if (idx === oi) b.classList.add("wrong");
        });
        if (oi === correctIdx) quizScore += 1;
        document.getElementById("dx-q-score").textContent = `${quizScore}/${qs.length}`;
        const exp = document.getElementById("dx-qexp-" + qi);
        exp.textContent = "💡 " + (item.explanation || "");
        exp.style.display = "block";
      });
    });
  }

  function renderFlashcard() {
    const cards = (currentKit && currentKit.flashcards) || [];
    const box = document.getElementById("dx-p-flashcards");
    if (!cards.length) { box.innerHTML = "<div class='dx-card'>No flashcards generated.</div>"; return; }
    const card = cards[fcIndex];
    box.innerHTML = `
      <div style="text-align:center;font-size:12.5px;color:#94a3b8;margin-bottom:6px;">Card ${fcIndex + 1} of ${cards.length} • Tap card to flip</div>
      <div class="dx-fc-wrap" id="dx-fc-wrap">
        <div class="dx-fc-inner">
          <div class="dx-fc-face"><div style="font-size:11px;color:#60a5fa;text-transform:uppercase;margin-bottom:8px;">Question</div><div style="font-size:15.5px;font-weight:600;color:#f8fafc;">${esc(card.front)}</div></div>
          <div class="dx-fc-face dx-fc-back"><div style="font-size:11px;color:#c4b5fd;text-transform:uppercase;margin-bottom:8px;">Answer</div><div style="font-size:14px;line-height:1.5;color:#e2e8f0;">${esc(card.back)}</div></div>
        </div>
      </div>
      <div style="display:flex;justify-content:center;gap:10px;margin-top:12px;">
        <button class="dx-study-btn" id="dx-fc-prev">← Prev</button>
        <button class="dx-study-btn" id="dx-fc-next">Next →</button>
      </div>`;
    document.getElementById("dx-fc-wrap").addEventListener("click", function () { this.classList.toggle("flipped"); });
    document.getElementById("dx-fc-prev").addEventListener("click", () => { fcIndex = (fcIndex - 1 + cards.length) % cards.length; renderFlashcard(); });
    document.getElementById("dx-fc-next").addEventListener("click", () => { fcIndex = (fcIndex + 1) % cards.length; renderFlashcard(); });
  }

  elRun.addEventListener("click", async () => {
    const text = elText.value.trim();
    if (!text && !uploadedData) {
      elErr.textContent = "Upload a photo/PDF, enter details, or click Load Demo Sample.";
      elErr.style.display = "block";
      return;
    }
    elErr.style.display = "none";
    elStudyRes.style.display = "none";
    elDomainOut.style.display = "none";
    elRun.disabled = true;
    elRun.textContent = "⏳ Running Agent...";
    renderTrace([{ step: "Ingesting input & dispatching DnyanX Agent...", ms: 0 }], true);
    try {
      const apiMode = activeMode === "study" ? "generate" : activeMode;
      const bodyStr = JSON.stringify({ mode: apiMode, text, file_data: uploadedData, file_mime: uploadedMime, lang: elLang.value });
      if (new Blob([bodyStr]).size > MAX_BODY_BYTES) {
        throw new Error("Upload exceeds Vercel's 4.5 MB limit after encoding. Please use a smaller file.");
      }
      const resp = await fetch("/api/ai_studio_engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyStr,
      });
      const rawResp = await resp.text();
      let data = {};
      try { data = JSON.parse(rawResp); } catch (e) { throw new Error("Server HTTP " + resp.status); }
      if (!resp.ok || data.error) throw new Error(data.error || "Agent failed");
      renderTrace(data.trace || [], false);
      if (activeMode === "study") {
        currentKit = data.kit;
        window.__dxGetStudioKit = () => currentKit;
        fcIndex = 0;
        renderSummary(currentKit);
        renderQuiz(currentKit);
        renderFlashcard();
        elStudyRes.style.display = "block";
      } else if (activeMode === "krishi") {
        renderKrishi(data.result || {});
      } else {
        renderMediRead(data.result || {});
      }
    } catch (err) {
      elErr.textContent = err.message;
      elErr.style.display = "block";
    } finally {
      elRun.disabled = false;
      elRun.textContent = "🚀 Run Agent";
    }
  });

  document.getElementById("dx-qa-ask").addEventListener("click", async () => {
    const q = document.getElementById("dx-qa-input").value.trim();
    const out = document.getElementById("dx-qa-output");
    if (!q) return;
    out.style.display = "block";
    out.textContent = "⏳ Searching uploaded document...";
    try {
      const resp = await fetch("/api/ai_studio_engine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "qa", text: elText.value.trim(), file_data: uploadedData, file_mime: uploadedMime, question: q }),
      });
      const rawResp = await resp.text();
      let data = {};
      try { data = JSON.parse(rawResp); } catch (e) { throw new Error("Server HTTP " + resp.status); }
      if (!resp.ok || data.error) throw new Error(data.error || "Q&A failed");
      out.textContent = data.answer;
    } catch (err) {
      out.textContent = "Error: " + err.message;
    }
  });
})();

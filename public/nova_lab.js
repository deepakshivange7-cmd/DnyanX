// DnyanX — NOVA Intelligence Lab
// Continual Rule-Memory & Regression-Gated Prototype (Neuro-Symbolic Layer)
// Safe DOM rendering (textContent only, no unsafe innerHTML).
(function () {
  if (window.__dxNovaLabLoaded) return;
  window.__dxNovaLabLoaded = true;

  const MEM_KEY = "dnyanx_nova_rules_v1";
  const PRIV_KEY = "dnyanx_private_mode_v1";

  const PRESETS = [
    {
      label: "Preset 1: Custom Operator ⊕",
      text:
        "Observed examples of an unseen binary operator ⊕:\n" +
        "2 ⊕ 3 = 13\n" +
        "4 ⊕ 5 = 41\n" +
        "3 ⊕ 2 = 13\n" +
        "5 ⊕ 1 = 26\n" +
        "6 ⊕ 2 = 40\n\n" +
        "Task: Discover the rule for a ⊕ b and apply it to compute 7 ⊕ 4.",
    },
    {
      label: "Preset 2: Zorn Unit Rule",
      text:
        "Observed examples of a fictional unit conversion rule:\n" +
        "1 zorn = 12 fliks\n" +
        "2 zorns = 24 fliks\n" +
        "3 zorns + 6 fliks = 42 fliks\n" +
        "5 zorns = 60 fliks\n" +
        "Special condition: when zorns > 10, add a +10% bonus (rounded down) to the total fliks.\n\n" +
        "Task: Formalize the conversion + condition rule and compute 12 zorns in fliks.",
    },
  ];

  function defaultMem() {
    return {
      version: 1,
      rules: [],
      history: [],
      metrics: {
        total_runs: 0,
        passed_validations: 0,
        last_retention_pct: null,
        last_new_acc_pct: null,
      },
    };
  }

  function loadMem() {
    try {
      const raw = JSON.parse(localStorage.getItem(MEM_KEY) || "null");
      if (raw && typeof raw === "object") {
        return {
          version: Number(raw.version) >= 1 ? Number(raw.version) : 1,
          rules: Array.isArray(raw.rules) ? raw.rules : [],
          history: Array.isArray(raw.history) ? raw.history : [],
          metrics: Object.assign(defaultMem().metrics, raw.metrics || {}),
        };
      }
    } catch (e) {}
    return defaultMem();
  }

  function saveMem(mem) {
    try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch (e) {}
  }

  function getActiveModeLabel() {
    try {
      const p = JSON.parse(localStorage.getItem(PRIV_KEY) || "null");
      if (p && p.enabled) return `Local (${p.model || "custom"})`;
    } catch (e) {}
    return "Cloud";
  }

  function normVal(v) {
    return String(v == null ? "" : v).trim().toLowerCase().replace(/\s+/g, " ");
  }

  function parseJsonSafely(rawText) {
    const src = String(rawText || "").trim();
    if (!src) return null;
    const stripped = src.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try { return JSON.parse(stripped); } catch (e) {}
    const start = stripped.indexOf("{");
    const end = stripped.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try { return JSON.parse(stripped.slice(start, end + 1)); } catch (e) {}
    }
    return null;
  }

  async function callNovaModel(prompt) {
    const res = await fetch("/api/ai_chat_engine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        model: "gemini-helium",
        stream: false,
        history: [],
      }),
    });
    const raw = await res.text();
    let data = {};
    try { data = JSON.parse(raw); } catch (e) { throw new Error("Server returned HTTP " + res.status); }
    if (!res.ok || data.error) throw new Error(data.error || ("Model error HTTP " + res.status));
    return String(data.reply || data.text || "").trim();
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // Sidebar trigger button (keeps mobile header uncluttered)
  const sidebar = document.querySelector("aside, nav.sidebar, #sidebar, .sidebar");
  const novaBtn = el("button", "dx-sb-btn", "🧠 NOVA Lab");
  novaBtn.id = "dx-nova-sb-btn";
  novaBtn.type = "button";
  if (sidebar) {
    const anchor = document.getElementById("dx-export-sb-btn") || document.getElementById("dx-auth-btn");
    if (anchor && anchor.parentNode === sidebar) sidebar.insertBefore(novaBtn, anchor);
    else sidebar.appendChild(novaBtn);
  }

  // Build NOVA modal purely with DOM APIs
  const overlay = el("div");
  overlay.id = "dx-nova-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "NOVA Intelligence Lab");

  const modal = el("div", "dx-nova-modal");

  // Header
  const head = el("div", "dx-nova-head");
  const headLeft = el("div");
  const title = el("h2", "dx-nova-title", "NOVA Intelligence Lab");
  title.appendChild(el("span", "dx-nova-badge", "v1 Neuro-Symbolic"));
  const rq = el("p", "dx-nova-rq", "Research Question: \"Can an AI discover, validate and integrate previously unknown rules without catastrophic forgetting?\"");
  const honest = el("p", "dx-nova-honest", "Continual Rule-Memory & Regression-Gated Prototype (Neuro-Symbolic Layer). Stores validated symbolic rules in browser memory rather than retraining LLM weights.");
  headLeft.append(title, rq, honest);

  const closeBtn = el("button", "dx-nova-close", "✕ Close");
  closeBtn.type = "button";
  head.append(headLeft, closeBtn);

  // Metrics dashboard
  const statsRow = el("div", "dx-nova-stats");
  function makeStat(label) {
    const box = el("div", "dx-nova-stat");
    const val = el("div", "dx-nova-stat-val", "0");
    const lbl = el("div", "dx-nova-stat-lbl", label);
    box.append(val, lbl);
    statsRow.appendChild(box);
    return val;
  }
  const stRules = makeStat("Rules Learned");
  const stRetain = makeStat("Retention Score");
  const stPass = makeStat("Validation Pass Rate");
  const stVer = makeStat("Memory Version");

  // 4-Stage Visual Pipeline
  const pipe = el("div", "dx-nova-pipe");
  function makeStage(name) {
    const box = el("div", "dx-nova-stage");
    const t = el("div", "", name);
    const s = el("div", "dx-nova-stage-sub", "Idle");
    box.append(t, s);
    pipe.appendChild(box);
    return { box, sub: s };
  }
  const stgDiscover = makeStage("1. Discover");
  const stgValidate = makeStage("2. Validate");
  const stgIntegrate = makeStage("3. Integrate");
  const stgApply = makeStage("4. Apply");

  function setStage(stage, state, label) {
    stage.box.className = "dx-nova-stage" + (state && state !== "idle" ? " " + state : "");
    stage.sub.textContent = label;
  }
  function resetStages() {
    setStage(stgDiscover, "idle", "Idle");
    setStage(stgValidate, "idle", "Idle");
    setStage(stgIntegrate, "idle", "Idle");
    setStage(stgApply, "idle", "Idle");
  }

  // Presets & scenario input
  const presetRow = el("div", "dx-nova-row");
  const scenarioInput = el("textarea");
  scenarioInput.id = "dx-nova-input";
  scenarioInput.placeholder = "Describe an unseen rule, puzzle, custom math operator, or unit/logic scenario...";

  PRESETS.forEach((p) => {
    const b = el("button", "dx-nova-btn", p.label);
    b.type = "button";
    b.onclick = () => { scenarioInput.value = p.text; };
    presetRow.appendChild(b);
  });

  const actionRow = el("div", "dx-nova-row");
  const runBtn = el("button", "dx-nova-btn primary", "⚡ Run NOVA Loop");
  runBtn.type = "button";
  const exportBtn = el("button", "dx-nova-btn", "📄 Export Research Log (.md)");
  exportBtn.type = "button";
  const modePill = el("span", "dx-nova-meta", "");
  actionRow.append(runBtn, exportBtn, modePill);

  // Live output / verdict box
  const resultBox = el("div", "dx-nova-card");
  resultBox.style.display = "none";

  // Stage 4 interactive Apply tester
  const applySec = el("div");
  const applyHead = el("div", "dx-nova-sec-head");
  applyHead.appendChild(el("h3", "dx-nova-sec-title", "Apply Integrated Rules to a New Input"));
  const applyRow = el("div", "dx-nova-apply-row");
  const applyInput = el("input");
  applyInput.id = "dx-nova-apply-input";
  applyInput.type = "text";
  applyInput.placeholder = "e.g. 8 ⊕ 3 or 15 zorns in fliks";
  const applyBtn = el("button", "dx-nova-btn", "Apply Rules");
  applyBtn.type = "button";
  applyRow.append(applyInput, applyBtn);
  const applyOut = el("div", "dx-nova-card");
  applyOut.style.display = "none";
  applySec.append(applyHead, applyRow, applyOut);

  // Active Rule Memory section
  const memHead = el("div", "dx-nova-sec-head");
  memHead.appendChild(el("h3", "dx-nova-sec-title", "NOVA Rule Memory"));
  const resetBtn = el("button", "dx-nova-btn danger", "Reset Memory");
  resetBtn.type = "button";
  memHead.appendChild(resetBtn);
  const rulesContainer = el("div");

  // History log section
  const histHead = el("div", "dx-nova-sec-head");
  histHead.appendChild(el("h3", "dx-nova-sec-title", "Experiment History"));
  const histContainer = el("div");

  modal.append(
    head,
    statsRow,
    pipe,
    presetRow,
    scenarioInput,
    actionRow,
    resultBox,
    applySec,
    memHead,
    rulesContainer,
    histHead,
    histContainer
  );
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  let mem = loadMem();
  let running = false;

  function renderDashboard() {
    modePill.textContent = "Engine: " + getActiveModeLabel();
    stRules.textContent = String(mem.rules.length);
    stRetain.textContent = mem.metrics.last_retention_pct == null ? "—" : `${mem.metrics.last_retention_pct}%`;
    const passRate = mem.metrics.total_runs > 0
      ? Math.round((mem.metrics.passed_validations / mem.metrics.total_runs) * 100)
      : null;
    stPass.textContent = passRate == null ? "—" : `${passRate}%`;
    stVer.textContent = "v" + mem.version;

    // Active rules
    clearNode(rulesContainer);
    if (!mem.rules.length) {
      rulesContainer.appendChild(el("div", "dx-nova-meta", "No rules integrated yet. Load a preset or enter a novel rule and click Run NOVA Loop."));
    } else {
      mem.rules.forEach((r) => {
        const item = el("div", "dx-nova-rule-item");
        const top = el("div", "dx-nova-rule-top");
        top.appendChild(el("strong", "", `${r.rule_name} (v${r.version})`));
        const del = el("button", "dx-nova-btn danger", "Delete");
        del.type = "button";
        del.style.padding = "3px 8px";
        del.style.fontSize = "11px";
        del.onclick = () => {
          mem.rules = mem.rules.filter((x) => x.id !== r.id);
          mem.version += 1;
          saveMem(mem);
          renderDashboard();
        };
        top.appendChild(del);
        item.appendChild(top);
        item.appendChild(el("div", "", r.rule_description));
        item.appendChild(el("div", "dx-nova-meta", `Logic: ${r.condition_logic} • Confidence: ${Math.round((Number(r.confidence) || 0) * 100)}% • Tests: ${(r.test_cases || []).length}`));
        rulesContainer.appendChild(item);
      });
    }

    // History
    clearNode(histContainer);
    if (!mem.history.length) {
      histContainer.appendChild(el("div", "dx-nova-meta", "No experiment runs logged yet."));
    } else {
      mem.history.slice(0, 12).forEach((h) => {
        const row = el("div", "dx-nova-hist-item");
        const badge = h.status === "integrated" ? "✅ INTEGRATED" : "⚠️ REJECTED";
        row.appendChild(el("strong", "", `${badge} — ${h.rule_name || "Hypothesis"}`));
        const retTxt = h.retention_pct == null ? "N/A" : `${h.retention_pct}%`;
        const accTxt = h.new_acc_pct == null ? "N/A" : `${h.new_acc_pct}%`;
        row.appendChild(el("div", "dx-nova-meta", `Retention: ${retTxt} • New Acc: ${accTxt} • Mode: ${h.mode} • ${new Date(h.timestamp).toLocaleString()}`));
        if (h.reason) row.appendChild(el("div", "", h.reason));
        histContainer.appendChild(row);
      });
    }
  }

  function showResult(kind, titleText, lines) {
    resultBox.style.display = "block";
    resultBox.className = "dx-nova-card" + (kind ? " " + kind : "");
    clearNode(resultBox);
    resultBox.appendChild(el("strong", "", titleText));
    lines.forEach((ln) => resultBox.appendChild(el("div", "", ln)));
  }

  function findDeterministicConflict(candidate, existingRules) {
    const newName = normVal(candidate.rule_name);
    for (const r of existingRules) {
      if (normVal(r.rule_name) === newName) {
        return `Duplicate rule name conflicts with existing rule "${r.rule_name}".`;
      }
      for (const oldTc of (r.test_cases || [])) {
        for (const newTc of (candidate.test_cases || [])) {
          if (normVal(oldTc.input) && normVal(oldTc.input) === normVal(newTc.input) &&
              normVal(oldTc.expected) !== normVal(newTc.expected)) {
            return `Input conflict on "${newTc.input}": existing "${r.rule_name}" expects "${oldTc.expected}" vs candidate "${newTc.expected}".`;
          }
        }
      }
    }
    return "";
  }

  async function runNovaLoop() {
    if (running) return;
    const scenario = scenarioInput.value.trim();
    if (!scenario) {
      showResult("err", "Scenario Required", ["Please enter a novel rule scenario or tap one of the demo presets."]);
      return;
    }

    running = true;
    runBtn.disabled = true;
    resultBox.style.display = "none";
    resetStages();
    const modeLabel = getActiveModeLabel();

    const existingSummary = mem.rules.map((r) => ({
      id: r.id,
      rule_name: r.rule_name,
      condition_logic: r.condition_logic,
      test_cases: r.test_cases,
    }));

    let hypothesis = null;
    let status = "rejected";
    let reason = "";
    let retentionPct = null;
    let newAccPct = null;

    try {
      // Stage 1: DISCOVER
      setStage(stgDiscover, "running", "Hypothesizing...");
      const discoverPrompt =
        "You are NOVA, a neuro-symbolic rule discovery engine. Analyze the scenario and propose ONE explicit rule.\n" +
        "Return ONLY valid raw JSON (no markdown fences, no commentary) matching this schema:\n" +
        "{\n" +
        '  "rule_name": "short descriptive name",\n' +
        '  "rule_description": "concise plain-English explanation",\n' +
        '  "condition_logic": "explicit formula or if/then rule",\n' +
        '  "conflict_with_existing": false,\n' +
        '  "conflict_reason": "",\n' +
        '  "test_cases": [\n' +
        '    {"input": "case 1 input", "expected": "exact short answer"},\n' +
        '    {"input": "case 2 input", "expected": "exact short answer"}\n' +
        "  ],\n" +
        '  "confidence": 0.9,\n' +
        '  "apply_answer": "exact answer to the user task in the scenario"\n' +
        "}\n\n" +
        "EXISTING INTEGRATED RULES (check for conflicts):\n" +
        JSON.stringify(existingSummary) + "\n\n" +
        "NEW SCENARIO:\n" + scenario;

      const rawDiscover = await callNovaModel(discoverPrompt);
      hypothesis = parseJsonSafely(rawDiscover);
      if (!hypothesis || typeof hypothesis !== "object") {
        setStage(stgDiscover, "fail", "Non-JSON reply");
        reason = "Model did not return valid JSON hypothesis. Retry or refine the scenario.";
        showResult("err", "Rejected / Needs Refinement (Discover Failed)", [reason, "Raw preview: " + rawDiscover.slice(0, 220)]);
        finalizeRun("rejected", "Unparsed Hypothesis", reason, null, null, 0, modeLabel, scenario);
        return;
      }

      const cleanTests = (Array.isArray(hypothesis.test_cases) ? hypothesis.test_cases : [])
        .filter((tc) => tc && tc.input != null && tc.expected != null && String(tc.input).trim() && String(tc.expected).trim())
        .slice(0, 5)
        .map((tc) => ({ input: String(tc.input).trim(), expected: String(tc.expected).trim() }));

      if (!String(hypothesis.rule_name || "").trim() || !String(hypothesis.condition_logic || "").trim() || cleanTests.length < 2) {
        setStage(stgDiscover, "fail", "Incomplete schema");
        reason = "Hypothesis missing rule_name, condition_logic, or at least 2 valid test cases.";
        showResult("err", "Rejected / Needs Refinement (Incomplete Hypothesis)", [reason]);
        finalizeRun("rejected", String(hypothesis.rule_name || "Incomplete Rule"), reason, null, null, Number(hypothesis.confidence) || 0, modeLabel, scenario);
        return;
      }
      hypothesis.test_cases = cleanTests;
      hypothesis.confidence = Math.max(0, Math.min(1, Number(hypothesis.confidence) || 0));
      setStage(stgDiscover, "pass", hypothesis.rule_name.slice(0, 22));

      // Stage 2: VALIDATE (Conflict Guard + Regression Check against ALL old rules)
      setStage(stgValidate, "running", "Regression check...");
      const detConflict = findDeterministicConflict(hypothesis, mem.rules);
      if (detConflict) {
        setStage(stgValidate, "fail", "Conflict detected");
        setStage(stgIntegrate, "fail", "Blocked by guard");
        setStage(stgApply, "skipped", "Not applied");
        reason = detConflict;
        retentionPct = 0;
        showResult("err", "Rejected / Needs Refinement (Conflict Guard)", [reason]);
        finalizeRun("rejected", hypothesis.rule_name, reason, retentionPct, 0, hypothesis.confidence, modeLabel, scenario);
        return;
      }
      if (hypothesis.conflict_with_existing === true) {
        setStage(stgValidate, "fail", "Rule conflict");
        setStage(stgIntegrate, "fail", "Blocked by guard");
        setStage(stgApply, "skipped", "Not applied");
        reason = String(hypothesis.conflict_reason || "Model flagged a logical conflict with existing integrated rules.");
        retentionPct = 0;
        showResult("err", "Rejected / Needs Refinement (Conflict Flagged)", [reason]);
        finalizeRun("rejected", hypothesis.rule_name, reason, retentionPct, 0, hypothesis.confidence, modeLabel, scenario);
        return;
      }

      const oldTests = [];
      mem.rules.forEach((r) => {
        (r.test_cases || []).forEach((tc) => oldTests.push({ rule_id: r.id, rule_name: r.rule_name, input: tc.input, expected: tc.expected }));
      });

      const verifyPrompt =
        "You are a strict symbolic regression verifier. Evaluate every test case below using ONLY the combined rule set (existing rules + candidate rule). " +
        "Return ONLY valid raw JSON (no fences):\n" +
        "{\n" +
        '  "old_predictions": [{"rule_id": "...", "input": "...", "predicted": "exact short answer"}],\n' +
        '  "new_predictions": [{"input": "...", "predicted": "exact short answer"}]\n' +
        "}\n\n" +
        "COMBINED RULES:\n" +
        JSON.stringify([...existingSummary, { rule_name: hypothesis.rule_name, condition_logic: hypothesis.condition_logic }]) + "\n\n" +
        "OLD RULE TEST CASES TO RE-VERIFY:\n" + JSON.stringify(oldTests.map((t) => ({ rule_id: t.rule_id, input: t.input }))) + "\n\n" +
        "NEW RULE TEST CASES TO VERIFY:\n" + JSON.stringify(hypothesis.test_cases.map((t) => ({ input: t.input })));

      const rawVerify = await callNovaModel(verifyPrompt);
      const parsedVerify = parseJsonSafely(rawVerify);
      if (!parsedVerify || typeof parsedVerify !== "object") {
        setStage(stgValidate, "fail", "Verify parse err");
        setStage(stgIntegrate, "fail", "Blocked by guard");
        reason = "Regression verifier did not return valid JSON. Rule not integrated.";
        showResult("err", "Rejected / Needs Refinement (Validation Error)", [reason]);
        finalizeRun("rejected", hypothesis.rule_name, reason, null, null, hypothesis.confidence, modeLabel, scenario);
        return;
      }

      // Deterministic comparison against expected values
      const oldPreds = Array.isArray(parsedVerify.old_predictions) ? parsedVerify.old_predictions : [];
      let oldMatch = 0;
      const oldFailures = [];
      oldTests.forEach((ot) => {
        const hit = oldPreds.find((p) => p && normVal(p.rule_id) === normVal(ot.rule_id) && normVal(p.input) === normVal(ot.input));
        const pred = hit ? String(hit.predicted == null ? "" : hit.predicted) : "";
        if (hit && normVal(pred) === normVal(ot.expected)) oldMatch += 1;
        else oldFailures.push(`${ot.rule_name} [${ot.input}]: expected "${ot.expected}", got "${pred || "missing"}"`);
      });
      retentionPct = oldTests.length ? Math.round((oldMatch / oldTests.length) * 100) : 100;

      const newPreds = Array.isArray(parsedVerify.new_predictions) ? parsedVerify.new_predictions : [];
      let newMatch = 0;
      const newFailures = [];
      hypothesis.test_cases.forEach((nt) => {
        const hit = newPreds.find((p) => p && normVal(p.input) === normVal(nt.input));
        const pred = hit ? String(hit.predicted == null ? "" : hit.predicted) : "";
        if (hit && normVal(pred) === normVal(nt.expected)) newMatch += 1;
        else newFailures.push(`[${nt.input}]: expected "${nt.expected}", got "${pred || "missing"}"`);
      });
      newAccPct = Math.round((newMatch / hypothesis.test_cases.length) * 100);

      if (oldFailures.length > 0) {
        setStage(stgValidate, "fail", `Retain ${retentionPct}%`);
        setStage(stgIntegrate, "fail", "Forgetting guard");
        reason = `Catastrophic-forgetting guard triggered (${retentionPct}% retention). Regressed: ${oldFailures.slice(0, 2).join("; ")}`;
        showResult("err", "Rejected / Needs Refinement (Forgetting Detected)", [
          reason,
          `New Rule Accuracy: ${newAccPct}% • Old Rules Retention: ${retentionPct}%`,
        ]);
        finalizeRun("rejected", hypothesis.rule_name, reason, retentionPct, newAccPct, hypothesis.confidence, modeLabel, scenario);
        return;
      }

      if (newFailures.length > 0) {
        setStage(stgValidate, "fail", `New Acc ${newAccPct}%`);
        setStage(stgIntegrate, "fail", "Needs refinement");
        reason = `New rule failed self-consistency test (${newAccPct}% accuracy): ${newFailures.slice(0, 2).join("; ")}`;
        showResult("err", "Rejected / Needs Refinement (Failed Validation)", [
          reason,
          `Old Rules Retention: ${retentionPct}%`,
        ]);
        finalizeRun("rejected", hypothesis.rule_name, reason, retentionPct, newAccPct, hypothesis.confidence, modeLabel, scenario);
        return;
      }

      setStage(stgValidate, "pass", `R:${retentionPct}% N:${newAccPct}%`);

      // Stage 3: INTEGRATE
      setStage(stgIntegrate, "running", "Committing...");
      mem.version += 1;
      const newRule = {
        id: "nr_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        rule_name: String(hypothesis.rule_name).trim().slice(0, 80),
        rule_description: String(hypothesis.rule_description || "").trim().slice(0, 400),
        condition_logic: String(hypothesis.condition_logic).trim().slice(0, 400),
        test_cases: hypothesis.test_cases,
        confidence: hypothesis.confidence,
        version: mem.version,
        added_at: new Date().toISOString(),
      };
      mem.rules.unshift(newRule);
      status = "integrated";
      reason = oldTests.length
        ? `Passed regression guard (${oldTests.length}/${oldTests.length} old tests retained, ${newMatch}/${hypothesis.test_cases.length} new tests passed).`
        : `First rule integrated (${newMatch}/${hypothesis.test_cases.length} new tests verified).`;
      setStage(stgIntegrate, "pass", `Committed v${mem.version}`);

      // Stage 4: APPLY
      const applyAnswer = String(hypothesis.apply_answer || "See logic in Rule Memory.").trim();
      setStage(stgApply, "pass", "Ready");
      showResult("ok", `✅ Integrated: ${newRule.rule_name} (v${mem.version})`, [
        `Logic: ${newRule.condition_logic}`,
        `Description: ${newRule.rule_description}`,
        `Old Rules Retention: ${retentionPct}% • New Rule Accuracy: ${newAccPct}% • Confidence: ${Math.round(newRule.confidence * 100)}%`,
        `Applied Answer: ${applyAnswer}`,
      ]);
      finalizeRun(status, newRule.rule_name, reason, retentionPct, newAccPct, newRule.confidence, modeLabel, scenario);
    } catch (err) {
      setStage(stgDiscover, "fail", "Error");
      reason = err && err.message ? err.message : "Network or model error.";
      showResult("err", "NOVA Loop Error", [reason]);
      finalizeRun("rejected", hypothesis && hypothesis.rule_name ? hypothesis.rule_name : "Error", reason, retentionPct, newAccPct, 0, modeLabel, scenario);
    } finally {
      running = false;
      runBtn.disabled = false;
    }
  }

  function finalizeRun(status, ruleName, reason, retPct, newAccPct, confidence, mode, scenario) {
    mem.metrics.total_runs += 1;
    if (status === "integrated") mem.metrics.passed_validations += 1;
    if (retPct != null) mem.metrics.last_retention_pct = retPct;
    if (newAccPct != null) mem.metrics.last_new_acc_pct = newAccPct;
    mem.history.unshift({
      id: "run_" + Date.now(),
      timestamp: new Date().toISOString(),
      scenario: String(scenario || "").slice(0, 300),
      rule_name: String(ruleName || "Rule").slice(0, 80),
      status,
      reason: String(reason || "").slice(0, 400),
      retention_pct: retPct,
      new_acc_pct: newAccPct,
      confidence,
      version_after: mem.version,
      mode,
    });
    mem.history = mem.history.slice(0, 40);
    saveMem(mem);
    renderDashboard();
  }

  async function applyIntegratedRules() {
    const q = applyInput.value.trim();
    if (!q) return;
    if (!mem.rules.length) {
      applyOut.style.display = "block";
      applyOut.className = "dx-nova-card err";
      applyOut.textContent = "No rules in NOVA Rule Memory yet. Run the NOVA Loop first.";
      return;
    }
    applyBtn.disabled = true;
    applyOut.style.display = "block";
    applyOut.className = "dx-nova-card";
    applyOut.textContent = "⏳ Applying integrated rules...";
    try {
      const prompt =
        "Apply ONLY the integrated rules below step-by-step to answer the input. State which rule name you applied.\n\n" +
        "INTEGRATED RULES:\n" +
        JSON.stringify(mem.rules.map((r) => ({ rule_name: r.rule_name, condition_logic: r.condition_logic, description: r.rule_description }))) +
        "\n\nINPUT TO EVALUATE:\n" + q;
      const ans = await callNovaModel(prompt);
      applyOut.className = "dx-nova-card ok";
      applyOut.textContent = ans || "No answer returned.";
      setStage(stgApply, "pass", "Applied");
    } catch (err) {
      applyOut.className = "dx-nova-card err";
      applyOut.textContent = "Error: " + (err && err.message ? err.message : "Request failed");
    } finally {
      applyBtn.disabled = false;
    }
  }

  function mdSafe(s) {
    return String(s == null ? "" : s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  }

  function exportResearchLog() {
    const passRate = mem.metrics.total_runs > 0
      ? Math.round((mem.metrics.passed_validations / mem.metrics.total_runs) * 100) + "%"
      : "N/A";
    const lines = [
      "# NOVA Intelligence Lab — Experiment Research Log",
      "",
      "**Research Question:** Can an AI discover, validate and integrate previously unknown rules without catastrophic forgetting?",
      "",
      "> **Scientific Note:** Continual Rule-Memory & Regression-Gated Prototype (Neuro-Symbolic Layer). Rules are validated and stored symbolically in persistent memory; this prototype does not perform live LLM weight retraining.",
      "",
      `Exported: ${new Date().toLocaleString()} • Memory Version: v${mem.version}`,
      "",
      "## Summary Metrics",
      "",
      "| Metric | Value |",
      "| :--- | :--- |",
      `| Rules Learned | ${mem.rules.length} |`,
      `| Last Retention Score | ${mem.metrics.last_retention_pct == null ? "N/A" : mem.metrics.last_retention_pct + "%"} |`,
      `| Validation Pass Rate | ${passRate} (${mem.metrics.passed_validations}/${mem.metrics.total_runs}) |`,
      `| Memory Version | v${mem.version} |`,
      "",
      "## Active Rule Memory",
      "",
    ];
    if (!mem.rules.length) {
      lines.push("_No rules currently integrated._", "");
    } else {
      mem.rules.forEach((r, i) => {
        lines.push(`### ${i + 1}. ${mdSafe(r.rule_name)} (v${r.version})`);
        lines.push(`- **Description:** ${mdSafe(r.rule_description)}`);
        lines.push(`- **Logic:** \`${String(r.condition_logic || "").replace(/`/g, "'")}\``);
        lines.push(`- **Confidence:** ${Math.round((Number(r.confidence) || 0) * 100)}%`);
        (r.test_cases || []).forEach((tc) => {
          lines.push(`- **Test:** \`${String(tc.input).replace(/`/g, "'")}\` -> \`${String(tc.expected).replace(/`/g, "'")}\``);
        });
        lines.push("");
      });
    }
    lines.push("## Experiment History", "");
    if (!mem.history.length) {
      lines.push("_No experiment runs logged._", "");
    } else {
      lines.push("| Timestamp | Rule | Status | Retention | New Acc | Mode | Reason |");
      lines.push("| :--- | :--- | :--- | :--- | :--- | :--- | :--- |");
      mem.history.forEach((h) => {
        lines.push(
          `| ${mdSafe(new Date(h.timestamp).toLocaleString())} | ${mdSafe(h.rule_name)} | ${h.status.toUpperCase()} | ${h.retention_pct == null ? "N/A" : h.retention_pct + "%"} | ${h.new_acc_pct == null ? "N/A" : h.new_acc_pct + "%"} | ${mdSafe(h.mode)} | ${mdSafe(h.reason)} |`
        );
      });
    }
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `NOVA_Research_Log_v${mem.version}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // Event wiring
  function openNova() {
    mem = loadMem();
    renderDashboard();
    overlay.classList.add("open");
    if (typeof window.toggleSb === "function") window.toggleSb(false);
  }
  novaBtn.onclick = openNova;
  closeBtn.onclick = () => overlay.classList.remove("open");
  overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("open"); });
  runBtn.onclick = runNovaLoop;
  applyBtn.onclick = applyIntegratedRules;
  exportBtn.onclick = exportResearchLog;
  resetBtn.onclick = () => {
    if (!confirm("Reset all NOVA Rule Memory and experiment history?")) return;
    mem = defaultMem();
    saveMem(mem);
    resetStages();
    resultBox.style.display = "none";
    applyOut.style.display = "none";
    renderDashboard();
  };

  window.openNovaLab = openNova;
  renderDashboard();
})();

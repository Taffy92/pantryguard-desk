/**
 * PantryGuard Desk — Interactive Zero-Key Workbench + Shared App.page Controller.
 * Both the manual UI and the Open Agentic Web site-actions.js call the exact same
 * methods on App.page so human clicks and AI tool calls share one source of truth.
 */
import { SafetyData } from "./safety-data.js";
import { PantryStore } from "./pantry-store.js";
import { runMvp03SelfAudit } from "./self-audit.js";
import { verifyAdditiveAtlasPeer } from "./peer-verifier.js";

let verifiedAtlasCache = null;
async function getVerifiedAtlas() {
  if (verifiedAtlasCache) return verifiedAtlasCache;
  const res = await verifyAdditiveAtlasPeer();
  if (res.ok && res.verified) verifiedAtlasCache = res;
  return res;
}

function renderRiskSvg(audit) {
  const rows = [
    { label: "Allergens", score: audit.hasAllergenEvidence ? Math.min(100, audit.directAllergenHits.length * 45 + audit.traceAllergenHits.length * 20) : null, color: audit.directAllergenHits.length ? "#dc2626" : audit.traceAllergenHits.length ? "#d97706" : "#10b981" },
    { label: "Additives", score: Math.min(100, audit.additiveFlags.length * 35), color: audit.additiveFlags.some((a) => a.severity === "high") ? "#dc2626" : audit.additiveFlags.length ? "#d97706" : "#10b981" },
    { label: "NOVA Level", score: audit.novaGroup ? audit.novaGroup * 25 : 10, color: audit.novaGroup === 4 ? "#d97706" : "#10b981" },
    { label: "FDA Recalls", score: ["CHECKED_MATCH", "CHECKED_NONE"].includes(audit.recallCheckStatus) ? Math.min(100, audit.activeRecallCount * 100 + audit.totalRecallCount * 15) : null, color: audit.activeRecallCount ? "#dc2626" : "#10b981" },
  ];
  const bars = rows
    .map((r, i) => {
      const y = 12 + i * 24;
      const w = Math.max(8, Math.round(r.score * 2.6));
      return `
        <text x="0" y="${y + 12}" font-size="11" font-weight="600" fill="#334155">${r.label}</text>
        <rect x="88" y="${y}" width="260" height="14" rx="7" fill="#e2e8f0" />
        <rect x="88" y="${y}" width="${w}" height="14" rx="7" fill="${r.color}" />
        <text x="356" y="${y + 11}" font-size="11" font-weight="700" fill="#0f172a">${r.score === null ? 'N/A' : `${r.score}/100`}</text>`;
    })
    .join("");
  return `<div class="risk-svg-wrap"><svg viewBox="0 0 415 112" width="100%" height="112" role="img" aria-label="Deterministic 4-axis food risk breakdown">${bars}</svg></div>`;
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function describeDossierVerification(result) {
  if (!result.valid) return `Content check failed: ${result.reason}`;
  const chain = result.chain;
  const location = chain?.valid
    ? `Session chain continuous (${chain.recordCount} saved records; ${chain.startsAtGenesis ? "starts at genesis" : "earlier history unavailable"}).`
    : `Session chain check failed: ${chain?.reason || "no saved records"}.`;
  return `Content intact with embedded key. ${location} External CA identity unverified. Key fingerprint ${result.publicKeyFingerprint}.`;
}

function verdictBadgeClass(verdict) {
  switch (verdict) {
    case "ACTIVE_FDA_RECALL":
    case "ALLERGEN_DETECTED":
      return "badge-danger";
    case "ALLERGEN_TRACE_WARNING":
    case "INSUFFICIENT_DATA":
    case "CAUTION_ADDITIVES_OR_NOVA":
      return "badge-warn";
    default:
      return "badge-ok";
  }
}

class PantryPageController {
  constructor(store) {
    this.store = store;
  }

  getState() {
    return this.store.getPublicToolState();
  }

  getPrivateNames() {
    return [...this.store.privateVault.privateMemberNames];
  }

  async lookupFoodProduct(query, allergens = null) {
    return this.store.lookupAndAudit(query, { overrideAllergens: allergens, includeRecalls: true });
  }

  auditIngredients(ingredientsText, allergens = null) {
    return this.store.auditRawIngredients(ingredientsText, allergens);
  }

  async checkFdaFoodRecalls(query, limit = 5) {
    return this.store.searchFdaRecalls(query, limit);
  }

  async savePantryItem(args) {
    return this.store.savePantryItem(args);
  }

  checkSealDossier(args) {
    return this.store.checkSealDossier(args);
  }

  async sealSafetyDossier(args) {
    return this.store.sealSafetyDossier(args);
  }

  async verifyDossier(dossier, options) {
    return this.store.verifyDossier(dossier, options);
  }
}

const store = new PantryStore({ persist: true });

export const App = {
  store,
  page: new PantryPageController(store),
  mount() {
    if (typeof document === "undefined") return;
    renderAllergenToggles();
    renderSampleChips();
    renderPrivateVaultInputs();
    renderWatchlist();
    renderDossiers();
    wireEvents();
    store.subscribe(() => {
      renderWatchlist();
      renderDossiers();
      if (store.lastAudit) {
        renderAuditResult(store.lastAudit);
      } else {
        const box = document.querySelector("#audit-result");
        if (box) box.innerHTML = "";
      }
      if (store.lastRecalls) {
        renderRecallResults(store.lastRecalls);
      } else {
        const rbox = document.querySelector("#recall-results");
        if (rbox) rbox.innerHTML = "";
      }
    });
  },
};

function renderAllergenToggles() {
  const container = document.querySelector("#allergen-toggles");
  if (!container) return;
  const active = new Set(store.privateVault.allergens);
  container.innerHTML = SafetyData.ALLERGENS.map(
    (a) => `
      <label class="chip-toggle ${active.has(a.id) ? "active" : ""}">
        <input type="checkbox" value="${esc(a.id)}" ${active.has(a.id) ? "checked" : ""} />
        <span>${esc(a.label)}</span>
      </label>`
  ).join("");
}

function renderPrivateVaultInputs() {
  const namesInput = document.querySelector("#private-names");
  const noteInput = document.querySelector("#private-note");
  if (namesInput) namesInput.value = store.privateVault.privateMemberNames.join(", ");
  if (noteInput) noteInput.value = store.privateVault.privateMedicalNote;
}

function renderSampleChips() {
  const container = document.querySelector("#sample-products");
  if (!container) return;
  container.innerHTML = SafetyData.SAMPLE_PRODUCTS.map(
    (p) =>
      `<button type="button" class="sample-btn" data-barcode="${esc(p.barcode)}">${esc(p.product_name.split(" ").slice(0, 3).join(" "))} <span>${esc(p.barcode)}</span></button>`
  ).join("");
}

function renderAuditResult(entry) {
  const box = document.querySelector("#audit-result");
  if (!box || !entry) return;
  const { product, audit, recalls = [] } = entry;
  const badgeCls = verdictBadgeClass(audit.verdict);

  const allergenHtml = audit.directAllergenHits.length
    ? `<ul class="finding-list danger">${audit.directAllergenHits
        .map((h) => `<li><strong>${esc(h.label)}</strong> — ${esc(h.evidence)}</li>`)
        .join("")}</ul>`
    : `<p class="muted">${audit.hasAllergenEvidence ? "No direct household allergen matches found in declared tags or ingredient text." : "Ingredients and allergen label evidence are unavailable."}</p>`;

  const traceHtml = audit.traceAllergenHits.length
    ? `<ul class="finding-list warn">${audit.traceAllergenHits
        .map((h) => `<li><strong>Trace Warning: ${esc(h.label)}</strong> — ${esc(h.evidence)}</li>`)
        .join("")}</ul>`
    : "";

  const additiveHtml = audit.additiveFlags.length
    ? `<ul class="finding-list warn">${audit.additiveFlags
        .map(
          (a) =>
            `<li><strong>${esc(a.name)}</strong> [${esc(a.severity.toUpperCase())}] — ${esc(a.note)} <em>(${esc(a.source)})</em></li>`
        )
        .join("")}</ul>`
    : `<p class="muted">No EFSA/FDA caution-list additives detected.</p>`;

  const recallNotice = audit.recallCheckStatus === "UNAVAILABLE_ERROR"
    ? "FDA recall check incomplete — the upstream service is unavailable."
    : audit.recallCheckStatus === "SKIPPED" ? "FDA recall check was not run for this input."
    : audit.recallConfidence === "BRAND_RECALL_ADVISORY" ? "Same-brand recall advisory — verify the product and lot before drawing a conclusion."
    : audit.recallCheckStatus === "CHECKED_NONE" ? "No FDA records returned for this query. Check the physical lot where relevant."
    : "";
  const recallHtml = recalls.length
    ? `<div class="recall-mini"><strong>Related FDA Enforcement Records (${recalls.length}):</strong><ul>${recalls
        .map(
          (r) =>
            `<li><span class="pill-small">${esc(r.classification)} · ${esc(r.status)}</span> <strong>${esc(r.recall_number)}</strong> (${esc(r.recalling_firm)}): ${esc(r.reason_for_recall)}</li>`
        )
        .join("")}</ul></div>`
    : "";

  box.innerHTML = `
    <div class="result-header">
      <div>
        <span class="verdict-badge ${badgeCls}">${esc(audit.verdictLabel)}</span>
        <h3>${esc(product.product_name)}</h3>
        <p class="meta-line">
          Brand: <strong>${esc(product.brands || "N/A")}</strong>
          ${product.barcode ? ` · Barcode: <code>${esc(product.barcode)}</code>` : ""}
          ${audit.nutriscoreGrade ? ` · Nutri-Score: <strong>${esc(audit.nutriscoreGrade)}</strong>` : ""}
          ${audit.novaInfo ? ` · ${esc(audit.novaInfo.label)}` : ""}
          · Source: <code>${esc(audit.dataOrigin)}</code>
        </p>
      </div>
      ${
        product.barcode
          ? `<button type="button" class="btn-secondary" id="btn-add-current-to-pantry" data-barcode="${esc(product.barcode)}">+ Save to Pantry Watchlist</button>`
          : ""
      }
    </div>
    ${renderRiskSvg(audit)}
    <div class="result-grid">
      <div>
        <h4>Household Allergen Screening</h4>
        ${allergenHtml}
        ${traceHtml}
      </div>
      <div>
        <h4>Additive &amp; Processing Audit</h4>
        ${additiveHtml}
      </div>
    </div>
    <div class="result-block">
      <h4>FDA Food Recall Cross-Check</h4>
      ${recallNotice ? `<p class="muted">${esc(recallNotice)}</p>` : ""}
      ${recallHtml}
    </div>
    ${
      product.ingredients_text
        ? `<details class="ingredients-details"><summary>Raw Declared Ingredients</summary><p>${esc(product.ingredients_text)}</p></details>`
        : ""
    }
    <div id="atlas-enrichment"></div>
    <p class="disclaimer">${esc(audit.disclaimer)} ${
    product.source_url ? `<a href="${esc(product.source_url)}" target="_blank" rel="noopener">Open Food Facts Record ↗</a>` : ""
  }</p>
  `;
  const atlasBox = document.querySelector("#atlas-enrichment");
  if (atlasBox && audit.additiveFlags.length > 0) {
    getVerifiedAtlas().then((atlas) => {
      if (!atlas?.ok) return;
      const codes = new Set(audit.additiveFlags.map((f) => f.code.toUpperCase()));
      const matches = (atlas.catalog?.additives || []).filter((a) => codes.has(a.code.toUpperCase()));
      if (!matches.length) return;
      atlasBox.innerHTML = `
        <div class="atlas-enrich-box">
          <strong>Live Cross-Site Regulatory Enrichment from <a href="https://taffy92.github.io/additive-atlas/" target="_blank" rel="noopener">AdditiveAtlas ↗</a></strong>
          <span class="pill-small">Catalog matches published SHA-256 digest · Snapshot ${esc(atlas.snapshotDate)}</span>
          <p class="muted">SHA-256 <code>${esc(atlas.sha256)}</code>. Catalog and digest come from the same published origin. Regulatory citations follow.</p>
          <ul class="finding-list warn" style="margin-top:6px;">
            ${matches
              .map(
                (m) =>
                  `<li><strong>${esc(m.code)} ${esc(m.name)}</strong>${m.divergence ? " [EU/US DIVERGENCE]" : ""} — <strong>EU:</strong> ${esc(m.euStatus)} | <strong>U.S.:</strong> ${esc(m.usStatus)} | <strong>CA:</strong> ${esc(m.caStatus)} <em>(${esc(m.citation)})</em></li>`
              )
              .join("")}
          </ul>
        </div>`;
    });
  }
}

function renderRecallResults(data) {
  const box = document.querySelector("#recall-results");
  if (!box || !data) return;
  if (!data.recalls || data.recalls.length === 0) {
    box.innerHTML = `<p class="muted">${esc(data.reason || data.note || "No matching FDA food enforcement records found.")}</p>`;
    return;
  }
  box.innerHTML = `
    <p class="meta-line">Showing ${data.recalls.length} of ${esc(data.totalMatches)} FDA food enforcement records for <strong>${esc(data.query)}</strong>.</p>
    <div class="recall-cards">
      ${data.recalls
        .map(
          (r) => `
          <article class="recall-card">
            <div class="recall-card-top">
              <span class="verdict-badge ${r.classification === "Class I" ? "badge-danger" : "badge-warn"}">${esc(r.classification)}</span>
              <span class="pill-small">${esc(r.status)}</span>
              <code>${esc(r.recall_number)}</code>
              <span class="muted">Report Date: ${esc(r.report_date)}</span>
            </div>
            <h4>${esc(r.recalling_firm)}</h4>
            <p><strong>Product:</strong> ${esc(r.product_description)}</p>
            <p><strong>Reason:</strong> ${esc(r.reason_for_recall)}</p>
            <p class="muted"><strong>Distribution:</strong> ${esc(r.distribution_pattern)}</p>
          </article>`
        )
        .join("")}
    </div>
  `;
}

function renderWatchlist() {
  const list = document.querySelector("#pantry-watchlist");
  const countEl = document.querySelector("#watchlist-count");
  const verEl = document.querySelector("#watchlist-version");
  if (countEl) countEl.textContent = String(store.pantryItems.length);
  if (verEl) verEl.textContent = `v${store.version}`;
  if (!list) return;
  if (store.pantryItems.length === 0) {
    list.innerHTML = `<p class="muted">No products saved yet. Look up a barcode above or ask the PantryGuard assistant to add items.</p>`;
    return;
  }
  list.innerHTML = store.pantryItems
    .map(
      (item) => `
      <div class="watchlist-row">
        <div>
          <span class="verdict-badge ${verdictBadgeClass(item.audit.verdict)}">${esc(item.audit.verdict)}</span>
          <strong>${esc(item.product.product_name)}</strong>
          <span class="muted">(${esc(item.product.brands)})</span>
        </div>
        <button type="button" class="btn-ghost btn-remove-item" data-id="${esc(item.id)}">Remove</button>
      </div>`
    )
    .join("");
}

function renderDossiers() {
  const container = document.querySelector("#sealed-dossiers");
  if (!container) return;
  if (store.dossiers.length === 0) {
    container.innerHTML = `<p class="muted">No sealed dossiers yet. Save at least one product and click "Seal Cryptographic Dossier" (or ask the assistant).</p>`;
    return;
  }
  container.innerHTML = store.dossiers
    .map(
      (d, idx) => `
      <article class="dossier-card" data-idx="${idx}">
        <div class="dossier-top">
          <strong>${esc(d.payload.title)}</strong>
          <code>${esc(d.payload.dossierId)}</code>
          <span class="pill-small">${esc(d.algorithm)}</span>
        </div>
        <p class="meta-line">Sealed: ${esc(d.sealedAt)} · Items: ${d.payload.items.length} · SHA-256: <code>${esc(d.contentHash.slice(0, 20))}…</code></p>
        <div class="dossier-actions">
          <button type="button" class="btn-secondary btn-verify-dossier" data-idx="${idx}">Verify Content &amp; Session</button>
          <button type="button" class="btn-ghost btn-tamper-test" data-idx="${idx}">Simulate 1-Byte Tamper</button>
          <button type="button" class="btn-ghost btn-download-dossier" data-idx="${idx}">Export JSON</button>
        </div>
        <div class="dossier-verify-status" id="verify-status-${idx}"></div>
      </article>`
    )
    .join("");
}

function wireEvents() {
  // 12-Check Live MVP Profile 0.3 Self-Auditor
  const runAudit = async () => {
    const summary = document.querySelector("#self-audit-summary");
    const grid = document.querySelector("#self-audit-grid");
    if (summary) summary.textContent = "Running 12 live Open Agentic Web MVP 0.3 & cryptographic checks…";
    const report = await runMvp03SelfAudit();
    if (summary) {
      summary.textContent = report.ok
        ? `✓ ALL ${report.passed}/${report.total} MVP Profile 0.3 & Security Checks Passed!`
        : `${report.passed}/${report.total} checks passed.`;
    }
    if (grid) {
      grid.innerHTML = report.checks
        .map(
          (c) => `
          <div class="check-item ${c.pass ? "pass" : "fail"}">
            <div class="check-item-head">
              <span>${c.pass ? "✓" : "✗"} [${esc(c.id)}] ${esc(c.name)}</span>
            </div>
            <span class="muted">${esc(c.detail)}</span>
          </div>`
        )
        .join("");
    }
  };
  document.querySelector("#run-self-audit-btn")?.addEventListener("click", runAudit);

  // 1-Click Guided Judge Demo (ephemeral in-memory sandbox — NEVER overwrites visitor localStorage)
  document.querySelector("#guided-demo-btn")?.addEventListener("click", async () => {
    const btn = document.querySelector("#guided-demo-btn");
    if (store.demoSandboxActive) {
      store.exitDemoSandbox();
      renderAllergenToggles();
      renderPrivateVaultInputs();
      renderWatchlist();
      renderDossiers();
      const lookupStatus = document.querySelector("#lookup-status");
      if (lookupStatus) lookupStatus.textContent = "";
      const auditSummary = document.querySelector("#self-audit-summary");
      const auditGrid = document.querySelector("#self-audit-grid");
      if (auditSummary) auditSummary.textContent = "Click 'Run 12-Check MVP 0.3 Self-Audit' to verify protocol, privacy, crypto, and live peers.";
      if (auditGrid) auditGrid.innerHTML = "";
      const status = document.querySelector("#vault-status");
      if (status) status.textContent = "Exited demo sandbox — your saved browser vault is intact.";
      if (btn) btn.textContent = "▶ Run 1-Click Judge Demo";
      return;
    }
    if (btn) btn.textContent = "Running Isolated Judge Demo…";
    store.enterDemoSandbox();
    store.setPrivateVault({
      privateMemberNames: ["Maya", "Leo"],
      privateMedicalNote: "Severe tree-nut allergy (ephemeral demo — localStorage untouched)",
      allergens: ["peanuts", "tree_nuts", "milk"],
    });
    renderAllergenToggles();
    renderPrivateVaultInputs();
    const vaultStatus = document.querySelector("#vault-status");
    if (vaultStatus) {
      vaultStatus.textContent = "Demo sandbox active (in-memory only — your real browser storage is untouched).";
    }
    await App.page.lookupFoodProduct("3017620422003");
    await App.page.savePantryItem({ query: "3017620422003", action: "add" });
    await App.page.sealSafetyDossier({ dossierTitle: "Guided Judge Demo Dossier", expectedVersion: store.version });
    await runAudit();
    if (btn) btn.textContent = "↺ Exit Demo & Restore My Data";
    document.querySelector("#workbench")?.scrollIntoView({ behavior: "smooth" });
  });

  // Product lookup form
  const lookupForm = document.querySelector("#lookup-form");
  if (lookupForm) {
    lookupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.querySelector("#product-query");
      const status = document.querySelector("#lookup-status");
      const query = input?.value.trim();
      if (!query) return;
      if (status) status.textContent = "Querying Open Food Facts & openFDA live…";
      const res = await App.page.lookupFoodProduct(query);
      if (!res.ok) {
        if (status) status.textContent = res.reason;
      } else {
        if (status) status.textContent = `Audited "${res.product.product_name}" (${res.matchType}).`;
      }
    });
  }

  // Sample preset buttons
  document.querySelector("#sample-products")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".sample-btn");
    if (!btn) return;
    const barcode = btn.dataset.barcode;
    const input = document.querySelector("#product-query");
    const status = document.querySelector("#lookup-status");
    if (input) input.value = barcode;
    if (status) status.textContent = `Auditing barcode ${barcode}…`;
    const res = await App.page.lookupFoodProduct(barcode);
    if (status) status.textContent = res.ok ? `Audited "${res.product.product_name}".` : res.reason;
  });

  // Save current audited product to watchlist
  document.querySelector("#audit-result")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("#btn-add-current-to-pantry");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Saving…";
    await App.page.savePantryItem({ query: btn.dataset.barcode, action: "add" });
    btn.textContent = "Saved ✓";
  });

  // Paste raw ingredients form
  document.querySelector("#ingredients-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const textarea = document.querySelector("#ingredients-input");
    const status = document.querySelector("#ingredients-status");
    const text = textarea?.value.trim();
    if (!text) return;
    const res = App.page.auditIngredients(text);
    if (status) status.textContent = res.ok ? `Verdict: ${res.verdictLabel}` : res.reason;
  });

  // Live FDA recall search form
  document.querySelector("#recall-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.querySelector("#recall-query");
    const status = document.querySelector("#recall-status");
    const q = input?.value.trim();
    if (!q) return;
    if (status) status.textContent = "Querying live U.S. FDA openFDA Food Enforcement API…";
    const res = await App.page.checkFdaFoodRecalls(q, 5);
    if (status) status.textContent = res.ok ? `Found ${res.totalMatches} FDA record(s).` : res.reason;
  });

  // Household allergen toggles + private vault
  document.querySelector("#allergen-toggles")?.addEventListener("change", () => {
    const checked = Array.from(document.querySelectorAll("#allergen-toggles input:checked")).map((el) => el.value);
    store.setPrivateVault({ allergens: checked });
    renderAllergenToggles();
  });

  document.querySelector("#save-vault-btn")?.addEventListener("click", () => {
    const names = (document.querySelector("#private-names")?.value || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const note = document.querySelector("#private-note")?.value || "";
    store.setPrivateVault({ privateMemberNames: names, privateMedicalNote: note });
    const status = document.querySelector("#vault-status");
    if (status) status.textContent = "Saved locally in browser sly_data vault (never sent to partner sites).";
  });

  // Remove watchlist item
  document.querySelector("#pantry-watchlist")?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".btn-remove-item");
    if (!btn) return;
    await App.page.savePantryItem({ query: btn.dataset.id, action: "remove" });
  });

  // Seal dossier button (manual UI)
  document.querySelector("#seal-dossier-btn")?.addEventListener("click", async () => {
    const titleInput = document.querySelector("#dossier-title-input");
    const status = document.querySelector("#dossier-status");
    const title = titleInput?.value.trim() || "Household Pantry Safety Audit";
    const res = await App.page.sealSafetyDossier({ dossierTitle: title, expectedVersion: store.version });
    if (status) {
      status.textContent = res.ok
        ? `Sealed ${res.dossierId} (${res.algorithm}).`
        : res.reason;
    }
  });

  // Dossier verify / 1-byte tamper test / JSON export
  document.querySelector("#sealed-dossiers")?.addEventListener("click", async (e) => {
    const verifyBtn = e.target.closest(".btn-verify-dossier");
    const tamperBtn = e.target.closest(".btn-tamper-test");
    const exportBtn = e.target.closest(".btn-download-dossier");

    if (verifyBtn) {
      const idx = Number(verifyBtn.dataset.idx);
      const dossier = store.dossiers[idx];
      const out = document.querySelector(`#verify-status-${idx}`);
      const res = await App.page.verifyDossier(dossier, { includeSession: true });
      if (out) {
        out.className = `dossier-verify-status ${res.valid && res.chain?.valid ? "verify-ok" : "verify-fail"}`;
        out.textContent = describeDossierVerification(res);
      }
    } else if (tamperBtn) {
      const idx = Number(tamperBtn.dataset.idx);
      const clone = structuredClone(store.dossiers[idx]);
      clone.payload.title = `${clone.payload.title} `; // 1-byte space append
      const out = document.querySelector(`#verify-status-${idx}`);
      const res = await App.page.verifyDossier(clone);
      if (out) {
        out.className = `dossier-verify-status ${res.valid ? "verify-ok" : "verify-fail"}`;
        out.textContent = res.valid
          ? "Unexpected pass"
          : `✗ Tamper test passed (caught 1-byte change): ${res.reason}`;
      }
    } else if (exportBtn) {
      const idx = Number(exportBtn.dataset.idx);
      const dossier = store.dossiers[idx];
      const blob = new Blob([JSON.stringify(dossier, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${dossier.payload.dossierId}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.mount());
  } else {
    App.mount();
  }
}

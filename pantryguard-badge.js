/**
 * Zero-dependency embeddable Web Component: <pantryguard-badge barcode="3017620422003"></pantryguard-badge>
 * Any grocery, recipe, or consumer website can drop this 1-line component to display
 * live Open Food Facts Nutri-Score, NOVA group, and allergen/additive screening.
 */
import { lookupFoodProduct, auditFoodSafety } from "./js/audit-engine.js";

class PantryGuardBadge extends HTMLElement {
  static get observedAttributes() {
    return ["barcode", "allergens"];
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
    }
    this.renderLoading();
    this.refresh();
  }

  attributeChangedCallback() {
    if (this.isConnected && this.shadowRoot) {
      this.refresh();
    }
  }

  renderLoading() {
    this.shadowRoot.innerHTML = `
      <style>
        .pg-pill {
          display: inline-flex; align-items: center; gap: 8px;
          font-family: system-ui, -apple-system, sans-serif; font-size: 13px;
          padding: 6px 12px; border-radius: 999px; border: 1px solid #cbd5e1;
          background: #f8fafc; color: #0f172a; line-height: 1.3;
        }
        .pg-pill.danger { background: #fef2f2; border-color: #ef4444; color: #991b1b; }
        .pg-pill.warn { background: #fffbeb; border-color: #f59e0b; color: #92400e; }
        .pg-pill.ok { background: #ecfdf5; border-color: #10b981; color: #065f46; }
        .pg-dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
      </style>
      <span class="pg-pill"><span class="pg-dot"></span> PantryGuard: Auditing…</span>
    `;
  }

  async refresh() {
    const barcode = (this.getAttribute("barcode") || "").trim();
    const allergens = (this.getAttribute("allergens") || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!barcode) {
      this.shadowRoot.querySelector(".pg-pill").textContent = "PantryGuard: Missing barcode attribute";
      return;
    }
    const res = await lookupFoodProduct(barcode);
    if (!res.ok) {
      this.shadowRoot.querySelector(".pg-pill").textContent = `PantryGuard: ${barcode} not found`;
      return;
    }
    const audit = auditFoodSafety({ product: res.product, userAllergens: allergens });
    const cls =
      audit.verdict === "ALLERGEN_DETECTED" || audit.verdict === "ACTIVE_FDA_RECALL"
        ? "danger"
        : audit.verdict === "NO_MATCH_FOUND"
        ? "ok"
        : "warn";
    const pill = this.shadowRoot.querySelector(".pg-pill");
    pill.className = `pg-pill ${cls}`;
    const nutri = audit.nutriscoreGrade ? `Nutri-Score ${audit.nutriscoreGrade}` : "Nutri-Score N/A";
    const nova = audit.novaGroup ? `NOVA ${audit.novaGroup}` : "";
    const hits = audit.directAllergenHits.length
      ? `Allergens: ${audit.directAllergenHits.map((h) => h.label).join(", ")}`
      : `${audit.additiveFlags.length} caution additive(s)`;
    pill.replaceChildren();
    const dot = document.createElement("span");
    dot.className = "pg-dot";
    const nameEl = document.createElement("strong");
    nameEl.textContent = String(res.product.product_name || "Unknown Product");
    const summaryText = document.createTextNode(` · ${nutri}${nova ? ` · ${nova}` : ""} · ${hits}`);
    pill.append(dot, document.createTextNode(" "), nameEl, summaryText);
  }
}

if (typeof customElements !== "undefined" && !customElements.get("pantryguard-badge")) {
  customElements.define("pantryguard-badge", PantryGuardBadge);
}

export { PantryGuardBadge };

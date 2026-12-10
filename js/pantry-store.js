/**
 * Shared PantryGuard Desk State Store.
 * Holds:
 * - Browser-local deny-by-default `sly_data` private vault (household member names,
 *   medical notes, and selected allergen IDs — personal names/notes NEVER enter tool outputs
 *   or peer requests).
 * - Auditable pantry watchlist with optimistic `version` counter.
 * - Sealed ECDSA P-256 + SHA-256 safety dossiers.
 */
import { SafetyData } from "./safety-data.js";
import { auditFoodSafety, lookupFoodProduct, checkFdaFoodRecalls, checkProductRecalls, normalizeAllergenIds } from "./audit-engine.js";
import { DossierSigner } from "./crypto-receipt.js";

const STORAGE_KEY = "pantryguard_desk_state_v1";

export class PantryStore {
  constructor({ persist = true, fetchFn = globalThis.fetch } = {}) {
    this.persist = persist && typeof localStorage !== "undefined";
    this.demoSandboxActive = false;
    this._preDemoSnapshot = null;
    this.fetchFn = fetchFn;
    this.signer = new DossierSigner();
    this.listeners = new Set();

    // Private browser-local vault (sly_data)
    this.privateVault = {
      householdLabel: "My Household",
      privateMemberNames: [],
      privateMedicalNote: "",
      allergens: ["peanuts", "tree_nuts", "milk"],
    };

    // Visible pantry watchlist + optimistic version
    this.version = 1;
    this.pantryItems = [];
    this.lastAudit = null;
    this.lastRecalls = null;
    this.dossiers = [];

    if (this.persist) {
      this._load();
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  enterDemoSandbox() {
    if (!this.demoSandboxActive) {
      this._preDemoSnapshot = {
        privateVault: structuredClone(this.privateVault),
        version: this.version,
        pantryItems: structuredClone(this.pantryItems),
        dossiers: structuredClone(this.dossiers),
        signer: this.signer,
        lastAudit: structuredClone(this.lastAudit),
        lastRecalls: structuredClone(this.lastRecalls),
      };
      this.signer = new DossierSigner();
      this.demoSandboxActive = true;
    }
  }

  exitDemoSandbox() {
    if (!this.demoSandboxActive) return false;
    if (this._preDemoSnapshot) {
      this.privateVault = this._preDemoSnapshot.privateVault;
      this.version = this._preDemoSnapshot.version;
      this.pantryItems = this._preDemoSnapshot.pantryItems;
      this.dossiers = this._preDemoSnapshot.dossiers;
      this.signer = this._preDemoSnapshot.signer;
      this.lastAudit = this._preDemoSnapshot.lastAudit;
      this.lastRecalls = this._preDemoSnapshot.lastRecalls;
      this._preDemoSnapshot = null;
    }
    this.demoSandboxActive = false;
    for (const fn of this.listeners) {
      try {
        fn(this);
      } catch (err) {
        console.error("Store listener error", err);
      }
    }
    return true;
  }

  _emit() {
    if (this.persist && !this.demoSandboxActive) {
      this._save();
    }
    for (const fn of this.listeners) {
      try {
        fn(this);
      } catch (err) {
        console.error("Store listener error", err);
      }
    }
  }

  _save() {
    try {
      const data = {
        privateVault: this.privateVault,
        version: this.version,
        pantryItems: this.pantryItems,
        dossiers: this.dossiers.slice(0, 10),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors in restricted tabs.
    }
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.privateVault) {
        this.privateVault = { ...this.privateVault, ...parsed.privateVault };
        this.privateVault.allergens = normalizeAllergenIds(this.privateVault.allergens);
      }
      if (Number.isInteger(parsed?.version) && parsed.version >= 1) {
        this.version = parsed.version;
      }
      if (Array.isArray(parsed?.pantryItems)) {
        this.pantryItems = parsed.pantryItems.map((item) => ({
          ...item,
          audit: auditFoodSafety({
            product: item.product, userAllergens: this.privateVault.allergens,
            recallCheck: item.recallCheck, recalls: item.recalls,
          }),
        }));
      }
      if (Array.isArray(parsed?.dossiers)) {
        this.dossiers = parsed.dossiers;
      }
    } catch {
      // Ignore corrupt localStorage.
    }
  }

  setPrivateVault({ householdLabel, privateMemberNames, privateMedicalNote, allergens }) {
    if (typeof householdLabel === "string") {
      this.privateVault.householdLabel = householdLabel.trim() || "My Household";
    }
    if (Array.isArray(privateMemberNames)) {
      this.privateVault.privateMemberNames = privateMemberNames.map((n) => String(n).trim()).filter(Boolean);
    }
    if (typeof privateMedicalNote === "string") {
      this.privateVault.privateMedicalNote = privateMedicalNote.trim();
    }
    if (Array.isArray(allergens)) {
      this.privateVault.allergens = normalizeAllergenIds(allergens);
      // Re-audit saved items against updated allergen profile
      this.pantryItems = this.pantryItems.map((item) => ({
        ...item,
        audit: auditFoodSafety({
          product: item.product,
          userAllergens: this.privateVault.allergens,
          recallCheck: item.recallCheck,
          recalls: item.recalls || [],
        }),
      }));
      this.version += 1;
    }
    this._emit();
  }

  /**
   * Privacy-safe state snapshot for AI tools & UI.
   * Deliberately OMITS privateMemberNames and privateMedicalNote (sly_data isolation).
   */
  getPublicToolState() {
    return {
      version: this.version,
      activeAllergenIds: [...this.privateVault.allergens],
      supportedAllergens: SafetyData.ALLERGENS.map((a) => ({ id: a.id, label: a.label })),
      sampleBarcodes: SafetyData.SAMPLE_PRODUCTS.map((p) => ({
        barcode: p.barcode,
        product_name: p.product_name,
        brands: p.brands,
      })),
      pantryItems: this.pantryItems.map((item) => ({
        id: item.id,
        barcode: item.product.barcode,
        product_name: item.product.product_name,
        brands: item.product.brands,
        verdict: item.audit.verdict,
        verdictLabel: item.audit.verdictLabel,
        directAllergenHits: item.audit.directAllergenHits.map((h) => h.label),
        additiveCount: item.audit.additiveFlags.length,
        novaGroup: item.audit.novaGroup,
        activeRecallCount: item.audit.activeRecallCount,
      })),
      latestDossier: this.dossiers[0]
        ? {
            dossierId: this.dossiers[0].payload.dossierId,
            sealedAt: this.dossiers[0].sealedAt,
            itemCount: this.dossiers[0].payload.items.length,
            contentHash: this.dossiers[0].contentHash,
          }
        : null,
      partnerSites: SafetyData.PARTNER_SITES,
      privacyBoundary: "Private household member names and medical notes remain in browser-local sly_data and are never exposed to tools or partner sites.",
    };
  }

  async lookupAndAudit(query, { overrideAllergens = null, includeRecalls = true } = {}) {
    const lookup = await lookupFoodProduct(query, this.fetchFn);
    if (!lookup.ok) {
      return lookup;
    }
    const recallCheck = await checkProductRecalls(lookup.product, { includeRecalls, fetchFn: this.fetchFn });
    const allergensToUse = Array.isArray(overrideAllergens) ? overrideAllergens : this.privateVault.allergens;
    const audit = auditFoodSafety({
      product: lookup.product,
      userAllergens: allergensToUse,
      recallCheck,
    });
    this.lastAudit = { product: lookup.product, audit, recalls: recallCheck.recalls };
    this._emit();
    return {
      ok: true,
      matchType: lookup.matchType,
      product: lookup.product,
      audit,
      recalls: recallCheck.recalls,
      recallCheckStatus: recallCheck.recallCheckStatus,
      recallCheck,
      alternatives: lookup.alternatives || [],
    };
  }

  auditRawIngredients(ingredientsText, overrideAllergens = null) {
    const text = String(ingredientsText || "").trim();
    if (!text) {
      return { ok: false, reason: "Provide an ingredient list to audit." };
    }
    const allergensToUse = Array.isArray(overrideAllergens) ? overrideAllergens : this.privateVault.allergens;
    const audit = auditFoodSafety({
      ingredientsText: text,
      userAllergens: allergensToUse,
    });
    this.lastAudit = {
      product: {
        barcode: "",
        product_name: "Custom Ingredient Label",
        brands: "Pasted Text",
        ingredients_text: text,
        source_url: "",
        data_origin: "user_pasted_text",
      },
      audit,
      recalls: [],
    };
    this._emit();
    return audit;
  }

  async searchFdaRecalls(query, limit = 5) {
    const res = await checkFdaFoodRecalls(query, { limit, fetchFn: this.fetchFn });
    this.lastRecalls = res;
    this._emit();
    return res;
  }

  /**
   * Reversible write: save or remove a product in the household pantry watchlist.
   */
  async savePantryItem({ query, action = "add" }) {
    const cleaned = String(query || "").trim();
    if (!cleaned) {
      return { ok: false, reason: "Provide a barcode or product name to update the pantry watchlist." };
    }
    if (action === "remove") {
      const before = this.pantryItems.length;
      const lower = cleaned.toLowerCase();
      this.pantryItems = this.pantryItems.filter(
        (item) => item.id !== cleaned && item.product.barcode !== cleaned && !item.product.product_name.toLowerCase().includes(lower)
      );
      if (this.pantryItems.length === before) {
        return { ok: false, reason: `No pantry watchlist item matched "${cleaned}".` };
      }
      this.version += 1;
      this._emit();
      return { ok: true, action: "removed", version: this.version, pantryCount: this.pantryItems.length };
    }

    const res = await this.lookupAndAudit(cleaned, { includeRecalls: true });
    if (!res.ok) {
      return res;
    }
    const itemId = res.product.barcode || `item_${Date.now()}`;
    const existingIdx = this.pantryItems.findIndex((i) => i.id === itemId);
    const entry = {
      id: itemId,
      addedAt: new Date().toISOString(),
      product: res.product,
      audit: res.audit,
      recalls: res.recalls || [],
      recallCheck: res.recallCheck,
    };
    if (existingIdx >= 0) {
      this.pantryItems[existingIdx] = entry;
    } else {
      this.pantryItems.unshift(entry);
    }
    this.version += 1;
    this._emit();
    return {
      ok: true,
      action: existingIdx >= 0 ? "updated" : "added",
      version: this.version,
      item: {
        id: entry.id,
        product_name: entry.product.product_name,
        brands: entry.product.brands,
        verdict: entry.audit.verdict,
        verdictLabel: entry.audit.verdictLabel,
      },
      pantryCount: this.pantryItems.length,
    };
  }

  /**
   * Read-only preflight check before the irreversible seal_safety_dossier action.
   */
  checkSealDossier({ dossierTitle, expectedVersion } = {}) {
    const title = String(dossierTitle || "").trim();
    if (!title) {
      return { ok: false, reason: "Provide a short title for the safety dossier (for example: Weekly Grocery Audit)." };
    }
    if (this.pantryItems.length === 0) {
      return { ok: false, reason: "Your pantry watchlist is empty. Add at least one audited product before sealing a dossier." };
    }
    if (typeof expectedVersion !== "number" || expectedVersion !== this.version) {
      return {
        ok: false,
        reason: `Watchlist version mismatch (got ${expectedVersion}, current is ${this.version}). Read the current state first.`,
      };
    }
    const flaggedCount = this.pantryItems.filter((i) => i.audit.verdict !== "NO_MATCH_FOUND").length;
    return {
      ok: true,
      title,
      itemCount: this.pantryItems.length,
      flaggedCount,
      allergenProfile: this.privateVault.allergens.join(", ") || "None selected",
      itemsSummary: this.pantryItems.map((i) => `${i.product.product_name} [${i.audit.verdict}]`).join("; "),
      version: this.version,
    };
  }

  /**
   * Irreversible action: cryptographically seal & hash-chain a Pantry Safety Dossier.
   */
  async sealSafetyDossier({ dossierTitle, expectedVersion }) {
    const check = this.checkSealDossier({ dossierTitle, expectedVersion });
    if (!check.ok) {
      return check;
    }
    const dossierId = `PG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const payload = {
      dossierId,
      title: check.title,
      checkedAllergenIds: [...this.privateVault.allergens],
      items: this.pantryItems.map((i) => ({
        barcode: i.product.barcode,
        product_name: i.product.product_name,
        brands: i.product.brands,
        verdict: i.audit.verdict,
        verdictLabel: i.audit.verdictLabel,
        directAllergenHits: i.audit.directAllergenHits,
        additiveFlags: i.audit.additiveFlags.map((a) => ({ code: a.code, name: a.name, severity: a.severity })),
        novaGroup: i.audit.novaGroup,
        activeRecallCount: i.audit.activeRecallCount,
        recallCheck: i.audit.recallCheck || { recallCheckStatus: 'SKIPPED', queriedTerm: null, checkedAt: null, scope: null, errorReason: null },
        recallConfidence: i.audit.recallConfidence ?? null,
        sourceUrl: i.product.source_url,
      })),
      disclaimer: "Cryptographically sealed snapshot of public Open Food Facts & openFDA records. Private household names/notes excluded.",
    };
    const signer = this.signer;
    const sealed = await signer.seal(payload);
    if (signer !== this.signer) return { ok: false, reason: 'The active signing session changed.' };
    this.dossiers.unshift(sealed);
    this.version += 1;
    this._emit();
    return {
      ok: true,
      dossierId,
      version: this.version,
      sealedAt: sealed.sealedAt,
      contentHash: sealed.contentHash,
      previousHash: sealed.previousHash,
      algorithm: sealed.algorithm,
      itemCount: payload.items.length,
    };
  }

  async verifyDossier(dossier, { includeSession = false } = {}) {
    const check = await DossierSigner.verify(dossier);
    if (!check.valid || !includeSession) return check;
    const { kty, crv, x, y } = dossier.publicKeyJwk;
    const sameSession = this.dossiers.filter(({ publicKeyJwk: key }) =>
      key?.kty === kty && key.crv === crv && key.x === x && key.y === y);
    return { ...check, chain: await DossierSigner.verifyChain(sameSession.reverse()) };
  }
}

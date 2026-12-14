// Public read-only actions PantryGuard Desk shares with any Open Agentic Website
// via its cross-origin Action Bridge.
// Runs in a hidden iframe on PantryGuard Desk's origin with ZERO access to any visitor's
// private household vault, personal names, or saved watchlist.
import { SafetyData } from "../js/safety-data.js";
import { lookupFoodProduct, auditFoodSafety, checkFdaFoodRecalls, checkProductRecalls, scanOutboundForPii, ALLERGEN_INPUT_IDS } from "../js/audit-engine.js";

const ALLERGEN_IDS = ALLERGEN_INPUT_IDS;

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getDeskStateAction());
    actions.register(BridgeActions.lookupFoodProductAction());
    actions.register(BridgeActions.auditIngredientsAction());
    actions.register(BridgeActions.checkFdaFoodRecallsAction());
    actions.register(BridgeActions.issuePublicSafetyAttestationAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read PantryGuard Desk's public capabilities: supported allergen IDs, EFSA/FDA caution additive registry, verified sample barcodes, and partner links. Returns only public reference data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        service: "PantryGuard Desk",
        supportedAllergens: SafetyData.ALLERGENS.map((a) => ({ id: a.id, label: a.label })),
        cautionAdditiveCount: SafetyData.ADDITIVE_REGISTRY.length,
        sampleBarcodes: SafetyData.SAMPLE_PRODUCTS.map((p) => ({
          barcode: p.barcode,
          product_name: p.product_name,
          brands: p.brands,
        })),
        partnerSites: SafetyData.PARTNER_SITES,
        note: "Bridge mode exposes public food-safety lookups only; personal watchlists and sealed dossiers stay on PantryGuard Desk's own page.",
      }),
    };
  }

  static lookupFoodProductAction() {
    return {
      name: "lookup_food_product",
      description:
        "Look up a packaged food product by barcode or name via live Open Food Facts API, cross-check U.S. FDA food recalls, and run deterministic allergen/additive/NOVA screening.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Barcode (8-14 digits) or product/brand keyword.",
          },
          allergens: {
            type: "array",
            items: { type: "string", enum: ALLERGEN_IDS },
            description: "Allergen IDs to screen against.",
          },
        },
      },
      execute: async (args) => {
        const lookup = await lookupFoodProduct(args.query);
        if (!lookup.ok) return lookup;
        const recallCheck = await checkProductRecalls(lookup.product);
        const audit = auditFoodSafety({
          product: lookup.product,
          userAllergens: args.allergens || [],
          recallCheck,
        });
        return {
          ok: true,
          matchType: lookup.matchType,
          product: lookup.product,
          audit,
          recalls: recallCheck.recalls,
          recallCheckStatus: recallCheck.recallCheckStatus,
          recallCheck,
        };
      },
    };
  }

  static auditIngredientsAction() {
    return {
      name: "audit_ingredients",
      description:
        "Deterministically audit an ingredient list for specified allergens and EFSA/FDA caution-list additives.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ingredientsText"],
        properties: {
          ingredientsText: {
            type: "string",
            minLength: 3,
            maxLength: 4000,
            description: "Raw ingredients text.",
          },
          allergens: {
            type: "array",
            items: { type: "string", enum: ALLERGEN_IDS },
            description: "Allergen IDs to check.",
          },
        },
      },
      execute: (args) =>
        auditFoodSafety({
          ingredientsText: args.ingredientsText,
          userAllergens: args.allergens || [],
        }),
    };
  }

  static checkFdaFoodRecallsAction() {
    return {
      name: "check_fda_food_recalls",
      description:
        "Search live U.S. FDA openFDA Food Enforcement records by brand, product keyword, or allergen.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 2,
            maxLength: 100,
            description: "Brand, product, or allergen keyword.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Maximum records (default 5).",
          },
        },
      },
      execute: (args) => checkFdaFoodRecalls(args.query, { limit: args.limit || 5 }),
    };
  }

  static issuePublicSafetyAttestationAction() {
    return {
      name: "issue_public_safety_attestation",
      description:
        "After explicit visitor confirmation in PantryGuard Desk's own window, run a public food barcode/ingredient audit and issue a deterministic SHA-256 public safety attestation receipt. Never accesses personal household vaults or localStorage.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Public barcode (8-14 digits) or packaged product name.",
          },
          allergens: {
            type: "array",
            items: { type: "string", enum: ALLERGEN_IDS },
            description: "Allergen IDs to include in the public attestation.",
          },
          title: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Optional non-PII label for the public attestation.",
          },
        },
      },
      execute: async (args, ctx = {}) => {
        const label = String(args.title || "Public Product Safety Attestation").trim();
        const pii = scanOutboundForPii(`${args.query} ${label}`, []);
        if (pii.blocked) {
          return { ok: false, error: `Refused to issue attestation containing PII (${pii.findings.join(", ")}).` };
        }
        const lookup = await lookupFoodProduct(args.query);
        if (!lookup.ok) return lookup;
        const recallCheck = await checkProductRecalls(lookup.product);
        const audit = auditFoodSafety({
          product: lookup.product,
          userAllergens: args.allergens || [],
          recallCheck,
        });
        const attestation = {
          schema: "pantryguard-public-attestation/v1",
          title: label,
          issuedAt: new Date().toISOString(),
          callerOrigin: ctx.callerOrigin || "peer",
          barcode: lookup.product.barcode || null,
          productName: lookup.product.product_name || args.query,
          brands: lookup.product.brands || "",
          verdict: audit.verdict,
          matchedAllergens: audit.matchedAllergens,
          matchedAdditives: audit.matchedAdditives.map((a) => a.code),
          novaGroup: audit.novaGroup,
          recallCheckStatus: recallCheck.recallCheckStatus,
        };
        const sha256 = await sha256Hex(JSON.stringify(attestation));
        return {
          ok: true,
          attestationId: `PG-ATT-${sha256.slice(0, 10).toUpperCase()}`,
          sha256,
          attestation,
        };
      },
    };
  }
}

export const registerActions = BridgeActions.registerActions;

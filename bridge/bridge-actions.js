// Public read-only actions PantryGuard Desk shares with any Open Agentic Website
// via its cross-origin Action Bridge.
// Runs in a hidden iframe on PantryGuard Desk's origin with ZERO access to any visitor's
// private household vault, personal names, or saved watchlist.
import { SafetyData } from "../js/safety-data.js";
import { lookupFoodProduct, auditFoodSafety, checkFdaFoodRecalls } from "../js/audit-engine.js";

const ALLERGEN_IDS = SafetyData.ALLERGENS.map((a) => a.id);

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getDeskStateAction());
    actions.register(BridgeActions.lookupFoodProductAction());
    actions.register(BridgeActions.auditIngredientsAction());
    actions.register(BridgeActions.checkFdaFoodRecallsAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read PantryGuard Desk's public capabilities: supported allergen IDs, EFSA/FDA caution additive registry, verified sample barcodes, and partner links. Returns only public reference data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
      callerOrigins: BridgeActions.EVERY_SITE,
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
        const primaryBrand = (lookup.product.brands || "").split(",")[0].trim();
        const recalls = primaryBrand ? await checkFdaFoodRecalls(primaryBrand, { limit: 3 }) : { ok: true, recalls: [] };
        const audit = auditFoodSafety({
          product: lookup.product,
          userAllergens: args.allergens || [],
          recalls: recalls.ok ? recalls.recalls : [],
        });
        return {
          ok: true,
          matchType: lookup.matchType,
          product: lookup.product,
          audit,
          recalls: recalls.ok ? recalls.recalls : [],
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
      callerOrigins: BridgeActions.EVERY_SITE,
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
      callerOrigins: BridgeActions.EVERY_SITE,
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
}

export const registerActions = BridgeActions.registerActions;

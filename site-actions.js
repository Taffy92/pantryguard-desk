// Registers PantryGuard Desk's operations with the Open Agentic Web browser runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
import { App } from "./js/app.js";
import { SafetyData } from "./js/safety-data.js";

import { ALLERGEN_INPUT_IDS as ALLERGEN_IDS } from "./js/audit-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDeskStateAction());
    actions.register(SiteActions.lookupFoodProductAction());
    actions.register(SiteActions.auditIngredientsAction());
    actions.register(SiteActions.checkFdaFoodRecallsAction());
    actions.register(SiteActions.savePantryItemAction());
    actions.register(SiteActions.sealSafetyDossierAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read the current household allergen IDs (anonymized), pantry watchlist items, current watchlist version, sample barcodes, latest sealed dossier summary, and partner site links. Call this before answering about the current watchlist or before calling website_seal_safety_dossier.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static lookupFoodProductAction() {
    return {
      name: "lookup_food_product",
      description:
        "Look up a real packaged food product by barcode (8-14 digits, e.g. 3017620422003) or product/brand name via live Open Food Facts API, cross-check U.S. FDA food recalls, and run the deterministic allergen, additive, and NOVA audit against the visitor's household profile (or optional allergens list).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Barcode (8-14 digits) or product/brand search term.",
          },
          allergens: {
            type: "array",
            items: { type: "string", enum: ALLERGEN_IDS },
            description: "Optional allergen IDs to override the household profile for this check.",
          },
        },
      },
      execute: (args) => App.page.lookupFoodProduct(args.query, args.allergens || null),
    };
  }

  static auditIngredientsAction() {
    return {
      name: "audit_ingredients",
      description:
        "Deterministically audit a pasted food ingredient label for household allergens, traces, and EFSA/FDA caution-list additives (such as E171, Red 40, Red 3, Potassium Bromate, Sodium Nitrite, Aspartame). Changes nothing in the watchlist.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["ingredientsText"],
        properties: {
          ingredientsText: {
            type: "string",
            minLength: 3,
            maxLength: 4000,
            description: "Raw ingredients text from a food package.",
          },
          allergens: {
            type: "array",
            items: { type: "string", enum: ALLERGEN_IDS },
            description: "Optional allergen IDs to screen against instead of the saved household profile.",
          },
        },
      },
      execute: (args) => App.page.auditIngredients(args.ingredientsText, args.allergens || null),
    };
  }

  static checkFdaFoodRecallsAction() {
    return {
      name: "check_fda_food_recalls",
      description:
        "Search live U.S. FDA openFDA Food Enforcement records by brand, product keyword, or allergen (returns Class I/II/III classification, status, firm, recall number, reason, and distribution).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 2,
            maxLength: 100,
            description: "Brand name, food product keyword, or allergen (e.g. 'peanut', 'listeria', 'ice cream').",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Maximum recall records to return (default 5).",
          },
        },
      },
      execute: (args) => App.page.checkFdaFoodRecalls(args.query, args.limit || 5),
    };
  }

  static savePantryItemAction() {
    return {
      name: "save_pantry_item",
      description:
        "Add an audited food product (by barcode or name) to the visible household pantry watchlist, or remove an existing item. Reversible write that updates the watchlist version. Call only when the visitor asks to save or remove an item.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query", "action"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Barcode or product name to add or remove.",
          },
          action: {
            type: "string",
            enum: ["add", "remove"],
            description: "Whether to add or remove the product from the pantry watchlist.",
          },
        },
      },
      execute: (args) => App.page.savePantryItem(args),
    };
  }

  static sealSafetyDossierAction() {
    return {
      name: "seal_safety_dossier",
      description:
        "Cryptographically sign (ECDSA P-256 + SHA-256 hash chain) and seal an immutable Pantry Safety Dossier for the current pantry watchlist. In the same turn before calling this, call website_get_desk_state to get the latest expectedVersion. The browser asks the visitor to confirm before sealing.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["dossierTitle", "expectedVersion"],
        properties: {
          dossierTitle: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Short title for the sealed safety dossier (e.g. 'Weekly Grocery Audit').",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Latest watchlist version from website_get_desk_state in this turn.",
          },
        },
      },
      execute: (args) => App.page.sealSafetyDossier(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;

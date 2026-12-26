import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { auditFoodSafety, scanOutboundForPii, lookupFoodProduct, checkFdaFoodRecalls } from "../js/audit-engine.js";
import { DossierSigner } from "../js/crypto-receipt.js";
import { PantryStore } from "../js/pantry-store.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("session chain verifies concurrent seals and rejects gaps, reorder and mixed public keys", async () => {
  const signer = new DossierSigner();
  const [first, middle, last] = await Promise.all([
    signer.seal({ index: 1 }), signer.seal({ index: 2 }), signer.seal({ index: 3 }),
  ]);
  const chain = await DossierSigner.verifyChain([first, middle, last]);
  assert.equal(chain.valid, true);
  assert.equal(chain.startsAtGenesis, true);
  assert.equal(chain.identityVerified, false);
  assert.match(chain.publicKeyFingerprint, /^[0-9a-f]{64}$/);
  assert.equal((await DossierSigner.verifyChain([middle, last])).startsAtGenesis, false);
  assert.equal((await DossierSigner.verifyChain([first, last])).valid, false);
  assert.equal((await DossierSigner.verifyChain([last, first])).valid, false);
  const other = new DossierSigner();
  other.chainHead = last.contentHash;
  const foreign = await other.seal({ index: 4 });
  assert.match((await DossierSigner.verifyChain([first, middle, last, foreign])).reason, /public key/);
});

test("deterministic allergen, trace, and caution additive screening", () => {
  const res = auditFoodSafety({
    ingredientsText:
      "Sugar, enriched wheat flour, palm oil, hazelnuts (13%), titanium dioxide (E171), Red 40, soy lecithin.",
    allergensTags: ["en:nuts", "en:gluten"],
    tracesTags: ["en:milk"],
    novaGroup: 4,
    userAllergens: ["tree_nuts", "milk"],
  });

  assert.equal(res.ok, true);
  assert.equal(res.verdict, "ALLERGEN_DETECTED");
  assert.equal(res.directAllergenHits.length, 1);
  assert.equal(res.directAllergenHits[0].id, "tree_nuts");
  assert.equal(res.traceAllergenHits.length, 1);
  assert.equal(res.traceAllergenHits[0].id, "milk");
  assert.ok(res.additiveFlags.some((a) => a.code === "E171"));
  assert.ok(res.additiveFlags.some((a) => a.code === "E129"));
  assert.equal(res.novaGroup, 4);
});

test("conservative verdict never claims 100% safe and flags ongoing FDA recalls highest", () => {
  const clean = auditFoodSafety({
    ingredientsText: "Whole grain oats, water, sea salt.",
    userAllergens: ["peanuts", "milk"],
    novaGroup: 1,
  });
  assert.equal(clean.verdict, "NO_MATCH_FOUND");
  assert.match(clean.verdictLabel, /Verify Physical Label/i);

  const recalled = auditFoodSafety({
    ingredientsText: "Whole grain oats, water, sea salt.",
    userAllergens: ["peanuts"],
    recalls: [{ status: "Ongoing", classification: "Class I", recall_number: "F-0001-2026" }],
  });
  assert.equal(recalled.verdict, "ACTIVE_FDA_RECALL");
  assert.equal(recalled.activeRecallCount, 1);
});

test("active Egress PII Guard blocks emails, phones, and private household names", () => {
  assert.equal(scanOutboundForPii("Check baby crib recalls", ["Maya"]).allowed, true);

  const emailHit = scanOutboundForPii("Send recalls to alice@example.com", ["Maya"]);
  assert.equal(emailHit.allowed, false);
  assert.ok(emailHit.violations.includes("email_address"));

  const nameHit = scanOutboundForPii("Check peanut allergy recalls for Maya", ["Maya"]);
  assert.equal(nameHit.allowed, false);
  assert.ok(nameHit.violations.some((v) => v.includes("Maya")));

  const phoneHit = scanOutboundForPii("Call 415-555-0199 with recall status", []);
  assert.equal(phoneHit.allowed, false);
  assert.ok(phoneHit.violations.includes("phone_number"));
});

test("PantryStore isolates sly_data vault, enforces optimistic version, and seals tamper-evident ECDSA P-256 dossiers", async () => {
  const offlineFetch = async () => {
    throw new Error("offline test mode");
  };
  const store = new PantryStore({ persist: false, fetchFn: offlineFetch });
  store.setPrivateVault({
    privateMemberNames: ["Maya", "Leo"],
    privateMedicalNote: "Severe tree nut anaphylaxis",
    allergens: ["tree_nuts", "milk"],
  });

  const publicState = store.getPublicToolState();
  const serialized = JSON.stringify(publicState);
  assert.equal(serialized.includes("Maya"), false, "Private member name must never leak into tool state");
  assert.equal(serialized.includes("anaphylaxis"), false, "Private medical note must never leak into tool state");

  const addRes = await store.savePantryItem({ query: "3017620422003", action: "add" });
  assert.equal(addRes.ok, true);
  assert.equal(addRes.item.verdict, "ALLERGEN_DETECTED");

  // Stale expectedVersion must be refused
  const stale = await store.sealSafetyDossier({ dossierTitle: "Stale Test", expectedVersion: 1 });
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /mismatch/i);

  // Fresh expectedVersion seals cryptographically
  const sealedRes = await store.sealSafetyDossier({
    dossierTitle: "Weekly Grocery Audit",
    expectedVersion: store.version,
  });
  assert.equal(sealedRes.ok, true);
  assert.equal(sealedRes.algorithm, "ECDSA-P256-SHA256");

  const dossier = store.dossiers[0];
  const verifyOk = await DossierSigner.verify(dossier);
  assert.equal(verifyOk.valid, true);

  // 1-byte tamper detection
  const tampered = structuredClone(dossier);
  tampered.payload.title += " ";
  const verifyFail = await DossierSigner.verify(tampered);
  assert.equal(verifyFail.valid, false);
  assert.match(verifyFail.reason, /tamper/i);
});

test("site-actions.js and bridge-actions.js register exact expected actions and policies", () => {
  const siteDefs = [];
  registerSiteActions({ register: (d) => siteDefs.push(d) });
  const siteNames = siteDefs.map((d) => d.name).sort();
  assert.deepEqual(siteNames, [
    "audit_ingredients",
    "check_fda_food_recalls",
    "get_desk_state",
    "lookup_food_product",
    "save_pantry_item",
    "seal_safety_dossier",
  ]);
  const sealDef = siteDefs.find((d) => d.name === "seal_safety_dossier");
  assert.equal(sealDef.effect, "irreversible");

  const bridgeDefs = [];
  registerBridgeActions({ register: (d) => bridgeDefs.push(d) });
  assert.equal(bridgeDefs.length, 5);
  const readBridge = bridgeDefs.filter((d) => d.effect === "read");
  const irrevBridge = bridgeDefs.filter((d) => d.effect === "irreversible");
  assert.equal(readBridge.length, 4);
  assert.equal(irrevBridge.length, 1);
  assert.equal(irrevBridge[0].name, "issue_public_safety_attestation");
  for (const def of bridgeDefs) {
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }
});

test("offline fallback lookup works cleanly for verified sample barcodes", async () => {
  const res = await lookupFoodProduct("3017620422003", async () => {
    throw new Error("simulated offline");
  });
  assert.equal(res.ok, true);
  assert.equal(res.product.barcode, "3017620422003");
  assert.match(res.product.product_name, /Nutella/i);
});

test("demo sandbox suspends persistence and restores real household state untouched", async () => {
  const offlineFetch = async () => {
    throw new Error("offline test mode");
  };
  const store = new PantryStore({ persist: false, fetchFn: offlineFetch });
  let saveCalls = 0;
  store.persist = true;
  store._save = () => {
    saveCalls += 1;
  };

  store.setPrivateVault({
    privateMemberNames: ["RealUser"],
    privateMedicalNote: "Real household note",
    allergens: ["sesame"],
  });
  assert.equal(saveCalls, 1);

  // Enter demo sandbox: writes must NOT touch storage
  store.enterDemoSandbox();
  store.setPrivateVault({
    privateMemberNames: ["Maya", "Leo"],
    privateMedicalNote: "Demo note",
    allergens: ["peanuts", "tree_nuts", "milk"],
  });
  await store.savePantryItem({ query: "3017620422003", action: "add" });
  assert.equal(saveCalls, 1, "Demo sandbox must never write to persistent storage");
  assert.equal(store.pantryItems.length, 1);

  // Exit demo sandbox: exact pre-demo state restored
  store.exitDemoSandbox();
  assert.deepEqual(store.privateVault.privateMemberNames, ["RealUser"]);
  assert.deepEqual(store.privateVault.allergens, ["sesame"]);
  assert.equal(store.pantryItems.length, 0);
  assert.equal(saveCalls, 1);
});

test("published Open Agentic Web manifest and compiled network JSON exist and match", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(fs.readFileSync(path.join(ROOT, "pantryguard_desk.network.json"), "utf8"));
  assert.equal(manifest.networks[0].name, "pantryguard_desk");
  assert.equal(manifest.networks[0].front_man, "pantryguard_assistant");
  assert.equal(network.tools.length, 2);
  assert.ok(fs.existsSync(path.join(ROOT, "bridge", "action-bridge.html")));
  assert.ok(fs.existsSync(path.join(ROOT, ".well-known", "nsdeploy.json")));
});

test("negated allergen phrases and non-dairy botanical compounds do not trigger false positives", () => {
  const negated = auditFoodSafety({
    ingredientsText:
      "Gluten-free oats, peanut-free sunflower oil, milk-free dark chocolate, dairy-free oat milk, cocoa butter, coconut cream, cream of tartar, free of soy, without eggs, non-dairy.",
    userAllergens: ["peanuts", "tree_nuts", "milk", "gluten", "soy", "eggs"],
    novaGroup: 1,
  });
  assert.equal(negated.verdict, "NO_MATCH_FOUND");
  assert.equal(negated.directAllergenHits.length, 0);

  // Peanut butter + almond milk MUST still flag peanuts and tree_nuts, but NOT milk!
  const nutSpread = auditFoodSafety({
    ingredientsText: "Roasted peanut butter, unsweetened almond milk, sea salt.",
    userAllergens: ["peanuts", "tree_nuts", "milk"],
    novaGroup: 2,
  });
  assert.equal(nutSpread.verdict, "ALLERGEN_DETECTED");
  const hitIds = nutSpread.directAllergenHits.map((h) => h.id).sort();
  assert.deepEqual(hitIds, ["peanuts", "tree_nuts"]);
});

test("openFDA recall query strictly sanitizes Lucene syntax characters and rejects empty terms", async () => {
  let capturedUrl = "";
  const mockFetch = async (url) => {
    capturedUrl = url;
    return { status: 404, ok: false };
  };
  const res = await checkFdaFoodRecalls('Ferrero) OR (status:Ongoing* [2020 TO 2026])', { fetchFn: mockFetch });
  assert.equal(res.ok, true);
  const decoded = decodeURIComponent(capturedUrl);
  assert.ok(decoded.includes(' OR recalling_firm:'));
  assert.equal(decoded.includes("status:Ongoing"), false);
  assert.equal(decoded.includes("*"), false);
  assert.equal(decoded.includes("["), false);

  const emptyRes = await checkFdaFoodRecalls('***()::""', { fetchFn: mockFetch });
  assert.equal(emptyRes.ok, false);
});

test("embeddable pantryguard-badge.js does not interpolate untrusted product data into innerHTML", () => {
  const src = fs.readFileSync(path.join(ROOT, "pantryguard-badge.js"), "utf8");
  assert.equal(src.includes("pill.innerHTML"), false);
});

test("fourteen allergen groups detect the missing categories and expand legacy shellfish", () => {
  for (const [ingredientsText, id] of [["mustard, rice", "mustard"], ["celery, rice", "celery"], ["lupin", "lupin"], ["molluscs", "molluscs"]]) {
    assert.equal(auditFoodSafety({ ingredientsText, userAllergens: [id] }).directAllergenHits[0].id, id);
  }
  const legacy = auditFoodSafety({ ingredientsText: "shrimp, oyster", userAllergens: ["shellfish"] });
  assert.deepEqual(legacy.checkedAllergens, ["crustaceans", "molluscs"]);
  assert.deepEqual(legacy.directAllergenHits.map(hit => hit.id), ["crustaceans", "molluscs"]);
  assert.equal(auditFoodSafety({ ingredientsText: "mustard-free, celery-free, lupin-free, mollusc-free", userAllergens: ["mustard", "celery", "lupin", "molluscs"] }).verdict, "NO_MATCH_FOUND");
  assert.equal(auditFoodSafety({ userAllergens: ["milk"] }).verdict, "INSUFFICIENT_DATA");
});

test("recall outages reach the product audit and its sealed snapshot", async () => {
  const product = { code: "12345678", product_name: "Plain Rice", brands: "Acme", ingredients_text: "rice" };
  for (const outage of [async () => new Response(null, { status: 503 }), async () => { throw new Error("offline"); }]) {
    const store = new PantryStore({ fetchFn: async url => url.includes("openfoodfacts")
      ? Response.json({ status: 1, product }) : outage() });
    const res = await store.lookupAndAudit(product.code);
    assert.equal(res.recallCheckStatus, "UNAVAILABLE_ERROR");
    assert.equal(res.audit.recallCheck.scope, "BRAND");
    assert.ok(res.audit.recallCheck.errorReason);
    const saved = await store.savePantryItem({ query: product.code, action: "add" });
    assert.equal(saved.ok, true);
    const sealed = await store.sealSafetyDossier({ dossierTitle: "Rice", expectedVersion: store.version });
    assert.equal(sealed.ok, true);
    assert.equal(store.dossiers[0].payload.items[0].recallCheck.recallCheckStatus, "UNAVAILABLE_ERROR");
  }
});

test("ongoing same-brand recalls are advisories until product evidence matches", () => {
  const product = { barcode: "12345678", product_name: "Plain Rice", brands: "Acme", ingredients_text: "rice" };
  const recall = (description) => ({ status: "Ongoing", recall_number: "F-DEMO", recalling_firm: "Acme", product_description: description });
  const audit = (description) => auditFoodSafety({
    product, recallCheck: { recallCheckStatus: "CHECKED_MATCH", scope: "BRAND", recalls: [recall(description)] },
  });
  assert.equal(audit("Acme Fruit Snack").recallConfidence, "BRAND_RECALL_ADVISORY");
  assert.equal(audit("Acme Fruit Snack").verdict, "NO_MATCH_FOUND");
  assert.equal(audit("Acme Plain Rice, 2 kg").recallConfidence, "PRODUCT_RECALL_MATCH");
  assert.equal(audit("Lot 7, UPC 12345678").verdict, "ACTIVE_FDA_RECALL");
});

test("E-number variants match only the declared additive", () => {
  for (const text of ["E171", "E 171", "E-171"]) {
    assert.equal(auditFoodSafety({ ingredientsText: text }).additiveFlags[0].code, "E171");
  }
  assert.equal(auditFoodSafety({ ingredientsText: "E 250" }).additiveFlags[0].code, "E250");
  assert.deepEqual(auditFoodSafety({ ingredientsText: "caramel color (E150a)" }).additiveFlags, []);
});

test("EU Annex II derived allergen ingredients (surimi, marzipan, tempeh) are flagged", () => {
  const cases = [
    ["surimi", "fish", "Fish"],
    ["marzipan", "tree_nuts", "Tree Nuts"],
    ["tempeh", "soy", "Soy"],
  ];
  for (const [ingredient, id, label] of cases) {
    const ingredientsText = `Water, salt, ${ingredient}`;
    const direct = auditFoodSafety({ ingredientsText, userAllergens: [id] });
    assert.equal(direct.verdict, "ALLERGEN_DETECTED");
    assert.equal(direct.directAllergenHits.length, 1);
    assert.equal(direct.directAllergenHits[0].id, id);

    // Also verify default bridge call with no userAllergens populates otherDetectedAllergens
    const detected = auditFoodSafety({ ingredientsText });
    assert.ok(
      detected.otherDetectedAllergens.includes(label),
      `Expected "${label}" in otherDetectedAllergens for "${ingredient}"`
    );
  }
});

/**
 * Pure, deterministic Food Safety Audit Engine for PantryGuard Desk.
 * Zero DOM dependencies — runs identically in the page, the cross-origin Action Bridge,
 * and Node.js automated test suites.
 *
 * Principle: Code decides safety flags and verbatim matches; LLMs only explain.
 */
import { SafetyData } from "./safety-data.js";

const OFF_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product/";
const OFF_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
const FDA_FOOD_RECALL_URL = "https://api.fda.gov/food/enforcement.json";

const OFF_FIELDS = [
  "code",
  "product_name",
  "brands",
  "ingredients_text",
  "ingredients_text_en",
  "allergens_tags",
  "traces_tags",
  "additives_tags",
  "nova_group",
  "nutriscore_grade",
  "quantity",
  "image_small_url",
].join(",");

/**
 * Normalize a raw Open Food Facts product payload into PantryGuard's canonical shape.
 */
export function normalizeOffProduct(raw, fallbackBarcode = "") {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const barcode = String(raw.code || raw.barcode || fallbackBarcode || "").trim();
  const ingredientsText = String(raw.ingredients_text_en || raw.ingredients_text || "").trim();
  return {
    barcode,
    product_name: String(raw.product_name || "Unnamed Product").trim(),
    brands: String(raw.brands || "Unknown Brand").trim(),
    ingredients_text: ingredientsText,
    allergens_tags: Array.isArray(raw.allergens_tags) ? raw.allergens_tags : [],
    traces_tags: Array.isArray(raw.traces_tags) ? raw.traces_tags : [],
    additives_tags: Array.isArray(raw.additives_tags) ? raw.additives_tags : [],
    nova_group: Number(raw.nova_group) || null,
    nutriscore_grade: raw.nutriscore_grade ? String(raw.nutriscore_grade).toLowerCase() : null,
    quantity: raw.quantity ? String(raw.quantity) : "",
    source_url: barcode
      ? `https://world.openfoodfacts.org/product/${encodeURIComponent(barcode)}`
      : "https://world.openfoodfacts.org/",
    data_origin: raw.data_origin || "openfoodfacts_live",
  };
}

/**
 * Look up a food product by barcode (8–14 digits) or keyword via live Open Food Facts API,
 * falling back to verified local fixtures only if the network is unreachable.
 */
export async function lookupFoodProduct(query, fetchFn = globalThis.fetch) {
  const cleaned = String(query || "").trim();
  if (!cleaned) {
    return { ok: false, reason: "Provide a barcode (e.g. 3017620422003) or product name to look up." };
  }
  const isBarcode = /^\d{8,14}$/.test(cleaned);

  if (typeof fetchFn === "function") {
    try {
      if (isBarcode) {
        const url = `${OFF_PRODUCT_URL}${encodeURIComponent(cleaned)}.json?fields=${OFF_FIELDS}`;
        const res = await fetchFn(url, { headers: { Accept: "application/json" } });
        if (res.ok) {
          const data = await res.json();
          if (data && data.status === 1 && data.product) {
            const product = normalizeOffProduct({ ...data.product, data_origin: "openfoodfacts_live" }, cleaned);
            return { ok: true, query: cleaned, matchType: "barcode", product, alternatives: [] };
          }
        }
      } else {
        const url = `${OFF_SEARCH_URL}?search_terms=${encodeURIComponent(cleaned)}&search_simple=1&action=process&json=1&page_size=5&fields=${OFF_FIELDS}`;
        const res = await fetchFn(url, { headers: { Accept: "application/json" } });
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data?.products)
            ? data.products.map((p) => normalizeOffProduct({ ...p, data_origin: "openfoodfacts_live" })).filter((p) => p && p.product_name !== "Unnamed Product")
            : [];
          if (list.length > 0) {
            return {
              ok: true,
              query: cleaned,
              matchType: "search",
              product: list[0],
              alternatives: list.slice(1, 5).map((p) => ({
                barcode: p.barcode,
                product_name: p.product_name,
                brands: p.brands,
                nutriscore_grade: p.nutriscore_grade,
                nova_group: p.nova_group,
              })),
            };
          }
        }
      }
    } catch {
      // Fall through to verified local fixture check below.
    }
  }

  const lower = cleaned.toLowerCase();
  const sample = SafetyData.SAMPLE_PRODUCTS.find(
    (p) => p.barcode === cleaned || p.product_name.toLowerCase().includes(lower) || p.brands.toLowerCase().includes(lower)
  );
  if (sample) {
    return {
      ok: true,
      query: cleaned,
      matchType: isBarcode ? "barcode_offline_fixture" : "search_offline_fixture",
      product: normalizeOffProduct({ ...sample, data_origin: "verified_offline_fixture" }, sample.barcode),
      alternatives: [],
    };
  }

  return {
    ok: false,
    reason: `No product found in Open Food Facts for "${cleaned}". Try an 8-14 digit barcode or a more specific brand + product name.`,
  };
}

/**
 * Query live U.S. FDA Food Enforcement API for recalls matching a brand, product, or allergen term.
 */
export async function checkFdaFoodRecalls(query, { limit = 5, fetchFn = globalThis.fetch } = {}) {
  const cleaned = String(query || "").trim();
  if (!cleaned) {
    return { ok: false, reason: "Provide a brand, product name, or allergen keyword to search FDA food recalls." };
  }
  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 5));
  // Strictly sanitize Lucene query characters so untrusted terms cannot break openFDA's parser.
  const sanitizedTerm = cleaned.replace(/[^A-Za-z0-9\s\-&']/g, " ").replace(/\s+/g, " ").trim();
  if (!sanitizedTerm) {
    return { ok: false, reason: "Provide a valid alphanumeric brand, product name, or allergen keyword for FDA recall search." };
  }
  const searchExpr = `(product_description:"${sanitizedTerm}"+OR+recalling_firm:"${sanitizedTerm}"+OR+reason_for_recall:"${sanitizedTerm}")`;
  const url = `${FDA_FOOD_RECALL_URL}?search=${encodeURIComponent(searchExpr)}&sort=report_date:desc&limit=${safeLimit}`;

  if (typeof fetchFn !== "function") {
    return { ok: false, reason: "Network fetch is unavailable in this environment." };
  }

  try {
    const res = await fetchFn(url, { headers: { Accept: "application/json" } });
    if (res.status === 404) {
      return {
        ok: true,
        query: cleaned,
        totalMatches: 0,
        recalls: [],
        source: "U.S. FDA openFDA Food Enforcement API",
        sourceUrl: url,
        note: "No matching FDA food enforcement records found for this query. Absence of a match does not guarantee a product is recall-free.",
      };
    }
    if (!res.ok) {
      return { ok: false, reason: `openFDA returned HTTP ${res.status}.` };
    }
    const data = await res.json();
    const rows = Array.isArray(data?.results) ? data.results : [];
    const recalls = rows.map((r) => ({
      recall_number: r.recall_number || "N/A",
      classification: r.classification || "Unclassified",
      status: r.status || "Unknown",
      recalling_firm: r.recalling_firm || "Unknown firm",
      product_description: String(r.product_description || "").slice(0, 260),
      reason_for_recall: String(r.reason_for_recall || "").slice(0, 260),
      report_date: r.report_date || "",
      distribution_pattern: String(r.distribution_pattern || "").slice(0, 140),
    }));
    return {
      ok: true,
      query: cleaned,
      totalMatches: Number(data?.meta?.results?.total) || recalls.length,
      recalls,
      source: "U.S. FDA openFDA Food Enforcement API",
      sourceUrl: "https://open.fda.gov/apis/food/enforcement/",
    };
  } catch (err) {
    return { ok: false, reason: `Could not reach openFDA API: ${err?.message || "network error"}` };
  }
}

/**
 * Deterministic safety audit for a product or raw ingredient list against a household allergen profile.
 * Never claims "guaranteed safe" — reports exact verbatim evidence and conservative verdicts.
 */
export function auditFoodSafety({
  product = null,
  ingredientsText = "",
  allergensTags = [],
  tracesTags = [],
  additivesTags = [],
  novaGroup = null,
  nutriscoreGrade = null,
  userAllergens = [],
  recalls = [],
} = {}) {
  const text = String(ingredientsText || product?.ingredients_text || "").trim();
  const lowerText = text.toLowerCase();
  // Mask explicit negation phrases ("gluten-free", "peanut-free", "free of milk", "without soy", "non-dairy")
  // before keyword scanning so allergen-free labels do not trigger false positives.
  // Authoritative Open Food Facts allergens_tags are still respected independently.
  const NEGATED_ALLERGEN_RE =
    /\b(?:(?:gluten|wheat|peanuts?|tree\s+nuts?|nuts?|milk|dairy|lactose|soya?|eggs?|sesame|fish|shellfish|sul[pf]ites?)[\s-]+free|(?:free\s+of|without)\s+(?:gluten|wheat|peanuts?|tree\s+nuts?|nuts?|milk|dairy|lactose|soya?|eggs?|sesame|fish|shellfish|sul[pf]ites?)|non[\s-]+dairy)\b/gi;
  const scanText = lowerText.replace(NEGATED_ALLERGEN_RE, " ");
  // Non-dairy botanical culinary phrases masked ONLY when scanning the milk/dairy category
  // (e.g. "peanut butter" still triggers peanuts and "almond milk" still triggers tree_nuts).
  const NON_DAIRY_CULINARY_RE =
    /\b(?:(?:cocoa|cacao|shea|peanut|almond|cashew|hazelnut|pistachio|sunflower(?:\s+seed)?|pumpkin\s+seed|apple)\s+butter|(?:oat|almond|soya?|coconut|rice|cashew|hemp|pea|flax|macadamia)\s+milk|coconut\s+cream|cream\s+of\s+tartar)\b/gi;
  const milkScanText = scanText.replace(NON_DAIRY_CULINARY_RE, " ");
  const normAllergensTags = (allergensTags.length ? allergensTags : product?.allergens_tags || []).map((t) => String(t).toLowerCase());
  const normTracesTags = (tracesTags.length ? tracesTags : product?.traces_tags || []).map((t) => String(t).toLowerCase());
  const normAdditivesTags = (additivesTags.length ? additivesTags : product?.additives_tags || []).map((t) => String(t).toLowerCase());
  const resolvedNova = Number(novaGroup || product?.nova_group) || null;
  const resolvedNutri = (nutriscoreGrade || product?.nutriscore_grade || null);
  const selectedIds = new Set((userAllergens || []).map((a) => String(a).toLowerCase()));

  const directAllergenHits = [];
  const traceAllergenHits = [];
  const otherDetectedAllergens = [];

  for (const allergen of SafetyData.ALLERGENS) {
    const tagMatched = allergen.tags.some((t) => normAllergensTags.includes(t));
    const traceMatched = allergen.tags.some((t) => normTracesTags.includes(t));
    const targetText = allergen.id === "milk" ? milkScanText : scanText;
    const keywordMatches = allergen.keywords.filter((kw) => {
      const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return re.test(targetText);
    });

    const isDirect = tagMatched || keywordMatches.length > 0;
    const isTrace = !isDirect && traceMatched;

    if (selectedIds.has(allergen.id)) {
      if (isDirect) {
        directAllergenHits.push({
          id: allergen.id,
          label: allergen.label,
          evidence: keywordMatches.length ? `Ingredient text: "${keywordMatches.join('", "')}"` : `Declared allergen tag: ${allergen.tags.join(", ")}`,
        });
      } else if (isTrace) {
        traceAllergenHits.push({
          id: allergen.id,
          label: allergen.label,
          evidence: `Declared trace tag: ${allergen.tags.join(", ")}`,
        });
      }
    } else if (isDirect) {
      otherDetectedAllergens.push(allergen.label);
    }
  }

  // Deterministic additive check
  const additiveFlags = [];
  for (const add of SafetyData.ADDITIVE_REGISTRY) {
    const tagHit = normAdditivesTags.some((t) => t === `en:${add.code}` || t.endsWith(`:${add.code}`));
    const textHit = add.aliases.find((alias) => {
      const re = new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return re.test(lowerText);
    });
    if (tagHit || textHit) {
      additiveFlags.push({
        code: add.code.toUpperCase(),
        name: add.name,
        severity: add.severity,
        note: add.note,
        source: add.source,
        evidence: textHit ? `Matched "${textHit}" in ingredients` : `Declared additive tag en:${add.code}`,
      });
    }
  }

  const activeRecalls = (recalls || []).filter((r) => String(r.status || "").toLowerCase() === "ongoing");

  // Conservative verdict hierarchy
  let verdict = "NO_MATCH_FOUND";
  let verdictLabel = "No Profile Conflict Found (Verify Physical Label)";
  if (activeRecalls.length > 0) {
    verdict = "ACTIVE_FDA_RECALL";
    verdictLabel = "Active FDA Food Recall Match — Do Not Consume Before Checking Lot";
  } else if (directAllergenHits.length > 0) {
    verdict = "ALLERGEN_DETECTED";
    verdictLabel = "Household Allergen Detected";
  } else if (traceAllergenHits.length > 0) {
    verdict = "ALLERGEN_TRACE_WARNING";
    verdictLabel = "Cross-Contamination / Trace Allergen Warning";
  } else if (additiveFlags.some((a) => a.severity === "high") || additiveFlags.length >= 2 || resolvedNova === 4) {
    verdict = "CAUTION_ADDITIVES_OR_NOVA";
    verdictLabel = "Caution: Flagged Additives or Ultra-Processed (NOVA 4)";
  }

  return {
    ok: true,
    verdict,
    verdictLabel,
    productName: product?.product_name || "Custom Ingredient Check",
    brands: product?.brands || "",
    barcode: product?.barcode || "",
    sourceUrl: product?.source_url || "",
    dataOrigin: product?.data_origin || "custom_input",
    checkedAllergens: Array.from(selectedIds),
    directAllergenHits,
    traceAllergenHits,
    otherDetectedAllergens,
    additiveFlags,
    novaGroup: resolvedNova,
    novaInfo: resolvedNova ? SafetyData.NOVA_GROUPS[resolvedNova] || null : null,
    nutriscoreGrade: resolvedNutri ? String(resolvedNutri).toUpperCase() : null,
    activeRecallCount: activeRecalls.length,
    totalRecallCount: (recalls || []).length,
    ingredientsAvailable: Boolean(text),
    disclaimer: "Deterministic screening based on public label & FDA data. Always verify the physical packaging before consumption.",
  };
}

/**
 * Active Egress Privacy Guard: blocks personal identifiers (emails, phones, SSN-like numbers,
 * or explicit private household member names) from leaving the browser in cross-site requests.
 */
export function scanOutboundForPii(text, privateNames = []) {
  const value = String(text || "");
  const violations = [];
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(value)) {
    violations.push("email_address");
  }
  if (/\b(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(value)) {
    violations.push("phone_number");
  }
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(value)) {
    violations.push("government_id_pattern");
  }
  for (const name of privateNames || []) {
    const trimmed = String(name || "").trim();
    if (trimmed.length >= 2 && value.toLowerCase().includes(trimmed.toLowerCase())) {
      violations.push(`household_member_name:${trimmed}`);
    }
  }
  return {
    allowed: violations.length === 0,
    violations,
  };
}

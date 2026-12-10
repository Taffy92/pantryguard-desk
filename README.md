# PantryGuard Desk

**Privacy-first food allergen, additive, and live U.S. FDA food recall safety desk** built to the **Worldwide Agentic Web MVP Profile 0.3** specification for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

Browser-generated dossier signatures check content integrity. The app also checks the saved chain segment for the browser signing session and reports whether the beginning is present. These keys are self-generated and provide no external CA identity attestation.

- **Live Open Agentic Website:** `https://taffy92.github.io/pantryguard-desk/`
- **Published Network URL:** `https://taffy92.github.io/pantryguard-desk/pantryguard_desk`
- **Action Bridge:** `https://taffy92.github.io/pantryguard-desk/bridge/action-bridge.html` (4 public read-only actions, `callerOrigins: ["*"]`)
- **License:** Apache-2.0

## What Makes PantryGuard Desk Different

1. **Zero-Key Live Workbench + Optional BYOK 2-Agent Runtime**
   - Works immediately in any browser with **zero API key required**: queries live **Open Food Facts API v2** (3M+ global packaged foods) and **U.S. FDA openFDA Food Enforcement API** directly via CORS.
   - Optionally connects to **Mozilla Otari**, **OpenRouter**, or any CORS-enabled OpenAI-compatible LLM provider (visitor BYOK) to run the 2-agent Neuro SAN network (`pantryguard_assistant` + `food_safety_specialist`).
2. **Deterministic Code Decides; AI Only Explains**
   - Allergen detection (FDA Big 9 + EU 14), trace warnings, EFSA/FDA caution additive flags (E171, Red 40, Red 3, Potassium Bromate, Sodium Nitrite, Aspartame, BHA/BHT, etc.), NOVA 1–4 ultra-processing, and FDA Class I/II/III recalls are computed by deterministic JS (`js/audit-engine.js`) — never fabricated by an LLM.
   - Conservative verdicts (`ACTIVE_FDA_RECALL` → `ALLERGEN_DETECTED` → `ALLERGEN_TRACE_WARNING` → `CAUTION_ADDITIVES_OR_NOVA` → `INSUFFICIENT_DATA` / `NO_MATCH_FOUND`) never claim a food is "100% safe".
3. **Browser-Local `sly_data` Vault + Active Egress PII Firewall**
   - Household member names and private medical notes stay strictly inside browser-local `sly_data` and are omitted from all tool outputs.
   - Before any cross-origin peer Consent Card opens, `scanOutboundForPii()` actively blocks emails, phone numbers, government ID patterns, and saved household member names from leaving the tab.
4. **Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Safety Dossiers**
   - Sealing a pantry watchlist (`website_seal_safety_dossier`, `effect: "irreversible"`) requires optimistic `expectedVersion` validation and an explicit human confirmation dialog, producing a verifiable cryptographic JSON receipt with **1-byte tamper detection**.
5. **Three-Site Federated Interoperability & Catalog Digest Consistency**
   - **Calls live peer [AdditiveAtlas](https://taffy92.github.io/additive-atlas/):** AdditiveAtlas compares EU/EFSA, U.S./FDA, California AB 418/Prop 65, and WHO/JECFA across 28 additives. PantryGuard checks the catalog against a digest published by the same origin and displays the snapshot date, hash and regulatory citations. The digest check does not independently authenticate the publisher.
   - **Calls live peer [RecallDesk](https://webinstudio-plugins.github.io/recalldesk/):** Delegates non-food federal recalls (drugs, devices, consumer products, vehicles) after a visitor Consent Card.
   - **Callable by any peer:** Shares 4 public read-only actions (`get_desk_state`, `lookup_food_product`, `audit_ingredients`, `check_fda_food_recalls`) with `callerOrigins: ["*"]` via `bridge/bridge-actions.js`.
6. **12-Check Live MVP Profile 0.3 Self-Auditor, Interactive SVG Risk Chart & 1-Click Guided Judge Demo**
   - Click **▶ Run 1-Click Judge Demo** or **Run Live 12-Check Audit** with zero API key to verify all protocol artifacts, CORS feeds, PII egress firewall, ECDSA P-256 1-byte tamper detection, and AdditiveAtlas catalog/digest consistency directly in the browser.
7. **1-Line Embeddable `<pantryguard-badge>` Web Component**
   ```html
   <script type="module" src="https://taffy92.github.io/pantryguard-desk/pantryguard-badge.js"></script>
   <pantryguard-badge barcode="3017620422003" allergens="milk,tree_nuts"></pantryguard-badge>
   ```

## Local Development & Verification

```bash
# Run automated Node.js test suite (Node 22+)
node --test "tests/*.test.mjs"

# Serve locally with CORS headers (using the official agentic-web server or any static server)
npx serve -s . -l 8080
```

## Architecture

- `pantryguard_desk.hocon` — Canonical 2-agent Neuro SAN network source
- `pantryguard_desk.network.json` — Compiled, validated portable network artifact
- `agent-manifest.json` — MVP Profile 0.3 site manifest
- `js/safety-data.js` — Allergen matchers, EFSA/FDA caution additive registry, NOVA definitions
- `js/audit-engine.js` — Zero-DOM deterministic food safety auditor + live Open Food Facts & openFDA clients + Egress PII Guard
- `js/crypto-receipt.js` — Web Crypto ECDSA P-256 + SHA-256 hash-chain sealer & 1-byte tamper verifier
- `js/pantry-store.js` — Shared state store with `sly_data` vault & optimistic versioning
- `site-actions.js` — 6 page-level `website_*` tools
- `bridge/bridge-actions.js` — 4 public cross-origin read-only bridge actions (`callerOrigins: ["*"]`)
- `runtime/` — Official unmodified Open Agentic Web browser runtime

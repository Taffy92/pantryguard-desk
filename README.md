# PantryGuard Desk

[![CI](https://github.com/Taffy92/pantryguard-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/Taffy92/pantryguard-desk/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Taffy92/pantryguard-desk)](https://github.com/Taffy92/pantryguard-desk/releases)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-brightgreen.svg)](https://nodejs.org/)
[![Live Site](https://img.shields.io/badge/Live-Open%20Agentic%20Website-0f5132.svg)](https://taffy92.github.io/pantryguard-desk/)

**Privacy-first food allergen, additive, and live U.S. FDA food recall safety desk** built to the **Worldwide Agentic Web MVP Profile 0.3** specification. Zero backend, zero build step, zero npm dependencies, and zero API key required to audit real packaged foods directly in the browser.

- **Live Open Agentic Website:** `https://taffy92.github.io/pantryguard-desk/`
- **Published Network URL:** `https://taffy92.github.io/pantryguard-desk/pantryguard_desk`
- **Action Bridge:** `https://taffy92.github.io/pantryguard-desk/bridge/action-bridge.html` (5 public actions: 4 read-only + 1 confirmed zero-PII attestation, `callerOrigins: ["*"]`)
- **License:** [Apache-2.0](LICENSE)

> **Important Safety & Cryptography Notice:** PantryGuard Desk is an assistive screening tool and never claims a food is "100% safe" — always verify the physical package label and consult a clinician for medical guidance. Browser-generated ECDSA P-256 dossier signatures verify content integrity and saved signing-session chain continuity (including whether the genesis seal is present); these keys are self-generated and provide no external CA identity attestation.

![PantryGuard Desk live audit and interactive SVG risk breakdown](media/05-v2-svg-risk-audit.png)

## Key Capabilities

1. **Zero-Key Live Workbench + Optional BYOK 2-Agent Runtime**
   - Works immediately in any modern browser with **zero API key required**: queries live **Open Food Facts API v2** (3M+ global packaged foods) and **U.S. FDA openFDA Food Enforcement API** directly via CORS, with offline fallback support for verified sample barcodes.
   - Optionally connects to **Mozilla Otari**, **OpenRouter**, or any CORS-enabled OpenAI-compatible LLM provider (visitor BYOK) to run the 2-agent Neuro SAN network (`pantryguard_assistant` + `food_safety_specialist`).
2. **Deterministic Code Decides; AI Only Explains**
   - Allergen detection (**FDA Big 9 + EU Annex II 14 allergen groups**, including derived ingredients like surimi, marzipan, and tempeh, plus legacy `shellfish` expansion), trace warnings, negated-phrase & non-dairy botanical false-positive filtering, EFSA/FDA caution additive flags (`E171`, Red 40, Red 3, Potassium Bromate, Sodium Nitrite, Aspartame, BHA/BHT, etc.), NOVA 1–4 ultra-processing, and FDA Class I/II/III recalls are computed by deterministic, zero-DOM JavaScript (`js/audit-engine.js`) — never fabricated by an LLM.
   - Conservative verdicts (`ACTIVE_FDA_RECALL` → `ALLERGEN_DETECTED` → `ALLERGEN_TRACE_WARNING` → `CAUTION_ADDITIVES_OR_NOVA` → `INSUFFICIENT_DATA` / `NO_MATCH_FOUND`) explicitly surface recall outages (`UNAVAILABLE_ERROR`) and distinguish same-brand advisories (`BRAND_RECALL_ADVISORY`) from product-matched recalls (`PRODUCT_RECALL_MATCH`).
3. **Browser-Local `sly_data` Vault + Active Egress PII Firewall**
   - Household member names and private medical notes stay strictly inside browser-local `sly_data` and are omitted from all tool outputs and cross-origin calls.
   - Before any cross-origin peer Consent Card opens or any public attestation is issued, `scanOutboundForPii()` blocks emails, phone numbers, government ID patterns, and saved household member names from leaving the tab.
4. **Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Safety Dossiers**
   - Sealing a pantry watchlist (`website_seal_safety_dossier`, `effect: "irreversible"`) requires optimistic `expectedVersion` validation and an explicit human confirmation dialog, producing a verifiable cryptographic JSON receipt with **1-byte tamper detection** and session-chain validation (rejecting gaps, reorders, and mixed public keys).
5. **Three-Site Federated Interoperability & Catalog Digest Consistency**
   - **Calls live peer [AdditiveAtlas](https://taffy92.github.io/additive-atlas/):** Compares EU/EFSA, U.S./FDA, California AB 418/Prop 65, and WHO/JECFA across 28 additives. PantryGuard checks the catalog against a digest published by the same origin and displays the snapshot date, hash, and regulatory citations. (Same-origin digest verification detects drift against the published snapshot and does not independently authenticate the publisher.)
   - **Calls live peer [RecallDesk](https://webinstudio-plugins.github.io/recalldesk/):** Delegates non-food federal recalls (drugs, devices, consumer products, vehicles) behind a closed peer allowlist and explicit visitor Consent Card.
   - **Callable by any peer:** Shares 5 public actions via `bridge/bridge-actions.js` with inline literal `callerOrigins: ["*"]` and zero access to personal household vaults.
6. **12-Check Live MVP Profile 0.3 Self-Auditor, Interactive SVG Risk Chart & Ephemeral 1-Click Demo**
   - Click **Run 1-Click Judge Demo** (runs in an isolated ephemeral memory sandbox so visitor `localStorage` is never overwritten) or **Run Live 12-Check Audit** with zero API key to verify protocol artifacts, CORS feeds, PII egress firewall, ECDSA P-256 1-byte tamper detection, and AdditiveAtlas catalog/digest consistency directly in the browser.
7. **1-Line Embeddable `<pantryguard-badge>` Web Component**
   ```html
   <script type="module" src="https://taffy92.github.io/pantryguard-desk/pantryguard-badge.js"></script>
   <pantryguard-badge barcode="3017620422003" allergens="milk,tree_nuts"></pantryguard-badge>
   ```

## Exposed Actions & Policies

### Page-Level Agent Tools (`site-actions.js`)

| Action (`website_*`) | Effect | Description |
| --- | --- | --- |
| `get_desk_state` | `read` | Returns anonymized allergen IDs, pantry watchlist, optimistic version, and latest sealed dossier summary (`sly_data` excluded). |
| `lookup_food_product` | `read` | Looks up a barcode/product via Open Food Facts, cross-checks openFDA recalls, and runs deterministic safety screening. |
| `audit_ingredients` | `read` | Deterministically audits pasted ingredient text for allergens, traces, and caution additives. |
| `check_fda_food_recalls` | `read` | Queries live U.S. FDA openFDA Food Enforcement records with strict Lucene input sanitization. |
| `save_pantry_item` | `write` | Adds or removes an audited product from the browser-local pantry watchlist and bumps its version. |
| `seal_safety_dossier` | `irreversible` | Signs and seals an ECDSA P-256 + SHA-256 hash-chained safety dossier after `expectedVersion` check and human confirmation. |

### Cross-Origin Action Bridge (`bridge/bridge-actions.js`)

| Action | Effect | `callerOrigins` | Notes |
| --- | --- | --- | --- |
| `get_desk_state` | `read` | `["*"]` | Public capabilities, allergen list, additive count, sample barcodes, partner links only. |
| `lookup_food_product` | `read` | `["*"]` | Live Open Food Facts + openFDA + deterministic audit (no personal vault access). |
| `audit_ingredients` | `read` | `["*"]` | Stateless deterministic ingredient audit. |
| `check_fda_food_recalls` | `read` | `["*"]` | Live sanitized openFDA food recall search. |
| `issue_public_safety_attestation` | `irreversible` | `["*"]` | After explicit visitor confirmation and `scanOutboundForPii()` check, issues a deterministic SHA-256 public safety attestation receipt with zero access to personal vaults. |

## Local Development & Verification

Requires **Node.js 22+** (no `npm install` or bundler required).

```bash
# Run the automated unit & regression test suite
node --test "tests/*.test.mjs"

# Serve locally as a static site
npx serve -s . -l 8080
```

The test suite (`tests/pantryguard.test.mjs`) covers deterministic allergen/trace/additive rules (including EU Annex II derivatives and negated/botanical false positives), recall outage & brand-advisory logic, openFDA Lucene sanitization, `<pantryguard-badge>` DOM XSS safety, `sly_data` PII isolation, ECDSA P-256 + SHA-256 chain & 1-byte tamper verification, demo sandbox isolation, and Open Agentic Web manifest/action contracts.

## Repository Structure

- `index.html`, `styles.css`, `assistant.css`, `site.js` — Static browser application shell and UI
- `pantryguard_desk.hocon` — Canonical 2-agent Neuro SAN network source
- `pantryguard_desk.network.json` — Compiled, validated portable network artifact
- `agent-manifest.json`, `.well-known/nsdeploy.json` — MVP Profile 0.3 site & discovery manifests
- `js/safety-data.js` — FDA Big 9 + EU 14 allergen matchers, EFSA/FDA caution additive registry, NOVA definitions
- `js/audit-engine.js` — Zero-DOM deterministic food safety auditor, live Open Food Facts & openFDA clients, and Egress PII Guard
- `js/crypto-receipt.js` — Web Crypto ECDSA P-256 + SHA-256 hash-chain sealer & 1-byte tamper verifier
- `js/pantry-store.js` — Shared state store with `sly_data` vault, ephemeral demo sandbox, and optimistic versioning
- `js/peer-verifier.js`, `js/self-audit.js` — AdditiveAtlas catalog digest verifier and 12-check MVP 0.3 self-auditor
- `site-actions.js` — 6 page-level `website_*` tools
- `bridge/bridge-actions.js`, `bridge/action-bridge.html`, `bridge/agent-manifest.json` — 5 public cross-origin Action Bridge actions
- `pantryguard-badge.js` — Zero-dependency embeddable `<pantryguard-badge>` Web Component
- `tests/pantryguard.test.mjs` — Automated Node.js test suite
- `runtime/` — Official unmodified Open Agentic Web browser runtime

## Community, Security & Releases

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, design/safety invariants, and PR guidelines.
- **Security:** See [SECURITY.md](SECURITY.md) for our trust boundaries and private vulnerability reporting process.
- **Changelog:** See [CHANGELOG.md](CHANGELOG.md) and [GitHub Releases](https://github.com/Taffy92/pantryguard-desk/releases) for version history.
- **License:** Licensed under the [Apache License 2.0](LICENSE).

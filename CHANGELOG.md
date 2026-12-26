# Changelog

All notable changes to **PantryGuard Desk** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-26

First stable open-source release of **PantryGuard Desk**, a privacy-first food allergen, additive, and live U.S. FDA food recall safety desk built to the **Worldwide Agentic Web MVP Profile 0.3** specification.

### Added
- **Zero-Key Live Food Safety Workbench & Optional BYOK 2-Agent Runtime:**
  - Direct browser-side queries against **Open Food Facts API v2** and **U.S. FDA openFDA Food Enforcement API** with zero API key required.
  - Optional visitor-controlled BYOK runtime (Mozilla Otari, OpenRouter, or OpenAI-compatible CORS providers) running the 2-agent Neuro SAN network (`pantryguard_assistant` + `food_safety_specialist`).
- **Deterministic Screening Engine (`js/audit-engine.js`, `js/safety-data.js`):**
  - Full FDA Big 9 + EU Annex II 14 allergen group coverage (including legacy `shellfish` expansion to `crustaceans` + `molluscs`), trace detection, EFSA/FDA caution additive registry, NOVA 1–4 classification, and conservative safety verdicts.
  - Offline fallback lookup for verified sample barcodes.
- **Browser-Local Privacy Vault & Cryptographic Dossiers (`js/pantry-store.js`, `js/crypto-receipt.js`):**
  - `sly_data` vault keeping household member names and private medical notes out of all tool outputs.
  - Active `scanOutboundForPii()` egress PII firewall before cross-origin peer calls.
  - Web Crypto ECDSA P-256 + SHA-256 hash-chained safety dossiers with optimistic `expectedVersion` locking, 1-byte tamper detection, and signing-session chain verification (`startsAtGenesis`, gap/reorder/mixed-key rejection).
- **Cross-Origin Interoperability & Embeddable Widget:**
  - 6 page-level `website_*` actions (`site-actions.js`).
  - 5 cross-origin Action Bridge actions (`bridge/bridge-actions.js`) with inline literal `callerOrigins: ["*"]`: 4 public read-only lookups plus confirmed, zero-PII `issue_public_safety_attestation`.
  - Live peer federation with **AdditiveAtlas** (28-additive regulatory comparison with catalog digest verification) and **RecallDesk** (non-food federal recalls via Consent Card).
  - 1-line embeddable `<pantryguard-badge>` Web Component (`pantryguard-badge.js`).
- **Live Verification & Demo Tools:**
  - Interactive 12-check MVP Profile 0.3 conformance & security self-auditor (`js/self-audit.js`), SVG risk chart, and 1-click guided demo isolated inside an ephemeral memory sandbox so visitor `localStorage` is never overwritten.
- **Open-Source Governance & CI:**
  - Full Apache License 2.0 text in `LICENSE`, plus `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, GitHub Actions test workflow, and Issue/PR templates.

### Fixed
- **Allergens (`#3`):** Flag EU Annex II derived allergen ingredients `surimi` (fish), `marzipan` (tree nuts), and `tempeh` (soy) in both targeted audits and default bridge lookups.
- **False Positives:** Ignore negated allergen phrases (`gluten-free`, `peanut-free`, `dairy-free`, etc.) and non-dairy botanical compounds (`cocoa butter`, `coconut cream`, `almond milk`, `cream of tartar`) while still detecting real allergens like peanuts and tree nuts.
- **Recall Evidence & Outages:** Propagate openFDA recall outages (`UNAVAILABLE_ERROR`) into audits and sealed dossier snapshots, and classify ongoing same-brand recalls as `BRAND_RECALL_ADVISORY` until product evidence matches (`PRODUCT_RECALL_MATCH`).
- **E-Number Matching:** Support `E171` / `E 171` / `E-171` variants without matching unrelated sub-codes (e.g., `E150a`).
- **Bridge Discovery (`#1`):** Inline literal `callerOrigins: ["*"]` in `bridge/bridge-actions.js` for static directory crawler compatibility.
- **Demo Persistence:** Isolate the 1-Click Judge Demo in an ephemeral memory sandbox and cleanly reset demo UI state on exit.

### Security
- Eliminated untrusted `innerHTML` interpolation in `<pantryguard-badge>` (`pantryguard-badge.js`).
- Strictly sanitized openFDA recall search inputs against Lucene query syntax injection.
- Hardened prompt-override refusal rules and verified saved signing-session chain integrity and catalog digest consistency.

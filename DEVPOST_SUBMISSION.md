# Devpost Submission Kit — PantryGuard Desk

- **Hackathon:** The Open Agentic Web Challenge (Cognizant AI Lab, Mozilla, MIT Media Lab NANDA, AWS)
- **Devpost URL:** https://cognizant-agenticweb.devpost.com/
- **Deadline:** January 11, 2027 (8:00 AM PT)
- **Prize Pool:** $10,000 USD Cash (1st: $5,000 / 2nd: $3,000 / 3rd: $2,000) + Mozilla Otari Credits
- **Live Website URL:** https://taffy92.github.io/pantryguard-desk/
- **Published Network URL:** https://taffy92.github.io/pantryguard-desk/pantryguard_desk
- **Open-Source Repo URL:** https://github.com/Taffy92/pantryguard-desk

---

## 1. Copy-Paste Fields for Devpost

### Project Title
`PantryGuard Desk`

### Tagline (max 100 chars)
`Privacy-first food allergen, additive & live FDA recall Open Agentic Website with ECDSA receipts.`

### Built With
`javascript`, `html5`, `css3`, `neuro-san`, `open-agentic-web`, `web-crypto-api`, `open-food-facts-api`, `openfda-api`, `web-components`, `github-pages`

### Project Description (Copy-Paste into Devpost "About the project")

#### Inspiration
Every day, families managing severe food allergies, celiac disease, or infant/pregnancy nutrition have to decipher dense ingredient labels, ambiguous E-number additives, and scattered U.S. FDA food recall notices. Existing AI food-scanner apps force users to upload personal health profiles to closed cloud servers and often hallucinate "safe" verdicts. We built **PantryGuard Desk** on the **Open Agentic Web (MVP Profile 0.3)** so families get live, deterministic food safety screening directly in their browser — keeping household health data strictly local while letting open web agents collaborate across origins.

#### What it does
- **Zero-Key Live Workbench:** Works immediately with zero AI API key. Visitors scan or type any packaged food barcode (e.g., `3017620422003` Nutella, `0044000032029` Oreo, `5000112637922` Coca-Cola Zero) or paste raw ingredients to query **Open Food Facts API v2** (3M+ global foods) and **U.S. FDA openFDA Food Enforcement** live via CORS.
- **Code Decides, AI Explains:** Deterministic JavaScript (`js/audit-engine.js`) evaluates FDA Big-9 + EU-14 allergens, trace tags, 12 EFSA/FDA caution-list additives (E171, Red 40, Red 3, Potassium Bromate, Sodium Nitrite, Aspartame, BHA/BHT, etc.), NOVA 1–4 ultra-processing, and Class I/II/III FDA recalls. It outputs conservative, evidence-backed verdicts (`ACTIVE_FDA_RECALL` → `ALLERGEN_DETECTED` → `ALLERGEN_TRACE_WARNING` → `CAUTION_ADDITIVES_OR_NOVA` → `NO_MATCH_FOUND`) and never claims a food is "100% safe."
- **Deny-by-Default `sly_data` Vault + Active Egress PII Firewall:** Household member names and medical notes stay strictly inside browser-local `sly_data` and are omitted from tool responses. Before any cross-origin peer Consent Card opens, `scanOutboundForPii()` blocks emails, phone numbers, government IDs, and saved household names from leaving the tab.
- **Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Dossiers:** Sealing a pantry watchlist (`website_seal_safety_dossier`, `effect: "irreversible"`) requires optimistic `expectedVersion` validation and a custom confirmation dialog, producing a verifiable JSON dossier with built-in **1-byte tamper detection**.
- **Two-Way Cross-Origin Interoperability:**
  - **Calls live peer [RecallDesk](https://webinstudio-plugins.github.io/recalldesk/):** Delegates non-food federal recalls (drugs, devices, baby gear, consumer products, vehicles) after an explicit Consent Card.
  - **Callable by any peer (`callerOrigins: ["*"]`):** Exposes 4 public read-only actions (`get_desk_state`, `lookup_food_product`, `audit_ingredients`, `check_fda_food_recalls`) via `bridge/action-bridge.html` with zero access to private household state.
- **1-Line Embeddable `<pantryguard-badge>` Web Component:** Any recipe or grocery website can embed live Nutri-Score, NOVA, and allergen checks in one HTML tag.

#### How we built it
We authored the canonical 2-agent Neuro SAN network (`pantryguard_assistant` + `food_safety_specialist`) in `pantryguard_desk.hocon`, compiled and validated all MVP Profile 0.3 artifacts (`pantryguard_desk.network.json`, `agent-manifest.json`, `agent-mcp.json`, `.well-known/nsdeploy.json`, `bridge/action-bridge.html`) using Cognizant's official `build_network.mjs --check` (0 errors, 0 warnings), embedded the unmodified browser `runtime/`, verified live cross-origin discoverability with `check_partner.mjs`, and wrote a 7-test automated Node.js suite covering deterministic audits, PII egress blocking, optimistic version checks, and ECDSA P-256 1-byte tamper detection.

#### Challenges we ran into
Ensuring that the same deterministic audit logic runs identically in three environments — the interactive page, the hidden cross-origin Action Bridge iframe (which has no DOM and no access to visitor state), and Node.js automated tests — while maintaining strict `sly_data` isolation and zero-warning compliance with `build_network.mjs --check`.

#### Accomplishments that we're proud of
- **Zero-key immediate utility** backed by two live public CORS APIs (Open Food Facts + U.S. FDA openFDA), plus full BYOK / Mozilla Otari 2-agent orchestration.
- **Cryptographic accountability** in plain browser JavaScript via Web Crypto ECDSA P-256 + SHA-256 hash chaining with an interactive 1-byte tamper simulator.
- **Verified live two-way interoperability** with RecallDesk and any external Open Agentic Website.

---

## 2. 90-Second Demo Video Script (Under 2 Minutes — Required for Devpost)

Record your screen at `https://taffy92.github.io/pantryguard-desk/` (OBS / Windows Snipping Tool / Loom) and upload publicly to YouTube:

- **[0:00–0:15] Hook:** "Hi, I'm presenting **PantryGuard Desk** — a privacy-first food allergen, additive, and live U.S. FDA recall Open Agentic Website built to MVP Profile 0.3. Everything runs 100% in your browser, with zero server backend and zero API key needed for the core workbench."
- **[0:15–0:35] Privacy Vault + Live Barcode Audit:** (Show Step 1, toggle Peanuts/Tree Nuts/Milk, type a sample name in Private Vault, click Save Local Vault.) "Your household allergy profile and private notes stay in browser-local `sly_data`. Now let's audit Nutella (`3017620422003`) live from Open Food Facts and openFDA." (Click the Nutella sample button -> show `ALLERGEN_DETECTED` verdict, verbatim matched tags, NOVA 4, and FDA check.)
- **[0:35–0:55] Watchlist + Cryptographic ECDSA P-256 Dossier + 1-Byte Tamper Test:** (Click "+ Save to Pantry Watchlist", then click "Seal ECDSA P-256 Dossier".) "Now we seal a tamper-evident ECDSA P-256 + SHA-256 safety dossier. Clicking Verify Signature passes; clicking Simulate 1-Byte Tamper immediately catches a 1-byte modification."
- **[0:55–1:15] 2-Agent Runtime + Cross-Origin Interop + Embeddable Badge:** (Scroll to `<pantryguard-badge>` and the `#assistant` section.) "Any website can embed live allergen checks with one `<pantryguard-badge>` tag. Below, our 2-agent Neuro SAN network (`pantryguard_assistant` + `food_safety_specialist`) runs on the visitor's own Mozilla Otari or OpenRouter key, calls RecallDesk across origins after a Consent Card with an active PII firewall, and exposes 4 public read-only actions to any peer via our Action Bridge."
- **[1:15–1:30] Close:** "PantryGuard Desk is 100% open-source under Apache-2.0 and live on GitHub Pages. Thanks for watching!"

---

## 3. Optional Bonus: Directory Listing PR Row (`cognizant-ai-labs/agentic-web/docs/agentic_websites.md`)

```markdown
|https://taffy92.github.io/pantryguard-desk/|PantryGuard Desk|Privacy-first 2-agent food allergen, EFSA/FDA caution additive, and live U.S. FDA food recall desk (MVP Profile 0.3, zero-key live workbench + optional BYOK): queries Open Food Facts API v2 and openFDA directly in the browser, keeps household names and medical notes inside browser-local `sly_data` with an active Egress PII Firewall, seals Web Crypto ECDSA P-256 + SHA-256 hash-chained safety dossiers with 1-byte tamper detection behind an explicit confirmation dialog, calls RecallDesk across origins after a Consent Card, and ships a 1-line `<pantryguard-badge>` Web Component. Callable by any peer via its action bridge sharing 4 public read-only food safety actions (`callerOrigins: ["*"]`). Open source (Apache-2.0): https://github.com/Taffy92/pantryguard-desk| Taffy92 | [Link](https://taffy92.github.io/pantryguard-desk/pantryguard_desk.network.json) |
```

# Devpost V2 Update Copy-Paste Pack — PantryGuard Desk + AdditiveAtlas

- **Edit Page URL (already open in browser):** https://devpost.com/submit-to/32026-open-agentic-web-challenge/manage/submissions/1339844-pantryguard-desk/project_details/edit

## Additional Try-it-out Links to Add
- `https://taffy92.github.io/additive-atlas/`
- `https://github.com/Taffy92/additive-atlas`

## 3 New V2 Screenshots to Add to Image Gallery
- `f:\Antigravity Money\pantryguard-desk\media\05-v2-svg-risk-audit.png`
- `f:\Antigravity Money\pantryguard-desk\media\06-v2-12-check-self-audit.png`
- `f:\Antigravity Money\pantryguard-desk\media\07-additive-atlas-peer.png`

## About the project (Markdown — Copy-Paste)

```markdown
## Inspiration
Families managing severe food allergies, celiac disease, or infant nutrition must decode dense ingredient labels, conflicting EU vs. U.S. additive bans, and scattered U.S. FDA food recalls. Existing AI food-scanner apps upload personal health profiles to closed cloud servers and often hallucinate "safe" verdicts. We built **PantryGuard Desk** and its independent paired peer oracle **AdditiveAtlas** on the **Open Agentic Web (MVP Profile 0.3)** so households get live, deterministic food safety screening directly in their browser—keeping private health data strictly local while agents collaborate across public sites with cryptographic integrity checks.

## What it does
- **Zero-Key Live Workbench + 1-Click Guided Judge Demo:** Works immediately with zero AI API key. Click **▶ Run 1-Click Judge Demo** to run the full end-to-end flow automatically: browser-local `sly_data` privacy vault → live **Open Food Facts API v2** (3M+ global foods) & **U.S. FDA openFDA Food Enforcement** audit → interactive **SVG 4-axis risk breakdown** → versioned watchlist → **ECDSA P-256** cryptographic dossier sealing → **12/12 live MVP Profile 0.3 self-audit**.
- **Code Decides, AI Explains:** Deterministic JavaScript (`js/audit-engine.js`) screens FDA Big-9 + EU-14 allergens, trace tags, caution additives, NOVA 1-4 processing, and Class I/II/III FDA recalls, outputting conservative verdicts (`ACTIVE_FDA_RECALL` → `ALLERGEN_DETECTED` → `ALLERGEN_TRACE_WARNING` → `CAUTION_ADDITIVES_OR_NOVA` → `NO_MATCH_FOUND`) and never claiming a food is "100% safe."
- **Deny-by-Default `sly_data` Vault + Active Egress PII Firewall:** Household member names and medical notes stay strictly inside browser-local `sly_data` and never enter tool outputs. Before any cross-origin peer Consent Card opens, `scanOutboundForPii()` blocks emails, phone numbers, government IDs, and saved household names from leaving the tab.
- **Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Dossiers:** Sealing a pantry watchlist (`website_seal_safety_dossier`, `effect: "irreversible"`) requires optimistic `expectedVersion` validation and a custom confirmation dialog, producing a verifiable JSON dossier with interactive **1-byte tamper detection**.
- **Three-Site Federated Interoperability & SHA-256 Peer Pinning:**
  - **Paired Peer #1 — [AdditiveAtlas](https://taffy92.github.io/additive-atlas/) (`additive_atlas`):** Independent MVP Profile 0.3 food additive regulatory oracle comparing EU/EFSA, U.S./FDA, California AB 418/AB 2316/Prop 65, and WHO/IARC/JECFA across 28 regulated additives. PantryGuard Desk fetches `catalog.json` + `catalog.sha256.json` live via CORS and verifies SHA-256 integrity in-browser (fail-closed on 1-byte tampering). Both sites link bidirectionally!
  - **Live Peer #2 — [RecallDesk](https://webinstudio-plugins.github.io/recalldesk/) (`recall_desk`):** Delegates non-food federal recalls (drugs, devices, baby gear, consumer products, vehicles) after an explicit Consent Card.
  - **Callable by Any Peer (`callerOrigins: ["*"]`):** Both PantryGuard Desk and AdditiveAtlas share 4 public read-only actions each via `bridge/action-bridge.html`.
- **12-Check Live MVP Profile 0.3 Self-Auditor & 1-Line `<pantryguard-badge>` Web Component:** Any judge can verify all 12 protocol, security, cryptographic, and live peer checks in one click, and any grocery/recipe website can embed live screening with one `<pantryguard-badge>` tag.

## How we built it
We authored canonical Neuro SAN networks in `pantryguard_desk.hocon` (2 agents: `pantryguard_assistant` + `food_safety_specialist`) and `additive_atlas.hocon` (`additive_atlas_oracle`), compiled and validated both sites with Cognizant's official `build_network.mjs --check` (0 errors, 0 warnings), verified live HTTPS cross-site discoverability for both networks with `check_partner.mjs`, embedded the unmodified browser `runtime/`, and wrote automated Node.js test suites (11/11 passing across both repos) plus a live 12/12 production browser self-auditor.

## Accomplishments that we're proud of
- **Already merged into the official Open Agentic Web directory:** PantryGuard Desk was merged in [cognizant-ai-labs/agentic-web#163](https://github.com/cognizant-ai-labs/agentic-web/pull/163), with paired peer AdditiveAtlas submitted in [#167](https://github.com/cognizant-ai-labs/agentic-web/pull/167).
- **12/12 Live Production Checks Passing:** Verified end-to-end on GitHub Pages HTTPS with zero backend and zero required API key.
- **Cryptographic end-to-end accountability:** Both outbound peer data (AdditiveAtlas SHA-256 catalog pin) and user receipts (ECDSA P-256 + SHA-256 hash chain) fail closed on a single-byte modification.

## Links
- **Live Site #1 (PantryGuard Desk):** https://taffy92.github.io/pantryguard-desk/
- **Live Peer #2 (AdditiveAtlas Regulatory Oracle):** https://taffy92.github.io/additive-atlas/
- **PantryGuard Repo (Apache-2.0):** https://github.com/Taffy92/pantryguard-desk
- **AdditiveAtlas Repo (Apache-2.0):** https://github.com/Taffy92/additive-atlas
- **Official Directory PRs:** #163 (Merged) & #167
- **Demo Video (YouTube):** https://youtu.be/-0hEyYSo0zc
```

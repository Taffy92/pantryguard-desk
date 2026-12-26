# Contributing to PantryGuard Desk

Thank you for helping improve **PantryGuard Desk**! Whether you are reporting a missing allergen derivative, fixing a false positive, strengthening security boundaries, or improving Open Agentic Web interoperability, we welcome well-tested contributions.

## Development Setup

PantryGuard Desk is a zero-build, zero-dependency browser-native ES module project tested with Node.js's built-in test runner.

### Prerequisites
- **Node.js 22+** (uses `node:test`, `node:assert/strict`, Web Crypto API, and `fetch`)
- Any static HTTP server for local browser testing

### Run Locally & Test

```bash
# Clone your fork
git clone https://github.com/<your-username>/pantryguard-desk.git
cd pantryguard-desk

# Run the automated unit & regression test suite
node --test "tests/*.test.mjs"

# Serve the static bundle locally
npx serve -s . -l 8080
```

Then open `http://localhost:8080` and optionally click **Run Live 12-Check Audit** or **Run 1-Click Judge Demo** to verify all MVP Profile 0.3 checks in the browser.

## Core Design & Safety Invariants

Before opening a pull request, make sure your change preserves all project invariants:

1. **Deterministic Safety Engine (`js/audit-engine.js`, `js/safety-data.js`)**
   - Allergen matches, trace warnings, caution additives, NOVA groups, and FDA recall verdicts are computed deterministically in pure, zero-DOM JavaScript — never delegated to an LLM.
   - Verdicts must remain conservative: never claim a food is "100% safe" or replace physical label inspection.
   - Negated allergen phrases (e.g., `peanut-free`, `dairy-free`) and non-dairy botanical compounds (e.g., `cocoa butter`, `coconut cream`, `almond milk`) must not trigger false positives.
2. **Strict PII Isolation (`js/pantry-store.js`, `js/audit-engine.js`)**
   - Household member names and private medical notes belong strictly in browser-local `sly_data` and must never appear in tool outputs or cross-origin bridge payloads.
   - Outbound cross-origin queries and public attestations must pass through `scanOutboundForPii()`.
3. **Cryptographic Integrity & Ephemeral Demo Sandbox (`js/crypto-receipt.js`, `js/pantry-store.js`)**
   - `seal_safety_dossier` must require optimistic `expectedVersion` validation and produce ECDSA P-256 + SHA-256 hash-chained receipts with 1-byte tamper detection.
   - Demo mode must remain isolated in an ephemeral memory sandbox so visitor `localStorage` is never overwritten.
4. **Safe DOM & Query Handling (`pantryguard-badge.js`, `js/audit-engine.js`)**
   - Never interpolate untrusted product, brand, or recall strings into `innerHTML`. Use `textContent` and DOM APIs.
   - Sanitize all external openFDA query inputs against Lucene syntax injection.
5. **Open Agentic Web Compatibility (`agent-manifest.json`, `bridge/bridge-actions.js`, `runtime/`)**
   - Keep `callerOrigins: ["*"]` as an inline array literal in `bridge/bridge-actions.js` for static directory crawler compatibility.
   - Do not modify vendored files under `runtime/` unless upgrading the upstream Open Agentic Web browser runtime as a dedicated PR.

## Common Contribution Workflows

### Adding Missing Allergen Keywords or Additives
1. Update the relevant entry in `js/safety-data.js` (keeping FDA Big 9 + EU Annex II 14 allergen groups consistent).
2. Add a targeted regression test in `tests/pantryguard.test.mjs` covering both positive detection (including default bridge calls with no `userAllergens`) and any negated/false-positive edge cases.
3. Run `node --test "tests/*.test.mjs"` and confirm all tests pass.

### Updating Actions or Manifests
- If you add or change site actions (`site-actions.js`) or bridge actions (`bridge/bridge-actions.js`), keep `agent-manifest.json`, `bridge/agent-manifest.json`, and `tests/pantryguard.test.mjs` in sync.

## Commit & Pull Request Guidelines

- Use [Conventional Commits](https://www.conventionalcommits.org/) where practical:
  - `feat(allergens): ...`
  - `fix(bridge): ...`
  - `security: ...`
  - `docs: ...`
  - `test: ...`
- Keep PRs focused on a single bug fix, safety rule, or feature.
- Include reproduction steps or ingredient examples when fixing allergen/additive/recall matching bugs.
- Reference related issues (e.g., `closes #3`).

## License

By contributing to PantryGuard Desk, you agree that your contributions will be licensed under the [Apache License 2.0](LICENSE).

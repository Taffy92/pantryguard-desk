# Security Policy

PantryGuard Desk handles sensitive household allergy profiles locally in the browser and interacts with external food-safety feeds and cross-origin Open Agentic Web peers. We take security, privacy, and food-safety accuracy issues seriously.

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `1.0.x` (`main`) | Yes |
| `< 1.0.0` | No — please upgrade to the latest release |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub Issues.**

Instead, report them privately using either of the following channels:

1. **GitHub Private Vulnerability Reporting (Preferred):**  
   Open a private advisory at `https://github.com/Taffy92/pantryguard-desk/security/advisories/new`.
2. **Direct Maintainer Email:**  
   Send a report to `xtf116622@gmail.com` with the subject prefix `[SECURITY] PantryGuard Desk: <short summary>`.

### What to Include
- Affected file(s), component, or action name (e.g., `pantryguard-badge.js`, `js/audit-engine.js`, `bridge/bridge-actions.js`)
- Step-by-step reproduction instructions or minimal proof-of-concept input
- Expected vs. actual behavior and potential security/privacy impact
- Any suggested fix or mitigation (optional)

### Response Timeline
- **Acknowledgement:** within 48 hours
- **Initial triage & severity assessment:** within 7 days
- **Fix & coordinated disclosure:** we will work with you to verify the fix, add a regression test, publish a release/advisory, and credit you (unless you prefer to remain anonymous).

## Security Model & Trust Boundaries

Understanding what PantryGuard Desk enforces — and its explicit limits — helps separate genuine vulnerabilities from intentional design boundaries:

### Enforced Guarantees (In Scope for Security Reports)
- **Browser-local PII isolation:** Household member names and private medical notes stored in `sly_data` must never leak into `website_*` tool outputs, cross-origin bridge responses, or sealed public attestations.
- **Active Egress PII Firewall:** `scanOutboundForPii()` blocks emails, phone numbers, government ID patterns, and saved household names from leaving the tab in cross-origin peer calls or public attestations.
- **DOM XSS prevention:** Untrusted external API fields (Open Food Facts, openFDA, peer responses) must never be interpolated into `innerHTML` or unsafe DOM sinks, including inside `<pantryguard-badge>`.
- **Query injection hardening:** External openFDA queries are sanitized to strip Lucene syntax operators before constructing search requests.
- **Cryptographic dossier tamper detection:** Web Crypto ECDSA P-256 signatures + SHA-256 hash chaining detect 1-byte payload tampering, chain gaps, reordered seals, and mixed public keys within a signing session.
- **Irreversible action gating:** `website_seal_safety_dossier` requires optimistic `expectedVersion` checks and explicit human confirmation; `issue_public_safety_attestation` runs only after explicit visitor confirmation and rejects PII.
- **Closed peer allowlist:** `agent-manifest.json` enforces `peer_policy.mode = "closed"` with an explicit `allowed_peers` allowlist and visitor Consent Cards.

### Explicit Non-Goals & Known Limitations
- **Self-generated browser keys (no CA attestation):** Dossier signing keys are generated locally in the visitor's browser and verify content integrity and session chain continuity — they do not provide external Certificate Authority identity attestation.
- **Same-origin catalog digest checks:** Checking the AdditiveAtlas catalog against a digest published on the same origin detects drift/corruption against the published snapshot but does not independently authenticate the upstream publisher.
- **Public Action Bridge (`callerOrigins: ["*"]`):** The 5 bridge actions in `bridge/bridge-actions.js` are intentionally callable by any Open Agentic Website by specification. They have zero access to any visitor's private household vault or `localStorage`, and `issue_public_safety_attestation` requires explicit visitor confirmation.
- **Assistive food-safety tool (not medical advice):** Deterministic screening depends on third-party label and recall databases (Open Food Facts, U.S. FDA openFDA) which may be incomplete or temporarily unavailable. PantryGuard Desk never guarantees a food is allergen-free and does not replace reading the physical package label or consulting a clinician.

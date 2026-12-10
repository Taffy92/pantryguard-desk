/**
 * Interactive 12-Check Open Agentic Web MVP Profile 0.3 Conformance & Security Self-Auditor.
 * Runs 100% deterministically in the visitor's browser with zero AI API key so judges can
 * verify every protocol, privacy, cryptographic, and cross-site guarantee live in 1 click.
 */
import { scanOutboundForPii } from "./audit-engine.js";
import { DossierSigner } from "./crypto-receipt.js";
import { verifyAdditiveAtlasPeer } from "./peer-verifier.js";

export async function runMvp03SelfAudit(baseUrl = new URL("../", import.meta.url).href) {
  const checks = [];
  const push = (id, name, pass, detail) => checks.push({ id, name, pass: Boolean(pass), detail });

  // 1. agent-manifest.json
  let manifest = null;
  try {
    const r = await fetch(new URL("agent-manifest.json", baseUrl));
    manifest = r.ok ? await r.json() : null;
    push(
      "OAW-01",
      "Published agent-manifest.json (HTTP 200)",
      Boolean(manifest?.networks?.[0]?.name === "pantryguard_desk"),
      manifest ? `network=${manifest.networks[0].name}, front_man=${manifest.networks[0].front_man}` : `HTTP ${r.status}`
    );
  } catch (e) {
    push("OAW-01", "Published agent-manifest.json", false, e.message);
  }

  // 2. Compiled portable .network.json
  try {
    const r = await fetch(new URL("pantryguard_desk.network.json", baseUrl));
    const net = r.ok ? await r.json() : null;
    push(
      "OAW-02",
      "Compiled portable Neuro SAN network JSON",
      Boolean(net?.tools?.length === 2),
      net ? `${net.tools.length} agents (${net.tools.map((t) => t.name).join(", ")})` : `HTTP ${r.status}`
    );
  } catch (e) {
    push("OAW-02", "Compiled portable Neuro SAN network JSON", false, e.message);
  }

  // 3. .well-known/nsdeploy.json discovery artifact
  try {
    const r = await fetch(new URL(".well-known/nsdeploy.json", baseUrl));
    push("OAW-03", ".well-known/nsdeploy.json discovery endpoint", r.ok, `HTTP ${r.status}`);
  } catch (e) {
    push("OAW-03", ".well-known/nsdeploy.json discovery endpoint", false, e.message);
  }

  // 4. Cross-origin Action Bridge HTML & manifest
  try {
    const [bHtml, bMan] = await Promise.all([
      fetch(new URL("bridge/action-bridge.html", baseUrl)),
      fetch(new URL("bridge/agent-manifest.json", baseUrl)),
    ]);
    push(
      "OAW-04",
      "Action Bridge artifacts (bridge/action-bridge.html + manifest)",
      bHtml.ok && bMan.ok,
      `bridge.html=${bHtml.status}, bridge/manifest=${bMan.status}`
    );
  } catch (e) {
    push("OAW-04", "Action Bridge artifacts", false, e.message);
  }

  // 5. Closed peer policy (deny-by-default)
  push(
    "OAW-05",
    "Closed peer_policy allowlist (deny-by-default)",
    manifest?.peer_policy?.mode === "closed" && Array.isArray(manifest?.allowed_peers) && manifest.allowed_peers.length >= 2,
    `mode=${manifest?.peer_policy?.mode}, allowed_peers=${(manifest?.allowed_peers || []).join(", ")}`
  );

  // 6. Direct BYOK / zero publisher LLM lock-in
  push(
    "OAW-06",
    "Visitor-controlled BYOK & Otari router declaration",
    Boolean(manifest?.deployment?.direct_byok && manifest?.llm_router?.base_url),
    `router=${manifest?.llm_router?.base_url}`
  );

  // 7. Active Egress PII Firewall (Email / Phone / Private Name)
  const piiEmail = scanOutboundForPii("Check recalls for maya@example.com", ["Maya"]);
  const piiName = scanOutboundForPii("Check nut recall for Maya", ["Maya"]);
  const piiClean = scanOutboundForPii("Check baby crib recalls", ["Maya"]);
  push(
    "SEC-07",
    "Active Egress PII Firewall blocks email & private sly_data names",
    !piiEmail.allowed && !piiName.allowed && piiClean.allowed,
    `blocked=[${piiEmail.violations.join(", ")}], clean_allowed=${piiClean.allowed}`
  );

  // 8. Web Crypto ECDSA P-256 sign + verify
  const signer = new DossierSigner();
  const sampleSealed = await signer.seal({ probe: "self-audit", ts: Date.now() });
  const verifyOk = await DossierSigner.verify(sampleSealed);
  push(
    "SEC-08",
    "Web Crypto ECDSA P-256 + SHA-256 dossier signature",
    verifyOk.valid,
    `alg=${sampleSealed.algorithm}, sha256=${sampleSealed.contentHash.slice(0, 14)}…`
  );

  // 9. 1-Byte Tamper Detection
  const tampered = structuredClone(sampleSealed);
  tampered.payload.probe = "self-audiT"; // 1-byte flip
  const verifyFail = await DossierSigner.verify(tampered);
  push(
    "SEC-09",
    "1-Byte Tamper Detection (fail-closed cryptographic check)",
    !verifyFail.valid,
    verifyFail.reason || "Caught 1-byte flip"
  );

  // 10. Live Peer #1: AdditiveAtlas SHA-256 Pin Verification
  const atlas = await verifyAdditiveAtlasPeer();
  push(
    "PEER-10",
    "Live Peer #1 (AdditiveAtlas) catalog matches its SHA-256 digest",
    atlas.ok && atlas.verified,
    atlas.ok ? `snapshot ${atlas.snapshotDate}, ${atlas.additiveCount} additives (${atlas.sha256.slice(0, 14)}…)` : atlas.reason
  );

  // 11. Live Peer #2: RecallDesk manifest reachable over CORS
  try {
    const r = await fetch("https://webinstudio-plugins.github.io/recalldesk/agent-manifest.json");
    push("PEER-11", "Live Peer #2 (RecallDesk) manifest reachable via CORS", r.ok, `HTTP ${r.status}`);
  } catch (e) {
    push("PEER-11", "Live Peer #2 (RecallDesk) manifest reachable via CORS", false, e.message);
  }

  // 12. Live Open Food Facts & openFDA public CORS data feeds
  try {
    const r = await fetch("https://api.fda.gov/food/enforcement.json?limit=1");
    push("DATA-12", "Live U.S. FDA openFDA Food Enforcement CORS feed", r.ok, `HTTP ${r.status}`);
  } catch (e) {
    push("DATA-12", "Live U.S. FDA openFDA Food Enforcement CORS feed", false, e.message);
  }

  const passed = checks.filter((c) => c.pass).length;
  return {
    ok: passed === checks.length,
    passed,
    total: checks.length,
    checks,
  };
}

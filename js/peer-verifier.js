/**
 * Checks the published AdditiveAtlas catalog against its digest from the same origin.
 * Fetches AdditiveAtlas's public catalog.json and catalog.sha256.json over HTTPS CORS,
 * recomputes SHA-256 locally with Web Crypto, and fails closed on any 1-byte mismatch.
 */
import { sha256Hex } from "./crypto-receipt.js";

export const ADDITIVE_ATLAS_BASE = "https://taffy92.github.io/additive-atlas/";

export async function verifyAdditiveAtlasPeer(fetchFn = globalThis.fetch) {
  const catalogUrl = `${ADDITIVE_ATLAS_BASE}data/catalog.json`;
  const pinUrl = `${ADDITIVE_ATLAS_BASE}data/catalog.sha256.json`;
  try {
    const [catRes, pinRes] = await Promise.all([
      fetchFn(catalogUrl, { headers: { Accept: "application/json" } }),
      fetchFn(pinUrl, { headers: { Accept: "application/json" } }),
    ]);
    if (!catRes.ok || !pinRes.ok) {
      return {
        ok: false,
        verified: false,
        reason: `Peer returned HTTP ${catRes.status}/${pinRes.status}`,
      };
    }
    const rawCatalog = await catRes.text();
    const pin = await pinRes.json();
    const computedSha256 = await sha256Hex(rawCatalog);
    if (computedSha256 !== pin.sha256) {
      return {
        ok: false,
        verified: false,
        reason: `Fail-closed: catalog/digest mismatch (expected ${pin.sha256}, computed ${computedSha256})`,
      };
    }
    const catalog = JSON.parse(rawCatalog);
    return {
      ok: true,
      verified: true,
      verificationScope: "SAME_ORIGIN_DIGEST",
      snapshotDate: catalog.updated,
      peerName: "AdditiveAtlas",
      peerUrl: ADDITIVE_ATLAS_BASE,
      sha256: computedSha256,
      additiveCount: catalog.additives.length,
      divergentCount: catalog.additives.filter((a) => a.divergence).length,
      catalog,
    };
  } catch (err) {
    return {
      ok: false,
      verified: false,
      reason: `Could not reach AdditiveAtlas peer: ${err?.message || "network error"}`,
    };
  }
}

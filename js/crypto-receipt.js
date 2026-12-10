/**
 * Web Crypto ECDSA P-256 + SHA-256 Hash-Chained Safety Dossier Sealer & Verifier.
 * Runs 100% locally in the visitor's browser (and in Node 22+ tests via globalThis.crypto.subtle).
 * Provides 1-byte tamper detection over every sealed PantryGuard Safety Dossier.
 */

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Deterministic canonical JSON serialization (sorted object keys recursively).
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return toHex(digest);
}

export class DossierSigner {
  constructor() {
    this.keyPair = null;
    this.publicJwk = null;
    this.chainHead = "0".repeat(64);
    this.sealQueue = Promise.resolve();
  }

  async ensureKeys() {
    if (this.keyPair) {
      return this.keyPair;
    }
    this.keyPair = await globalThis.crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    this.publicJwk = await globalThis.crypto.subtle.exportKey("jwk", this.keyPair.publicKey);
    return this.keyPair;
  }

  /**
   * Sign and hash-chain a PantryGuard safety dossier payload.
   */
  seal(payload) {
    const snapshot = structuredClone(payload);
    const current = this.sealQueue.then(() => this.sealNext(snapshot));
    this.sealQueue = current.catch(() => {});
    return current;
  }

  async sealNext(payload) {
    await this.ensureKeys();
    const sealedAt = new Date().toISOString();
    const record = {
      schema: "pantryguard-dossier/v1",
      sealedAt,
      previousHash: this.chainHead,
      payload,
    };
    const canonical = canonicalJson(record);
    const contentHash = await sha256Hex(canonical);
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      this.keyPair.privateKey,
      new TextEncoder().encode(canonical)
    );
    this.chainHead = contentHash;
    return {
      ...record,
      contentHash,
      signature: toBase64(sigBuf),
      algorithm: "ECDSA-P256-SHA256",
      publicKeyJwk: this.publicJwk,
    };
  }

  /**
   * Independently verify a sealed dossier's SHA-256 content hash and ECDSA P-256 signature.
   * Verifies the signed record with its embedded key. Identity needs a separate trust source.
   */
  static async verify(dossier) {
    if (!dossier || typeof dossier !== "object" || !dossier.publicKeyJwk || !dossier.signature) {
      return { valid: false, reason: "Missing cryptographic signature or public key." };
    }
    try {
      if (dossier.schema !== "pantryguard-dossier/v1" || dossier.algorithm !== "ECDSA-P256-SHA256" ||
          !/^[0-9a-f]{64}$/.test(dossier.previousHash ?? "")) {
        return { valid: false, reason: "Unknown dossier schema, signature algorithm, or previous hash." };
      }
      const record = {
        schema: dossier.schema,
        sealedAt: dossier.sealedAt,
        previousHash: dossier.previousHash,
        payload: dossier.payload,
      };
      const canonical = canonicalJson(record);
      const recomputedHash = await sha256Hex(canonical);
      if (recomputedHash !== dossier.contentHash) {
        return {
          valid: false,
          reason: "SHA-256 content hash mismatch (1-byte tamper detected).",
          recomputedHash,
          expectedHash: dossier.contentHash,
        };
      }
      const pubKey = await globalThis.crypto.subtle.importKey(
        "jwk",
        dossier.publicKeyJwk,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const sigOk = await globalThis.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        fromBase64(dossier.signature),
        new TextEncoder().encode(canonical)
      );
      if (!sigOk) {
        return { valid: false, reason: "ECDSA P-256 signature verification failed." };
      }
      const { kty, crv, x, y } = dossier.publicKeyJwk;
      const publicKeyFingerprint = await sha256Hex(canonicalJson({ kty, crv, x, y }));
      return {
        valid: true,
        publicKeyFingerprint,
        identityVerified: false,
        contentHash: recomputedHash,
        algorithm: dossier.algorithm,
        sealedAt: dossier.sealedAt,
      };
    } catch (err) {
      return { valid: false, reason: `Verification error: ${err?.message || "invalid dossier"}` };
    }
  }

  // The supplied records must be in issuance order (oldest first).
  static async verifyChain(dossiers) {
    if (!Array.isArray(dossiers) || !dossiers.length) return { valid: false, reason: "No dossiers supplied." };
    let previous = null;
    let fingerprint = null;
    for (const [index, dossier] of dossiers.entries()) {
      const check = await this.verify(dossier);
      if (!check.valid) return { valid: false, reason: `Record ${index + 1}: ${check.reason}` };
      if (previous !== null && dossier.previousHash !== previous) {
        return { valid: false, reason: `Record ${index + 1} does not link to its predecessor.` };
      }
      if (fingerprint !== null && fingerprint !== check.publicKeyFingerprint) {
        return { valid: false, reason: `Record ${index + 1} has a different public key.` };
      }
      previous = check.contentHash;
      fingerprint = check.publicKeyFingerprint;
    }
    return {
      valid: true,
      startsAtGenesis: dossiers[0].previousHash === "0".repeat(64),
      recordCount: dossiers.length,
      latestHash: previous,
      publicKeyFingerprint: fingerprint,
      identityVerified: false,
    };
  }
}

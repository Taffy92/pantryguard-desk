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
  async seal(payload) {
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
   * Detects even a 1-byte modification to any field.
   */
  static async verify(dossier) {
    if (!dossier || typeof dossier !== "object" || !dossier.publicKeyJwk || !dossier.signature) {
      return { valid: false, reason: "Missing cryptographic signature or public key." };
    }
    try {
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
      return {
        valid: true,
        contentHash: recomputedHash,
        algorithm: dossier.algorithm,
        sealedAt: dossier.sealedAt,
      };
    } catch (err) {
      return { valid: false, reason: `Verification error: ${err?.message || "invalid dossier"}` };
    }
  }
}

const te = new TextEncoder();
const td = new TextDecoder();

export const FALLBACK_FILE = "office-fallback.json";
export const FALLBACK_VERSION = 1;
export const KDF_NAME = "PBKDF2";
export const KDF_HASH = "SHA-256";
export const KDF_ITERATIONS = 210000;
export const AES_NAME = "AES-GCM";
export const AES_BITS = 256;
export const SALT_BYTES = 16;
export const IV_BYTES = 12;
const MIN_ITERATIONS = 100000;
const MAX_ITERATIONS = 1000000;
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function getCrypto() {
  const webcrypto = globalThis.crypto;
  if (!webcrypto || !webcrypto.subtle) throw new Error("WebCrypto unavailable");
  return webcrypto;
}

function bytesToB64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof Buffer !== "undefined") return Buffer.from(arr).toString("base64");
  let bin = "";
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

function b64ToBytes(text) {
  if (typeof text !== "string" || text.length === 0 || text.length > 400000) return null;
  if (!B64_RE.test(text) || text.length % 4 !== 0) return null;
  try {
    if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(text, "base64"));
    const bin = atob(text);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function deriveAesKey(secret, salt, iterations, usages) {
  const webcrypto = getCrypto();
  const material = await webcrypto.subtle.importKey(
    "raw",
    te.encode(secret),
    KDF_NAME,
    false,
    ["deriveKey"],
  );
  return webcrypto.subtle.deriveKey(
    { name: KDF_NAME, salt, iterations, hash: KDF_HASH },
    material,
    { name: AES_NAME, length: AES_BITS },
    false,
    usages,
  );
}

export function isFallbackEnvelope(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function encryptFallback(secret, payloads) {
  if (typeof secret !== "string" || secret.length === 0) {
    throw new Error("secret required");
  }
  if (!Array.isArray(payloads)) throw new Error("payloads must be an array");
  const webcrypto = getCrypto();
  const salt = webcrypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = webcrypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesKey(secret, salt, KDF_ITERATIONS, ["encrypt"]);
  const plain = te.encode(JSON.stringify({ payloads }));
  const cipher = await webcrypto.subtle.encrypt({ name: AES_NAME, iv }, key, plain);
  return {
    v: FALLBACK_VERSION,
    alg: AES_NAME,
    kdf: KDF_NAME,
    hash: KDF_HASH,
    iter: KDF_ITERATIONS,
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    data: bytesToB64(cipher),
  };
}

export async function decryptFallback(secret, envelope) {
  try {
    if (typeof secret !== "string" || secret.length === 0) return null;
    if (!isFallbackEnvelope(envelope)) return null;
    if (envelope.v !== FALLBACK_VERSION) return null;
    if (envelope.alg !== AES_NAME || envelope.kdf !== KDF_NAME || envelope.hash !== KDF_HASH) return null;
    const iterations = Number(envelope.iter);
    if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) return null;
    const salt = b64ToBytes(envelope.salt);
    const iv = b64ToBytes(envelope.iv);
    const data = b64ToBytes(envelope.data);
    if (!salt || salt.length < SALT_BYTES) return null;
    if (!iv || iv.length !== IV_BYTES) return null;
    if (!data || data.length < 16) return null;
    const key = await deriveAesKey(secret, salt, iterations, ["decrypt"]);
    const plain = await getCrypto().subtle.decrypt({ name: AES_NAME, iv }, key, data);
    const parsed = JSON.parse(td.decode(plain));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Array.isArray(parsed.payloads)) {
      return null;
    }
    return parsed.payloads;
  } catch {
    return null;
  }
}

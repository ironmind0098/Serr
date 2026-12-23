import type { EncryptedBackupFile } from "@/types/clinical";

const PBKDF2_ITERATIONS = 150_000;
const KEY_VERIFIER_PLAINTEXT = "SERR_ZERO_KNOWLEDGE_VAULT_OK_V1";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomSalt(): string {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return toBase64(salt);
}

export async function deriveAesKey(
  passphrase: string,
  saltBase64: string
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const saltBytes = fromBase64(saltBase64);

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptJson<T>(
  data: T,
  key: CryptoKey
): Promise<{ ciphertext: string; iv: string }> {
  const enc = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = enc.encode(JSON.stringify(data));

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    plaintext
  );

  return {
    ciphertext: toBase64(new Uint8Array(encryptedBuffer)),
    iv: toBase64(iv),
  };
}

export async function decryptJson<T>(
  ciphertextBase64: string,
  ivBase64: string,
  key: CryptoKey
): Promise<T> {
  const dec = new TextDecoder();
  const iv = fromBase64(ivBase64);
  const ciphertext = fromBase64(ciphertextBase64);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    ciphertext.buffer as ArrayBuffer
  );

  return JSON.parse(dec.decode(decryptedBuffer)) as T;
}

export async function createVaultVerifier(
  key: CryptoKey
): Promise<{ ciphertext: string; iv: string }> {
  return encryptJson({ check: KEY_VERIFIER_PLAINTEXT }, key);
}

export async function verifyVaultKey(
  verifier: { ciphertext: string; iv: string },
  key: CryptoKey
): Promise<boolean> {
  try {
    const result = await decryptJson<{ check: string }>(
      verifier.ciphertext,
      verifier.iv,
      key
    );
    return result.check === KEY_VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export async function createEncryptedBackup<T>(
  payload: T,
  passphrase: string
): Promise<EncryptedBackupFile> {
  const salt = generateRandomSalt();
  const key = await deriveAesKey(passphrase, salt);
  const { ciphertext, iv } = await encryptJson(payload, key);

  return {
    app: "serr-clinical",
    version: 1,
    exported_at: new Date().toISOString(),
    kdf: "PBKDF2-SHA256-150000",
    cipher: "AES-GCM-256",
    salt,
    iv,
    ciphertext,
  };
}

export async function openEncryptedBackup<T>(
  backup: EncryptedBackupFile,
  passphrase: string
): Promise<T> {
  if (backup.app !== "serr-clinical" || backup.version !== 1) {
    throw new Error("فرمت فایل پشتیبان معتبر نیست.");
  }
  const key = await deriveAesKey(passphrase, backup.salt);
  return decryptJson<T>(backup.ciphertext, backup.iv, key);
}

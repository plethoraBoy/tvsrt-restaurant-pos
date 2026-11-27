import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const MAGIC = "SKYVIEWPOS-BACKUP-v1\n";
const ALGORITHM = "aes-256-gcm";

/** Accept base64 (preferred), 64-char hex, or a passphrase that is hashed to 32 bytes. */
export function resolveEncryptionKey(raw) {
  if (!raw) throw new Error("BACKUP_ENCRYPTION_KEY is required");
  let key;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    const decoded = Buffer.from(raw, "base64");
    key = decoded.length === 32 ? decoded : createHash("sha256").update(raw).digest();
  }
  if (key.length !== 32) throw new Error("BACKUP_ENCRYPTION_KEY must resolve to 32 bytes");
  return key;
}

export function keyFingerprint(key) {
  return createHash("sha256").update(key).digest("hex").slice(0, 12);
}

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** Envelope: MAGIC + iv(12) + authTag(16) + ciphertext. */
export function encrypt(buffer, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from(MAGIC, "utf8"), iv, tag, ciphertext]);
}

export function decrypt(blob, key) {
  const magic = Buffer.from(MAGIC, "utf8");
  if (blob.length < magic.length + 28 || !blob.subarray(0, magic.length).equals(magic)) {
    throw new Error("Unrecognised backup envelope; wrong file or corrupted header");
  }
  let offset = magic.length;
  const iv = blob.subarray(offset, offset + 12);
  offset += 12;
  const tag = blob.subarray(offset, offset + 16);
  offset += 16;
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(blob.subarray(offset)), decipher.final()]);
}

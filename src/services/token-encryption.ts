import crypto from "node:crypto";
import { config } from "~/lib/config";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

function deriveKey(): Buffer {
  const secret = process.env.TOKEN_ENCRYPTION_SECRET || config.DATA_DIR;
  return crypto.scryptSync(secret, "deduction-finder-salt", 32);
}

export const TokenEncryptionService = {
  /**
   * Encrypt plaintext using AES-256-GCM.
   * Returns a base64-encoded string in the format: iv:authTag:ciphertext
   */
  encrypt(plaintext: string): string {
    const key = deriveKey();
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

    const encrypted = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const ivB64 = iv.toString("base64");
    const authTagB64 = authTag.toString("base64");
    const ciphertextB64 = encrypted.toString("base64");

    return `${ivB64}:${authTagB64}:${ciphertextB64}`;
  },

  /**
   * Decrypt a string previously encrypted with encrypt().
   * Expects base64-encoded iv:authTag:ciphertext format.
   */
  decrypt(encrypted: string): string {
    const parts = encrypted.split(":");
    if (parts.length !== 3) {
      throw new Error("Invalid encrypted token format");
    }

    const [ivB64, authTagB64, ciphertextB64] = parts;
    const key = deriveKey();
    const iv = Buffer.from(ivB64, "base64");
    const authTag = Buffer.from(authTagB64, "base64");
    const ciphertext = Buffer.from(ciphertextB64, "base64");

    if (authTag.length !== AUTH_TAG_LENGTH) {
      throw new Error("Invalid auth tag length");
    }

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    return decrypted.toString("utf8");
  },
} as const;

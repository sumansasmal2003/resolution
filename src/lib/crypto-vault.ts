import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ALGO = "aes-256-gcm";

function getKey(): Buffer {
  const raw =
    process.env.KYC_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    "servicehub-dev-kyc-encryption-secret";
  return createHash("sha256").update(raw).digest();
}

export function encryptSensitive(plainText: string): string {
  const clean = plainText.trim();
  if (!clean) return "";

  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(clean, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSensitive(cipherText: string): string {
  if (!cipherText || !cipherText.includes(":")) return "";
  try {
    const [ivHex, tagHex, dataHex] = cipherText.split(":");
    if (!ivHex || !tagHex || !dataHex) return "";

    const decipher = createDecipheriv(
      ALGO,
      getKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

export function maskAadhaar(aadhaar: string): {
  last4: string;
  masked: string;
} {
  const digits = aadhaar.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  return {
    last4,
    masked: last4 ? `XXXX-XXXX-${last4}` : "",
  };
}

export function maskPan(pan: string): string {
  const clean = pan.trim().toUpperCase();
  if (clean.length !== 10) return clean;
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

export function maskAccountNumber(accountNumber: string): {
  last4: string;
  masked: string;
} {
  const clean = accountNumber.replace(/\s+/g, "");
  const last4 = clean.slice(-4);
  return {
    last4,
    masked: last4 ? `••••••${last4}` : "",
  };
}

import crypto from "crypto";

export type EmailActionType = "checkin" | "fallback" | "snooze";

export interface EmailActionPayload {
  resolutionId: string;
  dateKey: string;
  action: EmailActionType;
  snoozeMinutes?: number;
  exp: number; // Unix timestamp in ms
}

function getSigningSecret(): string {
  const secret = process.env.EMAIL_ACTION_SECRET || process.env.CRON_SECRET;
  if (!secret) {
    throw new Error(
      "Missing EMAIL_ACTION_SECRET (or CRON_SECRET) in .env.local"
    );
  }
  return secret;
}

export function signEmailActionToken(
  payload: Omit<EmailActionPayload, "exp">,
  ttlHours = 24
): string {
  const fullPayload: EmailActionPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  };

  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString(
    "base64url"
  );
  const signature = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${signature}`;
}

export function verifyEmailActionToken(
  token: string
): EmailActionPayload | null {
  try {
    const [encoded, signature] = token.split(".");
    if (!encoded || !signature) return null;

    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encoded)
      .digest("base64url");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (
      sigBuf.length !== expBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expBuf)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as EmailActionPayload;

    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (!parsed.resolutionId || !parsed.dateKey || !parsed.action) return null;

    return parsed;
  } catch {
    return null;
  }
}

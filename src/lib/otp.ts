import { createHash, randomInt, timingSafeEqual } from "crypto";
import mongoose from "mongoose";
import { sendEmail } from "@/lib/mailer";
import { getPortalLabel } from "@/lib/portal";
import { OtpCode, type OtpPortal, type OtpPurpose } from "@/models/OtpCode";

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
export const OTP_MAX_ATTEMPTS = 5;

export function generateSixDigitOtp(): string {
  return randomInt(100000, 1000000).toString();
}

export function hashOtpCode(params: {
  email: string;
  portal: OtpPortal;
  purpose: OtpPurpose;
  otp: string;
}): string {
  const secret =
    process.env.OTP_SECRET ||
    process.env.JWT_SECRET ||
    "servicehub-dev-otp-secret";

  return createHash("sha256")
    .update(
      `${secret}:${params.portal}:${params.purpose}:${params.email.trim().toLowerCase()}:${params.otp.trim()}`
    )
    .digest("hex");
}

export function verifyOtpHash(
  storedHash: string,
  candidateHash: string
): boolean {
  const a = Buffer.from(storedHash, "hex");
  const b = Buffer.from(candidateHash, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function issueAndEmailOtp(params: {
  userId: mongoose.Types.ObjectId | string;
  name: string;
  email: string;
  portal: OtpPortal;
  purpose: OtpPurpose;
}): Promise<{ expiresAt: Date }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const otp = generateSixDigitOtp();
  const codeHash = hashOtpCode({
    email: normalizedEmail,
    portal: params.portal,
    purpose: params.purpose,
    otp,
  });
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Invalidate any previous unconsumed OTP for the same user/portal/purpose
  await OtpCode.deleteMany({
    email: normalizedEmail,
    portal: params.portal,
    purpose: params.purpose,
    consumedAt: null,
  });

  await OtpCode.create({
    userId: new mongoose.Types.ObjectId(params.userId),
    email: normalizedEmail,
    portal: params.portal,
    purpose: params.purpose,
    codeHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt,
    consumedAt: null,
  });

  const portalLabel = getPortalLabel(params.portal);
  const isVerify = params.purpose === "verify_email";

  await sendEmail({
    to: normalizedEmail,
    subject: isVerify
      ? `Verify your ${portalLabel} account · OTP ${otp}`
      : `Your ${portalLabel} sign-in code · OTP ${otp}`,
    heading: isVerify
      ? `Verify Your ${portalLabel} Email`
      : `Your One-Time Sign-In Code`,
    bodyHtml: `
      <p>Hi ${params.name},</p>
      <p>${
        isVerify
          ? `Thanks for registering on ServiceHub. Enter the verification code below to activate your <strong>${portalLabel}</strong> account:`
          : `Use the one-time code below to sign in to your <strong>${portalLabel}</strong> account:`
      }</p>
      <div style="margin: 20px 0; padding: 18px; background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 12px; text-align: center;">
        <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 28px; font-weight: 800; letter-spacing: 0.35em; color: #09090b;">${otp}</span>
      </div>
      <p style="font-size: 13px; color: #52525b;">This code expires in <strong>${OTP_EXPIRY_MINUTES} minutes</strong>. If you did not request this email, you can safely ignore it.</p>
    `,
  });

  return { expiresAt };
}

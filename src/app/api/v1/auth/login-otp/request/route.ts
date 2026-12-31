import { randomInt } from "crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { sendEmail } from "@/lib/mailer";
import { getPortalLabel } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes

const requestOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  portal: z.enum(["customer", "business", "technician", "admin"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, portal } = requestOtpSchema.parse(body);

    await connectDB();

    const user = await User.findOne({ email, portal }).select("+loginOtpSentAt");
    if (!user) {
      return fail(
        `No account found in the ${getPortalLabel(portal)} for this email.`,
        404
      );
    }

    if (user.status === "suspended") {
      return fail(
        "Your account has been suspended. Contact platform support.",
        403
      );
    }

    // Enforce 60-second resend cooldown
    if (user.loginOtpSentAt) {
      const elapsed = Date.now() - user.loginOtpSentAt.getTime();
      if (elapsed < COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
        return fail(
          `Please wait ${retryAfterSeconds}s before requesting another OTP.`,
          429,
          { retryAfterSeconds }
        );
      }
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = await hashPassword(otp);
    const now = new Date();

    user.loginOtpHash = otpHash;
    user.loginOtpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
    user.loginOtpSentAt = now;
    user.loginOtpAttempts = 0;
    await user.save();

    const portalLabel = getPortalLabel(portal);
    let devOtp: string | undefined;

    try {
      await sendEmail({
        to: user.email,
        subject: `${otp} is your ${portalLabel} sign-in code`,
        heading: `Sign in to ${portalLabel}`,
        bodyHtml: `
          <p>Hi ${user.name},</p>
          <p>Use the one-time login code below to sign in to your <strong>${portalLabel}</strong> account. This code expires in <strong>10 minutes</strong>.</p>
          <div style="margin: 24px 0; padding: 16px; background: #f4f4f5; border-radius: 8px; text-align: center; font-size: 30px; font-weight: 700; letter-spacing: 0.35em; color: #09090b;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #52525b;">
            Never share this code with anyone. If you did not request a sign-in code, you can safely ignore this email.
          </p>
        `,
      });
    } catch (mailError) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          `[DEV_LOGIN_OTP] Email delivery failed for ${user.email} (${portal}). OTP: ${otp}`
        );
        devOtp = otp;
      } else {
        // Roll back OTP state so the user isn't locked by the cooldown after an SMTP outage
        user.loginOtpHash = null;
        user.loginOtpExpiresAt = null;
        user.loginOtpSentAt = null;
        await user.save();
        console.error("[LOGIN_OTP_MAIL_ERROR]", mailError);
        return fail(
          "Could not deliver OTP email right now. Please try again shortly.",
          502
        );
      }
    }

    return ok({
      message: `A 6-digit login code has been sent to ${user.email}.`,
      email: user.email,
      portal: user.portal,
      expiresInSeconds: OTP_TTL_MS / 1000,
      cooldownSeconds: COOLDOWN_MS / 1000,
      ...(devOtp ? { devOtp } : {}),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

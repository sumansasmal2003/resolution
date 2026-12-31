import { randomInt } from "crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { sendEmail } from "@/lib/mailer";
import { getPortalLabel } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const resendSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  portal: z.enum(["customer", "business"]),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, portal } = resendSchema.parse(body);

    await connectDB();

    const user = await User.findOne({ email, portal }).select("+otpExpiresAt");
    if (!user) {
      return fail(`No ${portal} account found for this email.`, 404);
    }

    if (user.isEmailVerified) {
      return fail("Email is already verified. Please log in.", 400);
    }

    if (
      user.otpExpiresAt &&
      user.otpExpiresAt.getTime() - Date.now() > 9 * 60 * 1000
    ) {
      return fail("Please wait a minute before requesting another code.", 429);
    }

    const otp = String(randomInt(100000, 1000000));
    user.otpHash = await hashPassword(otp);
    user.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    try {
      await sendEmail({
        to: user.email,
        subject: `New verification code (${getPortalLabel(portal)})`,
        heading: "New verification OTP",
        bodyHtml: `
          <p>Hi ${user.name},</p>
          <p>Here is your new verification code for your <strong>${getPortalLabel(portal)}</strong> account. It expires in <strong>10 minutes</strong>.</p>
          <div style="margin: 24px 0; padding: 16px; background: #f4f4f5; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 0.35em; color: #09090b;">
            ${otp}
          </div>
        `,
      });
    } catch (mailError) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[DEV_OTP] Resent OTP for ${user.email} (${portal}): ${otp}`);
      } else {
        throw mailError;
      }
    }

    return ok({ message: "A new verification code has been sent to your email." });
  } catch (error) {
    return handleApiError(error);
  }
}

import { z } from "zod";
import { connectDB } from "@/lib/db";
import { createSessionCookie, verifyPassword } from "@/lib/auth";
import { getRoleHomePath } from "@/lib/routes";
import { getPortalLabel } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const MAX_ATTEMPTS = 5;

const verifyLoginOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  portal: z.enum(["customer", "business", "technician", "admin"]),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit number"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, portal, otp } = verifyLoginOtpSchema.parse(body);

    await connectDB();

    const user = await User.findOne({ email, portal }).select(
      "+loginOtpHash +loginOtpExpiresAt +loginOtpAttempts"
    );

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

    if (!user.loginOtpHash || !user.loginOtpExpiresAt) {
      return fail("No active login OTP found. Please request a new code.", 400);
    }

    if (user.loginOtpExpiresAt.getTime() < Date.now()) {
      user.loginOtpHash = null;
      user.loginOtpExpiresAt = null;
      user.loginOtpAttempts = 0;
      await user.save();
      return fail("This login OTP has expired. Please request a new code.", 400);
    }

    if ((user.loginOtpAttempts ?? 0) >= MAX_ATTEMPTS) {
      user.loginOtpHash = null;
      user.loginOtpExpiresAt = null;
      user.loginOtpAttempts = 0;
      await user.save();
      return fail(
        "Too many incorrect attempts. Please request a fresh OTP.",
        429
      );
    }

    const isValid = await verifyPassword(otp, user.loginOtpHash);
    if (!isValid) {
      const nextAttempts = (user.loginOtpAttempts ?? 0) + 1;
      const remaining = MAX_ATTEMPTS - nextAttempts;

      if (remaining <= 0) {
        user.loginOtpHash = null;
        user.loginOtpExpiresAt = null;
        user.loginOtpAttempts = 0;
        await user.save();
        return fail(
          "Too many incorrect attempts. This OTP has been invalidated—please request a new one.",
          429
        );
      }

      user.loginOtpAttempts = nextAttempts;
      await user.save();
      return fail(
        `Invalid OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        400,
        { remainingAttempts: remaining }
      );
    }

    // Valid OTP — consume immediately (single-use)
    user.loginOtpHash = null;
    user.loginOtpExpiresAt = null;
    user.loginOtpSentAt = null;
    user.loginOtpAttempts = 0;
    user.isEmailVerified = true;
    user.lastLoginAt = new Date();
    await user.save();

    await createSessionCookie({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      permissions: user.permissions,
    });

    return ok({
      message: "Signed in successfully.",
      redirectTo: getRoleHomePath(user.role),
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        portal: user.portal,
        role: user.role,
        permissions: user.permissions,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

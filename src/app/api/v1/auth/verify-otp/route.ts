import { z } from "zod";
import { connectDB } from "@/lib/db";
import { createSessionCookie } from "@/lib/auth";
import { hashOtpCode, verifyOtpHash } from "@/lib/otp";
import { getPortalForRole } from "@/lib/portal";
import {
  buildPortalChoiceOptions,
  checkLoginAccountEligibility,
  computePostLoginRedirect,
  signPortalSelectionToken,
} from "@/lib/portal-selection";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { OtpCode } from "@/models/OtpCode";
import { User } from "@/models/User";

const verifyOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  portal: z
    .enum(["customer", "business", "technician", "delivery", "admin"])
    .optional(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit numeric verification code"),
  purpose: z.enum(["verify_email", "login"]).default("verify_email"),
});

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = verifyOtpSchema.parse(body);

    const otpQuery: Record<string, unknown> = {
      email: parsed.email,
      purpose: parsed.purpose,
      consumedAt: null,
    };
    if (parsed.portal) {
      otpQuery.portal = parsed.portal;
    }

    const record = await OtpCode.findOne(otpQuery)
      .select("+codeHash")
      .sort({ createdAt: -1 });

    if (!record) {
      return fail(
        "No active verification code found. Please request a new code.",
        400
      );
    }

    if (record.expiresAt.getTime() < Date.now()) {
      await OtpCode.deleteOne({ _id: record._id });
      return fail(
        "This verification code has expired. Please request a new code.",
        400
      );
    }

    if (record.attempts >= record.maxAttempts) {
      return fail(
        "Too many incorrect attempts. Please request a new verification code.",
        429
      );
    }

    const candidateHash = hashOtpCode({
      email: parsed.email,
      portal: record.portal,
      purpose: parsed.purpose,
      otp: parsed.otp,
    });

    if (!verifyOtpHash(record.codeHash, candidateHash)) {
      record.attempts += 1;
      await record.save();
      const remaining = Math.max(0, record.maxAttempts - record.attempts);
      return fail(
        remaining > 0
          ? `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Incorrect code. Maximum attempts reached—please request a new code.",
        400
      );
    }

    record.consumedAt = new Date();
    await record.save();

    const userQuery: Record<string, unknown> = { email: parsed.email };
    if (parsed.portal) {
      userQuery.portal = parsed.portal;
    }

    const matchedUsers = await User.find(userQuery);
    if (matchedUsers.length === 0) {
      return fail("No account found with this email address.", 404);
    }

    // Signup email verification for a single specific portal
    if (parsed.purpose === "verify_email" && parsed.portal) {
      const user = matchedUsers[0];
      if (user.status === "suspended") {
        return fail(
          "This account has been suspended. Please contact platform support.",
          403
        );
      }

      user.isEmailVerified = true;

      if (user.role === "delivery_partner") {
        const hasApprovedProfile = await DeliveryPartnerProfile.exists({
          userId: user._id,
          approvalStatus: "approved",
          isActive: true,
        });

        if (!hasApprovedProfile) {
          await user.save();
          return ok({
            message:
              "Email verified! Your delivery partner application is now awaiting business approval.",
            verified: true,
            pendingApproval: true,
            redirectTo: "/login?pending=1",
          });
        }
      }

      if (user.status === "pending") {
        user.status = "active";
      }
      user.lastLoginAt = new Date();
      await user.save();

      await createSessionCookie({
        userId: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        permissions: user.permissions ?? [],
      });

      const redirectTo = await computePostLoginRedirect(user);
      return ok({
        requiresPortalSelection: false,
        message: "Email verified! Signing you in...",
        verified: true,
        sessionCreated: true,
        redirectTo,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          portal: user.portal || getPortalForRole(user.role),
          role: user.role,
          status: user.status,
          isEmailVerified: user.isEmailVerified,
        },
      });
    }

    // Unified Email OTP login across all portals linked to this email
    const eligibleUsers = [];
    const blockedReasons: string[] = [];

    for (const user of matchedUsers) {
      if (user.status === "suspended") {
        blockedReasons.push(
          "This account has been suspended. Please contact platform support."
        );
        continue;
      }

      user.isEmailVerified = true;

      if (user.role === "delivery_partner") {
        const hasApprovedProfile = await DeliveryPartnerProfile.exists({
          userId: user._id,
          approvalStatus: "approved",
          isActive: true,
        });
        if (!hasApprovedProfile) {
          await user.save();
          blockedReasons.push(
            "Your delivery partner application is still awaiting business approval."
          );
          continue;
        }
      }

      if (user.status === "pending") {
        user.status = "active";
      }
      await user.save();

      const check = await checkLoginAccountEligibility(user);
      if (check.eligible) {
        eligibleUsers.push(user);
      } else {
        blockedReasons.push(check.reason);
      }
    }

    if (eligibleUsers.length === 0) {
      return fail(
        blockedReasons[0] || "No active accounts found for this email.",
        403
      );
    }

    // Single portal -> sign in directly
    if (eligibleUsers.length === 1) {
      const user = eligibleUsers[0];
      user.lastLoginAt = new Date();
      await user.save();

      await createSessionCookie({
        userId: user._id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        permissions: user.permissions ?? [],
      });

      const redirectTo = await computePostLoginRedirect(user);
      return ok({
        requiresPortalSelection: false,
        message: "Signed in successfully!",
        verified: true,
        sessionCreated: true,
        redirectTo,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          portal: user.portal || getPortalForRole(user.role),
          role: user.role,
        },
      });
    }

    // Multiple portals share this email -> present portal chooser
    const portals = await buildPortalChoiceOptions(eligibleUsers);
    const selectionToken = await signPortalSelectionToken({
      email: parsed.email,
      allowedUserIds: eligibleUsers.map((u) => u._id.toString()),
    });

    return ok({
      requiresPortalSelection: true,
      verified: true,
      message: "Email verified! Choose which portal you want to open.",
      selectionToken,
      portals,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

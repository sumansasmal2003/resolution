import { z } from "zod";
import { connectDB } from "@/lib/db";
import { createSessionCookie, verifyPassword } from "@/lib/auth";
import {
  buildPortalChoiceOptions,
  checkLoginAccountEligibility,
  computePostLoginRedirect,
  signPortalSelectionToken,
} from "@/lib/portal-selection";
import { getPortalForRole } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const loginSchema = z.object({
  portal: z
    .enum(["customer", "business", "technician", "delivery", "admin"])
    .optional(),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = loginSchema.parse(body);

    const query: Record<string, unknown> = { email: parsed.email };
    if (parsed.portal) {
      query.portal = parsed.portal;
    }

    const candidates = await User.find(query).select("+passwordHash");

    if (candidates.length === 0) {
      return fail("Invalid email or password.", 401);
    }

    // Verify password against every account sharing this email
    const passwordMatched = [];
    for (const candidate of candidates) {
      if (!candidate.passwordHash) continue;
      const isValid = await verifyPassword(
        parsed.password,
        candidate.passwordHash
      );
      if (isValid) {
        passwordMatched.push(candidate);
      }
    }

    if (passwordMatched.length === 0) {
      return fail("Invalid email or password.", 401);
    }

    // Filter matched accounts by active/verified/approved status
    const eligibleUsers = [];
    const blockedReasons: string[] = [];

    for (const user of passwordMatched) {
      const check = await checkLoginAccountEligibility(user);
      if (check.eligible) {
        eligibleUsers.push(user);
      } else {
        blockedReasons.push(check.reason);
      }
    }

    if (eligibleUsers.length === 0) {
      return fail(
        blockedReasons[0] || "Your account is not eligible to sign in yet.",
        403
      );
    }

    // Single matched portal -> sign in directly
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
      const portal = user.portal || getPortalForRole(user.role);

      return ok({
        requiresPortalSelection: false,
        message: "Signed in successfully.",
        redirectTo,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          portal,
          role: user.role,
        },
      });
    }

    // Multiple portals share these exact credentials -> ask user which portal to enter
    const portals = await buildPortalChoiceOptions(eligibleUsers);
    const selectionToken = await signPortalSelectionToken({
      email: parsed.email,
      allowedUserIds: eligibleUsers.map((u) => u._id.toString()),
    });

    return ok({
      requiresPortalSelection: true,
      message: "Choose which portal you want to sign in to.",
      selectionToken,
      portals,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

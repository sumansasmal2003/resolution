import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getPortalForRole } from "@/lib/portal";
import { issueAndEmailOtp } from "@/lib/otp";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const requestOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  portal: z
    .enum(["customer", "business", "technician", "delivery", "admin"])
    .optional(),
  purpose: z.enum(["verify_email", "login"]).default("login"),
});

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = requestOtpSchema.parse(body);

    const query: Record<string, unknown> = { email: parsed.email };
    if (parsed.portal) {
      query.portal = parsed.portal;
    }

    const users = await User.find(query).sort({ createdAt: 1 });
    if (users.length === 0) {
      return fail(
        parsed.portal
          ? `No ${parsed.portal} account found with this email address.`
          : "No account found with this email address.",
        404
      );
    }

    const activeOrPending = users.filter((u) => u.status !== "suspended");
    if (activeOrPending.length === 0) {
      return fail(
        "This account has been suspended. Please contact platform support.",
        403
      );
    }

    const primaryUser =
      activeOrPending.find((u) => u.status === "active") ?? activeOrPending[0];
    const otpPortal =
      parsed.portal ||
      primaryUser.portal ||
      getPortalForRole(primaryUser.role);

    await issueAndEmailOtp({
      userId: primaryUser._id,
      name: primaryUser.name,
      email: primaryUser.email,
      portal: otpPortal,
      purpose: parsed.purpose,
    });

    return ok({
      message: `A 6-digit verification code has been sent to ${primaryUser.email}.`,
      email: primaryUser.email,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import mongoose from "mongoose";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { sendEmail } from "@/lib/mailer";
import { getPortalLabel } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";
import { TechnicianProfile } from "@/models/TechnicianProfile";

const updateUserStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(500).optional().default(""),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_moderation" });
    if (!guard.ok) return guard.response;

    const { userId } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return fail("Invalid user ID.", 400);
    }

    const body = await request.json();
    const parsed = updateUserStatusSchema.parse(body);

    const user = await User.findById(userId);
    if (!user) return fail("User not found.", 404);

    if (user.portal === "admin" || user.role === "super_admin" || user.role === "admin") {
      return fail(
        "Admin accounts can only be managed by Super Admin under Admin Team.",
        403
      );
    }

    if (parsed.status === "suspended" && parsed.reason.length < 4) {
      return fail("Please enter a reason for suspending this account.", 400);
    }

    const prevStatus = user.status;
    user.status = parsed.status;
    await user.save();

    // Put suspended technician profiles offline immediately
    if (user.portal === "technician" && parsed.status === "suspended") {
      await TechnicianProfile.updateMany(
        { userId: user._id },
        { $set: { availabilityStatus: "offline" } }
      );
    }

    await recordAuditLog({
      actor: guard.actor,
      action:
        parsed.status === "suspended" ? "USER_SUSPENDED" : "USER_REACTIVATED",
      targetCollection: "users",
      targetId: user._id.toString(),
      summary: `${
        parsed.status === "suspended" ? "Suspended" : "Reactivated"
      } ${user.portal} user ${user.email}`,
      changes: { from: prevStatus, to: parsed.status, reason: parsed.reason },
      ipAddress: guard.ipAddress,
    });

    const portalLabel = getPortalLabel(user.portal);
    sendEmail({
      to: user.email,
      subject:
        parsed.status === "suspended"
          ? `Account Suspended (${portalLabel})`
          : `Account Reactivated (${portalLabel})`,
      heading:
        parsed.status === "suspended"
          ? `Your ${portalLabel} account has been suspended`
          : `Your ${portalLabel} account is active again`,
      bodyHtml:
        parsed.status === "suspended"
          ? `<p>Hi ${user.name},</p><p>Your <strong>${portalLabel}</strong> account was suspended by platform administration.</p><p><strong>Reason:</strong> ${parsed.reason}</p><p>Reply to platform support if you believe this was in error.</p>`
          : `<p>Hi ${user.name},</p><p>Your <strong>${portalLabel}</strong> account has been reactivated. You can sign in normally now.</p>`,
    }).catch(() => {});

    return ok({
      message: `${user.name} (${user.portal}) is now ${parsed.status}.`,
      status: user.status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

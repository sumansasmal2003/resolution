import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const updateAdminSchema = z.object({
  permissions: z
    .array(
      z.enum([
        "manage_kyc",
        "manage_sectors",
        "manage_disputes",
        "manage_payouts",
        "manage_moderation",
      ])
    )
    .optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin(request, { superAdminOnly: true });
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateAdminSchema.parse(body);

    const target = await User.findById(id);
    if (!target) {
      return fail("Admin account not found.", 404);
    }

    if (target.role === "super_admin") {
      return fail("Super Admin accounts cannot be modified here.", 400);
    }

    if (target.role !== "admin") {
      return fail("Target user is not a Normal Admin.", 400);
    }

    const before = {
      permissions: Array.from(target.permissions),
      status: target.status,
    };

    if (parsed.permissions) target.permissions = parsed.permissions;
    if (parsed.status) target.status = parsed.status;
    await target.save();

    await recordAuditLog({
      actor: guard.actor,
      action: "ADMIN_UPDATED",
      targetCollection: "users",
      targetId: target._id.toString(),
      summary: `Updated Normal Admin ${target.email}`,
      changes: {
        before,
        after: {
          permissions: Array.from(target.permissions),
          status: target.status,
        },
      },
      ipAddress: guard.ipAddress,
    });

    return ok({
      message: "Admin updated successfully.",
      admin: {
        id: target._id.toString(),
        name: target.name,
        email: target.email,
        permissions: target.permissions,
        status: target.status,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

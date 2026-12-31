import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { toSlug } from "@/lib/slug";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Sector } from "@/models/Sector";
import { Business } from "@/models/Business";

const updateSectorSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  icon: z.string().trim().max(40).optional(),
  defaultCommissionRate: z.coerce.number().min(0).max(50).optional(),
  subCategories: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_sectors" });
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateSectorSchema.parse(body);

    const sector = await Sector.findById(id);
    if (!sector) {
      return fail("Sector not found.", 404);
    }

    if (parsed.name && parsed.name !== sector.name) {
      const nextSlug = toSlug(parsed.name);
      const conflict = await Sector.findOne({ slug: nextSlug, _id: { $ne: sector._id } }).lean();
      if (conflict) {
        return fail("Another sector already uses this name.", 409);
      }
      sector.name = parsed.name;
      sector.slug = nextSlug;
    }

    if (parsed.description !== undefined) sector.description = parsed.description;
    if (parsed.icon !== undefined) sector.icon = parsed.icon;
    if (parsed.defaultCommissionRate !== undefined) {
      sector.defaultCommissionRate = parsed.defaultCommissionRate;
    }
    if (parsed.subCategories !== undefined) {
      sector.subCategories = parsed.subCategories
        .map((name) => ({ name, slug: toSlug(name) }))
        .filter((s) => s.slug.length > 0);
    }
    if (parsed.isActive !== undefined) sector.isActive = parsed.isActive;

    await sector.save();

    await recordAuditLog({
      actor: guard.actor,
      action: "SECTOR_UPDATED",
      targetCollection: "sectors",
      targetId: sector._id.toString(),
      summary: `Updated sector "${sector.name}"`,
      changes: parsed,
      ipAddress: guard.ipAddress,
    });

    return ok({
      message: "Sector updated successfully.",
      sector: {
        id: sector._id.toString(),
        name: sector.name,
        slug: sector.slug,
        description: sector.description,
        icon: sector.icon,
        defaultCommissionRate: sector.defaultCommissionRate,
        subCategories: sector.subCategories,
        isActive: sector.isActive,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_sectors" });
    if (!guard.ok) return guard.response;

    const { id } = await context.params;
    const linkedBusinesses = await Business.countDocuments({ sectorId: id });
    if (linkedBusinesses > 0) {
      return fail(
        `Cannot delete: ${linkedBusinesses} business(es) belong to this sector. Deactivate it instead.`,
        400
      );
    }

    const deleted = await Sector.findByIdAndDelete(id);
    if (!deleted) {
      return fail("Sector not found.", 404);
    }

    await recordAuditLog({
      actor: guard.actor,
      action: "SECTOR_DELETED",
      targetCollection: "sectors",
      targetId: id,
      summary: `Deleted unused sector "${deleted.name}"`,
      ipAddress: guard.ipAddress,
    });

    return ok({ message: "Sector deleted." });
  } catch (error) {
    return handleApiError(error);
  }
}

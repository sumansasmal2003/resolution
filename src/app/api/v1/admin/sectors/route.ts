import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { toSlug } from "@/lib/slug";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Sector } from "@/models/Sector";

const createSectorSchema = z.object({
  name: z.string().trim().min(2, "Sector name is required").max(80),
  description: z.string().trim().max(400).optional().default(""),
  icon: z.string().trim().max(40).optional().default("Wrench"),
  defaultCommissionRate: z.coerce.number().min(0).max(50).default(10),
  subCategories: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_sectors" });
    if (!guard.ok) return guard.response;

    const sectors = await Sector.find().sort({ name: 1 }).lean();

    return ok({
      sectors: sectors.map((s) => ({
        id: s._id.toString(),
        name: s.name,
        slug: s.slug,
        description: s.description,
        icon: s.icon,
        defaultCommissionRate: s.defaultCommissionRate,
        subCategories: s.subCategories,
        isActive: s.isActive,
        createdAt: s.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_sectors" });
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createSectorSchema.parse(body);

    const slug = toSlug(parsed.name);
    if (!slug) {
      return fail("Invalid sector name.", 400);
    }

    const exists = await Sector.findOne({ slug }).lean();
    if (exists) {
      return fail("A sector with this name already exists.", 409);
    }

    const subCategories = parsed.subCategories
      .map((name) => ({ name, slug: toSlug(name) }))
      .filter((item) => item.slug.length > 0);

    const sector = await Sector.create({
      name: parsed.name,
      slug,
      description: parsed.description,
      icon: parsed.icon,
      defaultCommissionRate: parsed.defaultCommissionRate,
      subCategories,
      isActive: true,
      createdBy: guard.actor.userId,
    });

    await recordAuditLog({
      actor: guard.actor,
      action: "SECTOR_CREATED",
      targetCollection: "sectors",
      targetId: sector._id.toString(),
      summary: `Created sector "${sector.name}" (${sector.defaultCommissionRate}% commission)`,
      changes: { name: sector.name, defaultCommissionRate: sector.defaultCommissionRate },
      ipAddress: guard.ipAddress,
    });

    return ok(
      {
        message: "Sector created successfully.",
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
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

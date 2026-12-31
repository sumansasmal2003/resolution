import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { toSlug, withRandomSuffix } from "@/lib/slug";
import { ok, handleApiError } from "@/lib/api-response";
import { Service } from "@/models/Service";

const createServiceSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(140),
  subCategory: z.string().trim().max(80).optional().default(""),
  description: z.string().trim().max(1500).optional().default(""),
  pricingType: z.enum(["fixed", "hourly", "quote"]).default("fixed"),
  basePrice: z.coerce.number().min(0, "Price cannot be negative").default(0),
  durationMins: z.coerce.number().min(15).max(1440).default(60),
  warrantyDays: z.coerce.number().min(0).max(3650).default(0),
  inclusions: z.array(z.string().trim().min(1)).optional().default([]),
  exclusions: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const services = await Service.find({ businessId: guard.business._id })
      .sort({ createdAt: -1 })
      .lean();

    return ok({
      services: services.map((s) => ({
        id: s._id.toString(),
        title: s.title,
        slug: s.slug,
        subCategory: s.subCategory,
        description: s.description,
        pricingType: s.pricingType,
        basePrice: s.basePrice,
        durationMins: s.durationMins,
        warrantyDays: s.warrantyDays,
        inclusions: s.inclusions,
        exclusions: s.exclusions,
        isActive: s.isActive,
        totalBookings: s.totalBookings,
        createdAt: s.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createServiceSchema.parse(body);

    let slug = toSlug(parsed.title) || "service";
    const exists = await Service.findOne({
      businessId: guard.business._id,
      slug,
    }).lean();

    if (exists) {
      slug = withRandomSuffix(slug);
    }

    const service = await Service.create({
      businessId: guard.business._id,
      sectorId: guard.business.sectorId,
      title: parsed.title,
      slug,
      subCategory: parsed.subCategory,
      description: parsed.description,
      pricingType: parsed.pricingType,
      basePrice: parsed.pricingType === "quote" ? 0 : parsed.basePrice,
      durationMins: parsed.durationMins,
      warrantyDays: parsed.warrantyDays,
      inclusions: parsed.inclusions,
      exclusions: parsed.exclusions,
      isActive: true,
    });

    return ok(
      {
        message: "Service added to your catalog.",
        service: {
          id: service._id.toString(),
          title: service.title,
          slug: service.slug,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

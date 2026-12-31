import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Service } from "@/models/Service";
import { Booking } from "@/models/Booking";

const updateServiceSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  subCategory: z.string().trim().max(80).optional(),
  description: z.string().trim().max(1500).optional(),
  pricingType: z.enum(["fixed", "hourly", "quote"]).optional(),
  basePrice: z.coerce.number().min(0).optional(),
  durationMins: z.coerce.number().min(15).max(1440).optional(),
  warrantyDays: z.coerce.number().min(0).max(3650).optional(),
  inclusions: z.array(z.string().trim().min(1)).optional(),
  exclusions: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; serviceId: string }> }
) {
  try {
    const { businessId, serviceId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = updateServiceSchema.parse(body);

    const service = await Service.findOne({
      _id: serviceId,
      businessId: guard.business._id,
    });

    if (!service) {
      return fail("Service not found.", 404);
    }

    if (parsed.title !== undefined) service.title = parsed.title;
    if (parsed.subCategory !== undefined) service.subCategory = parsed.subCategory;
    if (parsed.description !== undefined) service.description = parsed.description;
    if (parsed.pricingType !== undefined) service.pricingType = parsed.pricingType;
    if (parsed.basePrice !== undefined) service.basePrice = parsed.basePrice;
    if (parsed.durationMins !== undefined) service.durationMins = parsed.durationMins;
    if (parsed.warrantyDays !== undefined) service.warrantyDays = parsed.warrantyDays;
    if (parsed.inclusions !== undefined) service.inclusions = parsed.inclusions;
    if (parsed.exclusions !== undefined) service.exclusions = parsed.exclusions;
    if (parsed.isActive !== undefined) service.isActive = parsed.isActive;

    await service.save();

    return ok({ message: "Service updated." });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ businessId: string; serviceId: string }> }
) {
  try {
    const { businessId, serviceId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const bookingCount = await Booking.countDocuments({
      serviceId,
      businessId: guard.business._id,
    });

    if (bookingCount > 0) {
      return fail(
        "This service has existing bookings. Pause/deactivate it instead of deleting.",
        400
      );
    }

    const deleted = await Service.findOneAndDelete({
      _id: serviceId,
      businessId: guard.business._id,
    });

    if (!deleted) {
      return fail("Service not found.", 404);
    }

    return ok({ message: "Service deleted." });
  } catch (error) {
    return handleApiError(error);
  }
}

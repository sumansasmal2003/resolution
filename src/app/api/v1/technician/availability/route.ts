import { z } from "zod";
import { requireTechnician } from "@/lib/technician-guard";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { Booking } from "@/models/Booking";

const availabilitySchema = z.object({
  status: z.enum(["available", "offline"]),
});

export async function PATCH(request: Request) {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const { status } = availabilitySchema.parse(body);

    const activeInProgress = await Booking.exists({
      technicianUserId: guard.actor.userId,
      status: "in_progress",
    });

    if (activeInProgress) {
      return fail(
        "Complete your in-progress job before changing availability status.",
        400
      );
    }

    await TechnicianProfile.updateMany(
      { userId: guard.actor.userId, isActive: true },
      { $set: { availabilityStatus: status } }
    );

    return ok({
      message: `Status updated to ${status}.`,
      availabilityStatus: status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

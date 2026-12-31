import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { evaluateBusinessDispatchGate } from "@/lib/booking-gates";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { User } from "@/models/User";

const dispatchSchema = z.object({
  action: z.enum(["confirm", "send_offer", "cancel"]),
  technicianProfileId: z.string().trim().optional(),
  cancellationReason: z.string().trim().max(500).optional().default(""),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; bookingId: string }> }
) {
  try {
    const { businessId, bookingId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = dispatchSchema.parse(body);

    const booking = await Booking.findOne({
      _id: bookingId,
      businessId: guard.business._id,
    });

    if (!booking) {
      return fail("Booking not found.", 404);
    }

    if (booking.status === "completed" || booking.status === "cancelled") {
      return fail(`Cannot modify a ${booking.status} booking.`, 400);
    }

    if (parsed.action === "cancel") {
      if (booking.status === "in_progress") {
        return fail("Cannot cancel a job that is already in progress.", 400);
      }
      booking.status = "cancelled";
      booking.cancelledBy = "business";
      booking.cancellationReason =
        parsed.cancellationReason || "Cancelled by service provider.";
      await booking.save();
      return ok({ message: "Booking cancelled." });
    }

    // Enforce quote-based booking gate before approving or assigning a technician
    const dispatchGate = await evaluateBusinessDispatchGate(booking);
    if (parsed.action === "confirm" && !dispatchGate.canApprove) {
      return fail(dispatchGate.reason, 409);
    }
    if (parsed.action === "send_offer" && !dispatchGate.canAssignTechnician) {
      return fail(dispatchGate.reason, 409);
    }

    if (parsed.action === "confirm") {
      if (booking.status !== "pending") {
        return fail("Only pending bookings can be confirmed.", 400);
      }
      booking.status = "confirmed";
      await booking.save();
      return ok({ message: "Booking confirmed. Ready to dispatch a technician." });
    }

    // action === "send_offer"
    if (!parsed.technicianProfileId) {
      return fail("Select a technician to send the job offer.", 400);
    }

    if (booking.status === "in_progress" || booking.status === "en_route") {
      return fail(
        "Cannot reassign while technician is already en route or working.",
        400
      );
    }

    const techProfile = await TechnicianProfile.findOne({
      _id: parsed.technicianProfileId,
      businessId: guard.business._id,
      isActive: true,
    });

    if (!techProfile) {
      return fail(
        "Selected technician is inactive or does not belong to this business.",
        404
      );
    }

    const techUser = await User.findById(techProfile.userId)
      .select("name email")
      .lean();

    if (!techUser) {
      return fail("Technician user account not found.", 404);
    }

    // Calculate technician payout & business net revenue
    let techPayout = 0;
    if (techProfile.payoutType === "fixed_per_job") {
      techPayout = Math.min(techProfile.payoutValue, booking.pricing.serviceAmount);
    } else if (techProfile.payoutType === "commission_percent") {
      techPayout = Math.round(
        (booking.pricing.serviceAmount * techProfile.payoutValue) / 100
      );
    } else {
      techPayout = 0; // salaried
    }

    const businessNet = Math.max(
      0,
      booking.pricing.totalAmount -
        booking.pricing.platformCommissionAmount -
        techPayout
    );

    booking.technicianProfileId = techProfile._id;
    booking.technicianUserId = techProfile.userId;
    booking.offerStatus = "pending";
    booking.offerSentAt = new Date();
    booking.offerDeclineReason = "";
    booking.status = "offer_sent";
    booking.pricing.technicianPayoutAmount = techPayout;
    booking.pricing.businessNetAmount = businessNet;

    await booking.save();

    const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/technician`;
    try {
      await sendEmail({
        to: techUser.email,
        subject: `New Job Offer: ${booking.serviceSnapshot.title} (${booking.bookingNumber})`,
        heading: `New Service Offer from ${guard.business.name}`,
        bodyHtml: `
          <p>Hi ${techUser.name},</p>
          <p>You have a new service job offer ready for review:</p>
          <div style="margin: 16px 0; padding: 14px; background: #f4f4f5; border-radius: 8px;">
            <p style="margin: 0 0 6px;"><strong>Booking:</strong> ${booking.bookingNumber}</p>
            <p style="margin: 0 0 6px;"><strong>Service:</strong> ${booking.serviceSnapshot.title}</p>
            <p style="margin: 0 0 6px;"><strong>Schedule:</strong> ${booking.scheduledDate} · ${booking.scheduledSlot}</p>
            <p style="margin: 0 0 6px;"><strong>Area:</strong> ${booking.address.city} (${booking.address.pincode})</p>
            <p style="margin: 0;"><strong>Estimated Payout:</strong> ₹${techPayout}</p>
          </div>
          <p>Open your <a href="${portalUrl}">Technician Portal</a> to accept or decline this offer.</p>
        `,
      });
    } catch (mailErr) {
      console.warn("[DISPATCH_EMAIL_WARN]", mailErr);
    }

    return ok({
      message: `Job offer sent to ${techUser.name}.`,
      technicianPayoutAmount: techPayout,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

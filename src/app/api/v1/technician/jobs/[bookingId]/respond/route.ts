import mongoose from "mongoose";
import { z } from "zod";
import { requireTechnician } from "@/lib/technician-guard";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { User } from "@/models/User";
import { Business } from "@/models/Business";

const respondSchema = z.object({
  decision: z.enum(["accept", "decline"]),
  reason: z.string().trim().max(400).optional().default(""),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ bookingId: string }> }
) {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const { bookingId } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return fail("Invalid booking ID.", 400);
    }

    const body = await request.json();
    const parsed = respondSchema.parse(body);

    const booking = await Booking.findOne({
      _id: bookingId,
      technicianUserId: guard.actor.userId,
      status: "offer_sent",
      offerStatus: "pending",
    });

    if (!booking) {
      return fail("This job offer is no longer available.", 404);
    }

    if (parsed.decision === "decline") {
      if (parsed.reason.length < 3) {
        return fail("Please enter a brief reason for declining this offer.", 400);
      }

      booking.status = "confirmed";
      booking.offerStatus = "declined";
      booking.offerDeclineReason = parsed.reason;
      booking.technicianProfileId = null;
      booking.technicianUserId = null;
      await booking.save();

      const business = await Business.findById(booking.businessId)
        .select("name contactEmail")
        .lean();

      if (business?.contactEmail) {
        sendEmail({
          to: business.contactEmail,
          subject: `Offer Declined: ${booking.bookingNumber}`,
          heading: `Technician Declined ${booking.bookingNumber}`,
          bodyHtml: `
            <p><strong>${guard.actor.name}</strong> declined the job offer for <strong>${booking.serviceSnapshot.title}</strong>.</p>
            <p><strong>Reason:</strong> ${parsed.reason}</p>
            <p>Open your Business Panel dispatch board to assign another technician.</p>
          `,
        }).catch(() => {});
      }

      return ok({ message: "Job offer declined. Business has been notified." });
    }

    // Accept offer
    booking.status = "assigned";
    booking.offerStatus = "accepted";
    await booking.save();

    const customer = await User.findById(booking.customerId)
      .select("name email")
      .lean();

    if (customer?.email) {
      sendEmail({
        to: customer.email,
        subject: `Technician Assigned: ${booking.bookingNumber}`,
        heading: `Your technician is assigned`,
        bodyHtml: `
          <p>Hi ${customer.name},</p>
          <p><strong>${guard.actor.name}</strong> has accepted your service booking for <strong>${booking.serviceSnapshot.title}</strong>.</p>
          <div style="margin: 16px 0; padding: 14px; background: #f4f4f5; border-radius: 8px;">
            <p style="margin: 0 0 6px;"><strong>Technician:</strong> ${guard.actor.name}</p>
            <p style="margin: 0 0 6px;"><strong>Phone:</strong> ${guard.actor.phone || "Available in portal"}</p>
            <p style="margin: 0;"><strong>Schedule:</strong> ${booking.scheduledDate} · ${booking.scheduledSlot}</p>
          </div>
          <p>Keep your 4-digit Start OTP ready when the technician arrives.</p>
        `,
      }).catch(() => {});
    }

    return ok({
      message: "Job offer accepted! Full customer details and chat are now unlocked.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

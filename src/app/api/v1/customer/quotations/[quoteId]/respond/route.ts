import mongoose from "mongoose";
import { z } from "zod";
import { requireCustomer } from "@/lib/customer-guard";
import { normalizePhone } from "@/lib/portal";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Quotation } from "@/models/Quotation";
import { Business } from "@/models/Business";
import { Booking } from "@/models/Booking";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { User } from "@/models/User";

const customerRespondSchema = z.object({
  decision: z.enum(["approved", "rejected", "revision_requested"]),
  feedback: z.string().trim().max(800).optional().default(""),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ quoteId: string }> }
) {
  try {
    const guard = await requireCustomer();
    if (!guard.ok) return guard.response;

    const { quoteId } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(quoteId)) {
      return fail("Invalid quotation ID.", 400);
    }

    const body = await request.json();
    const parsed = customerRespondSchema.parse(body);

    const userObjectId = new mongoose.Types.ObjectId(guard.actor.userId);
    const normPhone = normalizePhone(guard.actor.phone);

    const quotation = await Quotation.findOne({
      _id: quoteId,
      $or: [
        { customerUserId: userObjectId },
        { "customerSnapshot.email": guard.actor.email.trim().toLowerCase() },
        ...(normPhone ? [{ "customerSnapshot.phone": normPhone }] : []),
      ],
    });

    if (!quotation) return fail("Quotation not found.", 404);

    if (quotation.status === "converted") {
      return fail(
        "This quotation has already been converted to an invoice.",
        400
      );
    }

    if (
      (parsed.decision === "rejected" ||
        parsed.decision === "revision_requested") &&
      parsed.feedback.length < 3
    ) {
      return fail("Please include a brief note explaining your decision.", 400);
    }

    quotation.status = parsed.decision;
    quotation.customerFeedback = parsed.feedback;
    quotation.respondedAt = new Date();
    if (!quotation.customerUserId) {
      quotation.customerUserId = userObjectId;
    }
    await quotation.save();

    let notifiedTechEmail: string | null = null;
    let notifiedTechUserId: mongoose.Types.ObjectId | null = null;
    let notifiedTechName = "";
    let linkedBookingNumber = "";
    let updatedTechPayout = 0;

    // Sync approved quote price & recalculate technician payout on the linked Booking.
    // Booking status stays "pending" until the business explicitly approves/confirms or assigns a technician.
    if (parsed.decision === "approved" && quotation.bookingId) {
      const booking = await Booking.findById(quotation.bookingId);
      if (booking && booking.status !== "cancelled") {
        linkedBookingNumber = booking.bookingNumber;
        const netService = Math.max(
          0,
          quotation.subtotal - quotation.discountAmount
        );
        const commission = Math.round(
          (netService * (booking.pricing.platformCommissionRate || 10)) / 100
        );

        let techPayout = booking.pricing.technicianPayoutAmount || 0;
        if (booking.technicianProfileId) {
          const techProfile = await TechnicianProfile.findById(
            booking.technicianProfileId
          )
            .select("payoutType payoutValue userId")
            .lean();

          if (techProfile) {
            notifiedTechUserId = techProfile.userId;

            if (techProfile.payoutType === "fixed_per_job") {
              techPayout = Math.min(techProfile.payoutValue, netService);
            } else if (techProfile.payoutType === "commission_percent") {
              techPayout = Math.round(
                (netService * techProfile.payoutValue) / 100
              );
            } else {
              techPayout = 0;
            }

            const techUser = await User.findById(techProfile.userId)
              .select("name email")
              .lean();
            if (techUser?.email) {
              notifiedTechEmail = techUser.email;
              notifiedTechName = techUser.name;
            }
          }
        }

        updatedTechPayout = techPayout;
        booking.pricing.serviceAmount = netService;
        booking.pricing.taxAmount = quotation.taxTotal;
        booking.pricing.totalAmount = quotation.grandTotal;
        booking.pricing.platformCommissionAmount = commission;
        booking.pricing.technicianPayoutAmount = techPayout;
        booking.pricing.businessNetAmount = Math.max(
          0,
          quotation.grandTotal - commission - techPayout
        );

        await booking.save();
      }
    }

    const business = await Business.findById(quotation.businessId)
      .select("name contactEmail ownerId")
      .lean();

    const sideEffects: Promise<unknown>[] = [];
    const decisionLabel = parsed.decision.replace(/_/g, " ");

    if (business?.ownerId) {
      sideEffects.push(
        notifyUser({
          recipientUserId: business.ownerId,
          portal: "business",
          businessId: business._id,
          category: "quotation",
          title: `Quotation ${quotation.quoteNumber} ${decisionLabel}`,
          message:
            parsed.decision === "approved" && linkedBookingNumber
              ? `${guard.actor.name} approved ${quotation.quoteNumber}. You can now confirm booking ${linkedBookingNumber} and assign a technician.`
              : `${guard.actor.name} responded on ${quotation.title}.`,
          href:
            parsed.decision === "approved" && quotation.bookingId
              ? `/business/${business._id.toString()}/bookings`
              : `/business/${business._id.toString()}/billing`,
        })
      );
    }

    if (business?.contactEmail) {
      sideEffects.push(
        sendEmail({
          to: business.contactEmail,
          subject: `Quotation ${quotation.quoteNumber} ${decisionLabel}`,
          heading: `Customer Response on ${quotation.quoteNumber}`,
          bodyHtml: `
            <p><strong>${guard.actor.name}</strong> marked quotation <strong>${
              quotation.quoteNumber
            }</strong> (${quotation.title}) as <strong>${decisionLabel.toUpperCase()}</strong>.</p>
            ${
              parsed.feedback
                ? `<p><strong>Customer Feedback:</strong> ${parsed.feedback}</p>`
                : ""
            }
            <p>${
              parsed.decision === "approved"
                ? linkedBookingNumber
                  ? `Booking <strong>${linkedBookingNumber}</strong> is now unlocked—open Bookings & Dispatch to confirm the booking and assign a technician.`
                  : "You can now proceed with this service and convert this quotation into an invoice from your Business Panel."
                : "Open your Business Panel to review the feedback and send a revised quotation if needed."
            }</p>
          `,
        }).catch((err) => console.warn("[QUOTE_RESPONSE_MAIL_WARN]", err))
      );
    }

    if (parsed.decision === "approved" && notifiedTechUserId) {
      sideEffects.push(
        notifyUser({
          recipientUserId: notifiedTechUserId,
          portal: "technician",
          businessId: quotation.businessId,
          category: "booking",
          title: `Cleared to start ${linkedBookingNumber}`,
          message: `Quotation ${quotation.quoteNumber} was approved. Payout updated to ₹${updatedTechPayout.toLocaleString("en-IN")}.`,
          href: "/technician/jobs",
        })
      );
    }

    if (parsed.decision === "approved" && notifiedTechEmail) {
      sideEffects.push(
        sendEmail({
          to: notifiedTechEmail,
          subject: `Cleared to Start: ${linkedBookingNumber} (${quotation.quoteNumber} Approved)`,
          heading: `Quotation Approved — Ready to Start Service`,
          bodyHtml: `
            <p>Hi ${notifiedTechName},</p>
            <p>Customer <strong>${guard.actor.name}</strong> has approved quotation <strong>${quotation.quoteNumber}</strong> for booking <strong>${linkedBookingNumber}</strong>.</p>
            <p><strong>Updated Job Payout:</strong> ₹${updatedTechPayout.toLocaleString("en-IN")}</p>
            <p>You can now verify the customer's 4-digit Start OTP and begin the service from your Technician Portal.</p>
          `,
        }).catch((err) => console.warn("[TECH_UNLOCK_MAIL_WARN]", err))
      );
    }

    await Promise.allSettled(sideEffects);

    return ok({
      message: `Quotation marked as ${decisionLabel}.`,
      status: quotation.status,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

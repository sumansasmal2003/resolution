import mongoose from "mongoose";
import { z } from "zod";
import { requireTechnician } from "@/lib/technician-guard";
import { evaluateStartJobGate } from "@/lib/booking-gates";
import { ensureInvoiceForBooking } from "@/lib/billing-service";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { Business } from "@/models/Business";
import { User } from "@/models/User";

const progressSchema = z.object({
  action: z.enum(["mark_en_route", "start_job", "complete_job"]),
  otp: z.string().trim().optional().default(""),
  technicianNotes: z.string().trim().max(1000).optional().default(""),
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
    const parsed = progressSchema.parse(body);

    const booking = await Booking.findOne({
      _id: bookingId,
      technicianUserId: guard.actor.userId,
      offerStatus: "accepted",
    }).select("+startOtp +completionOtp");

    if (!booking) {
      return fail("Assigned job not found.", 404);
    }

    if (parsed.action === "mark_en_route") {
      if (booking.status !== "assigned") {
        return fail("Only assigned jobs can be marked as en route.", 400);
      }
      booking.status = "en_route";
      await booking.save();

      await notifyUser({
        recipientUserId: booking.customerId,
        portal: "customer",
        category: "booking",
        title: `Technician en route · ${booking.bookingNumber}`,
        message: `${guard.actor.name} is on the way for ${booking.serviceSnapshot.title}.`,
        href: "/customer/bookings",
      });

      return ok({ message: "Status updated: En Route to customer location." });
    }

    if (parsed.action === "start_job") {
      if (booking.status !== "assigned" && booking.status !== "en_route") {
        return fail("Job cannot be started from its current state.", 400);
      }

      // Hard Gate: Cannot start service until quotation is approved by the customer
      const gate = await evaluateStartJobGate(booking);
      if (!gate.canStart) {
        return fail(gate.reason, 403, {
          quotationRequired: true,
          quoteNumber: gate.quoteNumber,
          quoteStatus: gate.quoteStatus,
        });
      }

      if (!/^\d{4}$/.test(parsed.otp)) {
        return fail(
          "Enter the 4-digit Start OTP provided by the customer.",
          400
        );
      }
      if (parsed.otp !== booking.startOtp) {
        return fail("Incorrect Start OTP. Please verify with the customer.", 400);
      }

      booking.status = "in_progress";
      booking.startedAt = new Date();
      await booking.save();

      if (booking.technicianProfileId) {
        await TechnicianProfile.updateOne(
          { _id: booking.technicianProfileId },
          { $set: { availabilityStatus: "on_job" } }
        );
      }

      await notifyUser({
        recipientUserId: booking.customerId,
        portal: "customer",
        category: "booking",
        title: `Service started · ${booking.bookingNumber}`,
        message: `Start OTP verified by ${guard.actor.name}. Job is now in progress.`,
        href: "/customer/bookings",
      });

      return ok({ message: "Start OTP verified! Job is now In Progress." });
    }

    // action === "complete_job"
    if (booking.status !== "in_progress") {
      return fail("Only in-progress jobs can be completed.", 400);
    }
    if (!/^\d{4}$/.test(parsed.otp)) {
      return fail(
        "Enter the 4-digit Completion OTP provided by the customer.",
        400
      );
    }
    if (parsed.otp !== booking.completionOtp) {
      return fail(
        "Incorrect Completion OTP. Please confirm with the customer.",
        400
      );
    }

    booking.status = "completed";
    booking.completedAt = new Date();
    booking.paymentStatus =
      booking.pricing.totalAmount > 0 ? "paid" : "unpaid";
    booking.technicianNotes = parsed.technicianNotes;
    await booking.save();

    const techPayout = booking.pricing.technicianPayoutAmount || 0;
    const bizNet = booking.pricing.businessNetAmount || 0;

    await Promise.all([
      booking.technicianProfileId
        ? TechnicianProfile.updateOne(
            { _id: booking.technicianProfileId },
            {
              $inc: {
                walletBalance: techPayout,
                totalJobsCompleted: 1,
              },
              $set: { availabilityStatus: "available" },
            }
          )
        : Promise.resolve(),
      bizNet > 0
        ? Business.updateOne(
            { _id: booking.businessId },
            { $inc: { walletBalance: bizNet } }
          )
        : Promise.resolve(),
    ]);

    const invoiceResult = await ensureInvoiceForBooking(booking._id, {
      sendEmailNow: true,
      reason: "booking_completed",
      technicianName: guard.actor.name,
      technicianNotes: parsed.technicianNotes,
    });

    const business = await Business.findById(booking.businessId)
      .select("name contactEmail ownerId")
      .lean();

    const sideEffects: Promise<unknown>[] = [
      notifyUser({
        recipientUserId: booking.customerId,
        portal: "customer",
        category: "invoice",
        title: `Job completed · ${booking.bookingNumber}`,
        message: invoiceResult.invoice
          ? `Invoice ${invoiceResult.invoice.invoiceNumber} is ready to download. Please rate your experience.`
          : `${guard.actor.name} completed your visit for ${booking.serviceSnapshot.title}.`,
        href: "/customer/bookings",
      }),
    ];

    if (business?.ownerId) {
      sideEffects.push(
        notifyUser({
          recipientUserId: business.ownerId,
          portal: "business",
          businessId: booking.businessId,
          category: "booking",
          title: `Job completed · ${booking.bookingNumber}`,
          message: `${guard.actor.name} completed ${booking.serviceSnapshot.title}${
            bizNet > 0
              ? ` (₹${bizNet.toLocaleString("en-IN")} net credited to wallet).`
              : "."
          }`,
          href: `/business/${booking.businessId.toString()}/bookings`,
        })
      );
    }

    if (invoiceResult.skippedZeroQuote) {
      const customer = await User.findById(booking.customerId)
        .select("name email")
        .lean();

      if (customer?.email) {
        sideEffects.push(
          sendEmail({
            to: customer.email,
            subject: `Visit Completed: ${booking.bookingNumber}`,
            heading: `Site Visit Completed · ${booking.bookingNumber}`,
            bodyHtml: `
              <p>Hi ${customer.name},</p>
              <p><strong>${guard.actor.name}</strong> completed the visit for <strong>${booking.serviceSnapshot.title}</strong>.</p>
              ${
                parsed.technicianNotes
                  ? `<p><strong>Technician Notes:</strong> ${parsed.technicianNotes}</p>`
                  : ""
              }
            `,
          }).catch(() => {})
        );
      }

      if (business?.contactEmail) {
        sideEffects.push(
          sendEmail({
            to: business.contactEmail,
            subject: `Completed: ${booking.bookingNumber}`,
            heading: `Visit Completed by ${guard.actor.name}`,
            bodyHtml: `
              <p>Technician <strong>${guard.actor.name}</strong> completed <strong>${booking.bookingNumber}</strong>.</p>
            `,
          }).catch(() => {})
        );
      }
    }

    await Promise.allSettled(sideEffects);

    return ok({
      message: `Job completed! ₹${techPayout.toLocaleString("en-IN")} credited to your earnings wallet${
        invoiceResult.invoice
          ? ` and Invoice ${invoiceResult.invoice.invoiceNumber} issued to customer.`
          : "."
      }`,
      creditedAmount: techPayout,
      invoiceNumber: invoiceResult.invoice?.invoiceNumber ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

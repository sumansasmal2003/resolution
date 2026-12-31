import mongoose from "mongoose";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { Invoice } from "@/models/Invoice";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { Business } from "@/models/Business";
import { User } from "@/models/User";

const interveneSchema = z.object({
  entityType: z.enum(["booking", "order"]),
  entityId: z.string().trim().min(1),
  reason: z.string().trim().min(5, "Enter a clear dispute/intervention reason").max(500),
});

export async function PATCH(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_disputes" });
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = interveneSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.entityId)) {
      return fail("Invalid entity ID.", 400);
    }

    if (parsed.entityType === "booking") {
      const booking = await Booking.findById(parsed.entityId);
      if (!booking) return fail("Booking not found.", 404);

      if (booking.status === "completed" || booking.status === "cancelled") {
        return fail(
          `Booking ${booking.bookingNumber} is already ${booking.status}.`,
          400
        );
      }

      const wasInProgress = booking.status === "in_progress";
      booking.status = "cancelled";
      booking.cancelledBy = "admin";
      booking.cancellationReason = `[Admin] ${parsed.reason}`;
      await booking.save();

      if (wasInProgress && booking.technicianProfileId) {
        await TechnicianProfile.updateOne(
          { _id: booking.technicianProfileId },
          { $set: { availabilityStatus: "available" } }
        );
      }

      await recordAuditLog({
        actor: guard.actor,
        action: "BOOKING_ADMIN_CANCELLED",
        targetCollection: "bookings",
        targetId: booking._id.toString(),
        summary: `Admin force-cancelled booking ${booking.bookingNumber}`,
        changes: { reason: parsed.reason },
        ipAddress: guard.ipAddress,
      });

      const [customer, business] = await Promise.all([
        User.findById(booking.customerId).select("name email").lean(),
        Business.findById(booking.businessId).select("name contactEmail").lean(),
      ]);

      await Promise.allSettled([
        customer?.email
          ? sendEmail({
              to: customer.email,
              subject: `Booking Cancelled by Platform Support: ${booking.bookingNumber}`,
              heading: `Booking ${booking.bookingNumber} Cancelled`,
              bodyHtml: `<p>Hi ${customer.name},</p><p>Platform administration cancelled booking <strong>${booking.bookingNumber}</strong> (${booking.serviceSnapshot.title}).</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
            })
          : Promise.resolve(),
        business?.contactEmail
          ? sendEmail({
              to: business.contactEmail,
              subject: `Admin Intervention: Booking ${booking.bookingNumber} Cancelled`,
              heading: `Booking ${booking.bookingNumber} Cancelled`,
              bodyHtml: `<p>Platform administration cancelled booking <strong>${booking.bookingNumber}</strong>.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
            })
          : Promise.resolve(),
      ]);

      return ok({
        message: `Booking ${booking.bookingNumber} force-cancelled and parties notified.`,
      });
    }

    // entityType === "order"
    const order = await Order.findById(parsed.entityId);
    if (!order) return fail("Order not found.", 404);

    if (
      order.fulfillmentStatus === "delivered" ||
      order.fulfillmentStatus === "cancelled"
    ) {
      return fail(
        `Order ${order.orderNumber} is already ${order.fulfillmentStatus}.`,
        400
      );
    }

    order.fulfillmentStatus = "cancelled";
    order.cancelledAt = new Date();
    order.cancelledBy = "admin";
    order.cancellationReason = `[Admin] ${parsed.reason}`;
    if (order.paymentStatus === "paid") {
      order.paymentStatus = "refunded";
    }
    await order.save();

    await Promise.all([
      ...order.items.map((item) =>
        Product.updateOne(
          { _id: item.productId },
          {
            $inc: {
              stockQty: item.quantity,
              totalSold: -item.quantity,
            },
          }
        )
      ),
      order.invoiceId
        ? Invoice.updateOne(
            { _id: order.invoiceId, amountPaid: 0 },
            { $set: { status: "void", balanceDue: 0 } }
          )
        : Promise.resolve(),
    ]);

    await recordAuditLog({
      actor: guard.actor,
      action: "ORDER_ADMIN_CANCELLED",
      targetCollection: "orders",
      targetId: order._id.toString(),
      summary: `Admin force-cancelled order ${order.orderNumber} and restocked items`,
      changes: { reason: parsed.reason },
      ipAddress: guard.ipAddress,
    });

    const [customer, business] = await Promise.all([
      User.findById(order.customerId).select("name email").lean(),
      Business.findById(order.businessId).select("name contactEmail").lean(),
    ]);

    await Promise.allSettled([
      customer?.email
        ? sendEmail({
            to: customer.email,
            subject: `Order Cancelled by Platform Support: ${order.orderNumber}`,
            heading: `Order ${order.orderNumber} Cancelled`,
            bodyHtml: `<p>Hi ${customer.name},</p><p>Platform administration cancelled order <strong>${order.orderNumber}</strong>.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
          })
        : Promise.resolve(),
      business?.contactEmail
        ? sendEmail({
            to: business.contactEmail,
            subject: `Admin Intervention: Order ${order.orderNumber} Cancelled`,
            heading: `Order ${order.orderNumber} Cancelled & Restocked`,
            bodyHtml: `<p>Platform administration cancelled order <strong>${order.orderNumber}</strong> and restored your product inventory.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
          })
        : Promise.resolve(),
    ]);

    return ok({
      message: `Order ${order.orderNumber} force-cancelled and inventory restored.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import mongoose from "mongoose";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { emailInvoicePdf } from "@/lib/billing-service";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { Invoice } from "@/models/Invoice";
import { Business } from "@/models/Business";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { User } from "@/models/User";

const updateOrderSchema = z.object({
  fulfillmentStatus: z.enum([
    "confirmed",
    "packed",
    "shipped",
    "delivered",
    "cancelled",
  ]),
  courierName: z.string().trim().max(80).optional().default(""),
  trackingNumber: z.string().trim().max(100).optional().default(""),
  cancellationReason: z.string().trim().max(500).optional().default(""),
});

async function releaseAssignedDeliveryPartner(
  profileId?: mongoose.Types.ObjectId | null
) {
  if (!profileId) return;
  const profile = await DeliveryPartnerProfile.findById(profileId);
  if (!profile) return;

  profile.activeOrderCount = Math.max(0, (profile.activeOrderCount || 0) - 1);
  if (
    profile.availabilityStatus === "busy" &&
    profile.activeOrderCount < profile.maxConcurrentOrders
  ) {
    profile.availabilityStatus = "online";
  }
  await profile.save();
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; orderId: string }> }
) {
  try {
    const { businessId, orderId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return fail("Invalid order ID.", 400);
    }

    const body = await request.json();
    const parsed = updateOrderSchema.parse(body);

    const order = await Order.findOne({
      _id: orderId,
      businessId: guard.business._id,
    });
    if (!order) return fail("Order not found.", 404);

    if (
      order.fulfillmentStatus === "delivered" ||
      order.fulfillmentStatus === "cancelled"
    ) {
      return fail(
        `Order is already ${order.fulfillmentStatus} and cannot be modified.`,
        400
      );
    }

    const customer = await User.findById(order.customerId)
      .select("name email")
      .lean();

    if (parsed.fulfillmentStatus === "cancelled") {
      const assignedProfileId = order.deliveryPartnerProfileId;
      const assignedUserId = order.deliveryPartnerUserId;

      order.fulfillmentStatus = "cancelled";
      order.cancelledAt = new Date();
      order.cancelledBy = "business";
      order.cancellationReason =
        parsed.cancellationReason || "Cancelled by seller.";
      await order.save();

      await Promise.all([
        releaseAssignedDeliveryPartner(assignedProfileId),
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

      const cancelNotifs: Promise<unknown>[] = [
        notifyUser({
          recipientUserId: order.customerId,
          portal: "customer",
          category: "order",
          title: `Order ${order.orderNumber} cancelled`,
          message: `${guard.business.name} cancelled your order. Reason: ${order.cancellationReason}`,
          href: "/customer/orders",
        }),
      ];

      if (assignedUserId) {
        cancelNotifs.push(
          notifyUser({
            recipientUserId: assignedUserId,
            portal: "delivery",
            businessId: guard.business._id,
            category: "delivery",
            title: `Delivery cancelled · ${order.orderNumber}`,
            message: `${guard.business.name} cancelled this order. Your slot has been freed.`,
            href: "/delivery/orders",
          })
        );
      }

      await Promise.allSettled(cancelNotifs);

      if (customer?.email) {
        await sendEmail({
          to: customer.email,
          subject: `Order Cancelled: ${order.orderNumber}`,
          heading: `Order ${order.orderNumber} Cancelled`,
          bodyHtml: `
            <p>Hi ${customer.name},</p>
            <p>Your order <strong>${order.orderNumber}</strong> from <strong>${guard.business.name}</strong> has been cancelled.</p>
            <p><strong>Reason:</strong> ${order.cancellationReason}</p>
          `,
        }).catch(() => {});
      }

      return ok({
        message: `Order ${order.orderNumber} cancelled and stock restored.`,
      });
    }

    if (parsed.fulfillmentStatus === "shipped") {
      order.courierName = parsed.courierName || order.courierName;
      order.trackingNumber = parsed.trackingNumber || order.trackingNumber;
    }

    order.fulfillmentStatus = parsed.fulfillmentStatus;

    const wasAssignedNotDelivered =
      Boolean(order.deliveryPartnerProfileId) &&
      order.deliveryStatus !== "delivered";

    if (parsed.fulfillmentStatus === "delivered") {
      order.deliveredAt = new Date();
      order.paymentStatus = "paid";
      if (order.deliveryPartnerProfileId) {
        order.deliveryStatus = "delivered";
      }
    }

    await order.save();

    if (parsed.fulfillmentStatus === "delivered" && wasAssignedNotDelivered) {
      await releaseAssignedDeliveryPartner(order.deliveryPartnerProfileId);
    }

    await notifyUser({
      recipientUserId: order.customerId,
      portal: "customer",
      category: "order",
      title: `Order ${order.orderNumber} ${parsed.fulfillmentStatus}`,
      message:
        parsed.fulfillmentStatus === "shipped" && order.trackingNumber
          ? `Shipped via ${order.courierName || "courier"} (Tracking: ${order.trackingNumber}).`
          : parsed.fulfillmentStatus === "delivered"
          ? `Delivered by ${guard.business.name}. Your paid invoice PDF is ready.`
          : `Updated to ${parsed.fulfillmentStatus} by ${guard.business.name}.`,
      href: "/customer/orders",
    });

    if (parsed.fulfillmentStatus === "shipped" && customer?.email) {
      await sendEmail({
        to: customer.email,
        subject: `Order Shipped: ${order.orderNumber}`,
        heading: `Your order ${order.orderNumber} is on the way`,
        bodyHtml: `
          <p>Hi ${customer.name},</p>
          <p><strong>${guard.business.name}</strong> has shipped your order <strong>${order.orderNumber}</strong>.</p>
          ${
            order.courierName || order.trackingNumber
              ? `<div style="margin: 16px 0; padding: 12px; background: #f4f4f5; border-radius: 8px;">
                  ${order.courierName ? `<p style="margin: 0 0 4px;"><strong>Courier:</strong> ${order.courierName}</p>` : ""}
                  ${order.trackingNumber ? `<p style="margin: 0;"><strong>Tracking ID:</strong> ${order.trackingNumber}</p>` : ""}
                </div>`
              : ""
          }
        `,
      }).catch(() => {});
    }

    if (parsed.fulfillmentStatus === "delivered") {
      if (order.pricing.businessNetAmount > 0) {
        await Business.updateOne(
          { _id: guard.business._id },
          { $inc: { walletBalance: order.pricing.businessNetAmount } }
        );
      }

      if (order.invoiceId) {
        const invoice = await Invoice.findById(order.invoiceId);
        if (invoice && invoice.status !== "void") {
          const settledNow = invoice.balanceDue;
          if (settledNow > 0) {
            invoice.payments.push({
              amount: settledNow,
              method: order.paymentMethod === "cod" ? "cash" : "online",
              reference: `Settled on delivery of ${order.orderNumber}`,
              recordedAt: new Date(),
            });
          }
          invoice.amountPaid = invoice.grandTotal;
          invoice.balanceDue = 0;
          invoice.status = "paid";
          invoice.paidAt = new Date();
          await invoice.save();

          await emailInvoicePdf(guard.business, invoice, {
            reason: "payment_received",
            paidAmount: settledNow > 0 ? settledNow : invoice.grandTotal,
            paymentMethod: order.paymentMethod === "cod" ? "cash" : "online",
          });
        }
      }
    }

    return ok({
      message: `Order ${order.orderNumber} updated to ${parsed.fulfillmentStatus}.`,
      fulfillmentStatus: order.fulfillmentStatus,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

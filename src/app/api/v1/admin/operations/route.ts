import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { Order } from "@/models/Order";
import "@/models/Business";
import "@/models/User";

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_disputes" });
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "bookings";
    const status = searchParams.get("status") || "all";
    const q = (searchParams.get("q") || "").trim();

    if (type === "orders") {
      const filter: Record<string, unknown> = {};
      if (status !== "all") filter.fulfillmentStatus = status;
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$or = [{ orderNumber: regex }, { orderGroupId: regex }];
      }

      const orders = await Order.find(filter)
        .populate("businessId", "name contactEmail")
        .populate("customerId", "name email")
        .sort({ createdAt: -1 })
        .limit(80)
        .lean();

      return NextResponse.json(
        {
          success: true,
          data: {
            orders: orders.map((o) => {
              const biz = o.businessId as unknown as { name?: string } | null;
              const cust = o.customerId as unknown as {
                name?: string;
                email?: string;
              } | null;
              return {
                id: o._id.toString(),
                orderNumber: o.orderNumber,
                businessName: biz?.name ?? "Business",
                customerName: cust?.name ?? "Customer",
                customerEmail: cust?.email ?? "",
                itemCount: o.items.length,
                grandTotal: o.pricing.grandTotal,
                platformCommissionAmount: o.pricing.platformCommissionAmount,
                paymentMethod: o.paymentMethod,
                paymentStatus: o.paymentStatus,
                fulfillmentStatus: o.fulfillmentStatus,
                cancelledBy: o.cancelledBy,
                cancellationReason: o.cancellationReason,
                createdAt: o.createdAt,
              };
            }),
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    // type === "bookings"
    const filter: Record<string, unknown> = {};
    if (status !== "all") filter.status = status;
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { bookingNumber: regex },
        { "serviceSnapshot.title": regex },
      ];
    }

    const bookings = await Booking.find(filter)
      .populate("businessId", "name")
      .populate("customerId", "name email")
      .populate("technicianUserId", "name")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();

    return NextResponse.json(
      {
        success: true,
        data: {
          bookings: bookings.map((b) => {
            const biz = b.businessId as unknown as { name?: string } | null;
            const cust = b.customerId as unknown as {
              name?: string;
              email?: string;
            } | null;
            const tech = b.technicianUserId as unknown as {
              name?: string;
            } | null;
            return {
              id: b._id.toString(),
              bookingNumber: b.bookingNumber,
              serviceTitle: b.serviceSnapshot.title,
              pricingType: b.serviceSnapshot.pricingType,
              businessName: biz?.name ?? "Business",
              customerName: cust?.name ?? "Customer",
              customerEmail: cust?.email ?? "",
              technicianName: tech?.name ?? null,
              scheduledDate: b.scheduledDate,
              scheduledSlot: b.scheduledSlot,
              totalAmount: b.pricing.totalAmount,
              platformCommissionAmount: b.pricing.platformCommissionAmount,
              paymentStatus: b.paymentStatus,
              status: b.status,
              cancelledBy: b.cancelledBy,
              cancellationReason: b.cancellationReason,
              createdAt: b.createdAt,
            };
          }),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

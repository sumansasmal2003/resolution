import { NextResponse } from "next/server";
import { requireDeliveryPartner } from "@/lib/delivery-guard";
import { handleApiError } from "@/lib/api-response";
import { Order } from "@/models/Order";
import "@/models/Business";
import "@/models/User";

export async function GET(request: Request) {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "active";

    const query: Record<string, unknown> = {
      deliveryPartnerUserId: guard.actor.userId,
    };

    if (scope === "active") {
      query.deliveryStatus = {
        $in: ["assigned", "accepted", "picked_up", "out_for_delivery"],
      };
      query.fulfillmentStatus = { $ne: "cancelled" };
    } else if (scope === "completed") {
      query.deliveryStatus = "delivered";
    }

    const orders = await Order.find(query)
      .populate("businessId", "name contactPhone address storeLocation")
      .populate("customerId", "name phone")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json(
      {
        success: true,
        data: {
          orders: orders.map((o) => {
            const biz = o.businessId as unknown as {
              _id?: { toString(): string };
              name?: string;
              contactPhone?: string;
              address?: {
                line1?: string;
                city?: string;
                state?: string;
                pincode?: string;
              };
              storeLocation?: { coordinates?: [number, number] };
            } | null;

            const cust = o.customerId as unknown as {
              name?: string;
              phone?: string;
            } | null;

            return {
              id: o._id.toString(),
              orderNumber: o.orderNumber,
              fulfillmentStatus: o.fulfillmentStatus,
              deliveryStatus: o.deliveryStatus,
              deliveryDistanceKm: o.deliveryDistanceKm ?? 0,
              deliveryPayoutAmount: o.deliveryPayoutAmount ?? 0,
              paymentMethod: o.paymentMethod,
              paymentStatus: o.paymentStatus,
              grandTotal: o.pricing.grandTotal,
              items: o.items.map((i) => ({
                title: i.title,
                quantity: i.quantity,
                unit: i.unit,
              })),
              customerNotes: o.customerNotes,
              pickup: {
                businessName: biz?.name ?? "Store",
                phone: biz?.contactPhone ?? "",
                address: [
                  biz?.address?.line1,
                  biz?.address?.city,
                  biz?.address?.state,
                  biz?.address?.pincode,
                ]
                  .filter(Boolean)
                  .join(", "),
                coords:
                  biz?.storeLocation?.coordinates?.length === 2
                    ? {
                        lng: biz.storeLocation.coordinates[0],
                        lat: biz.storeLocation.coordinates[1],
                      }
                    : null,
              },
              dropoff: {
                customerName: cust?.name ?? "Customer",
                phone: o.customerPhone || cust?.phone || "",
                address: [
                  o.shippingAddress.line1,
                  o.shippingAddress.line2,
                  o.shippingAddress.city,
                  o.shippingAddress.state,
                  o.shippingAddress.pincode,
                ]
                  .filter(Boolean)
                  .join(", "),
                pincode: o.shippingAddress.pincode,
                coords:
                  o.shippingLocation?.coordinates?.length === 2
                    ? {
                        lng: o.shippingLocation.coordinates[0],
                        lat: o.shippingLocation.coordinates[1],
                      }
                    : null,
              },
              pickedUpAt: o.pickedUpAt ?? null,
              outForDeliveryAt: o.outForDeliveryAt ?? null,
              deliveredAt: o.deliveredAt ?? null,
              createdAt: o.createdAt,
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

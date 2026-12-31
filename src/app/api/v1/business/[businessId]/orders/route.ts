import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { handleApiError } from "@/lib/api-response";
import { Order } from "@/models/Order";
import "@/models/User";
import "@/models/Invoice";
import "@/models/DeliveryPartnerProfile";

export async function GET(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "all";

    const query: Record<string, unknown> = { businessId: guard.business._id };
    if (status === "active") {
      query.fulfillmentStatus = {
        $in: ["pending", "confirmed", "packed", "shipped"],
      };
    } else if (status !== "all") {
      query.fulfillmentStatus = status;
    }

    const orders = await Order.find(query)
      .populate("customerId", "name email phone")
      .populate("invoiceId", "invoiceNumber status")
      .populate("deliveryPartnerUserId", "name phone")
      .populate(
        "deliveryPartnerProfileId",
        "vehicle.vehicleType vehicle.vehicleNumber availabilityStatus"
      )
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();

    return NextResponse.json(
      {
        success: true,
        data: {
          orders: orders.map((o) => {
            const cust = o.customerId as unknown as {
              name?: string;
              email?: string;
              phone?: string;
            } | null;
            const inv = o.invoiceId as unknown as {
              _id?: { toString(): string };
              invoiceNumber?: string;
              status?: string;
            } | null;
            const riderUser = o.deliveryPartnerUserId as unknown as {
              _id?: { toString(): string };
              name?: string;
              phone?: string;
            } | null;
            const riderProfile = o.deliveryPartnerProfileId as unknown as {
              _id?: { toString(): string };
              vehicle?: { vehicleType?: string; vehicleNumber?: string };
              availabilityStatus?: string;
            } | null;

            return {
              id: o._id.toString(),
              orderGroupId: o.orderGroupId,
              orderNumber: o.orderNumber,
              items: o.items,
              shippingAddress: o.shippingAddress,
              hasShippingLocation: Boolean(
                o.shippingLocation?.coordinates?.length === 2
              ),
              customerPhone: o.customerPhone,
              customerNotes: o.customerNotes,
              pricing: o.pricing,
              paymentMethod: o.paymentMethod,
              paymentStatus: o.paymentStatus,
              fulfillmentStatus: o.fulfillmentStatus,
              courierName: o.courierName,
              trackingNumber: o.trackingNumber,
              deliveryStatus: o.deliveryStatus ?? "unassigned",
              deliveryDistanceKm: o.deliveryDistanceKm ?? 0,
              deliveryPayoutAmount: o.deliveryPayoutAmount ?? 0,
              deliveryPartner: riderUser
                ? {
                    profileId: riderProfile?._id?.toString() ?? "",
                    userId: riderUser._id?.toString() ?? "",
                    name: riderUser.name ?? "Delivery Partner",
                    phone: riderUser.phone ?? "",
                    vehicleType: riderProfile?.vehicle?.vehicleType ?? "",
                    vehicleNumber: riderProfile?.vehicle?.vehicleNumber ?? "",
                    availabilityStatus:
                      riderProfile?.availabilityStatus ?? "offline",
                  }
                : null,
              pickedUpAt: o.pickedUpAt ?? null,
              outForDeliveryAt: o.outForDeliveryAt ?? null,
              deliveredAt: o.deliveredAt ?? null,
              cancellationReason: o.cancellationReason,
              createdAt: o.createdAt,
              customer: {
                name: cust?.name ?? "Customer",
                email: cust?.email ?? "",
                phone: o.customerPhone || cust?.phone || "",
              },
              invoice: inv
                ? {
                    id: inv._id?.toString() ?? "",
                    invoiceNumber: inv.invoiceNumber ?? "",
                    status: inv.status ?? "",
                  }
                : null,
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

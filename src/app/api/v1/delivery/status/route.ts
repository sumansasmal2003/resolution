import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDeliveryPartner } from "@/lib/delivery-guard";
import { toGeoPoint } from "@/lib/location";
import { ok, handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { Order } from "@/models/Order";
import "@/models/Business";

const updateStatusSchema = z.object({
  availabilityStatus: z.enum(["online", "offline"]).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

export async function GET() {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    const [profiles, activeOrdersCount, todayCompletedCount] = await Promise.all([
      DeliveryPartnerProfile.find({
        userId: guard.actor.userId,
        approvalStatus: "approved",
        isActive: true,
      })
        .populate("businessId", "name address contactPhone")
        .lean(),
      Order.countDocuments({
        deliveryPartnerUserId: guard.actor.userId,
        deliveryStatus: {
          $in: ["assigned", "accepted", "picked_up", "out_for_delivery"],
        },
        fulfillmentStatus: { $ne: "cancelled" },
      }),
      Order.countDocuments({
        deliveryPartnerUserId: guard.actor.userId,
        deliveryStatus: "delivered",
        deliveredAt: {
          $gte: new Date(new Date().setHours(0, 0, 0, 0)),
        },
      }),
    ]);

    const totalWalletBalance = profiles.reduce(
      (sum, p) => sum + (p.walletBalance || 0),
      0
    );
    const totalDeliveries = profiles.reduce(
      (sum, p) => sum + (p.totalDeliveriesCompleted || 0),
      0
    );
    const isOnline = profiles.some(
      (p) =>
        p.availabilityStatus === "online" || p.availabilityStatus === "busy"
    );
    const latestGps = profiles
      .map((p) => p.locationUpdatedAt)
      .filter(Boolean)
      .sort((a, b) => new Date(b!).getTime() - new Date(a!).getTime())[0] ?? null;

    return NextResponse.json(
      {
        success: true,
        data: {
          summary: {
            isOnline,
            activeOrdersCount,
            todayCompletedCount,
            totalDeliveries,
            totalWalletBalance,
            lastGpsUpdate: latestGps,
          },
          profiles: profiles.map((p) => {
            const biz = p.businessId as unknown as {
              _id?: { toString(): string };
              name?: string;
              contactPhone?: string;
              address?: { city?: string; pincode?: string };
            } | null;

            return {
              profileId: p._id.toString(),
              businessId: biz?._id?.toString() ?? "",
              businessName: biz?.name ?? "Business",
              businessPhone: biz?.contactPhone ?? "",
              businessCity: biz?.address?.city ?? "",
              availabilityStatus: p.availabilityStatus,
              activeOrderCount: p.activeOrderCount,
              maxConcurrentOrders: p.maxConcurrentOrders,
              servicePincodes: p.servicePincodes,
              maxRadiusKm: p.maxRadiusKm,
              payoutType: p.payoutType,
              basePayoutAmount: p.basePayoutAmount,
              perKmRate: p.perKmRate,
              walletBalance: p.walletBalance,
              totalDeliveriesCompleted: p.totalDeliveriesCompleted,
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

export async function PATCH(request: Request) {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = updateStatusSchema.parse(body);

    const updateSet: Record<string, unknown> = {};

    if (
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number"
    ) {
      updateSet.currentLocation = toGeoPoint(parsed.longitude, parsed.latitude);
      updateSet.locationUpdatedAt = new Date();
    }

    if (parsed.availabilityStatus) {
      updateSet.availabilityStatus = parsed.availabilityStatus;
    }

    if (Object.keys(updateSet).length > 0) {
      await DeliveryPartnerProfile.updateMany(
        {
          userId: guard.actor.userId,
          approvalStatus: "approved",
          isActive: true,
        },
        { $set: updateSet }
      );
    }

    return ok({
      message: parsed.availabilityStatus
        ? `Status updated to ${parsed.availabilityStatus.toUpperCase()}.`
        : "GPS location synced.",
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

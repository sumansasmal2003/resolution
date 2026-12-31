import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import "@/models/User";

export async function GET(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status") || "all";

    const query: Record<string, unknown> = {
      businessId: guard.business._id,
    };

    if (
      statusFilter === "pending" ||
      statusFilter === "approved" ||
      statusFilter === "rejected" ||
      statusFilter === "suspended"
    ) {
      query.approvalStatus = statusFilter;
    }

    const [profiles, allProfiles] = await Promise.all([
      DeliveryPartnerProfile.find(query)
        .populate("userId", "name email phone status isEmailVerified")
        .sort({ createdAt: -1 })
        .lean(),
      DeliveryPartnerProfile.find({ businessId: guard.business._id })
        .select("approvalStatus availabilityStatus")
        .lean(),
    ]);

    const summary = {
      total: allProfiles.length,
      pending: allProfiles.filter((p) => p.approvalStatus === "pending").length,
      approved: allProfiles.filter((p) => p.approvalStatus === "approved").length,
      onlineNow: allProfiles.filter(
        (p) =>
          p.approvalStatus === "approved" && p.availabilityStatus === "online"
      ).length,
      rejected: allProfiles.filter((p) => p.approvalStatus === "rejected").length,
      suspended: allProfiles.filter((p) => p.approvalStatus === "suspended")
        .length,
    };

    const nowMs = Date.now();

    return NextResponse.json(
      {
        success: true,
        data: {
          summary,
          partners: profiles.map((p) => {
            const user = p.userId as unknown as {
              _id?: { toString(): string };
              name?: string;
              email?: string;
              phone?: string;
              status?: string;
              isEmailVerified?: boolean;
            } | null;

            const gpsFresh = Boolean(
              p.locationUpdatedAt &&
                nowMs - new Date(p.locationUpdatedAt).getTime() <= 15 * 60 * 1000
            );

            return {
              id: p._id.toString(),
              userId: user?._id?.toString() ?? "",
              name: user?.name ?? "Delivery Partner",
              email: user?.email ?? "",
              phone: user?.phone ?? "",
              isEmailVerified: Boolean(user?.isEmailVerified),
              approvalStatus: p.approvalStatus,
              rejectionReason: p.rejectionReason,
              approvedAt: p.approvedAt ?? null,
              kyc: {
                panMasked: p.kyc.panMasked,
                aadhaarMasked: p.kyc.aadhaarMasked,
                drivingLicenseNumber: p.kyc.drivingLicenseNumber,
                dateOfBirth: p.kyc.dateOfBirth,
              },
              vehicle: p.vehicle,
              bankDetails: {
                accountHolderName: p.bankDetails.accountHolderName,
                bankName: p.bankDetails.bankName,
                accountNumberMasked: p.bankDetails.accountNumberMasked,
                ifscCode: p.bankDetails.ifscCode,
                upiId: p.bankDetails.upiId,
                preferredMethod: p.bankDetails.preferredMethod,
              },
              address: p.address,
              servicePincodes: p.servicePincodes,
              maxRadiusKm: p.maxRadiusKm,
              hasLocation: Boolean(p.currentLocation?.coordinates?.length === 2),
              locationUpdatedAt: p.locationUpdatedAt ?? null,
              gpsFresh,
              availabilityStatus: p.availabilityStatus,
              activeOrderCount: p.activeOrderCount,
              maxConcurrentOrders: p.maxConcurrentOrders,
              payoutType: p.payoutType,
              basePayoutAmount: p.basePayoutAmount,
              perKmRate: p.perKmRate,
              walletBalance: p.walletBalance,
              totalDeliveriesCompleted: p.totalDeliveriesCompleted,
              ratingAvg: p.ratingAvg,
              ratingCount: p.ratingCount,
              createdAt: p.createdAt,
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

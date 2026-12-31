import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { Service } from "@/models/Service";
import { Product } from "@/models/Product";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import "@/models/User";
import "@/models/Sector";

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_kyc" });
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const kycStatus = searchParams.get("kycStatus") || "all";
    const activeFilter = searchParams.get("active") || "all";
    const q = (searchParams.get("q") || "").trim();

    const query: Record<string, unknown> = {};
    if (
      kycStatus === "pending" ||
      kycStatus === "approved" ||
      kycStatus === "rejected"
    ) {
      query["kyc.status"] = kycStatus;
    }
    if (activeFilter === "active") query.isActive = true;
    if (activeFilter === "suspended") query.isActive = false;

    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { name: regex },
        { contactEmail: regex },
        { "address.city": regex },
      ];
    }

    const businesses = await Business.find(query)
      .populate("ownerId", "name email phone status")
      .populate("sectorId", "name defaultCommissionRate")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const bizIds = businesses.map((b) => b._id);

    const [svcAgg, prodAgg, techAgg] = await Promise.all([
      bizIds.length > 0
        ? Service.aggregate([
            { $match: { businessId: { $in: bizIds } } },
            { $group: { _id: "$businessId", count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      bizIds.length > 0
        ? Product.aggregate([
            { $match: { businessId: { $in: bizIds } } },
            { $group: { _id: "$businessId", count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      bizIds.length > 0
        ? TechnicianProfile.aggregate([
            { $match: { businessId: { $in: bizIds }, isActive: true } },
            { $group: { _id: "$businessId", count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
    ]);

    const svcMap = new Map(svcAgg.map((r) => [String(r._id), Number(r.count)]));
    const prodMap = new Map(
      prodAgg.map((r) => [String(r._id), Number(r.count)])
    );
    const techMap = new Map(
      techAgg.map((r) => [String(r._id), Number(r.count)])
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          businesses: businesses.map((b) => {
            const id = b._id.toString();
            const owner = b.ownerId as unknown as {
              name?: string;
              email?: string;
              status?: string;
            } | null;
            const sector = b.sectorId as unknown as {
              name?: string;
              defaultCommissionRate?: number;
            } | null;

            return {
              id,
              name: b.name,
              slug: b.slug,
              contactEmail: b.contactEmail,
              contactPhone: b.contactPhone,
              city: b.address.city,
              state: b.address.state,
              servicePincodes: b.servicePincodes,
              isActive: b.isActive,
              kyc: {
                status: b.kyc.status,
                gstNumber: b.kyc.gstNumber || "",
                panNumber: b.kyc.panNumber || "",
                tradeLicenseNumber: b.kyc.tradeLicenseNumber || "",
                rejectionReason: b.kyc.rejectionReason || "",
              },
              commissionOverride: b.commissionOverride ?? null,
              sectorDefaultCommission: sector?.defaultCommissionRate ?? 10,
              effectiveCommission:
                b.commissionOverride ?? sector?.defaultCommissionRate ?? 10,
              ratingAvg: b.ratingAvg,
              ratingCount: b.ratingCount,
              sectorName: sector?.name ?? "Sector",
              owner: {
                name: owner?.name ?? "Owner",
                email: owner?.email ?? b.contactEmail,
                status: owner?.status ?? "active",
              },
              counts: {
                services: svcMap.get(id) ?? 0,
                products: prodMap.get(id) ?? 0,
                technicians: techMap.get(id) ?? 0,
              },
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

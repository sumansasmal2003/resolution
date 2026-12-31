import { z } from "zod";
import { requireBusinessOwner } from "@/lib/business-guard";
import { geocodeAddress, toGeoPoint } from "@/lib/location";
import { toSlug, withRandomSuffix } from "@/lib/slug";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { Sector } from "@/models/Sector";
import { TechnicianProfile } from "@/models/TechnicianProfile";

const createBusinessSchema = z.object({
  name: z.string().trim().min(2, "Business name is required").max(120),
  sectorId: z.string().trim().min(1, "Please select a sector"),
  description: z.string().trim().max(1000).optional().default(""),
  contactEmail: z
    .string()
    .trim()
    .email("Valid business email required")
    .toLowerCase(),
  contactPhone: z.string().trim().min(7, "Valid phone number required").max(20),
  website: z.string().trim().max(200).optional().default(""),
  address: z.object({
    line1: z.string().trim().min(3, "Address line 1 is required"),
    line2: z.string().trim().optional().default(""),
    city: z.string().trim().min(2, "City is required"),
    state: z.string().trim().min(2, "State is required"),
    pincode: z.string().trim().min(4, "Pincode is required").max(12),
  }),
  latitude: z.preprocess(
    (v) => (v === null || v === undefined || v === "" ? undefined : Number(v)),
    z.number().min(-90).max(90).optional()
  ),
  longitude: z.preprocess(
    (v) => (v === null || v === undefined || v === "" ? undefined : Number(v)),
    z.number().min(-180).max(180).optional()
  ),
  servicePincodes: z.array(z.string().trim().min(4)).optional().default([]),
  gstNumber: z.string().trim().max(20).optional().default(""),
  panNumber: z.string().trim().max(20).optional().default(""),
  tradeLicenseNumber: z.string().trim().max(50).optional().default(""),
  isGstRegistered: z.boolean().optional().default(false),
  defaultTaxRate: z.coerce.number().min(0).max(28).optional().default(18),
  invoicePrefix: z.string().trim().min(2).max(10).optional().default("INV"),
  quotePrefix: z.string().trim().min(2).max(10).optional().default("QTN"),
});

export async function GET() {
  try {
    const guard = await requireBusinessOwner();
    if (!guard.ok) return guard.response;

    const businesses = await Business.find({ ownerId: guard.actor.userId })
      .populate("sectorId", "name slug defaultCommissionRate")
      .sort({ createdAt: -1 })
      .lean();

    const businessIds = businesses.map((b) => b._id);

    const [techCountsRaw, deliveryCountsRaw] = await Promise.all([
      TechnicianProfile.aggregate([
        { $match: { businessId: { $in: businessIds }, isActive: true } },
        { $group: { _id: "$businessId", count: { $sum: 1 } } },
      ]),
      DeliveryPartnerProfile.aggregate([
        {
          $match: {
            businessId: { $in: businessIds },
            approvalStatus: "approved",
            isActive: true,
          },
        },
        { $group: { _id: "$businessId", count: { $sum: 1 } } },
      ]),
    ]);

    const techCountMap = new Map<string, number>();
    for (const row of techCountsRaw) {
      techCountMap.set(row._id.toString(), row.count);
    }

    const deliveryCountMap = new Map<string, number>();
    for (const row of deliveryCountsRaw) {
      deliveryCountMap.set(row._id.toString(), row.count);
    }

    return ok({
      businesses: businesses.map((b) => {
        const sector = b.sectorId as unknown as {
          _id?: { toString(): string };
          name?: string;
          slug?: string;
          defaultCommissionRate?: number;
        } | null;

        const id = b._id.toString();
        return {
          id,
          name: b.name,
          slug: b.slug,
          description: b.description,
          contactEmail: b.contactEmail,
          contactPhone: b.contactPhone,
          address: b.address,
          hasStoreLocation: Boolean(b.storeLocation?.coordinates?.length === 2),
          servicePincodes: b.servicePincodes,
          kycStatus: b.kyc.status,
          rejectionReason: b.kyc.rejectionReason || "",
          walletBalance: b.walletBalance,
          ratingAvg: b.ratingAvg,
          isActive: b.isActive,
          suspensionReason: b.suspensionReason || "",
          suspendedAt: b.suspendedAt ?? null,
          technicianCount: techCountMap.get(id) ?? 0,
          deliveryPartnerCount: deliveryCountMap.get(id) ?? 0,
          createdAt: b.createdAt,
          sector: sector
            ? {
                id: sector._id?.toString() ?? "",
                name: sector.name ?? "Sector",
                slug: sector.slug ?? "",
                defaultCommissionRate: sector.defaultCommissionRate ?? 10,
              }
            : null,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireBusinessOwner();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createBusinessSchema.parse(body);

    const sector = await Sector.findOne({
      _id: parsed.sectorId,
      isActive: true,
    }).lean();

    if (!sector) {
      return fail("Selected sector is invalid or inactive.", 400);
    }

    let slug = toSlug(parsed.name);
    if (!slug) slug = "business";
    const slugTaken = await Business.findOne({ slug }).lean();
    if (slugTaken) {
      slug = withRandomSuffix(slug);
    }

    const pincodes = Array.from(
      new Set([parsed.address.pincode, ...parsed.servicePincodes].filter(Boolean))
    );

    let storeLocation =
      typeof parsed.latitude === "number" && typeof parsed.longitude === "number"
        ? toGeoPoint(parsed.longitude, parsed.latitude)
        : undefined;

    if (!storeLocation) {
      const geocoded = await geocodeAddress(parsed.address);
      if (geocoded) {
        storeLocation = geocoded.geoPoint;
      }
    }

    const business = await Business.create({
      ownerId: guard.actor.userId,
      name: parsed.name,
      slug,
      sectorId: sector._id,
      description: parsed.description,
      contactEmail: parsed.contactEmail,
      contactPhone: parsed.contactPhone,
      website: parsed.website,
      address: parsed.address,
      ...(storeLocation ? { storeLocation } : {}),
      servicePincodes: pincodes,
      kyc: {
        gstNumber: parsed.gstNumber.toUpperCase(),
        panNumber: parsed.panNumber.toUpperCase(),
        tradeLicenseNumber: parsed.tradeLicenseNumber,
        documentUrls: [],
        status: "pending",
      },
      taxConfig: {
        isGstRegistered: parsed.isGstRegistered,
        defaultTaxRate: parsed.defaultTaxRate,
        invoicePrefix: parsed.invoicePrefix.toUpperCase(),
        nextInvoiceSeq: 1001,
        quotePrefix: parsed.quotePrefix.toUpperCase(),
        nextQuoteSeq: 1001,
      },
      isActive: true,
    });

    return ok(
      {
        message:
          "Business registered successfully and submitted for Admin KYC review.",
        business: {
          id: business._id.toString(),
          name: business.name,
          slug: business.slug,
          kycStatus: business.kyc.status,
          hasStoreLocation: Boolean(storeLocation),
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

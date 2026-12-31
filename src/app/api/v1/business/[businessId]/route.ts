import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { round2 } from "@/lib/billing-math";
import { geocodeAddress, toGeoPoint } from "@/lib/location";
import { ok, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { Business } from "@/models/Business";
import { BusinessCustomer } from "@/models/BusinessCustomer";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { Invoice } from "@/models/Invoice";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { Quotation } from "@/models/Quotation";
import { Service } from "@/models/Service";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import "@/models/Sector";

type RawRecord = Record<string, unknown>;

const optionalCoord = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === "" ? undefined : Number(v)),
    z.number().min(min).max(max).optional()
  );

const updateBusinessSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z.string().trim().max(500).optional(),
  contactEmail: z.string().trim().email().toLowerCase().optional(),
  contactPhone: z.string().trim().min(7).max(20).optional(),
  website: z.string().trim().max(200).optional(),
  address: z
    .object({
      line1: z.string().trim().min(3, "Address line 1 is required"),
      line2: z.string().trim().optional().default(""),
      city: z.string().trim().min(2, "City is required"),
      state: z.string().trim().min(2, "State is required"),
      pincode: z.string().trim().min(4, "Pincode is required").max(12),
    })
    .optional(),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  servicePincodes: z.array(z.string().trim().min(4)).optional(),
  gstNumber: z.string().trim().max(20).optional(),
  panNumber: z.string().trim().max(20).optional(),
  tradeLicenseNumber: z.string().trim().max(50).optional(),
  isGstRegistered: z.boolean().optional(),
  defaultTaxRate: z.coerce.number().min(0).max(28).optional(),
  invoicePrefix: z.string().trim().min(2).max(10).optional(),
  quotePrefix: z.string().trim().min(2).max(10).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const bizId = guard.business._id;

    const [
      biz,
      techDocs,
      serviceDocs,
      productDocs,
      bookingDocs,
      orderDocs,
      totalCustomers,
      invoiceDocs,
      totalQuotations,
      deliveryDocs,
    ] = await Promise.all([
      Business.findById(bizId)
        .populate("sectorId", "name slug defaultCommissionRate")
        .lean(),
      TechnicianProfile.find({ businessId: bizId }).lean(),
      Service.find({ businessId: bizId }).select("isActive").lean(),
      Product.find({ businessId: bizId }).select("isActive stockQty").lean(),
      Booking.find({ businessId: bizId }).select("status").lean(),
      Order.find({ businessId: bizId }).select("fulfillmentStatus").lean(),
      BusinessCustomer.countDocuments({ businessId: bizId }),
      Invoice.find({ businessId: bizId })
        .select("status balanceDue amountPaid grandTotal")
        .lean(),
      Quotation.countDocuments({ businessId: bizId }),
      DeliveryPartnerProfile.find({
        businessId: bizId,
        approvalStatus: "approved",
        isActive: true,
      })
        .select("availabilityStatus")
        .lean(),
    ]);

    if (!biz) {
      return NextResponse.json(
        { success: false, message: "Business not found." },
        { status: 404 }
      );
    }

    const sector = biz.sectorId as unknown as {
      _id?: { toString(): string };
      name?: string;
      slug?: string;
      defaultCommissionRate?: number;
    } | null;

    const coords =
      biz.storeLocation?.coordinates?.length === 2
        ? biz.storeLocation.coordinates
        : null;

    // Technician stats
    const activeTechs = techDocs.filter(
      (t) => (t as unknown as RawRecord).isActive !== false
    );
    const availableTechnicians = activeTechs.filter((t) => {
      const r = t as unknown as RawRecord;
      return (
        r.isAvailable === true ||
        r.availabilityStatus === "available" ||
        r.availabilityStatus === "online"
      );
    }).length;

    // Service & Product stats
    const totalServices = serviceDocs.length;
    const activeServices = serviceDocs.filter(
      (s) => (s as unknown as RawRecord).isActive !== false
    ).length;

    const totalProducts = productDocs.length;
    const activeProducts = productDocs.filter(
      (p) => (p as unknown as RawRecord).isActive !== false
    ).length;

    // Booking stats
    const totalBookings = bookingDocs.length;
    const pendingBookings = bookingDocs.filter(
      (b) => String((b as unknown as RawRecord).status || "") === "pending"
    ).length;
    const activeBookings = bookingDocs.filter((b) => {
      const st = String((b as unknown as RawRecord).status || "");
      return st !== "completed" && st !== "cancelled" && st !== "rejected";
    }).length;
    const completedBookings = bookingDocs.filter(
      (b) => String((b as unknown as RawRecord).status || "") === "completed"
    ).length;

    // Product Order stats
    const totalOrders = orderDocs.length;
    const pendingOrders = orderDocs.filter(
      (o) => o.fulfillmentStatus === "pending"
    ).length;
    const activeOrders = orderDocs.filter(
      (o) =>
        o.fulfillmentStatus !== "delivered" &&
        o.fulfillmentStatus !== "cancelled"
    ).length;
    const deliveredOrders = orderDocs.filter(
      (o) => o.fulfillmentStatus === "delivered"
    ).length;

    // Billing / Invoice stats
    const nonVoidInvoices = invoiceDocs.filter((i) => i.status !== "void");
    const unpaidInvoices = nonVoidInvoices.filter(
      (i) => i.status !== "paid"
    ).length;
    const outstandingBalance = round2(
      nonVoidInvoices.reduce((sum, i) => sum + Number(i.balanceDue || 0), 0)
    );
    const totalRevenue = round2(
      nonVoidInvoices.reduce((sum, i) => sum + Number(i.amountPaid || 0), 0)
    );

    // Delivery fleet stats
    const totalDeliveryPartners = deliveryDocs.length;
    const onlineDeliveryPartners = deliveryDocs.filter(
      (d) => d.availabilityStatus === "online"
    ).length;

    return NextResponse.json(
      {
        success: true,
        data: {
          business: {
            id: biz._id.toString(),
            name: biz.name,
            slug: biz.slug,
            description: biz.description,
            logoUrl: biz.logoUrl,
            contactEmail: biz.contactEmail,
            contactPhone: biz.contactPhone,
            website: biz.website,
            address: biz.address,
            hasStoreLocation: Boolean(coords),
            storeLocation: coords
              ? {
                  longitude: coords[0],
                  latitude: coords[1],
                }
              : null,
            servicePincodes: biz.servicePincodes || [],
            kyc: biz.kyc,
            kycStatus: biz.kyc?.status ?? "pending",
            rejectionReason: biz.kyc?.rejectionReason || "",
            taxConfig: biz.taxConfig,
            walletBalance: biz.walletBalance ?? 0,
            ratingAvg: biz.ratingAvg ?? 0,
            ratingCount: biz.ratingCount ?? 0,
            isActive: biz.isActive,
            suspensionReason: biz.suspensionReason || "",
            suspendedAt: biz.suspendedAt ?? null,
            createdAt: biz.createdAt,
            sector: sector
              ? {
                  id: sector._id?.toString() ?? "",
                  name: sector.name ?? "Sector",
                  slug: sector.slug ?? "",
                  defaultCommissionRate: sector.defaultCommissionRate ?? 10,
                }
              : null,
          },
          stats: {
            totalTechnicians: activeTechs.length,
            availableTechnicians,
            totalServices,
            activeServices,
            totalProducts,
            activeProducts,
            totalCustomers,
            totalBookings,
            pendingBookings,
            activeBookings,
            completedBookings,
            totalOrders,
            pendingOrders,
            activeOrders,
            deliveredOrders,
            totalInvoices: nonVoidInvoices.length,
            unpaidInvoices,
            outstandingBalance,
            totalRevenue,
            totalQuotations,
            totalDeliveryPartners,
            onlineDeliveryPartners,
          },
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = updateBusinessSchema.parse(body);

    const updateSet: Record<string, unknown> = {};

    if (parsed.name !== undefined) updateSet.name = parsed.name;
    if (parsed.description !== undefined)
      updateSet.description = parsed.description;
    if (parsed.logoUrl !== undefined) updateSet.logoUrl = parsed.logoUrl;
    if (parsed.contactEmail !== undefined)
      updateSet.contactEmail = parsed.contactEmail;
    if (parsed.contactPhone !== undefined)
      updateSet.contactPhone = parsed.contactPhone;
    if (parsed.website !== undefined) updateSet.website = parsed.website;

    if (parsed.address !== undefined) {
      updateSet.address = parsed.address;
    }

    if (parsed.servicePincodes !== undefined) {
      const storePin =
        parsed.address?.pincode || guard.business.address?.pincode || "";
      updateSet.servicePincodes = Array.from(
        new Set([storePin, ...parsed.servicePincodes].filter(Boolean))
      );
    }

    // Store GPS coordinates: prefer explicit GPS pin; otherwise re-geocode updated address
    if (
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number"
    ) {
      updateSet.storeLocation = toGeoPoint(parsed.longitude, parsed.latitude);
    } else if (parsed.address) {
      const geocoded = await geocodeAddress(parsed.address);
      if (geocoded) {
        updateSet.storeLocation = geocoded.geoPoint;
      }
    }

    // KYC fields (keep existing approval status intact)
    if (parsed.gstNumber !== undefined) {
      updateSet["kyc.gstNumber"] = parsed.gstNumber.toUpperCase();
    }
    if (parsed.panNumber !== undefined) {
      updateSet["kyc.panNumber"] = parsed.panNumber.toUpperCase();
    }
    if (parsed.tradeLicenseNumber !== undefined) {
      updateSet["kyc.tradeLicenseNumber"] = parsed.tradeLicenseNumber;
    }

    // Tax & Billing config
    if (parsed.isGstRegistered !== undefined) {
      updateSet["taxConfig.isGstRegistered"] = parsed.isGstRegistered;
    }
    if (parsed.defaultTaxRate !== undefined) {
      updateSet["taxConfig.defaultTaxRate"] = parsed.defaultTaxRate;
    }
    if (parsed.invoicePrefix !== undefined) {
      updateSet["taxConfig.invoicePrefix"] = parsed.invoicePrefix.toUpperCase();
    }
    if (parsed.quotePrefix !== undefined) {
      updateSet["taxConfig.quotePrefix"] = parsed.quotePrefix.toUpperCase();
    }

    const updated = await Business.findByIdAndUpdate(
      guard.business._id,
      { $set: updateSet },
      { new: true }
    ).lean();

    const coords =
      updated?.storeLocation?.coordinates?.length === 2
        ? updated.storeLocation.coordinates
        : null;

    return ok({
      message: "Business settings and store GPS location saved.",
      storeLocation: coords
        ? { longitude: coords[0], latitude: coords[1] }
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

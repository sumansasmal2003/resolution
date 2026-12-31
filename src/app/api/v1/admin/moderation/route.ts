import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import {
  recalculateBusinessRating,
  recalculateTechnicianRating,
} from "@/lib/ratings";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Service } from "@/models/Service";
import { Product } from "@/models/Product";
import { Review } from "@/models/Review";
import { Business } from "@/models/Business";
import "@/models/User";
import "@/models/Sector";

const moderateSchema = z.object({
  targetType: z.enum(["service", "product", "review"]),
  targetId: z.string().trim().min(1),
  enable: z.boolean(),
  reason: z.string().trim().max(500).optional().default(""),
});

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_moderation" });
    if (!guard.ok) return guard.response;

    const { searchParams } = new URL(request.url);
    const tab = searchParams.get("tab") || "services";
    const q = (searchParams.get("q") || "").trim();

    if (tab === "products") {
      const filter: Record<string, unknown> = {};
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$or = [{ title: regex }, { brand: regex }, { category: regex }];
      }

      const products = await Product.find(filter)
        .populate("businessId", "name")
        .populate("sectorId", "name")
        .sort({ createdAt: -1 })
        .limit(80)
        .lean();

      return NextResponse.json(
        {
          success: true,
          data: {
            products: products.map((p) => {
              const biz = p.businessId as unknown as { name?: string } | null;
              const sec = p.sectorId as unknown as { name?: string } | null;
              return {
                id: p._id.toString(),
                title: p.title,
                brand: p.brand,
                price: p.price,
                stockQty: p.stockQty,
                isActive: p.isActive,
                businessName: biz?.name ?? "Business",
                sectorName: sec?.name ?? "Sector",
                createdAt: p.createdAt,
              };
            }),
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (tab === "reviews") {
      const reviews = await Review.find()
        .populate("businessId", "name")
        .populate("customerId", "name")
        .populate("technicianUserId", "name")
        .sort({ createdAt: -1 })
        .limit(80)
        .lean();

      return NextResponse.json(
        {
          success: true,
          data: {
            reviews: reviews.map((r) => {
              const biz = r.businessId as unknown as { name?: string } | null;
              const cust = r.customerId as unknown as { name?: string } | null;
              const tech = r.technicianUserId as unknown as {
                name?: string;
              } | null;
              return {
                id: r._id.toString(),
                sourceType: r.sourceType,
                sourceNumber: r.sourceNumber,
                businessName: biz?.name ?? "Business",
                customerName: cust?.name ?? "Customer",
                technicianName: tech?.name ?? null,
                businessRating: r.businessRating,
                technicianRating: r.technicianRating,
                comment: r.comment,
                status: r.status,
                createdAt: r.createdAt,
              };
            }),
          },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    // tab === "services"
    const filter: Record<string, unknown> = {};
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ title: regex }, { subCategory: regex }];
    }

    const services = await Service.find(filter)
      .populate("businessId", "name")
      .populate("sectorId", "name")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean();

    return NextResponse.json(
      {
        success: true,
        data: {
          services: services.map((s) => {
            const biz = s.businessId as unknown as { name?: string } | null;
            const sec = s.sectorId as unknown as { name?: string } | null;
            return {
              id: s._id.toString(),
              title: s.title,
              pricingType: s.pricingType,
              basePrice: s.basePrice,
              totalBookings: s.totalBookings,
              isActive: s.isActive,
              businessName: biz?.name ?? "Business",
              sectorName: sec?.name ?? "Sector",
              createdAt: s.createdAt,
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
    const guard = await requireAdmin(request, { permission: "manage_moderation" });
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = moderateSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.targetId)) {
      return fail("Invalid target ID.", 400);
    }

    if (!parsed.enable && parsed.reason.length < 4) {
      return fail("Provide a brief moderation reason when hiding/pausing.", 400);
    }

    if (parsed.targetType === "service") {
      const svc = await Service.findById(parsed.targetId);
      if (!svc) return fail("Service not found.", 404);

      svc.isActive = parsed.enable;
      await svc.save();

      await recordAuditLog({
        actor: guard.actor,
        action: parsed.enable ? "SERVICE_RESTORED" : "SERVICE_DELISTED",
        targetCollection: "services",
        targetId: svc._id.toString(),
        summary: `${parsed.enable ? "Restored" : "Paused"} service "${svc.title}"`,
        changes: { isActive: parsed.enable, reason: parsed.reason },
        ipAddress: guard.ipAddress,
      });

      if (!parsed.enable) {
        const biz = await Business.findById(svc.businessId)
          .select("name contactEmail")
          .lean();
        if (biz?.contactEmail) {
          sendEmail({
            to: biz.contactEmail,
            subject: `Listing Paused by Moderation: ${svc.title}`,
            heading: `Service Listing Paused`,
            bodyHtml: `<p>Your service listing <strong>${svc.title}</strong> under <strong>${biz.name}</strong> was paused by platform moderation.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
          }).catch(() => {});
        }
      }

      return ok({
        message: `Service "${svc.title}" is now ${
          parsed.enable ? "active" : "paused"
        }.`,
      });
    }

    if (parsed.targetType === "product") {
      const prod = await Product.findById(parsed.targetId);
      if (!prod) return fail("Product not found.", 404);

      prod.isActive = parsed.enable;
      await prod.save();

      await recordAuditLog({
        actor: guard.actor,
        action: parsed.enable ? "PRODUCT_RESTORED" : "PRODUCT_DELISTED",
        targetCollection: "products",
        targetId: prod._id.toString(),
        summary: `${parsed.enable ? "Restored" : "Paused"} product "${prod.title}"`,
        changes: { isActive: parsed.enable, reason: parsed.reason },
        ipAddress: guard.ipAddress,
      });

      if (!parsed.enable) {
        const biz = await Business.findById(prod.businessId)
          .select("name contactEmail")
          .lean();
        if (biz?.contactEmail) {
          sendEmail({
            to: biz.contactEmail,
            subject: `Product Paused by Moderation: ${prod.title}`,
            heading: `Product Listing Paused`,
            bodyHtml: `<p>Your product listing <strong>${prod.title}</strong> under <strong>${biz.name}</strong> was paused by platform moderation.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
          }).catch(() => {});
        }
      }

      return ok({
        message: `Product "${prod.title}" is now ${
          parsed.enable ? "active" : "paused"
        }.`,
      });
    }

    // targetType === "review"
    const review = await Review.findById(parsed.targetId);
    if (!review) return fail("Review not found.", 404);

    review.status = parsed.enable ? "published" : "hidden";
    await review.save();

    await Promise.all([
      recalculateBusinessRating(review.businessId),
      review.technicianProfileId
        ? recalculateTechnicianRating(review.technicianProfileId)
        : Promise.resolve(),
    ]);

    await recordAuditLog({
      actor: guard.actor,
      action: parsed.enable ? "REVIEW_PUBLISHED" : "REVIEW_HIDDEN",
      targetCollection: "reviews",
      targetId: review._id.toString(),
      summary: `${parsed.enable ? "Restored" : "Hid"} review on ${
        review.sourceNumber
      }`,
      changes: { status: review.status, reason: parsed.reason },
      ipAddress: guard.ipAddress,
    });

    return ok({
      message: `Review on ${review.sourceNumber} is now ${review.status} and ratings recalculated.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

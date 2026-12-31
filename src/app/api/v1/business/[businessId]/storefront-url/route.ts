import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { toSlug } from "@/lib/slug";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";

const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "auth",
  "business",
  "customer",
  "delivery",
  "login",
  "register",
  "store",
  "technician",
  "verify-otp",
  "new",
  "settings",
]);

const updateSlugSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "Website URL slug must be at least 3 characters")
    .max(60, "Website URL slug must be 60 characters or fewer"),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const biz = guard.business;

    return NextResponse.json(
      {
        success: true,
        data: {
          slug: biz.slug,
          path: `/store/${biz.slug}`,
          isLive: Boolean(biz.isActive && biz.kyc?.status === "approved"),
          kycStatus: biz.kyc?.status ?? "pending",
          isActive: Boolean(biz.isActive),
          businessName: biz.name,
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
    const parsed = updateSlugSchema.parse(body);

    const normalized = toSlug(parsed.slug);
    if (normalized.length < 3) {
      return fail(
        "Use at least 3 letters or numbers for your website URL slug.",
        400
      );
    }

    if (RESERVED_SLUGS.has(normalized)) {
      return fail(`"${normalized}" is reserved. Please choose another URL.`, 400);
    }

    const collision = await Business.exists({
      slug: normalized,
      _id: { $ne: guard.business._id },
    });

    if (collision) {
      return fail(
        `The URL /store/${normalized} is already taken by another business.`,
        409
      );
    }

    await Business.updateOne(
      { _id: guard.business._id },
      { $set: { slug: normalized } }
    );

    return ok({
      message: `Your free business website URL is now /store/${normalized}`,
      slug: normalized,
      path: `/store/${normalized}`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

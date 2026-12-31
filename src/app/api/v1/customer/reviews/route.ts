import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCustomer } from "@/lib/customer-guard";
import {
  recalculateBusinessRating,
  recalculateTechnicianRating,
} from "@/lib/ratings";
import { sendEmail } from "@/lib/mailer";
import { notifyUsers, type NotifyPayload } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Review } from "@/models/Review";
import { Booking } from "@/models/Booking";
import { Order } from "@/models/Order";
import { Business } from "@/models/Business";

const createReviewSchema = z.object({
  sourceType: z.enum(["booking", "order"]),
  sourceId: z.string().trim().min(1),
  businessRating: z.coerce.number().int().min(1).max(5),
  technicianRating: z.coerce.number().int().min(1).max(5).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(6).optional().default([]),
  comment: z.string().trim().max(1000).optional().default(""),
});

export async function GET() {
  try {
    const guard = await requireCustomer();
    if (!guard.ok) return guard.response;

    const reviews = await Review.find({ customerId: guard.actor.userId })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json(
      {
        success: true,
        data: {
          reviews: reviews.map((r) => ({
            id: r._id.toString(),
            sourceType: r.sourceType,
            sourceId: r.sourceId.toString(),
            sourceNumber: r.sourceNumber,
            businessRating: r.businessRating,
            technicianRating: r.technicianRating,
            tags: r.tags,
            comment: r.comment,
            businessReply: r.businessReply,
            repliedAt: r.repliedAt,
            createdAt: r.createdAt,
          })),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireCustomer();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createReviewSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.sourceId)) {
      return fail("Invalid booking or order reference.", 400);
    }

    const alreadyReviewed = await Review.exists({
      sourceType: parsed.sourceType,
      sourceId: parsed.sourceId,
      customerId: guard.actor.userId,
    });
    if (alreadyReviewed) {
      return fail("You have already submitted a review for this item.", 409);
    }

    let businessId: mongoose.Types.ObjectId;
    let sourceNumber = "";
    let technicianProfileId: mongoose.Types.ObjectId | null = null;
    let technicianUserId: mongoose.Types.ObjectId | null = null;
    let techRating: number | null = null;

    if (parsed.sourceType === "booking") {
      const booking = await Booking.findOne({
        _id: parsed.sourceId,
        customerId: guard.actor.userId,
      }).lean();

      if (!booking) return fail("Booking not found.", 404);
      if (booking.status !== "completed") {
        return fail("You can only review a booking after it is completed.", 400);
      }

      businessId = booking.businessId;
      sourceNumber = booking.bookingNumber;
      technicianProfileId = booking.technicianProfileId ?? null;
      technicianUserId = booking.technicianUserId ?? null;

      if (technicianProfileId) {
        if (!parsed.technicianRating) {
          return fail("Please also rate the assigned technician (1–5 stars).", 400);
        }
        techRating = parsed.technicianRating;
      }
    } else {
      const order = await Order.findOne({
        _id: parsed.sourceId,
        customerId: guard.actor.userId,
      }).lean();

      if (!order) return fail("Order not found.", 404);
      if (order.fulfillmentStatus !== "delivered") {
        return fail("You can only review an order after it is delivered.", 400);
      }

      businessId = order.businessId;
      sourceNumber = order.orderNumber;
    }

    const review = await Review.create({
      sourceType: parsed.sourceType,
      sourceId: parsed.sourceId,
      sourceNumber,
      customerId: guard.actor.userId,
      businessId,
      technicianProfileId,
      technicianUserId,
      businessRating: parsed.businessRating,
      technicianRating: techRating,
      tags: parsed.tags,
      comment: parsed.comment,
      status: "published",
    });

    await Promise.all([
      recalculateBusinessRating(businessId),
      technicianProfileId && techRating
        ? recalculateTechnicianRating(technicianProfileId)
        : Promise.resolve(),
    ]);

    const business = await Business.findById(businessId)
      .select("name contactEmail ownerId")
      .lean();

    const alerts: NotifyPayload[] = [];
    if (business?.ownerId) {
      alerts.push({
        recipientUserId: business.ownerId,
        portal: "business",
        businessId,
        category: "review",
        title: `New ${parsed.businessRating}★ review · ${sourceNumber}`,
        message: `${guard.actor.name} reviewed ${business.name}.`,
        href: `/business/${businessId.toString()}/reviews`,
      });
    }
    if (technicianUserId && techRating) {
      alerts.push({
        recipientUserId: technicianUserId,
        portal: "technician",
        businessId,
        category: "review",
        title: `You received a ${techRating}★ rating`,
        message: `${guard.actor.name} rated your work on ${sourceNumber}.`,
        href: "/technician/reviews",
      });
    }

    await notifyUsers(alerts);

    if (business?.contactEmail) {
      sendEmail({
        to: business.contactEmail,
        subject: `New ${parsed.businessRating}★ Review on ${sourceNumber}`,
        heading: `New Customer Review for ${business.name}`,
        bodyHtml: `
          <p><strong>${guard.actor.name}</strong> left a <strong>${parsed.businessRating}/5</strong> review on <strong>${sourceNumber}</strong>${
            techRating ? ` (Technician: <strong>${techRating}/5</strong>)` : ""
          }.</p>
          ${
            parsed.comment
              ? `<blockquote style="margin: 14px 0; padding: 12px; background: #f4f4f5; border-left: 3px solid #2563eb;">${parsed.comment}</blockquote>`
              : ""
          }
          <p>Log in to your Business Panel → Reviews & Ratings to reply to your customer.</p>
        `,
      }).catch(() => {});
    }

    return ok(
      {
        message: "Thank you! Your review has been published.",
        review: {
          id: review._id.toString(),
          sourceId: review.sourceId.toString(),
          businessRating: review.businessRating,
          technicianRating: review.technicianRating,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

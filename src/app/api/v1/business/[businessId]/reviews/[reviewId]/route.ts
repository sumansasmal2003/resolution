import mongoose from "mongoose";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Review } from "@/models/Review";
import { User } from "@/models/User";

const replySchema = z.object({
  reply: z.string().trim().min(2, "Reply cannot be empty").max(1000),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; reviewId: string }> }
) {
  try {
    const { businessId, reviewId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    if (!mongoose.Types.ObjectId.isValid(reviewId)) {
      return fail("Invalid review ID.", 400);
    }

    const body = await request.json();
    const { reply } = replySchema.parse(body);

    const review = await Review.findOne({
      _id: reviewId,
      businessId: guard.business._id,
    });
    if (!review) return fail("Review not found.", 404);

    review.businessReply = reply;
    review.repliedAt = new Date();
    await review.save();

    const customer = await User.findById(review.customerId)
      .select("name email")
      .lean();

    if (customer?.email) {
      sendEmail({
        to: customer.email,
        subject: `${guard.business.name} replied to your review (${review.sourceNumber})`,
        heading: `Response from ${guard.business.name}`,
        bodyHtml: `
          <p>Hi ${customer.name},</p>
          <p><strong>${guard.business.name}</strong> replied to your review on <strong>${review.sourceNumber}</strong>:</p>
          <blockquote style="margin: 14px 0; padding: 12px; background: #f4f4f5; border-left: 3px solid #2563eb;">${reply}</blockquote>
        `,
      }).catch(() => {});
    }

    return ok({ message: "Reply published and customer notified." });
  } catch (error) {
    return handleApiError(error);
  }
}

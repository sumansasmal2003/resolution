import { requireOwnedBusiness } from "@/lib/business-guard";
import { ok, handleApiError } from "@/lib/api-response";
import { Review } from "@/models/Review";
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
    const filter = searchParams.get("filter") || "all";

    const query: Record<string, unknown> = {
      businessId: guard.business._id,
      status: "published",
    };

    if (filter === "unanswered") {
      query.businessReply = "";
    } else if (filter === "booking" || filter === "order") {
      query.sourceType = filter;
    }

    const [reviews, allPublished] = await Promise.all([
      Review.find(query)
        .populate("customerId", "name email")
        .populate("technicianUserId", "name")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Review.find({
        businessId: guard.business._id,
        status: "published",
      })
        .select("businessRating businessReply")
        .lean(),
    ]);

    const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let unansweredCount = 0;
    for (const r of allPublished) {
      const star = Math.min(5, Math.max(1, Math.round(r.businessRating)));
      breakdown[star] = (breakdown[star] || 0) + 1;
      if (!r.businessReply) unansweredCount++;
    }

    return ok({
      summary: {
        ratingAvg: guard.business.ratingAvg,
        ratingCount: guard.business.ratingCount,
        unansweredCount,
        breakdown,
      },
      reviews: reviews.map((r) => {
        const cust = r.customerId as unknown as {
          name?: string;
          email?: string;
        } | null;
        const tech = r.technicianUserId as unknown as { name?: string } | null;

        return {
          id: r._id.toString(),
          sourceType: r.sourceType,
          sourceNumber: r.sourceNumber,
          customerName: cust?.name ?? "Verified Customer",
          technicianName: tech?.name ?? null,
          businessRating: r.businessRating,
          technicianRating: r.technicianRating,
          tags: r.tags,
          comment: r.comment,
          businessReply: r.businessReply,
          repliedAt: r.repliedAt,
          createdAt: r.createdAt,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

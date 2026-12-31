import { requireTechnician } from "@/lib/technician-guard";
import { ok, handleApiError } from "@/lib/api-response";
import { Review } from "@/models/Review";
import "@/models/User";
import "@/models/Business";

export async function GET() {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const reviews = await Review.find({
      technicianUserId: guard.actor.userId,
      status: "published",
      technicianRating: { $gte: 1 },
    })
      .populate("customerId", "name")
      .populate("businessId", "name")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const totalCount = reviews.length;
    const avgRating =
      totalCount > 0
        ? Math.round(
            (reviews.reduce((sum, r) => sum + (r.technicianRating || 0), 0) /
              totalCount) *
              10
          ) / 10
        : 0;

    return ok({
      summary: { avgRating, totalCount },
      reviews: reviews.map((r) => {
        const cust = r.customerId as unknown as { name?: string } | null;
        const biz = r.businessId as unknown as { name?: string } | null;
        return {
          id: r._id.toString(),
          sourceNumber: r.sourceNumber,
          customerName: cust?.name ?? "Customer",
          businessName: biz?.name ?? "Business",
          technicianRating: r.technicianRating,
          businessRating: r.businessRating,
          tags: r.tags,
          comment: r.comment,
          createdAt: r.createdAt,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

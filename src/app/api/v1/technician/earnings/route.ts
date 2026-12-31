import { requireTechnician } from "@/lib/technician-guard";
import { ok, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import "@/models/Business";

export async function GET() {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const [profiles, completedBookings, pendingPayoutBookings] =
      await Promise.all([
        TechnicianProfile.find({ userId: guard.actor.userId })
          .populate("businessId", "name")
          .lean(),
        Booking.find({
          technicianUserId: guard.actor.userId,
          status: "completed",
        })
          .populate("businessId", "name")
          .sort({ completedAt: -1 })
          .limit(50)
          .lean(),
        Booking.find({
          technicianUserId: guard.actor.userId,
          status: { $in: ["assigned", "en_route", "in_progress"] },
        })
          .select("pricing.technicianPayoutAmount")
          .lean(),
      ]);

    const totalWalletBalance = profiles.reduce(
      (sum, p) => sum + (p.walletBalance || 0),
      0
    );
    const totalJobsCompleted = profiles.reduce(
      (sum, p) => sum + (p.totalJobsCompleted || 0),
      0
    );
    const upcomingEarnings = pendingPayoutBookings.reduce(
      (sum, b) => sum + (b.pricing?.technicianPayoutAmount || 0),
      0
    );

    return ok({
      summary: {
        totalWalletBalance,
        upcomingEarnings,
        totalJobsCompleted,
      },
      byBusiness: profiles.map((p) => {
        const biz = p.businessId as unknown as { name?: string } | null;
        return {
          profileId: p._id.toString(),
          businessName: biz?.name ?? "Business",
          designation: p.designation,
          payoutType: p.payoutType,
          payoutValue: p.payoutValue,
          walletBalance: p.walletBalance,
          totalJobsCompleted: p.totalJobsCompleted,
        };
      }),
      ledger: completedBookings.map((b) => {
        const biz = b.businessId as unknown as { name?: string } | null;
        return {
          id: b._id.toString(),
          bookingNumber: b.bookingNumber,
          serviceTitle: b.serviceSnapshot.title,
          businessName: biz?.name ?? "Business",
          completedAt: b.completedAt || b.updatedAt,
          payoutAmount: b.pricing.technicianPayoutAmount,
          jobTotal: b.pricing.totalAmount,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

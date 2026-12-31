import { requireTechnician } from "@/lib/technician-guard";
import { ok, handleApiError } from "@/lib/api-response";
import { Booking } from "@/models/Booking";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import "@/models/Business";

export async function GET() {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const { actor } = guard;

    const [profiles, pendingOffersCount, activeJobsCount, completedJobsCount] =
      await Promise.all([
        TechnicianProfile.find({ userId: actor.userId, isActive: true })
          .populate("businessId", "name contactPhone address")
          .lean(),
        Booking.countDocuments({
          technicianUserId: actor.userId,
          status: "offer_sent",
          offerStatus: "pending",
        }),
        Booking.countDocuments({
          technicianUserId: actor.userId,
          status: { $in: ["assigned", "en_route", "in_progress"] },
        }),
        Booking.countDocuments({
          technicianUserId: actor.userId,
          status: "completed",
        }),
      ]);

    const totalWalletBalance = profiles.reduce(
      (sum, p) => sum + (p.walletBalance || 0),
      0
    );

    const primaryAvailability =
      profiles.find((p) => p.availabilityStatus === "on_job")
        ?.availabilityStatus ??
      profiles[0]?.availabilityStatus ??
      "offline";

    return ok({
      technician: {
        name: actor.name,
        email: actor.email,
        phone: actor.phone,
        mustChangePassword: actor.mustChangePassword,
        availabilityStatus: primaryAvailability,
      },
      stats: {
        pendingOffersCount,
        activeJobsCount,
        completedJobsCount,
        totalWalletBalance,
      },
      affiliations: profiles.map((p) => {
        const biz = p.businessId as unknown as {
          _id?: { toString(): string };
          name?: string;
          contactPhone?: string;
          address?: { city?: string; state?: string };
        } | null;

        return {
          profileId: p._id.toString(),
          businessId: biz?._id?.toString() ?? "",
          businessName: biz?.name ?? "Business",
          businessPhone: biz?.contactPhone ?? "",
          businessCity: biz?.address?.city ?? "",
          designation: p.designation,
          skills: p.skills,
          payoutType: p.payoutType,
          payoutValue: p.payoutValue,
          availabilityStatus: p.availabilityStatus,
          walletBalance: p.walletBalance,
          totalJobsCompleted: p.totalJobsCompleted,
        };
      }),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

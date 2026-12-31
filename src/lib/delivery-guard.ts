import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/api-response";
import { User } from "@/models/User";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";

export interface DeliveryActor {
  userId: string;
  name: string;
  email: string;
  phone: string;
  profileIds: string[];
}

export async function requireDeliveryPartner(): Promise<
  | { ok: true; actor: DeliveryActor }
  | { ok: false; response: ReturnType<typeof fail> }
> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: fail("Authentication required.", 401) };
  }

  if (session.role !== "delivery_partner") {
    return {
      ok: false,
      response: fail("Delivery Partner portal access required.", 403),
    };
  }

  await connectDB();

  const user = await User.findById(session.userId)
    .select("name email phone role portal status")
    .lean();

  if (
    !user ||
    user.role !== "delivery_partner" ||
    user.portal !== "delivery"
  ) {
    return { ok: false, response: fail("Delivery account not found.", 403) };
  }

  if (user.status === "suspended") {
    return {
      ok: false,
      response: fail(
        "Your delivery partner account has been suspended. Contact support.",
        403
      ),
    };
  }

  const approvedProfiles = await DeliveryPartnerProfile.find({
    userId: user._id,
    approvalStatus: "approved",
    isActive: true,
  })
    .select("_id")
    .lean();

  if (approvedProfiles.length === 0) {
    return {
      ok: false,
      response: fail(
        "Your delivery partner profile is pending business approval.",
        403
      ),
    };
  }

  return {
    ok: true,
    actor: {
      userId: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      profileIds: approvedProfiles.map((p) => p._id.toString()),
    },
  };
}

import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/api-response";
import { User } from "@/models/User";
import { Business, type IBusiness } from "@/models/Business";

export interface BusinessActor {
  userId: string;
  name: string;
  email: string;
}

type OwnerGuardResult =
  | { ok: true; actor: BusinessActor }
  | { ok: false; response: ReturnType<typeof fail> };

type TenantGuardResult =
  | { ok: true; actor: BusinessActor; business: IBusiness }
  | { ok: false; response: ReturnType<typeof fail> };

export async function requireBusinessOwner(): Promise<OwnerGuardResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: fail("Authentication required.", 401) };
  }

  if (session.role !== "business_owner") {
    return { ok: false, response: fail("Business Owner access required.", 403) };
  }

  await connectDB();

  const liveUser = await User.findById(session.userId)
    .select("name email role status")
    .lean();

  if (!liveUser || liveUser.status !== "active" || liveUser.role !== "business_owner") {
    return { ok: false, response: fail("Account is inactive or unauthorized.", 403) };
  }

  return {
    ok: true,
    actor: {
      userId: liveUser._id.toString(),
      name: liveUser.name,
      email: liveUser.email,
    },
  };
}

export async function requireOwnedBusiness(
  businessId: string,
  options: { requireApprovedKyc?: boolean } = {}
): Promise<TenantGuardResult> {
  const ownerCheck = await requireBusinessOwner();
  if (!ownerCheck.ok) return ownerCheck;

  if (!mongoose.Types.ObjectId.isValid(businessId)) {
    return { ok: false, response: fail("Invalid business ID.", 400) };
  }

  const business = await Business.findOne({
    _id: businessId,
    ownerId: ownerCheck.actor.userId,
  });

  if (!business) {
    return {
      ok: false,
      response: fail("Business not found or access denied.", 404),
    };
  }

  if (options.requireApprovedKyc && business.kyc.status !== "approved") {
    return {
      ok: false,
      response: fail(
        "This action requires an approved Business KYC. Please wait for admin verification.",
        403
      ),
    };
  }

  return { ok: true, actor: ownerCheck.actor, business };
}

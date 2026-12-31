import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/api-response";
import { User, type IAddress } from "@/models/User";

export interface CustomerActor {
  userId: string;
  name: string;
  email: string;
  phone: string;
  addresses: IAddress[];
}

type CustomerGuardResult =
  | { ok: true; actor: CustomerActor }
  | { ok: false; response: ReturnType<typeof fail> };

export async function requireCustomer(): Promise<CustomerGuardResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: fail("Authentication required.", 401) };
  }

  if (session.role !== "customer") {
    return { ok: false, response: fail("Customer access required.", 403) };
  }

  await connectDB();

  const liveUser = await User.findById(session.userId)
    .select("name email phone role status addresses")
    .lean();

  if (!liveUser || liveUser.status !== "active" || liveUser.role !== "customer") {
    return { ok: false, response: fail("Account is inactive or unauthorized.", 403) };
  }

  return {
    ok: true,
    actor: {
      userId: liveUser._id.toString(),
      name: liveUser.name,
      email: liveUser.email,
      phone: liveUser.phone || "",
      addresses: liveUser.addresses || [],
    },
  };
}

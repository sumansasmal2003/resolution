import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/api-response";
import { User } from "@/models/User";
import {
  TechnicianProfile,
  type ITechnicianProfile,
} from "@/models/TechnicianProfile";

export interface TechnicianActor {
  userId: string;
  name: string;
  email: string;
  phone: string;
  mustChangePassword: boolean;
  profiles: ITechnicianProfile[];
}

type TechnicianGuardResult =
  | { ok: true; actor: TechnicianActor }
  | { ok: false; response: ReturnType<typeof fail> };

export async function requireTechnician(): Promise<TechnicianGuardResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: fail("Authentication required.", 401) };
  }

  if (session.role !== "technician") {
    return { ok: false, response: fail("Technician access required.", 403) };
  }

  await connectDB();

  const liveUser = await User.findById(session.userId)
    .select("name email phone role status mustChangePassword")
    .lean();

  if (
    !liveUser ||
    liveUser.status !== "active" ||
    liveUser.role !== "technician"
  ) {
    return {
      ok: false,
      response: fail("Account is inactive or unauthorized.", 403),
    };
  }

  const profiles = await TechnicianProfile.find({
    userId: liveUser._id,
    isActive: true,
  });

  return {
    ok: true,
    actor: {
      userId: liveUser._id.toString(),
      name: liveUser.name,
      email: liveUser.email,
      phone: liveUser.phone || "",
      mustChangePassword: Boolean(liveUser.mustChangePassword),
      profiles,
    },
  };
}

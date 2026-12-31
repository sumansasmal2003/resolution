import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { fail } from "@/lib/api-response";
import type { AdminPermission, SessionPayload } from "@/lib/jwt";
import { User } from "@/models/User";

interface RequireAdminOptions {
  superAdminOnly?: boolean;
  permission?: AdminPermission;
}

type AdminGuardResult =
  | { ok: true; actor: SessionPayload; ipAddress: string }
  | { ok: false; response: ReturnType<typeof fail> };

export async function requireAdmin(
  request: Request,
  options: RequireAdminOptions = {}
): Promise<AdminGuardResult> {
  const session = await getSession();
  if (!session) {
    return { ok: false, response: fail("Authentication required.", 401) };
  }

  if (session.role !== "super_admin" && session.role !== "admin") {
    return { ok: false, response: fail("Admin access required.", 403) };
  }

  await connectDB();

  const liveUser = await User.findById(session.userId)
    .select("name email role permissions status")
    .lean();

  if (!liveUser || liveUser.status !== "active") {
    return { ok: false, response: fail("Account is inactive or suspended.", 403) };
  }

  if (liveUser.role !== "super_admin" && liveUser.role !== "admin") {
    return { ok: false, response: fail("Insufficient role permissions.", 403) };
  }

  if (options.superAdminOnly && liveUser.role !== "super_admin") {
    return { ok: false, response: fail("Super Admin access required.", 403) };
  }

  const livePermissions = Array.from(liveUser.permissions ?? []) as AdminPermission[];

  if (
    options.permission &&
    liveUser.role !== "super_admin" &&
    !livePermissions.includes(options.permission)
  ) {
    return {
      ok: false,
      response: fail(`Missing required permission: ${options.permission}.`, 403),
    };
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress = forwarded ? forwarded.split(",")[0].trim() : "";

  return {
    ok: true,
    ipAddress,
    actor: {
      userId: liveUser._id.toString(),
      name: liveUser.name,
      email: liveUser.email,
      role: liveUser.role,
      permissions: livePermissions,
    },
  };
}

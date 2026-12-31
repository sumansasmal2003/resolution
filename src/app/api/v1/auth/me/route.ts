import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { getPortalForRole, getPortalLabel } from "@/lib/portal";
import { getRoleHomePath } from "@/lib/routes";
import { handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        {
          success: true,
          data: { authenticated: false, user: null, redirectTo: null },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    await connectDB();

    const user = await User.findById(session.userId)
      .select("name email phone portal role status permissions")
      .lean();

    if (!user || user.status !== "active") {
      await clearSessionCookie();
      return NextResponse.json(
        {
          success: true,
          data: { authenticated: false, user: null, redirectTo: null },
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const portal = user.portal || getPortalForRole(user.role);
    const redirectTo = getRoleHomePath(user.role);

    return NextResponse.json(
      {
        success: true,
        data: {
          authenticated: true,
          redirectTo,
          portalLabel: getPortalLabel(portal),
          user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone || "",
            portal,
            role: user.role,
            permissions: user.permissions ?? [],
          },
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

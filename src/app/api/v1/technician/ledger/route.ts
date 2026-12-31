import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { queryLedgerEntries, syncFinancialLedger } from "@/lib/ledger-service";
import { fail, handleApiError } from "@/lib/api-response";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { User } from "@/models/User";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session || session.role !== "technician") {
      return fail("Technician access required.", 403);
    }

    await connectDB();

    const user = await User.findById(session.userId)
      .select("status")
      .lean();
    if (!user || user.status !== "active") {
      return fail("Active technician account required.", 403);
    }

    await syncFinancialLedger({ userId: session.userId });

    const profiles = await TechnicianProfile.find({ userId: session.userId })
      .select("walletBalance")
      .lean();
    const totalWallet = profiles.reduce(
      (sum, p) =>
        sum + Number((p as unknown as { walletBalance?: number }).walletBalance ?? 0),
      0
    );

    const { searchParams } = new URL(request.url);
    const data = await queryLedgerEntries({
      entityType: "technician",
      userId: session.userId,
      direction:
        (searchParams.get("direction") as "all" | "credit" | "debit") || "all",
      category: searchParams.get("category") || "all",
      status: searchParams.get("status") || "all",
      search: searchParams.get("q") || "",
      dateFrom: searchParams.get("from") || undefined,
      dateTo: searchParams.get("to") || undefined,
      walletBalance: totalWallet,
    });

    return NextResponse.json(
      { success: true, data },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

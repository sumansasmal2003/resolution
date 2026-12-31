import { NextResponse } from "next/server";
import { requireDeliveryPartner } from "@/lib/delivery-guard";
import { queryLedgerEntries, syncFinancialLedger } from "@/lib/ledger-service";
import { handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";

export async function GET(request: Request) {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    await syncFinancialLedger({ userId: guard.actor.userId });

    const profiles = await DeliveryPartnerProfile.find({
      userId: guard.actor.userId,
      approvalStatus: "approved",
      isActive: true,
    })
      .select("walletBalance")
      .lean();

    const totalWallet = profiles.reduce(
      (sum, p) => sum + (p.walletBalance || 0),
      0
    );

    const { searchParams } = new URL(request.url);
    const data = await queryLedgerEntries({
      entityType: "delivery_partner",
      userId: guard.actor.userId,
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

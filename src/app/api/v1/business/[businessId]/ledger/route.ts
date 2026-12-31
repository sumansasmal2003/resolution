import { NextResponse } from "next/server";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { queryLedgerEntries, syncFinancialLedger } from "@/lib/ledger-service";
import { handleApiError } from "@/lib/api-response";

export async function GET(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    await syncFinancialLedger({ businessId: guard.business._id.toString() });

    const { searchParams } = new URL(request.url);
    const data = await queryLedgerEntries({
      entityType: "business",
      entityId: guard.business._id.toString(),
      direction:
        (searchParams.get("direction") as "all" | "credit" | "debit") || "all",
      category: searchParams.get("category") || "all",
      status: searchParams.get("status") || "all",
      search: searchParams.get("q") || "",
      dateFrom: searchParams.get("from") || undefined,
      dateTo: searchParams.get("to") || undefined,
      walletBalance: guard.business.walletBalance ?? 0,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          businessName: guard.business.name,
          ...data,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

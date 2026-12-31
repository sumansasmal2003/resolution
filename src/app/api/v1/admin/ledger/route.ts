import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSession, hasAdminPermission } from "@/lib/auth";
import {
  buildAdminEntitySummaries,
  queryLedgerEntries,
  syncFinancialLedger,
} from "@/lib/ledger-service";
import type { LedgerEntityType } from "@/models/LedgerEntry";
import { fail, handleApiError } from "@/lib/api-response";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (
      !session ||
      (session.role !== "admin" && session.role !== "super_admin")
    ) {
      return fail("Admin access required.", 403);
    }

    if (!hasAdminPermission(session, "manage_payouts")) {
      return fail("You need payout/financial permissions to view the global ledger.", 403);
    }

    await connectDB();
    await syncFinancialLedger();

    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("entityType") || "all";
    const entityType: LedgerEntityType | "all" =
      rawType === "business" ||
      rawType === "technician" ||
      rawType === "delivery_partner" ||
      rawType === "customer"
        ? rawType
        : "all";

    const entityId = searchParams.get("entityId") || undefined;

    const [ledgerData, entities] = await Promise.all([
      queryLedgerEntries({
        entityType,
        entityId,
        direction:
          (searchParams.get("direction") as "all" | "credit" | "debit") || "all",
        category: searchParams.get("category") || "all",
        status: searchParams.get("status") || "all",
        search: searchParams.get("q") || "",
        dateFrom: searchParams.get("from") || undefined,
        dateTo: searchParams.get("to") || undefined,
        limit: 300,
      }),
      entityType !== "all"
        ? buildAdminEntitySummaries(entityType)
        : Promise.resolve([]),
    ]);

    return NextResponse.json(
      {
        success: true,
        data: {
          entityType,
          entityId: entityId || null,
          summary: ledgerData.summary,
          entries: ledgerData.entries,
          entities,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

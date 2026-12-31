import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { requireCustomer } from "@/lib/customer-guard";
import { normalizePhone } from "@/lib/portal";
import { handleApiError } from "@/lib/api-response";
import { Quotation } from "@/models/Quotation";
import { Invoice } from "@/models/Invoice";
import "@/models/Business";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET() {
  try {
    const guard = await requireCustomer();
    if (!guard.ok) return guard.response;

    const userObjectId = new mongoose.Types.ObjectId(guard.actor.userId);
    const cleanEmail = guard.actor.email.trim().toLowerCase();
    const normPhone = normalizePhone(guard.actor.phone);

    const orFilters: Record<string, unknown>[] = [
      { customerUserId: userObjectId },
      {
        "customerSnapshot.email": {
          $regex: `^\\s*${escapeRegex(cleanEmail)}\\s*$`,
          $options: "i",
        },
      },
    ];

    if (normPhone) {
      orFilters.push({ "customerSnapshot.phone": normPhone });
    }

    const matchCondition = { $or: orFilters };

    const [quotations, invoices] = await Promise.all([
      Quotation.find({ ...matchCondition, status: { $ne: "draft" } })
        .populate("businessId", "name contactPhone contactEmail")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Invoice.find({ ...matchCondition, status: { $ne: "void" } })
        .populate("businessId", "name contactPhone contactEmail")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    // Backfill customerUserId on any matched records that were created prior to customer signup
    const unlinkedQuoteIds = quotations
      .filter((q) => !q.customerUserId)
      .map((q) => q._id);
    const unlinkedInvoiceIds = invoices
      .filter((i) => !i.customerUserId)
      .map((i) => i._id);

    if (unlinkedQuoteIds.length > 0 || unlinkedInvoiceIds.length > 0) {
      await Promise.all([
        unlinkedQuoteIds.length > 0
          ? Quotation.updateMany(
              { _id: { $in: unlinkedQuoteIds } },
              { $set: { customerUserId: userObjectId } }
            )
          : Promise.resolve(),
        unlinkedInvoiceIds.length > 0
          ? Invoice.updateMany(
              { _id: { $in: unlinkedInvoiceIds } },
              { $set: { customerUserId: userObjectId } }
            )
          : Promise.resolve(),
      ]);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          quotations: quotations.map((q) => {
            const biz = q.businessId as unknown as {
              name?: string;
              contactPhone?: string;
            } | null;
            return {
              id: q._id.toString(),
              quoteNumber: q.quoteNumber,
              title: q.title,
              businessName: biz?.name ?? "Service Provider",
              businessPhone: biz?.contactPhone ?? "",
              lineItems: q.lineItems,
              subtotal: q.subtotal,
              discountAmount: q.discountAmount,
              taxTotal: q.taxTotal,
              grandTotal: q.grandTotal,
              validUntil: q.validUntil,
              status: q.status,
              customerFeedback: q.customerFeedback,
              createdAt: q.createdAt,
            };
          }),
          invoices: invoices.map((inv) => {
            const biz = inv.businessId as unknown as {
              name?: string;
              contactPhone?: string;
            } | null;
            return {
              id: inv._id.toString(),
              invoiceNumber: inv.invoiceNumber,
              sourceType: inv.sourceType,
              title: inv.title,
              businessName: biz?.name ?? "Service Provider",
              businessPhone: biz?.contactPhone ?? "",
              grandTotal: inv.grandTotal,
              amountPaid: inv.amountPaid,
              balanceDue: inv.balanceDue,
              dueDate: inv.dueDate,
              status: inv.status,
              createdAt: inv.createdAt,
            };
          }),
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

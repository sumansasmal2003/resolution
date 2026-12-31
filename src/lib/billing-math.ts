import { Business } from "@/models/Business";
import type { BillingLineItemType, IBillingLineItem } from "@/models/Quotation";

export interface RawLineItemInput {
  description: string;
  itemType?: BillingLineItemType;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeBillingTotals(
  rawItems: RawLineItemInput[],
  discountAmount = 0
) {
  let subtotal = 0;
  let taxTotal = 0;

  const lineItems: IBillingLineItem[] = rawItems.map((item) => {
    const qty = Math.max(0.01, Number(item.quantity));
    const unitPrice = Math.max(0, Number(item.unitPrice));
    const taxRate = Math.min(28, Math.max(0, Number(item.taxRate ?? 0)));

    const base = round2(qty * unitPrice);
    const taxAmount = round2((base * taxRate) / 100);
    const lineTotal = round2(base + taxAmount);

    subtotal = round2(subtotal + base);
    taxTotal = round2(taxTotal + taxAmount);

    return {
      description: item.description.trim(),
      itemType: item.itemType ?? "service",
      quantity: qty,
      unitPrice,
      taxRate,
      taxAmount,
      lineTotal,
    };
  });

  const safeDiscount = round2(Math.min(Math.max(0, discountAmount), subtotal));
  const grandTotal = round2(Math.max(0, subtotal - safeDiscount + taxTotal));

  return {
    lineItems,
    subtotal,
    discountAmount: safeDiscount,
    taxTotal,
    grandTotal,
  };
}

export async function generateNextDocumentNumber(
  businessId: string,
  kind: "quotation" | "invoice"
): Promise<string> {
  const seqField =
    kind === "invoice" ? "taxConfig.nextInvoiceSeq" : "taxConfig.nextQuoteSeq";

  const updated = await Business.findByIdAndUpdate(
    businessId,
    { $inc: { [seqField]: 1 } },
    { new: false, projection: { taxConfig: 1 } }
  ).lean();

  const prefix =
    kind === "invoice"
      ? updated?.taxConfig?.invoicePrefix || "INV"
      : updated?.taxConfig?.quotePrefix || "QTN";

  const seq =
    kind === "invoice"
      ? updated?.taxConfig?.nextInvoiceSeq || 1001
      : updated?.taxConfig?.nextQuoteSeq || 1001;

  return `${prefix}-${seq}`;
}

import mongoose from "mongoose";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import {
  computeBillingTotals,
  generateNextDocumentNumber,
} from "@/lib/billing-math";
import {
  emailQuotationPdf,
  resolveCustomerUserId,
} from "@/lib/billing-service";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Quotation } from "@/models/Quotation";
import { BusinessCustomer } from "@/models/BusinessCustomer";

const lineItemSchema = z.object({
  description: z.string().trim().min(2, "Item description is required").max(240),
  itemType: z.enum(["service", "product", "labor", "other"]).default("service"),
  quantity: z.coerce.number().min(0.01),
  unitPrice: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(28).default(0),
});

const createQuotationSchema = z.object({
  crmCustomerId: z.string().trim().min(1, "Select a CRM customer"),
  bookingId: z.string().trim().optional().or(z.literal("")),
  title: z.string().trim().min(3, "Quotation title is required").max(160),
  lineItems: z.array(lineItemSchema).min(1, "Add at least one line item"),
  discountAmount: z.coerce.number().min(0).default(0),
  validUntil: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Select valid expiry date"),
  notes: z.string().trim().max(1000).optional().default(""),
  terms: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .default("50% advance upon approval; balance due upon completion."),
  sendNow: z.boolean().optional().default(true),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const quotations = await Quotation.find({ businessId: guard.business._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return ok({
      quotations: quotations.map((q) => ({
        id: q._id.toString(),
        quoteNumber: q.quoteNumber,
        bookingId: q.bookingId?.toString() ?? null,
        title: q.title,
        customerSnapshot: q.customerSnapshot,
        lineItems: q.lineItems,
        subtotal: q.subtotal,
        discountAmount: q.discountAmount,
        taxTotal: q.taxTotal,
        grandTotal: q.grandTotal,
        validUntil: q.validUntil,
        status: q.status,
        customerFeedback: q.customerFeedback,
        convertedInvoiceId: q.convertedInvoiceId?.toString() ?? null,
        createdAt: q.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createQuotationSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.crmCustomerId)) {
      return fail("Invalid customer selected.", 400);
    }

    const crmCustomer = await BusinessCustomer.findOne({
      _id: parsed.crmCustomerId,
      businessId: guard.business._id,
    }).lean();

    if (!crmCustomer) {
      return fail("Selected customer not found in your CRM.", 404);
    }

    const customerUserId =
      crmCustomer.customerUserId ??
      (await resolveCustomerUserId(crmCustomer.email, crmCustomer.phone));

    const totals = computeBillingTotals(parsed.lineItems, parsed.discountAmount);
    const quoteNumber = await generateNextDocumentNumber(
      guard.business._id.toString(),
      "quotation"
    );

    const addressStr = [
      crmCustomer.address?.line1,
      crmCustomer.address?.city,
      crmCustomer.address?.state,
      crmCustomer.address?.pincode,
    ]
      .filter(Boolean)
      .join(", ");

    const linkedBookingId =
      parsed.bookingId && mongoose.Types.ObjectId.isValid(parsed.bookingId)
        ? new mongoose.Types.ObjectId(parsed.bookingId)
        : null;

    const quotation = await Quotation.create({
      quoteNumber,
      businessId: guard.business._id,
      bookingId: linkedBookingId,
      crmCustomerId: crmCustomer._id,
      customerUserId,
      customerSnapshot: {
        name: crmCustomer.name,
        email: crmCustomer.email.toLowerCase().trim(),
        phone: normalizePhone(crmCustomer.phone),
        address: addressStr,
        gstNumber: crmCustomer.gstNumber || "",
      },
      title: parsed.title,
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      validUntil: parsed.validUntil,
      notes: parsed.notes,
      terms: parsed.terms,
      status: parsed.sendNow ? "sent" : "draft",
      sentAt: parsed.sendNow ? new Date() : null,
    });

    let emailSent = false;
    if (parsed.sendNow) {
      const mail = await emailQuotationPdf(guard.business, quotation, false);
      emailSent = mail.sent;
    }

    return ok(
      {
        message: parsed.sendNow
          ? emailSent
            ? `Quotation ${quotation.quoteNumber} created and emailed with PDF.`
            : `Quotation ${quotation.quoteNumber} created and published to Customer Portal (SMTP email failed—check SMTP settings).`
          : `Quotation ${quotation.quoteNumber} saved as draft.`,
        emailSent,
        quotation: {
          id: quotation._id.toString(),
          quoteNumber: quotation.quoteNumber,
          grandTotal: quotation.grandTotal,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

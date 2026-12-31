import mongoose from "mongoose";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import {
  computeBillingTotals,
  generateNextDocumentNumber,
} from "@/lib/billing-math";
import {
  emailInvoicePdf,
  ensureInvoiceForBooking,
  resolveCustomerUserId,
} from "@/lib/billing-service";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Invoice } from "@/models/Invoice";
import { BusinessCustomer } from "@/models/BusinessCustomer";
import { Booking } from "@/models/Booking";

const lineItemSchema = z.object({
  description: z.string().trim().min(2).max(240),
  itemType: z.enum(["service", "product", "labor", "other"]).default("service"),
  quantity: z.coerce.number().min(0.01),
  unitPrice: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(28).default(0),
});

const createInvoiceSchema = z.object({
  crmCustomerId: z.string().trim().optional(),
  bookingId: z.string().trim().optional(),
  title: z.string().trim().min(3).max(160).optional(),
  lineItems: z.array(lineItemSchema).optional(),
  discountAmount: z.coerce.number().min(0).default(0),
  dueDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(1000).optional().default(""),
  terms: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .default("Payment due within 7 days of invoice issue date."),
  sendEmailNow: z.boolean().optional().default(true),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const invoices = await Invoice.find({ businessId: guard.business._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const summary = invoices.reduce(
      (acc, inv) => {
        if (inv.status === "void") return acc;
        acc.totalBilled += inv.grandTotal;
        acc.totalCollected += inv.amountPaid;
        acc.totalOutstanding += inv.balanceDue;
        return acc;
      },
      { totalBilled: 0, totalCollected: 0, totalOutstanding: 0 }
    );

    return ok({
      summary,
      invoices: invoices.map((inv) => ({
        id: inv._id.toString(),
        invoiceNumber: inv.invoiceNumber,
        sourceType: inv.sourceType,
        title: inv.title,
        customerSnapshot: inv.customerSnapshot,
        lineItems: inv.lineItems,
        subtotal: inv.subtotal,
        discountAmount: inv.discountAmount,
        taxTotal: inv.taxTotal,
        grandTotal: inv.grandTotal,
        amountPaid: inv.amountPaid,
        balanceDue: inv.balanceDue,
        dueDate: inv.dueDate,
        status: inv.status,
        payments: inv.payments,
        createdAt: inv.createdAt,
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
    const parsed = createInvoiceSchema.parse(body);

    // Path A: 1-click Invoice from Service Booking
    if (parsed.bookingId) {
      if (!mongoose.Types.ObjectId.isValid(parsed.bookingId)) {
        return fail("Invalid booking ID.", 400);
      }

      const belongs = await Booking.exists({
        _id: parsed.bookingId,
        businessId: guard.business._id,
      });
      if (!belongs) return fail("Booking not found.", 404);

      const result = await ensureInvoiceForBooking(parsed.bookingId, {
        sendEmailNow: parsed.sendEmailNow,
        reason: "created",
      });

      if (result.skippedZeroQuote) {
        return fail(
          "This is a quote-based booking with ₹0 total. Click 'Create Quotation' first, then convert it to an invoice.",
          400
        );
      }


      if (!result.invoice) {
        return fail("Unable to generate invoice for this booking.", 400);
      }

      if (result.alreadyExisted) {
        return fail(
          `Invoice ${result.invoice.invoiceNumber} already exists for this booking.`,
          409
        );
      }

      return ok(
        {
          message: result.emailSent
            ? `Invoice ${result.invoice.invoiceNumber} created from booking and emailed with PDF.`
            : `Invoice ${result.invoice.invoiceNumber} created from booking (visible in Customer Portal).`,
          emailSent: result.emailSent,
          invoice: {
            id: result.invoice._id.toString(),
            invoiceNumber: result.invoice.invoiceNumber,
            grandTotal: result.invoice.grandTotal,
          },
        },
        201
      );
    }

    // Path B: Manual Tax Invoice from CRM
    const rawItems = parsed.lineItems || [];
    if (
      !parsed.crmCustomerId ||
      !mongoose.Types.ObjectId.isValid(parsed.crmCustomerId)
    ) {
      return fail("Select a CRM customer.", 400);
    }
    if (rawItems.length === 0) {
      return fail("Add at least one line item.", 400);
    }

    const crm = await BusinessCustomer.findOne({
      _id: parsed.crmCustomerId,
      businessId: guard.business._id,
    }).lean();
    if (!crm) return fail("Selected CRM customer not found.", 404);

    const customerUserId =
      crm.customerUserId ?? (await resolveCustomerUserId(crm.email, crm.phone));

    const totals = computeBillingTotals(rawItems, parsed.discountAmount);
    const invoiceNumber = await generateNextDocumentNumber(
      guard.business._id.toString(),
      "invoice"
    );

    const defaultDue = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const invoice = await Invoice.create({
      invoiceNumber,
      businessId: guard.business._id,
      crmCustomerId: crm._id,
      customerUserId,
      customerSnapshot: {
        name: crm.name,
        email: crm.email.toLowerCase().trim(),
        phone: normalizePhone(crm.phone),
        address: [
          crm.address?.line1,
          crm.address?.city,
          crm.address?.state,
          crm.address?.pincode,
        ]
          .filter(Boolean)
          .join(", "),
        gstNumber: crm.gstNumber || "",
      },
      sourceType: "manual",
      sourceId: null,
      title: parsed.title || "Service Invoice",
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      amountPaid: 0,
      balanceDue: totals.grandTotal,
      dueDate: parsed.dueDate || defaultDue,
      status: "unpaid",
      notes: parsed.notes,
      terms: parsed.terms,
    });

    let emailSent = false;
    if (parsed.sendEmailNow) {
      const mail = await emailInvoicePdf(guard.business, invoice, {
        reason: "created",
      });
      emailSent = mail.sent;
    }

    return ok(
      {
        message: parsed.sendEmailNow
          ? emailSent
            ? `Invoice ${invoice.invoiceNumber} created and emailed with PDF.`
            : `Invoice ${invoice.invoiceNumber} created (visible in Customer Portal; SMTP email failed).`
          : `Invoice ${invoice.invoiceNumber} created successfully.`,
        emailSent,
        invoice: {
          id: invoice._id.toString(),
          invoiceNumber: invoice.invoiceNumber,
          grandTotal: invoice.grandTotal,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

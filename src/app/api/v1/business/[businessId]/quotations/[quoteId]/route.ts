import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { generateNextDocumentNumber } from "@/lib/billing-math";
import {
  emailInvoicePdf,
  emailQuotationPdf,
  resolveCustomerUserId,
} from "@/lib/billing-service";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Quotation } from "@/models/Quotation";
import { Invoice } from "@/models/Invoice";

const quoteActionSchema = z.object({
  action: z.enum(["send_email", "convert_to_invoice"]),
  dueDate: z.string().trim().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; quoteId: string }> }
) {
  try {
    const { businessId, quoteId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = quoteActionSchema.parse(body);

    const quotation = await Quotation.findOne({
      _id: quoteId,
      businessId: guard.business._id,
    });

    if (!quotation) {
      return fail("Quotation not found.", 404);
    }

    if (parsed.action === "send_email") {
      if (quotation.status === "draft") {
        quotation.status = "sent";
      }
      quotation.sentAt = new Date();
      if (!quotation.customerUserId) {
        quotation.customerUserId = await resolveCustomerUserId(
          quotation.customerSnapshot.email,
          quotation.customerSnapshot.phone
        );
      }
      await quotation.save();

      const mail = await emailQuotationPdf(guard.business, quotation, true);
      return ok({
        message: mail.sent
          ? `Quotation ${quotation.quoteNumber} emailed with PDF.`
          : `Quotation marked as sent, but email failed (${mail.error || "SMTP error"}).`,
        emailSent: mail.sent,
      });
    }

    // action === "convert_to_invoice"
    if (quotation.status === "converted" && quotation.convertedInvoiceId) {
      return fail(
        "This quotation has already been converted to an invoice.",
        409
      );
    }

    // Always resolve fresh Customer Portal User ID so invoice shows up in client portal
    const resolvedCustomerUserId =
      quotation.customerUserId ??
      (await resolveCustomerUserId(
        quotation.customerSnapshot.email,
        quotation.customerSnapshot.phone
      ));

    const invoiceNumber = await generateNextDocumentNumber(
      guard.business._id.toString(),
      "invoice"
    );

    const defaultDue = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    // Clone subdocuments into clean plain objects
    const plainSnapshot = {
      name: quotation.customerSnapshot.name,
      email: (quotation.customerSnapshot.email || "").toLowerCase().trim(),
      phone: normalizePhone(quotation.customerSnapshot.phone),
      address: quotation.customerSnapshot.address || "",
      gstNumber: quotation.customerSnapshot.gstNumber || "",
    };

    const plainLineItems = quotation.lineItems.map((item) => ({
      description: item.description,
      itemType: item.itemType,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      lineTotal: item.lineTotal,
    }));

    const invoice = await Invoice.create({
      invoiceNumber,
      businessId: guard.business._id,
      crmCustomerId: quotation.crmCustomerId ?? null,
      customerUserId: resolvedCustomerUserId,
      customerSnapshot: plainSnapshot,
      sourceType: "quotation",
      sourceId: quotation._id,
      title: quotation.title,
      lineItems: plainLineItems,
      subtotal: quotation.subtotal,
      discountAmount: quotation.discountAmount,
      taxTotal: quotation.taxTotal,
      grandTotal: quotation.grandTotal,
      amountPaid: 0,
      balanceDue: quotation.grandTotal,
      dueDate: parsed.dueDate || defaultDue,
      status: "unpaid",
      notes: quotation.notes,
      terms: quotation.terms,
    });

    quotation.status = "converted";
    quotation.convertedInvoiceId = invoice._id;
    if (resolvedCustomerUserId && !quotation.customerUserId) {
      quotation.customerUserId = resolvedCustomerUserId;
    }
    await quotation.save();

    // Email the new Invoice PDF immediately to the customer
    const mail = await emailInvoicePdf(guard.business, invoice, {
      reason: "converted",
      quoteNumber: quotation.quoteNumber,
    });

    return ok({
      message: mail.sent
        ? `Converted ${quotation.quoteNumber} into Invoice ${invoice.invoiceNumber} and emailed PDF to customer.`
        : `Converted ${quotation.quoteNumber} into Invoice ${invoice.invoiceNumber} (visible in Customer Portal; email delivery failed: ${mail.error || "SMTP error"}).`,
      emailSent: mail.sent,
      invoiceId: invoice._id.toString(),
      invoiceNumber: invoice.invoiceNumber,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

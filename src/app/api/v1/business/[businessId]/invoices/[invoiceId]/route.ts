import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { round2 } from "@/lib/billing-math";
import { emailInvoicePdf } from "@/lib/billing-service";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Invoice } from "@/models/Invoice";

const invoiceActionSchema = z.object({
  action: z.enum(["record_payment", "send_email", "void"]),
  amount: z.coerce.number().min(0.01).optional(),
  method: z
    .enum(["cash", "upi", "bank_transfer", "card", "online"])
    .optional()
    .default("upi"),
  reference: z.string().trim().max(120).optional().default(""),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; invoiceId: string }> }
) {
  try {
    const { businessId, invoiceId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = invoiceActionSchema.parse(body);

    const invoice = await Invoice.findOne({
      _id: invoiceId,
      businessId: guard.business._id,
    });
    if (!invoice) return fail("Invoice not found.", 404);

    if (parsed.action === "void") {
      if (invoice.amountPaid > 0) {
        return fail(
          "Cannot void an invoice that already has recorded payments.",
          400
        );
      }
      invoice.status = "void";
      invoice.balanceDue = 0;
      await invoice.save();
      return ok({ message: `Invoice ${invoice.invoiceNumber} marked as void.` });
    }

    if (parsed.action === "record_payment") {
      if (invoice.status === "void" || invoice.status === "paid") {
        return fail(`Invoice is already ${invoice.status}.`, 400);
      }
      const payAmount = round2(parsed.amount ?? invoice.balanceDue);
      if (payAmount <= 0 || payAmount > invoice.balanceDue + 0.01) {
        return fail(
          `Payment amount must be between ₹0.01 and ₹${invoice.balanceDue}.`,
          400
        );
      }

      invoice.payments.push({
        amount: payAmount,
        method: parsed.method,
        reference: parsed.reference,
        recordedAt: new Date(),
      });

      invoice.amountPaid = round2(invoice.amountPaid + payAmount);
      invoice.balanceDue = round2(
        Math.max(0, invoice.grandTotal - invoice.amountPaid)
      );

      if (invoice.balanceDue <= 0.01) {
        invoice.balanceDue = 0;
        invoice.status = "paid";
        invoice.paidAt = new Date();
      } else {
        invoice.status = "partial";
      }

      await invoice.save();

      const mail = await emailInvoicePdf(guard.business, invoice, {
        reason: "payment_received",
        paidAmount: payAmount,
        paymentMethod: parsed.method,
      });

      return ok({
        message: mail.sent
          ? `Recorded ₹${payAmount.toLocaleString("en-IN")} on ${invoice.invoiceNumber} and emailed receipt PDF.`
          : `Recorded ₹${payAmount.toLocaleString("en-IN")} on ${invoice.invoiceNumber}.`,
        emailSent: mail.sent,
        status: invoice.status,
        balanceDue: invoice.balanceDue,
      });
    }

    // action === "send_email"
    const mail = await emailInvoicePdf(guard.business, invoice, {
      reason: "resend",
    });

    if (!mail.sent) {
      return fail(
        `Failed to send invoice email: ${mail.error || "Check SMTP config"}`,
        502
      );
    }

    return ok({
      message: `Invoice ${invoice.invoiceNumber} PDF emailed to customer.`,
      emailSent: true,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

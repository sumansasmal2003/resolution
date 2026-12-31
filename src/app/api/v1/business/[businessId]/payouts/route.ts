import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { round2 } from "@/lib/billing-math";
import { sendEmail } from "@/lib/mailer";
import { notifyAdmins } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { PayoutRequest } from "@/models/PayoutRequest";
import { Booking } from "@/models/Booking";
import { Order } from "@/models/Order";

const createBusinessPayoutSchema = z
  .object({
    amount: z.coerce.number().min(100, "Minimum withdrawal amount is ₹100"),
    method: z.enum(["upi", "bank_transfer"]),
    accountHolderName: z
      .string()
      .trim()
      .min(2, "Account holder name is required")
      .max(120),
    upiId: z.string().trim().max(120).optional().default(""),
    bankName: z.string().trim().max(120).optional().default(""),
    accountNumber: z.string().trim().max(40).optional().default(""),
    ifscCode: z.string().trim().max(20).optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.method === "upi") {
      if (!data.upiId || !data.upiId.includes("@")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["upiId"],
          message: "Enter a valid UPI ID (e.g., business@okaxis).",
        });
      }
    } else {
      if (data.bankName.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bankName"],
          message: "Bank name is required.",
        });
      }
      if (data.accountNumber.length < 6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accountNumber"],
          message: "Valid bank account number is required.",
        });
      }
      if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(data.ifscCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["ifscCode"],
          message: "Enter a valid 11-character IFSC code (e.g., SBIN0001234).",
        });
      }
    }
  });

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const [payouts, completedBookings, deliveredOrders] = await Promise.all([
      PayoutRequest.find({
        businessId: guard.business._id,
        recipientType: "business",
      })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
      Booking.find({
        businessId: guard.business._id,
        status: "completed",
      })
        .select("bookingNumber serviceSnapshot.title pricing completedAt updatedAt")
        .sort({ completedAt: -1 })
        .limit(25)
        .lean(),
      Order.find({
        businessId: guard.business._id,
        fulfillmentStatus: "delivered",
      })
        .select("orderNumber pricing deliveredAt updatedAt")
        .sort({ deliveredAt: -1 })
        .limit(25)
        .lean(),
    ]);

    const pendingAmount = round2(
      payouts
        .filter((p) => p.status === "pending" || p.status === "approved")
        .reduce((sum, p) => sum + p.amount, 0)
    );
    const totalPaidOut = round2(
      payouts
        .filter((p) => p.status === "paid")
        .reduce((sum, p) => sum + p.amount, 0)
    );

    const creditEntries = [
      ...completedBookings.map((b) => ({
        id: `bk-${b._id.toString()}`,
        sourceType: "booking" as const,
        reference: b.bookingNumber,
        description: b.serviceSnapshot.title,
        grossAmount: b.pricing.totalAmount,
        commissionAmount: b.pricing.platformCommissionAmount,
        netAmount: b.pricing.businessNetAmount,
        settledAt: b.completedAt || b.updatedAt,
      })),
      ...deliveredOrders.map((o) => ({
        id: `ord-${o._id.toString()}`,
        sourceType: "order" as const,
        reference: o.orderNumber,
        description: "Product Order Delivery",
        grossAmount: o.pricing.grandTotal,
        commissionAmount: o.pricing.platformCommissionAmount,
        netAmount: o.pricing.businessNetAmount,
        settledAt: o.deliveredAt || o.updatedAt,
      })),
    ]
      .sort(
        (a, b) =>
          new Date(b.settledAt).getTime() - new Date(a.settledAt).getTime()
      )
      .slice(0, 30);

    return NextResponse.json(
      {
        success: true,
        data: {
          summary: {
            walletBalance: round2(guard.business.walletBalance || 0),
            pendingWithdrawal: pendingAmount,
            totalPaidOut,
            kycStatus: guard.business.kyc.status,
          },
          payouts: payouts.map((p) => ({
            id: p._id.toString(),
            payoutNumber: p.payoutNumber,
            amount: p.amount,
            method: p.method,
            payoutDetails: p.payoutDetails,
            status: p.status,
            transactionReference: p.transactionReference,
            rejectionReason: p.rejectionReason,
            paidAt: p.paidAt,
            createdAt: p.createdAt,
          })),
          creditLedger: creditEntries,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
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

    if (guard.business.kyc.status !== "approved") {
      return fail(
        "Your Business KYC must be approved before requesting payouts.",
        403
      );
    }

    const body = await request.json();
    const parsed = createBusinessPayoutSchema.parse(body);
    const amount = round2(parsed.amount);

    const updatedBiz = await Business.findOneAndUpdate(
      { _id: guard.business._id, walletBalance: { $gte: amount } },
      { $inc: { walletBalance: -amount } },
      { new: true }
    ).lean();

    if (!updatedBiz) {
      return fail(
        `Insufficient wallet balance. Available: ₹${(
          guard.business.walletBalance || 0
        ).toLocaleString("en-IN")}.`,
        400
      );
    }

    const dateTag = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const payoutNumber = `PAY-${dateTag}-${randomBytes(2).toString("hex").toUpperCase()}`;

    const payout = await PayoutRequest.create({
      payoutNumber,
      recipientType: "business",
      businessId: guard.business._id,
      technicianProfileId: null,
      requestedByUserId: guard.actor.userId,
      recipientName: guard.business.name,
      recipientEmail: guard.business.contactEmail,
      amount,
      method: parsed.method,
      payoutDetails: {
        accountHolderName: parsed.accountHolderName,
        upiId: parsed.method === "upi" ? parsed.upiId : "",
        bankName: parsed.method === "bank_transfer" ? parsed.bankName : "",
        accountNumber:
          parsed.method === "bank_transfer" ? parsed.accountNumber : "",
        ifscCode:
          parsed.method === "bank_transfer"
            ? parsed.ifscCode.toUpperCase()
            : "",
      },
      status: "pending",
    });

    await notifyAdmins({
      permission: "manage_payouts",
      category: "payout",
      title: `New payout request · ${payout.payoutNumber}`,
      message: `${payout.recipientName} requested ₹${amount.toLocaleString("en-IN")} via ${
        parsed.method === "upi" ? "UPI" : "Bank Transfer"
      }.`,
      href: "/admin/payouts",
    });

    sendEmail({
      to: guard.business.contactEmail,
      subject: `Payout Request Received: ${payout.payoutNumber}`,
      heading: `Withdrawal Requested · ₹${amount.toLocaleString("en-IN")}`,
      bodyHtml: `
        <p>Hi ${guard.actor.name},</p>
        <p>We received your payout request <strong>${payout.payoutNumber}</strong> for <strong>${guard.business.name}</strong>.</p>
        <div style="margin: 16px 0; padding: 14px; background: #f4f4f5; border-radius: 8px;">
          <p style="margin: 0 0 6px;"><strong>Amount:</strong> ₹${amount.toLocaleString("en-IN")}</p>
          <p style="margin: 0 0 6px;"><strong>Method:</strong> ${
            parsed.method === "upi"
              ? `UPI (${parsed.upiId})`
              : `Bank Transfer (${parsed.bankName})`
          }</p>
          <p style="margin: 0;"><strong>Remaining Wallet Balance:</strong> ₹${round2(updatedBiz.walletBalance).toLocaleString("en-IN")}</p>
        </div>
        <p>You will receive a confirmation email with the UTR reference once processed by Platform Admin.</p>
      `,
    }).catch(() => {});

    return ok(
      {
        message: `Payout request ${payout.payoutNumber} submitted for ₹${amount.toLocaleString("en-IN")}.`,
        payout: {
          id: payout._id.toString(),
          payoutNumber: payout.payoutNumber,
          amount: payout.amount,
          status: payout.status,
        },
        remainingWalletBalance: round2(updatedBiz.walletBalance),
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

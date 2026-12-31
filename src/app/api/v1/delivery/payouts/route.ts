import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDeliveryPartner } from "@/lib/delivery-guard";
import { decryptSensitive } from "@/lib/crypto-vault";
import { round2 } from "@/lib/billing-math";
import { notifyAdmins } from "@/lib/notifications";
import { sendEmail } from "@/lib/mailer";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { PayoutRequest } from "@/models/PayoutRequest";
import "@/models/Business";

const createDeliveryPayoutSchema = z.object({
  profileId: z.string().trim().min(1, "Select a business wallet"),
  amount: z.coerce.number().min(100, "Minimum withdrawal amount is ₹100"),
  method: z.enum(["bank_transfer", "upi"]).optional(),
});

export async function GET() {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    const [profiles, payouts] = await Promise.all([
      DeliveryPartnerProfile.find({
        userId: guard.actor.userId,
        approvalStatus: "approved",
        isActive: true,
      })
        .populate("businessId", "name")
        .lean(),
      PayoutRequest.find({
        requestedByUserId: guard.actor.userId,
        recipientType: "delivery_partner",
      })
        .populate("businessId", "name")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const totalAvailable = round2(
      profiles.reduce((sum, p) => sum + (p.walletBalance || 0), 0)
    );
    const pendingWithdrawal = round2(
      payouts
        .filter((p) => p.status === "pending" || p.status === "approved")
        .reduce((sum, p) => sum + p.amount, 0)
    );
    const totalPaidOut = round2(
      payouts
        .filter((p) => p.status === "paid")
        .reduce((sum, p) => sum + p.amount, 0)
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          summary: {
            totalAvailable,
            pendingWithdrawal,
            totalPaidOut,
          },
          wallets: profiles.map((p) => {
            const biz = p.businessId as unknown as {
              _id?: { toString(): string };
              name?: string;
            } | null;
            return {
              profileId: p._id.toString(),
              businessId: biz?._id?.toString() ?? "",
              businessName: biz?.name ?? "Business",
              walletBalance: round2(p.walletBalance || 0),
              bankName: p.bankDetails.bankName,
              accountNumberMasked: p.bankDetails.accountNumberMasked,
              ifscCode: p.bankDetails.ifscCode,
              upiId: p.bankDetails.upiId,
              preferredMethod: p.bankDetails.preferredMethod,
            };
          }),
          payouts: payouts.map((p) => {
            const biz = p.businessId as unknown as { name?: string } | null;
            return {
              id: p._id.toString(),
              payoutNumber: p.payoutNumber,
              businessName: biz?.name ?? "Business",
              amount: p.amount,
              method: p.method,
              status: p.status,
              transactionReference: p.transactionReference,
              rejectionReason: p.rejectionReason,
              paidAt: p.paidAt,
              createdAt: p.createdAt,
            };
          }),
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireDeliveryPartner();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createDeliveryPayoutSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.profileId)) {
      return fail("Invalid wallet selected.", 400);
    }

    const amount = round2(parsed.amount);

    const updatedProfile = await DeliveryPartnerProfile.findOneAndUpdate(
      {
        _id: parsed.profileId,
        userId: guard.actor.userId,
        approvalStatus: "approved",
        isActive: true,
        walletBalance: { $gte: amount },
      },
      { $inc: { walletBalance: -amount } },
      { new: true }
    )
      .select("+bankDetails.accountNumberEncrypted")
      .lean();

    if (!updatedProfile) {
      return fail("Insufficient wallet balance or invalid profile.", 400);
    }

    const method =
      parsed.method || updatedProfile.bankDetails.preferredMethod || "bank_transfer";

    if (method === "upi" && !updatedProfile.bankDetails.upiId) {
      // Refund immediately if UPI was chosen without a saved UPI ID
      await DeliveryPartnerProfile.updateOne(
        { _id: updatedProfile._id },
        { $inc: { walletBalance: amount } }
      );
      return fail("No UPI ID on file. Use Bank Transfer instead.", 400);
    }

    const dateTag = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const payoutNumber = `PAY-${dateTag}-${randomBytes(2).toString("hex").toUpperCase()}`;

    const decryptedAccountNumber = decryptSensitive(
      updatedProfile.bankDetails.accountNumberEncrypted
    );

    const payout = await PayoutRequest.create({
      payoutNumber,
      recipientType: "delivery_partner",
      businessId: updatedProfile.businessId,
      deliveryPartnerProfileId: updatedProfile._id,
      requestedByUserId: guard.actor.userId,
      recipientName: guard.actor.name,
      recipientEmail: guard.actor.email,
      amount,
      method,
      payoutDetails: {
        accountHolderName: updatedProfile.bankDetails.accountHolderName,
        upiId: method === "upi" ? updatedProfile.bankDetails.upiId : "",
        bankName:
          method === "bank_transfer" ? updatedProfile.bankDetails.bankName : "",
        accountNumber: method === "bank_transfer" ? decryptedAccountNumber : "",
        ifscCode:
          method === "bank_transfer" ? updatedProfile.bankDetails.ifscCode : "",
      },
      status: "pending",
    });

    await notifyAdmins({
      permission: "manage_payouts",
      category: "payout",
      title: `New delivery payout · ${payout.payoutNumber}`,
      message: `${guard.actor.name} (Delivery Partner) requested ₹${amount.toLocaleString("en-IN")}.`,
      href: "/admin/payouts",
    });

    sendEmail({
      to: guard.actor.email,
      subject: `Payout Requested: ${payout.payoutNumber}`,
      heading: `Withdrawal Submitted · ₹${amount.toLocaleString("en-IN")}`,
      bodyHtml: `
        <p>Hi ${guard.actor.name},</p>
        <p>Your withdrawal request <strong>${payout.payoutNumber}</strong> for <strong>₹${amount.toLocaleString("en-IN")}</strong> is queued for settlement.</p>
        <p><strong>Remaining Wallet Balance:</strong> ₹${round2(updatedProfile.walletBalance).toLocaleString("en-IN")}</p>
      `,
    }).catch(() => {});

    return ok(
      {
        message: `Withdrawal request ${payout.payoutNumber} submitted for ₹${amount.toLocaleString("en-IN")}.`,
        payoutNumber: payout.payoutNumber,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

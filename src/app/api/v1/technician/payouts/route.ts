import { randomBytes } from "crypto";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireTechnician } from "@/lib/technician-guard";
import { round2 } from "@/lib/billing-math";
import { sendEmail } from "@/lib/mailer";
import { notifyAdmins } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { TechnicianProfile } from "@/models/TechnicianProfile";
import { PayoutRequest } from "@/models/PayoutRequest";
import "@/models/Business";

const createTechPayoutSchema = z
  .object({
    profileId: z.string().trim().min(1, "Select a business wallet"),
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
          message: "Enter a valid UPI ID (e.g., name@ybl).",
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
          message: "Enter a valid 11-character IFSC code.",
        });
      }
    }
  });

export async function GET() {
  try {
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const [profiles, payouts] = await Promise.all([
      TechnicianProfile.find({ userId: guard.actor.userId, isActive: true })
        .populate("businessId", "name")
        .lean(),
      PayoutRequest.find({
        requestedByUserId: guard.actor.userId,
        recipientType: "technician",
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
              payoutDetails: p.payoutDetails,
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
    const guard = await requireTechnician();
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createTechPayoutSchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.profileId)) {
      return fail("Invalid technician wallet selected.", 400);
    }

    const amount = round2(parsed.amount);

    const updatedProfile = await TechnicianProfile.findOneAndUpdate(
      {
        _id: parsed.profileId,
        userId: guard.actor.userId,
        isActive: true,
        walletBalance: { $gte: amount },
      },
      { $inc: { walletBalance: -amount } },
      { new: true }
    ).lean();

    if (!updatedProfile) {
      return fail(
        "Insufficient balance in the selected wallet or invalid profile.",
        400
      );
    }

    const dateTag = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const payoutNumber = `PAY-${dateTag}-${randomBytes(2).toString("hex").toUpperCase()}`;

    const payout = await PayoutRequest.create({
      payoutNumber,
      recipientType: "technician",
      businessId: updatedProfile.businessId,
      technicianProfileId: updatedProfile._id,
      requestedByUserId: guard.actor.userId,
      recipientName: guard.actor.name,
      recipientEmail: guard.actor.email,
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
      message: `${payout.recipientName} (Technician) requested ₹${amount.toLocaleString("en-IN")} via ${
        parsed.method === "upi" ? "UPI" : "Bank Transfer"
      }.`,
      href: "/admin/payouts",
    });

    sendEmail({
      to: guard.actor.email,
      subject: `Payout Request Submitted: ${payout.payoutNumber}`,
      heading: `Withdrawal Requested · ₹${amount.toLocaleString("en-IN")}`,
      bodyHtml: `
        <p>Hi ${guard.actor.name},</p>
        <p>Your withdrawal request <strong>${payout.payoutNumber}</strong> for <strong>₹${amount.toLocaleString("en-IN")}</strong> is now queued for admin settlement.</p>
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

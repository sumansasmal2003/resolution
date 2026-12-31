import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { decryptSensitive } from "@/lib/crypto-vault";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { User } from "@/models/User";

const partnerActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("approve"),
    payoutType: z
      .enum(["fixed_per_delivery", "base_plus_km"])
      .default("fixed_per_delivery"),
    basePayoutAmount: z.coerce.number().min(0).max(5000).default(40),
    perKmRate: z.coerce.number().min(0).max(500).default(6),
    maxConcurrentOrders: z.coerce.number().int().min(1).max(15).default(3),
    maxRadiusKm: z.coerce.number().min(1).max(60).optional(),
  }),
  z.object({
    action: z.literal("reject"),
    reason: z.string().trim().min(4, "Provide a clear rejection reason").max(500),
  }),
  z.object({
    action: z.literal("suspend"),
    reason: z.string().trim().min(4, "Provide a suspension reason").max(500),
  }),
  z.object({
    action: z.literal("reactivate"),
  }),
  z.object({
    action: z.literal("update_terms"),
    payoutType: z.enum(["fixed_per_delivery", "base_plus_km"]),
    basePayoutAmount: z.coerce.number().min(0).max(5000),
    perKmRate: z.coerce.number().min(0).max(500),
    maxConcurrentOrders: z.coerce.number().int().min(1).max(15),
    maxRadiusKm: z.coerce.number().min(1).max(60),
    servicePincodes: z
      .array(z.string().trim().regex(/^\d{6}$/))
      .max(25)
      .optional(),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string; partnerId: string }> }
) {
  try {
    const { businessId, partnerId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return fail("Invalid delivery partner ID.", 400);
    }

    const profile = await DeliveryPartnerProfile.findOne({
      _id: partnerId,
      businessId: guard.business._id,
    })
      .select(
        "+kyc.panNumberEncrypted +kyc.aadhaarNumberEncrypted +bankDetails.accountNumberEncrypted"
      )
      .populate("userId", "name email phone status isEmailVerified")
      .lean();

    if (!profile) {
      return fail("Delivery partner profile not found.", 404);
    }

    const user = profile.userId as unknown as {
      _id?: { toString(): string };
      name?: string;
      email?: string;
      phone?: string;
      status?: string;
      isEmailVerified?: boolean;
    } | null;

    return NextResponse.json(
      {
        success: true,
        data: {
          partner: {
            id: profile._id.toString(),
            userId: user?._id?.toString() ?? "",
            name: user?.name ?? "Delivery Partner",
            email: user?.email ?? "",
            phone: user?.phone ?? "",
            isEmailVerified: Boolean(user?.isEmailVerified),
            approvalStatus: profile.approvalStatus,
            rejectionReason: profile.rejectionReason,
            approvedAt: profile.approvedAt ?? null,
            kyc: {
              panNumber: decryptSensitive(profile.kyc.panNumberEncrypted),
              panMasked: profile.kyc.panMasked,
              aadhaarNumber: decryptSensitive(
                profile.kyc.aadhaarNumberEncrypted
              ),
              aadhaarMasked: profile.kyc.aadhaarMasked,
              drivingLicenseNumber: profile.kyc.drivingLicenseNumber,
              dateOfBirth: profile.kyc.dateOfBirth,
            },
            vehicle: profile.vehicle,
            bankDetails: {
              accountHolderName: profile.bankDetails.accountHolderName,
              bankName: profile.bankDetails.bankName,
              accountNumber: decryptSensitive(
                profile.bankDetails.accountNumberEncrypted
              ),
              accountNumberMasked: profile.bankDetails.accountNumberMasked,
              ifscCode: profile.bankDetails.ifscCode,
              upiId: profile.bankDetails.upiId,
              preferredMethod: profile.bankDetails.preferredMethod,
            },
            address: profile.address,
            servicePincodes: profile.servicePincodes,
            maxRadiusKm: profile.maxRadiusKm,
            currentLocation: profile.currentLocation ?? null,
            locationUpdatedAt: profile.locationUpdatedAt ?? null,
            availabilityStatus: profile.availabilityStatus,
            activeOrderCount: profile.activeOrderCount,
            maxConcurrentOrders: profile.maxConcurrentOrders,
            payoutType: profile.payoutType,
            basePayoutAmount: profile.basePayoutAmount,
            perKmRate: profile.perKmRate,
            walletBalance: profile.walletBalance,
            totalDeliveriesCompleted: profile.totalDeliveriesCompleted,
            ratingAvg: profile.ratingAvg,
            createdAt: profile.createdAt,
          },
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string; partnerId: string }> }
) {
  try {
    const { businessId, partnerId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    if (!mongoose.Types.ObjectId.isValid(partnerId)) {
      return fail("Invalid delivery partner ID.", 400);
    }

    const body = await request.json();
    const parsed = partnerActionSchema.parse(body);

    const profile = await DeliveryPartnerProfile.findOne({
      _id: partnerId,
      businessId: guard.business._id,
    });

    if (!profile) {
      return fail("Delivery partner profile not found.", 404);
    }

    const partnerUser = await User.findById(profile.userId);
    if (!partnerUser) {
      return fail("Associated delivery user account not found.", 404);
    }

    if (parsed.action === "approve") {
      profile.approvalStatus = "approved";
      profile.rejectionReason = "";
      profile.approvedBy = new mongoose.Types.ObjectId(guard.actor.userId);
      profile.approvedAt = new Date();
      profile.payoutType = parsed.payoutType;
      profile.basePayoutAmount = parsed.basePayoutAmount;
      profile.perKmRate = parsed.perKmRate;
      profile.maxConcurrentOrders = parsed.maxConcurrentOrders;
      if (parsed.maxRadiusKm) {
        profile.maxRadiusKm = parsed.maxRadiusKm;
      }
      profile.isActive = true;
      await profile.save();

      // Activate user account so they can sign in once email is verified
      if (partnerUser.status !== "suspended") {
        partnerUser.status = "active";
        await partnerUser.save();
      }

      const payoutSummary =
        parsed.payoutType === "base_plus_km"
          ? `₹${parsed.basePayoutAmount} base + ₹${parsed.perKmRate}/km`
          : `₹${parsed.basePayoutAmount} flat per delivery`;

      await Promise.allSettled([
        notifyUser({
          recipientUserId: partnerUser._id,
          portal: "delivery",
          businessId: guard.business._id,
          category: "delivery",
          title: `Application approved · ${guard.business.name}`,
          message: `You're approved to deliver for ${guard.business.name} (${payoutSummary}). Sign in and go Online to receive orders.`,
          href: "/delivery",
        }),
        sendEmail({
          to: partnerUser.email,
          subject: `Approved as Delivery Partner · ${guard.business.name}`,
          heading: `Welcome to ${guard.business.name} Delivery Fleet!`,
          bodyHtml: `
            <p>Hi ${partnerUser.name},</p>
            <p>Your delivery partner application and KYC details have been <strong>approved</strong> by <strong>${guard.business.name}</strong>.</p>
            <div style="margin: 16px 0; padding: 14px; background: #f4f4f5; border-radius: 8px;">
              <p style="margin: 0 0 6px;"><strong>Payout Structure:</strong> ${payoutSummary}</p>
              <p style="margin: 0;"><strong>Max Concurrent Orders:</strong> ${parsed.maxConcurrentOrders}</p>
            </div>
            <p>Sign in to the <strong>Delivery Partner Portal</strong> using your registered email and switch your status to <strong>Online</strong> to start receiving nearby delivery assignments.</p>
          `,
        }),
      ]);

      return ok({
        message: `${partnerUser.name} has been approved and notified to start delivering.`,
        approvalStatus: profile.approvalStatus,
      });
    }

    if (parsed.action === "reject") {
      profile.approvalStatus = "rejected";
      profile.rejectionReason = parsed.reason;
      profile.availabilityStatus = "offline";
      await profile.save();

      await Promise.allSettled([
        notifyUser({
          recipientUserId: partnerUser._id,
          portal: "delivery",
          businessId: guard.business._id,
          category: "delivery",
          title: `Application not approved · ${guard.business.name}`,
          message: `Reason: ${parsed.reason}`,
          href: "/register/delivery",
        }),
        sendEmail({
          to: partnerUser.email,
          subject: `Delivery Partner Application Update · ${guard.business.name}`,
          heading: `Application Requires Attention`,
          bodyHtml: `
            <p>Hi ${partnerUser.name},</p>
            <p>Your delivery partner application for <strong>${guard.business.name}</strong> was not approved.</p>
            <p><strong>Reason:</strong> ${parsed.reason}</p>
            <p>You can update your KYC or bank details and reapply from the Delivery Partner registration page.</p>
          `,
        }),
      ]);

      return ok({
        message: `Application rejected and ${partnerUser.name} notified.`,
        approvalStatus: profile.approvalStatus,
      });
    }

    if (parsed.action === "suspend") {
      profile.approvalStatus = "suspended";
      profile.rejectionReason = parsed.reason;
      profile.availabilityStatus = "offline";
      profile.isActive = false;
      await profile.save();

      await Promise.allSettled([
        notifyUser({
          recipientUserId: partnerUser._id,
          portal: "delivery",
          businessId: guard.business._id,
          category: "moderation",
          title: `Delivery access paused · ${guard.business.name}`,
          message: `Reason: ${parsed.reason}`,
          href: "/delivery",
        }),
        sendEmail({
          to: partnerUser.email,
          subject: `Delivery Access Suspended · ${guard.business.name}`,
          heading: `Delivery Fleet Access Suspended`,
          bodyHtml: `
            <p>Hi ${partnerUser.name},</p>
            <p><strong>${guard.business.name}</strong> has paused your delivery access.</p>
            <p><strong>Reason:</strong> ${parsed.reason}</p>
          `,
        }),
      ]);

      return ok({
        message: `${partnerUser.name} has been suspended from deliveries.`,
        approvalStatus: profile.approvalStatus,
      });
    }

    if (parsed.action === "reactivate") {
      profile.approvalStatus = "approved";
      profile.rejectionReason = "";
      profile.isActive = true;
      await profile.save();

      if (partnerUser.status !== "suspended") {
        partnerUser.status = "active";
        await partnerUser.save();
      }

      await notifyUser({
        recipientUserId: partnerUser._id,
        portal: "delivery",
        businessId: guard.business._id,
        category: "delivery",
        title: `Delivery access reactivated · ${guard.business.name}`,
        message: `You can now go online and accept deliveries for ${guard.business.name} again.`,
        href: "/delivery",
      });

      return ok({
        message: `${partnerUser.name} has been reactivated.`,
        approvalStatus: profile.approvalStatus,
      });
    }

    // action === "update_terms"
    profile.payoutType = parsed.payoutType;
    profile.basePayoutAmount = parsed.basePayoutAmount;
    profile.perKmRate = parsed.perKmRate;
    profile.maxConcurrentOrders = parsed.maxConcurrentOrders;
    profile.maxRadiusKm = parsed.maxRadiusKm;
    if (parsed.servicePincodes && parsed.servicePincodes.length > 0) {
      profile.servicePincodes = Array.from(new Set(parsed.servicePincodes));
    }
    await profile.save();

    return ok({
      message: `Updated payout and zone terms for ${partnerUser.name}.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

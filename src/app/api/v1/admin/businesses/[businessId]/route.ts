import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { recordAuditLog } from "@/lib/audit";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";

const adminBusinessActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("kyc_decision"),
    decision: z.enum(["approved", "rejected"]),
    reason: z.string().trim().max(500).optional().default(""),
  }),
  z.object({
    action: z.literal("toggle_active"),
    isActive: z.boolean(),
    reason: z.string().trim().max(500).optional().default(""),
  }),
  z.object({
    action: z.literal("set_commission"),
    commissionOverride: z.coerce.number().min(0).max(50).nullable(),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const guard = await requireAdmin(request, { permission: "manage_kyc" });
    if (!guard.ok) return guard.response;

    await connectDB();

    const { businessId } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(businessId)) {
      return fail("Invalid business ID.", 400);
    }

    const body = await request.json();
    const parsed = adminBusinessActionSchema.parse(body);

    const business = await Business.findById(businessId);
    if (!business) return fail("Business not found.", 404);

    if (parsed.action === "kyc_decision") {
      if (parsed.decision === "rejected" && parsed.reason.length < 4) {
        return fail("Please enter a clear KYC rejection reason.", 400);
      }

      business.kyc.status = parsed.decision;
      business.kyc.rejectionReason =
        parsed.decision === "rejected" ? parsed.reason : "";
      business.kyc.reviewedBy = new mongoose.Types.ObjectId(guard.actor.userId);
      business.kyc.reviewedAt = new Date();
      await business.save();

      await recordAuditLog({
        actor: guard.actor,
        action:
          parsed.decision === "approved" ? "KYC_APPROVED" : "KYC_REJECTED",
        targetCollection: "businesses",
        targetId: business._id.toString(),
        summary: `${
          parsed.decision === "approved" ? "Approved" : "Rejected"
        } KYC for ${business.name}`,
        changes: { decision: parsed.decision, reason: parsed.reason },
        ipAddress: guard.ipAddress,
      });

      if (business.ownerId) {
        await notifyUser({
          recipientUserId: business.ownerId,
          portal: "business",
          businessId: business._id,
          category: "kyc",
          title: `KYC ${parsed.decision}: ${business.name}`,
          message:
            parsed.decision === "approved"
              ? "Your storefront is now live on the ServiceHub marketplace."
              : `Action needed: ${parsed.reason}`,
          href: `/business/${business._id.toString()}/settings`,
        });
      }

      sendEmail({
        to: business.contactEmail,
        subject: `KYC ${parsed.decision.toUpperCase()}: ${business.name}`,
        heading: `Business KYC ${
          parsed.decision === "approved" ? "Approved" : "Requires Attention"
        }`,
        bodyHtml:
          parsed.decision === "approved"
            ? `<p>Congratulations! <strong>${business.name}</strong> has passed KYC verification. Your services and products are now live on the ServiceHub marketplace.</p>`
            : `<p>Your KYC submission for <strong>${business.name}</strong> was not approved.</p><p><strong>Reason:</strong> ${parsed.reason}</p><p>Update your details under Business Settings and resubmit for review.</p>`,
      }).catch(() => {});

      return ok({
        message: `KYC ${parsed.decision} for ${business.name}.`,
      });
    }

    if (parsed.action === "toggle_active") {
      if (!parsed.isActive && parsed.reason.length < 4) {
        return fail(
          "Please provide a reason for suspending this business.",
          400
        );
      }

      business.isActive = parsed.isActive;
      business.suspensionReason = parsed.isActive ? "" : parsed.reason;
      business.suspendedAt = parsed.isActive ? null : new Date();
      await business.save();

      await recordAuditLog({
        actor: guard.actor,
        action: parsed.isActive ? "BUSINESS_ACTIVATED" : "BUSINESS_SUSPENDED",
        targetCollection: "businesses",
        targetId: business._id.toString(),
        summary: `${parsed.isActive ? "Activated" : "Suspended"} business ${
          business.name
        }`,
        changes: { isActive: parsed.isActive, reason: parsed.reason },
        ipAddress: guard.ipAddress,
      });

      if (business.ownerId) {
        await notifyUser({
          recipientUserId: business.ownerId,
          portal: "business",
          businessId: business._id,
          category: "moderation",
          title: parsed.isActive
            ? `Storefront reactivated: ${business.name}`
            : `Storefront suspended: ${business.name}`,
          message: parsed.isActive
            ? "Your business is visible on the marketplace again."
            : parsed.reason,
          href: `/business/${business._id.toString()}`,
        });
      }

      sendEmail({
        to: business.contactEmail,
        subject: parsed.isActive
          ? `Storefront Activated: ${business.name}`
          : `Storefront Suspended: ${business.name}`,
        heading: parsed.isActive
          ? `${business.name} is active again`
          : `${business.name} has been suspended`,
        bodyHtml: parsed.isActive
          ? `<p><strong>${business.name}</strong> has been reactivated and is visible on the marketplace.</p>`
          : `<p><strong>${business.name}</strong> has been temporarily suspended from the marketplace.</p><p><strong>Reason:</strong> ${parsed.reason}</p>`,
      }).catch(() => {});

      return ok({
        message: `${business.name} is now ${
          parsed.isActive ? "active" : "suspended"
        }.`,
      });
    }

    // action === "set_commission"
    const previous = business.commissionOverride ?? null;
    business.commissionOverride = parsed.commissionOverride;
    await business.save();

    await recordAuditLog({
      actor: guard.actor,
      action: "BUSINESS_COMMISSION_UPDATED",
      targetCollection: "businesses",
      targetId: business._id.toString(),
      summary: `Updated commission override for ${business.name} to ${
        parsed.commissionOverride === null
          ? "Sector Default"
          : `${parsed.commissionOverride}%`
      }`,
      changes: { from: previous, to: parsed.commissionOverride },
      ipAddress: guard.ipAddress,
    });

    if (business.ownerId) {
      await notifyUser({
        recipientUserId: business.ownerId,
        portal: "business",
        businessId: business._id,
        category: "system",
        title: `Commission rate updated: ${business.name}`,
        message:
          parsed.commissionOverride === null
            ? "Platform commission rate has been reset to your sector default."
            : `Custom platform commission rate set to ${parsed.commissionOverride}%.`,
        href: `/business/${business._id.toString()}/settings`,
      });
    }

    return ok({
      message:
        parsed.commissionOverride === null
          ? `${business.name} reset to sector default commission.`
          : `${business.name} commission override set to ${parsed.commissionOverride}%.`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

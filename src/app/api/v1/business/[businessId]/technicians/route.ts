import { randomBytes } from "crypto";
import { z } from "zod";
import { requireOwnedBusiness } from "@/lib/business-guard";
import { hashPassword } from "@/lib/auth";
import { sendEmail } from "@/lib/mailer";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";
import { TechnicianProfile } from "@/models/TechnicianProfile";

const onboardTechnicianSchema = z.object({
  name: z.string().trim().min(2, "Technician name is required").max(100),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z.string().trim().min(7, "Valid phone number is required").max(20),
  designation: z.string().trim().max(80).optional().default("Field Technician"),
  skills: z.array(z.string().trim().min(1)).optional().default([]),
  servicePincodes: z.array(z.string().trim().min(4)).optional().default([]),
  payoutType: z
    .enum(["fixed_per_job", "commission_percent", "salaried"])
    .default("fixed_per_job"),
  payoutValue: z.coerce.number().min(0).default(0),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72)
    .optional()
    .or(z.literal("")),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  try {
    const { businessId } = await context.params;
    const guard = await requireOwnedBusiness(businessId);
    if (!guard.ok) return guard.response;

    const profiles = await TechnicianProfile.find({
      businessId: guard.business._id,
    })
      .populate("userId", "name email phone status lastLoginAt")
      .sort({ createdAt: -1 })
      .lean();

    return ok({
      technicians: profiles.map((p) => {
        const user = p.userId as unknown as {
          _id?: { toString(): string };
          name?: string;
          email?: string;
          phone?: string;
          status?: string;
          lastLoginAt?: Date | null;
        } | null;

        return {
          id: p._id.toString(),
          userId: user?._id?.toString() ?? "",
          name: user?.name ?? "Unknown",
          email: user?.email ?? "",
          phone: user?.phone ?? "",
          accountStatus: user?.status ?? "active",
          lastLoginAt: user?.lastLoginAt ?? null,
          designation: p.designation,
          skills: p.skills,
          servicePincodes: p.servicePincodes,
          payoutType: p.payoutType,
          payoutValue: p.payoutValue,
          availabilityStatus: p.availabilityStatus,
          walletBalance: p.walletBalance,
          totalJobsCompleted: p.totalJobsCompleted,
          ratingAvg: p.ratingAvg,
          isActive: p.isActive,
          createdAt: p.createdAt,
        };
      }),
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
    const parsed = onboardTechnicianSchema.parse(body);

    const { business, actor } = guard;
    const normalizedPhone = normalizePhone(parsed.phone);
    const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login?next=/technician`;

    // Look up ONLY inside the technician portal
    const existingTechByEmail = await User.findOne({
      email: parsed.email,
      portal: "technician",
    });

    if (existingTechByEmail) {
      const alreadyInBusiness = await TechnicianProfile.findOne({
        userId: existingTechByEmail._id,
        businessId: business._id,
      }).lean();

      if (alreadyInBusiness) {
        return fail("This technician is already onboarded in this business.", 409);
      }

      if (existingTechByEmail.createdBy?.toString() !== actor.userId) {
        return fail(
          "This email is already registered as a technician under another organization.",
          409
        );
      }

      const linkedProfile = await TechnicianProfile.create({
        userId: existingTechByEmail._id,
        businessId: business._id,
        designation: parsed.designation,
        skills: parsed.skills,
        servicePincodes:
          parsed.servicePincodes.length > 0
            ? parsed.servicePincodes
            : business.servicePincodes,
        payoutType: parsed.payoutType,
        payoutValue: parsed.payoutValue,
        onboardedBy: actor.userId,
      });

      try {
        await sendEmail({
          to: existingTechByEmail.email,
          subject: `You have been added to ${business.name}`,
          heading: `New Business Assignment: ${business.name}`,
          bodyHtml: `
            <p>Hi ${existingTechByEmail.name},</p>
            <p><strong>${business.name}</strong> has added you to their technician team as <strong>${parsed.designation}</strong>.</p>
            <p>Sign in to the <strong>Technician Portal</strong> at <a href="${loginUrl}">${loginUrl}</a> using your existing technician credentials.</p>
          `,
        });
      } catch (mailErr) {
        console.warn("[TECH_LINK_EMAIL_WARN]", mailErr);
      }

      return ok(
        {
          message: "Existing technician linked to this business and notified via email.",
          technicianId: linkedProfile._id.toString(),
        },
        201
      );
    }

    // Ensure mobile phone is not already used by another technician in the technician portal
    if (normalizedPhone) {
      const existingTechByPhone = await User.findOne({
        phone: normalizedPhone,
        portal: "technician",
      }).lean();

      if (existingTechByPhone) {
        return fail(
          "This mobile number is already registered in the Technician Portal.",
          409
        );
      }
    }

    const tempPassword =
      parsed.password && parsed.password.length >= 8
        ? parsed.password
        : `Tech@${randomBytes(4).toString("hex")}`;

    const passwordHash = await hashPassword(tempPassword);

    const techUser = await User.create({
      name: parsed.name,
      email: parsed.email,
      phone: normalizedPhone,
      passwordHash,
      portal: "technician",
      role: "technician",
      isEmailVerified: true,
      mustChangePassword: true,
      status: "active",
      createdBy: actor.userId,
    });

    const profile = await TechnicianProfile.create({
      userId: techUser._id,
      businessId: business._id,
      designation: parsed.designation,
      skills: parsed.skills,
      servicePincodes:
        parsed.servicePincodes.length > 0
          ? parsed.servicePincodes
          : business.servicePincodes,
      payoutType: parsed.payoutType,
      payoutValue: parsed.payoutValue,
      onboardedBy: actor.userId,
    });

    try {
      await sendEmail({
        to: techUser.email,
        subject: `Your Technician Account for ${business.name}`,
        heading: `Welcome to ${business.name}`,
        bodyHtml: `
          <p>Hi ${techUser.name},</p>
          <p><strong>${business.name}</strong> has onboarded you as a <strong>${parsed.designation}</strong>.</p>
          <p>Use the credentials below to log into the <strong>Technician Portal</strong>:</p>
          <div style="margin: 20px 0; padding: 16px; background: #f4f4f5; border-radius: 8px;">
            <p style="margin: 0 0 8px;"><strong>Portal:</strong> Technician Portal</p>
            <p style="margin: 0 0 8px;"><strong>Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a></p>
            <p style="margin: 0 0 8px;"><strong>Email:</strong> ${techUser.email}</p>
            <p style="margin: 0;"><strong>Temporary Password:</strong> <code>${tempPassword}</code></p>
          </div>
          <p>Please keep these credentials safe and update your password after logging in.</p>
        `,
      });
    } catch (mailErr) {
      console.warn(
        `[DEV_TECH_CREDS] Email failed for ${techUser.email}; password: ${tempPassword}`,
        mailErr
      );
    }

    return ok(
      {
        message: "Technician onboarded and login credentials emailed.",
        technicianId: profile._id.toString(),
        ...(process.env.NODE_ENV !== "production" ? { devPassword: tempPassword } : {}),
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

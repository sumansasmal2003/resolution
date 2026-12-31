import { randomBytes } from "crypto";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { hashPassword } from "@/lib/auth";
import { sendEmail } from "@/lib/mailer";
import { recordAuditLog } from "@/lib/audit";
import { normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const createAdminSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(100),
  email: z.string().trim().email("Valid email required").toLowerCase(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72)
    .optional()
    .or(z.literal("")),
  permissions: z
    .array(
      z.enum([
        "manage_kyc",
        "manage_sectors",
        "manage_disputes",
        "manage_payouts",
        "manage_moderation",
      ])
    )
    .min(1, "Assign at least one permission"),
});

export async function GET(request: Request) {
  try {
    const guard = await requireAdmin(request, { superAdminOnly: true });
    if (!guard.ok) return guard.response;

    const admins = await User.find({ portal: "admin" })
      .select("name email phone role permissions status lastLoginAt createdAt")
      .sort({ role: -1, createdAt: -1 })
      .lean();

    return ok({
      admins: admins.map((a) => ({
        id: a._id.toString(),
        name: a.name,
        email: a.email,
        phone: a.phone || "",
        role: a.role,
        permissions: a.permissions,
        status: a.status,
        lastLoginAt: a.lastLoginAt,
        createdAt: a.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin(request, { superAdminOnly: true });
    if (!guard.ok) return guard.response;

    const body = await request.json();
    const parsed = createAdminSchema.parse(body);
    const normalizedPhone = normalizePhone(parsed.phone);

    const existingEmail = await User.findOne({
      email: parsed.email,
      portal: "admin",
    }).lean();
    if (existingEmail) {
      return fail("An admin account with this email already exists.", 409);
    }

    if (normalizedPhone) {
      const existingPhone = await User.findOne({
        phone: normalizedPhone,
        portal: "admin",
      }).lean();
      if (existingPhone) {
        return fail("An admin account with this mobile number already exists.", 409);
      }
    }

    const tempPassword =
      parsed.password && parsed.password.length >= 8
        ? parsed.password
        : `Adm@${randomBytes(4).toString("hex")}`;

    const passwordHash = await hashPassword(tempPassword);

    const admin = await User.create({
      name: parsed.name,
      email: parsed.email,
      phone: normalizedPhone,
      passwordHash,
      portal: "admin",
      role: "admin",
      permissions: parsed.permissions,
      isEmailVerified: true,
      mustChangePassword: true,
      status: "active",
      createdBy: guard.actor.userId,
    });

    const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login?next=/admin`;

    try {
      await sendEmail({
        to: admin.email,
        subject: "Your Admin Console Account Credentials",
        heading: "Welcome to the Admin Team",
        bodyHtml: `
          <p>Hi ${admin.name},</p>
          <p>You have been added as a <strong>Normal Admin</strong> by ${guard.actor.name}.</p>
          <div style="margin: 20px 0; padding: 16px; background: #f4f4f5; border-radius: 8px;">
            <p style="margin: 0 0 8px;"><strong>Portal:</strong> Admin Portal</p>
            <p style="margin: 0 0 8px;"><strong>Login URL:</strong> <a href="${loginUrl}">${loginUrl}</a></p>
            <p style="margin: 0 0 8px;"><strong>Email:</strong> ${admin.email}</p>
            <p style="margin: 0;"><strong>Temporary Password:</strong> <code>${tempPassword}</code></p>
          </div>
          <p><strong>Assigned Permissions:</strong> ${parsed.permissions.join(", ")}</p>
        `,
      });
    } catch (mailErr) {
      console.warn(`[DEV_ADMIN_CREDS] Email failed for ${admin.email}; password: ${tempPassword}`, mailErr);
    }

    await recordAuditLog({
      actor: guard.actor,
      action: "ADMIN_CREATED",
      targetCollection: "users",
      targetId: admin._id.toString(),
      summary: `Created Normal Admin ${admin.email}`,
      changes: { permissions: parsed.permissions },
      ipAddress: guard.ipAddress,
    });

    return ok(
      {
        message: "Normal Admin created and credentials emailed.",
        admin: {
          id: admin._id.toString(),
          name: admin.name,
          email: admin.email,
          role: admin.role,
          permissions: admin.permissions,
          status: admin.status,
        },
        ...(process.env.NODE_ENV !== "production" ? { devPassword: tempPassword } : {}),
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

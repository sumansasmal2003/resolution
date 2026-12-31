import { randomInt } from "crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { sendEmail } from "@/lib/mailer";
import { getPortalForRole, getPortalLabel, normalizePhone } from "@/lib/portal";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { User } from "@/models/User";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(20)
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password is too long"),
  role: z.enum(["customer", "business_owner"]).default("customer"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.parse(body);

    await connectDB();

    const portal = getPortalForRole(parsed.role);
    const normalizedPhone = normalizePhone(parsed.phone);

    const existingEmail = await User.findOne({
      email: parsed.email,
      portal,
    }).lean();

    if (existingEmail) {
      return fail(
        `This email is already registered in the ${getPortalLabel(portal)}.`,
        409
      );
    }

    if (normalizedPhone) {
      const existingPhone = await User.findOne({
        phone: normalizedPhone,
        portal,
      }).lean();

      if (existingPhone) {
        return fail(
          `This mobile number is already registered in the ${getPortalLabel(portal)}.`,
          409
        );
      }
    }

    const passwordHash = await hashPassword(parsed.password);
    const otp = String(randomInt(100000, 1000000));
    const otpHash = await hashPassword(otp);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const user = await User.create({
      name: parsed.name,
      email: parsed.email,
      phone: normalizedPhone,
      passwordHash,
      portal,
      role: parsed.role,
      isEmailVerified: false,
      otpHash,
      otpExpiresAt,
      status: "active",
    });

    try {
      await sendEmail({
        to: user.email,
        subject: `Verify your ${getPortalLabel(portal)} account`,
        heading: `Confirm your ${getPortalLabel(portal)} account`,
        bodyHtml: `
          <p>Hi ${user.name},</p>
          <p>Use the verification code below to activate your <strong>${getPortalLabel(portal)}</strong> account. It expires in <strong>10 minutes</strong>.</p>
          <div style="margin: 24px 0; padding: 16px; background: #f4f4f5; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 0.35em; color: #09090b;">
            ${otp}
          </div>
          <p>If you did not create this account, you can safely ignore this email.</p>
        `,
      });
    } catch (mailError) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[DEV_OTP] Email failed; OTP for ${user.email} (${portal}): ${otp}`);
      } else {
        await User.findByIdAndDelete(user._id);
        throw mailError;
      }
    }

    return ok(
      {
        message:
          "Registration successful. Please verify the 6-digit OTP sent to your email.",
        email: user.email,
        portal: user.portal,
        role: user.role,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

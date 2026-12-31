import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { normalizePhone } from "@/lib/portal";
import { issueAndEmailOtp } from "@/lib/otp";
import {
  encryptSensitive,
  maskAadhaar,
  maskAccountNumber,
  maskPan,
} from "@/lib/crypto-vault";
import { geocodeAddress, toGeoPoint } from "@/lib/location";
import { sendEmail } from "@/lib/mailer";
import { notifyUser } from "@/lib/notifications";
import { ok, fail, handleApiError } from "@/lib/api-response";
import { Business } from "@/models/Business";
import { DeliveryPartnerProfile } from "@/models/DeliveryPartnerProfile";
import { Product } from "@/models/Product";
import { User } from "@/models/User";

const registerDeliverySchema = z.object({
  businessId: z.string().trim().min(1, "Select a business to partner with"),
  name: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(20),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .max(128),

  // KYC
  panNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v),
      "Enter a valid 10-character PAN number"
    ),
  aadhaarNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => /^\d{12}$/.test(v), "Enter a valid 12-digit Aadhaar number"),
  drivingLicenseNumber: z.string().trim().max(40).optional().default(""),
  dateOfBirth: z.string().trim().max(20).optional().default(""),

  // Vehicle
  vehicleType: z.enum([
    "bicycle",
    "two_wheeler",
    "three_wheeler",
    "mini_truck",
  ]),
  vehicleNumber: z.string().trim().max(24).optional().default(""),
  vehicleModel: z.string().trim().max(80).optional().default(""),

  // Bank & Payout Details
  accountHolderName: z
    .string()
    .trim()
    .min(2, "Account holder name is required")
    .max(120),
  bankName: z.string().trim().min(2, "Bank name is required").max(120),
  accountNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ""))
    .refine(
      (v) => /^\d{6,20}$/.test(v),
      "Enter a valid bank account number (6–20 digits)"
    ),
  ifscCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v),
      "Enter a valid 11-character IFSC code"
    ),
  upiId: z.string().trim().max(120).optional().default(""),
  preferredMethod: z.enum(["bank_transfer", "upi"]).default("bank_transfer"),

  // Base Address & Service Coverage
  address: z.object({
    line1: z.string().trim().min(3, "Address line is required").max(200),
    city: z.string().trim().min(2, "City is required").max(80),
    state: z.string().trim().min(2, "State is required").max(80),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  }),
  servicePincodes: z
    .array(z.string().trim().regex(/^\d{6}$/, "Each pincode must be 6 digits"))
    .max(25)
    .optional()
    .default([]),
  maxRadiusKm: z.coerce.number().min(1).max(60).default(12),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json();
    const parsed = registerDeliverySchema.parse(body);

    if (!mongoose.Types.ObjectId.isValid(parsed.businessId)) {
      return fail("Invalid business selected.", 400);
    }

    if (
      parsed.vehicleType !== "bicycle" &&
      parsed.vehicleNumber.trim().length < 4
    ) {
      return fail(
        "Vehicle registration number is required for motorized vehicles.",
        400
      );
    }

    if (
      parsed.preferredMethod === "upi" &&
      (!parsed.upiId || !parsed.upiId.includes("@"))
    ) {
      return fail("Enter a valid UPI ID when UPI is selected as preferred.", 400);
    }

    const business = await Business.findOne({
      _id: parsed.businessId,
      isActive: true,
      "kyc.status": "approved",
    })
      .select("name contactEmail ownerId address")
      .lean();

    if (!business) {
      return fail(
        "Selected business is not active or not KYC-approved for onboarding.",
        404
      );
    }

    const hasActiveProducts = await Product.exists({
      businessId: business._id,
      isActive: true,
    });
    if (!hasActiveProducts) {
      return fail(
        `${business.name} does not currently have active products listed for delivery.`,
        400
      );
    }

    const normalizedPhone = normalizePhone(parsed.phone);

    // Check existing delivery portal user
    let user = await User.findOne({
      email: parsed.email,
      portal: "delivery",
    });

    if (user && user.status === "suspended") {
      return fail(
        "This delivery partner account has been suspended. Contact support.",
        403
      );
    }

    if (user) {
      const existingProfile = await DeliveryPartnerProfile.findOne({
        userId: user._id,
        businessId: business._id,
      }).lean();

      if (
        existingProfile &&
        existingProfile.approvalStatus !== "rejected" &&
        user.isEmailVerified
      ) {
        return fail(
          existingProfile.approvalStatus === "approved"
            ? `You are already an approved delivery partner for ${business.name}. Please sign in.`
            : `Your application to ${business.name} is already pending review.`,
          409
        );
      }
    }

    const passwordHash = await hashPassword(parsed.password);

    if (!user) {
      user = await User.create({
        name: parsed.name,
        email: parsed.email,
        phone: normalizedPhone,
        passwordHash,
        portal: "delivery",
        role: "delivery_partner",
        status: "pending",
        isEmailVerified: false,
      });
    } else if (!user.isEmailVerified) {
      // Refresh unverified pending signup details
      user.name = parsed.name;
      user.phone = normalizedPhone;
      user.passwordHash = passwordHash;
      await user.save();
    }

    // Resolve GPS location (prefer browser GPS, fallback to Nominatim geocoding)
    let geoPoint =
      typeof parsed.latitude === "number" &&
      typeof parsed.longitude === "number"
        ? toGeoPoint(parsed.longitude, parsed.latitude)
        : null;

    if (!geoPoint) {
      const geocoded = await geocodeAddress(parsed.address);
      if (geocoded) {
        geoPoint = geocoded.geoPoint;
      }
    }

    // Merge home pincode into servicePincodes automatically
    const uniquePincodes = Array.from(
      new Set([parsed.address.pincode, ...parsed.servicePincodes])
    );

    const aadhaarMeta = maskAadhaar(parsed.aadhaarNumber);
    const accountMeta = maskAccountNumber(parsed.accountNumber);

    const profilePayload = {
      userId: user._id,
      businessId: business._id,
      approvalStatus: "pending" as const,
      rejectionReason: "",
      kyc: {
        panNumberEncrypted: encryptSensitive(parsed.panNumber),
        panMasked: maskPan(parsed.panNumber),
        aadhaarNumberEncrypted: encryptSensitive(parsed.aadhaarNumber),
        aadhaarLast4: aadhaarMeta.last4,
        aadhaarMasked: aadhaarMeta.masked,
        drivingLicenseNumber: parsed.drivingLicenseNumber.toUpperCase(),
        dateOfBirth: parsed.dateOfBirth,
      },
      vehicle: {
        vehicleType: parsed.vehicleType,
        vehicleNumber: parsed.vehicleNumber.toUpperCase(),
        vehicleModel: parsed.vehicleModel,
      },
      bankDetails: {
        accountHolderName: parsed.accountHolderName,
        bankName: parsed.bankName,
        accountNumberEncrypted: encryptSensitive(parsed.accountNumber),
        accountNumberLast4: accountMeta.last4,
        accountNumberMasked: accountMeta.masked,
        ifscCode: parsed.ifscCode,
        upiId: parsed.upiId,
        preferredMethod: parsed.preferredMethod,
      },
      address: parsed.address,
      servicePincodes: uniquePincodes,
      maxRadiusKm: parsed.maxRadiusKm,
      currentLocation: geoPoint,
      locationUpdatedAt: geoPoint ? new Date() : null,
      availabilityStatus: "offline" as const,
      isActive: true,
    };

    const profile = await DeliveryPartnerProfile.findOneAndUpdate(
      { userId: user._id, businessId: business._id },
      { $set: profilePayload },
      { upsert: true, new: true }
    );

    const requiresVerification = !user.isEmailVerified;

    if (requiresVerification) {
      try {
        await issueAndEmailOtp({
          userId: user._id,
          name: user.name,
          email: user.email,
          portal: "delivery",
          purpose: "verify_email",
        });
      } catch (mailErr) {
        console.error("[DELIVERY_REGISTER_OTP_MAIL_ERROR]", mailErr);
        return fail(
          "Application saved, but we could not send the verification email. Please try resending in a moment.",
          502
        );
      }
    }

    // Notify business owner (in-app + email)
    const sideEffects: Promise<unknown>[] = [];

    if (business.ownerId) {
      sideEffects.push(
        notifyUser({
          recipientUserId: business.ownerId,
          portal: "business",
          businessId: business._id,
          category: "delivery",
          title: `New delivery partner application · ${user.name}`,
          message: `${user.name} applied to join ${business.name} covering ${uniquePincodes.join(", ")}. Review KYC & bank details to approve.`,
          href: `/business/${business._id.toString()}/delivery`,
        })
      );
    }

    if (business.contactEmail) {
      sideEffects.push(
        sendEmail({
          to: business.contactEmail,
          subject: `New Delivery Partner Application: ${user.name}`,
          heading: `New Delivery Partner Applied to ${business.name}`,
          bodyHtml: `
            <p><strong>${user.name}</strong> (${user.email}, ${user.phone}) has submitted a delivery partner application for <strong>${business.name}</strong>.</p>
            <div style="margin: 16px 0; padding: 14px; background: #f4f4f5; border-radius: 8px;">
              <p style="margin: 0 0 6px;"><strong>Vehicle:</strong> ${parsed.vehicleType.replace(/_/g, " ")} ${parsed.vehicleNumber ? `(${parsed.vehicleNumber.toUpperCase()})` : ""}</p>
              <p style="margin: 0 0 6px;"><strong>Service Pincodes:</strong> ${uniquePincodes.join(", ")}</p>
              <p style="margin: 0;"><strong>Coverage Radius:</strong> ${parsed.maxRadiusKm} km</p>
            </div>
            <p>Open your Business Panel → Delivery Fleet to verify PAN, Aadhaar, and bank details before approving.</p>
          `,
        }).catch(() => {})
      );
    }

    await Promise.allSettled(sideEffects);

    return ok(
      {
        message: requiresVerification
          ? `Application submitted to ${business.name}! Enter the 6-digit verification code sent to ${user.email}.`
          : `Application submitted to ${business.name}! You will be notified as soon as the business owner approves your profile.`,
        requiresVerification,
        otpSent: requiresVerification,
        pendingApproval: true,
        profileId: profile._id.toString(),
        email: user.email,
        portal: "delivery",
        businessName: business.name,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

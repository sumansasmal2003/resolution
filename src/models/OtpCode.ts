import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export type OtpPortal =
  | "customer"
  | "business"
  | "technician"
  | "delivery"
  | "admin";

export type OtpPurpose = "verify_email" | "login";

export interface IOtpCode extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  email: string;
  portal: OtpPortal;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const OtpCodeSchema = new Schema<IOtpCode>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    portal: {
      type: String,
      enum: ["customer", "business", "technician", "delivery", "admin"],
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["verify_email", "login"],
      required: true,
      index: true,
    },
    codeHash: {
      type: String,
      required: true,
      select: false,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxAttempts: {
      type: Number,
      default: 5,
      min: 1,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 },
    },
    consumedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

OtpCodeSchema.index({ email: 1, portal: 1, purpose: 1, createdAt: -1 });

export const OtpCode =
  (models.OtpCode as mongoose.Model<IOtpCode>) ||
  model<IOtpCode>("OtpCode", OtpCodeSchema);

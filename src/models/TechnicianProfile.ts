import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export type TechnicianPayoutType =
  | "fixed_per_job"
  | "commission_percent"
  | "salaried";

export type TechnicianAvailability = "available" | "on_job" | "offline";

export interface ITechnicianProfile extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  businessId: Types.ObjectId;
  designation: string;
  skills: string[];
  servicePincodes: string[];
  payoutType: TechnicianPayoutType;
  payoutValue: number;
  availabilityStatus: TechnicianAvailability;
  walletBalance: number;
  totalJobsCompleted: number;
  ratingAvg: number;
  ratingCount: number;
  isActive: boolean;
  onboardedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TechnicianProfileSchema = new Schema<ITechnicianProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    designation: {
      type: String,
      trim: true,
      default: "Field Technician",
      maxlength: 80,
    },
    skills: {
      type: [String],
      default: [],
    },
    servicePincodes: {
      type: [String],
      default: [],
    },
    payoutType: {
      type: String,
      enum: ["fixed_per_job", "commission_percent", "salaried"],
      default: "fixed_per_job",
    },
    payoutValue: {
      type: Number,
      min: 0,
      default: 0,
    },
    availabilityStatus: {
      type: String,
      enum: ["available", "on_job", "offline"],
      default: "available",
      index: true,
    },
    walletBalance: {
      type: Number,
      default: 0,
    },
    totalJobsCompleted: {
      type: Number,
      min: 0,
      default: 0,
    },
    ratingAvg: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },
    ratingCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    onboardedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

TechnicianProfileSchema.index({ userId: 1, businessId: 1 }, { unique: true });
TechnicianProfileSchema.index({ businessId: 1, isActive: 1, availabilityStatus: 1 });

export const TechnicianProfile =
  (models.TechnicianProfile as mongoose.Model<ITechnicianProfile>) ||
  model<ITechnicianProfile>("TechnicianProfile", TechnicianProfileSchema);

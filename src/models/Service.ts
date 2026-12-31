import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export type ServicePricingType = "fixed" | "hourly" | "quote";

export interface IService extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  sectorId: Types.ObjectId;
  title: string;
  slug: string;
  subCategory: string;
  description: string;
  pricingType: ServicePricingType;
  basePrice: number;
  durationMins: number;
  warrantyDays: number;
  inclusions: string[];
  exclusions: string[];
  isActive: boolean;
  totalBookings: number;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceSchema = new Schema<IService>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    sectorId: {
      type: Schema.Types.ObjectId,
      ref: "Sector",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, "Service title is required"],
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    subCategory: {
      type: String,
      trim: true,
      default: "",
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1500,
    },
    pricingType: {
      type: String,
      enum: ["fixed", "hourly", "quote"],
      default: "fixed",
    },
    basePrice: {
      type: Number,
      min: 0,
      required: true,
      default: 0,
    },
    durationMins: {
      type: Number,
      min: 15,
      max: 1440,
      default: 60,
    },
    warrantyDays: {
      type: Number,
      min: 0,
      max: 3650,
      default: 0,
    },
    inclusions: {
      type: [String],
      default: [],
    },
    exclusions: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    totalBookings: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

ServiceSchema.index({ businessId: 1, slug: 1 }, { unique: true });
ServiceSchema.index({ sectorId: 1, isActive: 1, basePrice: 1 });

export const Service =
  (models.Service as mongoose.Model<IService>) ||
  model<IService>("Service", ServiceSchema);

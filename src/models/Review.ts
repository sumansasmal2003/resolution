import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export type ReviewSourceType = "booking" | "order";

export interface IReview extends Document {
  _id: Types.ObjectId;
  sourceType: ReviewSourceType;
  sourceId: Types.ObjectId;
  sourceNumber: string;
  customerId: Types.ObjectId;
  businessId: Types.ObjectId;
  technicianProfileId?: Types.ObjectId | null;
  technicianUserId?: Types.ObjectId | null;
  businessRating: number;
  technicianRating?: number | null;
  tags: string[];
  comment: string;
  businessReply: string;
  repliedAt?: Date | null;
  status: "published" | "hidden";
  createdAt: Date;
  updatedAt: Date;
}

const ReviewSchema = new Schema<IReview>(
  {
    sourceType: {
      type: String,
      enum: ["booking", "order"],
      required: true,
    },
    sourceId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sourceNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    customerId: {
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
    technicianProfileId: {
      type: Schema.Types.ObjectId,
      ref: "TechnicianProfile",
      default: null,
      index: true,
    },
    technicianUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    businessRating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    technicianRating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    comment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
    businessReply: {
      type: String,
      trim: true,
      default: "",
      maxlength: 1000,
    },
    repliedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["published", "hidden"],
      default: "published",
      index: true,
    },
  },
  { timestamps: true }
);

// One review per customer per booking/order
ReviewSchema.index(
  { sourceType: 1, sourceId: 1, customerId: 1 },
  { unique: true }
);
ReviewSchema.index({ businessId: 1, status: 1, createdAt: -1 });
ReviewSchema.index({ technicianUserId: 1, status: 1, createdAt: -1 });

export const Review =
  (models.Review as mongoose.Model<IReview>) ||
  model<IReview>("Review", ReviewSchema);

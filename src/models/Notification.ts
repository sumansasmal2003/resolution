import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export type NotificationPortal =
  | "customer"
  | "business"
  | "technician"
  | "delivery"
  | "admin";

export type NotificationCategory =
  | "booking"
  | "quotation"
  | "invoice"
  | "order"
  | "delivery"
  | "review"
  | "payout"
  | "kyc"
  | "moderation"
  | "system";

export interface INotification extends Document {
  _id: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  portal: NotificationPortal;
  businessId?: Types.ObjectId | null;
  category: NotificationCategory;
  title: string;
  message: string;
  href: string;
  isRead: boolean;
  readAt?: Date | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    recipientUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    portal: {
      type: String,
      enum: ["customer", "business", "technician", "delivery", "admin"],
      required: true,
      index: true,
    },
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: [
        "booking",
        "quotation",
        "invoice",
        "order",
        "delivery",
        "review",
        "payout",
        "kyc",
        "moderation",
        "system",
      ],
      default: "system",
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    href: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

NotificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ recipientUserId: 1, createdAt: -1 });

export const Notification =
  (models.Notification as mongoose.Model<INotification>) ||
  model<INotification>("Notification", NotificationSchema);

import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";
import type { UserRole } from "@/lib/jwt";

export interface IBookingMessage extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  senderId: Types.ObjectId;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: Date;
}

const BookingMessageSchema = new Schema<IBookingMessage>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
      index: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    senderName: { type: String, required: true, trim: true },
    senderRole: { type: String, required: true },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

BookingMessageSchema.index({ bookingId: 1, createdAt: 1 });

export const BookingMessage =
  (models.BookingMessage as mongoose.Model<IBookingMessage>) ||
  model<IBookingMessage>("BookingMessage", BookingMessageSchema);

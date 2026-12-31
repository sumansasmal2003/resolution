import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";
import { normalizePhone } from "@/lib/portal";

export interface IBusinessCustomer extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  customerUserId?: Types.ObjectId | null;
  name: string;
  email: string;
  phone: string;
  companyName?: string;
  gstNumber?: string;
  address: {
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  source: "marketplace" | "manual";
  tags: string[];
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessCustomerSchema = new Schema<IBusinessCustomer>(
  {
    businessId: {
      type: Schema.Types.ObjectId,
      ref: "Business",
      required: true,
      index: true,
    },
    customerUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Customer name is required"],
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: [true, "Customer email is required"],
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    companyName: { type: String, trim: true, default: "" },
    gstNumber: { type: String, trim: true, uppercase: true, default: "" },
    address: {
      line1: { type: String, trim: true, default: "" },
      city: { type: String, trim: true, default: "" },
      state: { type: String, trim: true, default: "" },
      pincode: { type: String, trim: true, default: "" },
    },
    source: {
      type: String,
      enum: ["marketplace", "manual"],
      default: "manual",
    },
    tags: { type: [String], default: [] },
    notes: { type: String, trim: true, default: "", maxlength: 1500 },
  },
  { timestamps: true }
);

BusinessCustomerSchema.pre("validate", async function () {
  if (typeof this.phone === "string") {
    this.phone = normalizePhone(this.phone);
  }
});

BusinessCustomerSchema.index({ businessId: 1, email: 1 }, { unique: true });

export const BusinessCustomer =
  (models.BusinessCustomer as mongoose.Model<IBusinessCustomer>) ||
  model<IBusinessCustomer>("BusinessCustomer", BusinessCustomerSchema);

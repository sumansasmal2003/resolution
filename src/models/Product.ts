import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export interface IProduct extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  sectorId: Types.ObjectId;
  title: string;
  slug: string;
  sku: string;
  category: string;
  brand: string;
  description: string;
  price: number;
  compareAtPrice: number;
  taxRate: number;
  stockQty: number;
  lowStockThreshold: number;
  unit: string;
  imageUrl: string;
  warrantyMonths: number;
  shippingFee: number;
  isActive: boolean;
  totalSold: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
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
      required: [true, "Product title is required"],
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    sku: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    category: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    brand: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2000,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    compareAtPrice: {
      type: Number,
      min: 0,
      default: 0,
    },
    taxRate: {
      type: Number,
      min: 0,
      max: 28,
      default: 18,
    },
    stockQty: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    lowStockThreshold: {
      type: Number,
      min: 0,
      default: 5,
    },
    unit: {
      type: String,
      trim: true,
      default: "piece",
      maxlength: 30,
    },
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    warrantyMonths: {
      type: Number,
      min: 0,
      max: 120,
      default: 0,
    },
    shippingFee: {
      type: Number,
      min: 0,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    totalSold: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

ProductSchema.index({ businessId: 1, slug: 1 }, { unique: true });
ProductSchema.index(
  { businessId: 1, sku: 1 },
  {
    unique: true,
    partialFilterExpression: { sku: { $type: "string", $gt: "" } },
  }
);
ProductSchema.index({ sectorId: 1, isActive: 1, stockQty: 1 });

export const Product =
  (models.Product as mongoose.Model<IProduct>) ||
  model<IProduct>("Product", ProductSchema);

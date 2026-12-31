import mongoose, { Schema, model, models, type Document, type Types } from "mongoose";

export interface ISubCategory {
  name: string;
  slug: string;
}

export interface ISector extends Document {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  icon: string;
  subCategories: ISubCategory[];
  defaultCommissionRate: number;
  isActive: boolean;
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const SubCategorySchema = new Schema<ISubCategory>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
  },
  { _id: false }
);

const SectorSchema = new Schema<ISector>(
  {
    name: {
      type: String,
      required: [true, "Sector name is required"],
      unique: true,
      trim: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 400,
    },
    icon: {
      type: String,
      trim: true,
      default: "Wrench",
    },
    subCategories: {
      type: [SubCategorySchema],
      default: [],
    },
    defaultCommissionRate: {
      type: Number,
      min: 0,
      max: 50,
      default: 10,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export const Sector =
  (models.Sector as mongoose.Model<ISector>) ||
  model<ISector>("Sector", SectorSchema);

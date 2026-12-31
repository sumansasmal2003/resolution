import mongoose, { Schema, model, models, type Document } from "mongoose";

export interface IPincodeCentroid extends Document {
  pincode: string;
  placeName: string;
  district: string;
  state: string;
  location: {
    type: "Point";
    coordinates: [number, number]; // [longitude, latitude]
  };
}

const PincodeCentroidSchema = new Schema<IPincodeCentroid>(
  {
    pincode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    placeName: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        required: true,
        default: "Point",
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
  },
  { timestamps: false, versionKey: false }
);

PincodeCentroidSchema.index({ location: "2dsphere" });

export const PincodeCentroid =
  (models.PincodeCentroid as mongoose.Model<IPincodeCentroid>) ||
  model<IPincodeCentroid>("PincodeCentroid", PincodeCentroidSchema);

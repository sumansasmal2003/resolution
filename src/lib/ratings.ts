import mongoose from "mongoose";
import { Review } from "@/models/Review";
import { Business } from "@/models/Business";
import { TechnicianProfile } from "@/models/TechnicianProfile";

export async function recalculateBusinessRating(
  businessId: mongoose.Types.ObjectId | string
) {
  const bizObjId = new mongoose.Types.ObjectId(businessId);
  const [agg] = await Review.aggregate([
    { $match: { businessId: bizObjId, status: "published" } },
    {
      $group: {
        _id: "$businessId",
        avg: { $avg: "$businessRating" },
        count: { $sum: 1 },
      },
    },
  ]);

  const ratingAvg = agg ? Math.round(agg.avg * 10) / 10 : 0;
  const ratingCount = agg ? agg.count : 0;

  await Business.updateOne(
    { _id: bizObjId },
    { $set: { ratingAvg, ratingCount } }
  );

  return { ratingAvg, ratingCount };
}

export async function recalculateTechnicianRating(
  technicianProfileId: mongoose.Types.ObjectId | string
) {
  const techObjId = new mongoose.Types.ObjectId(technicianProfileId);
  const [agg] = await Review.aggregate([
    {
      $match: {
        technicianProfileId: techObjId,
        status: "published",
        technicianRating: { $gte: 1 },
      },
    },
    {
      $group: {
        _id: "$technicianProfileId",
        avg: { $avg: "$technicianRating" },
        count: { $sum: 1 },
      },
    },
  ]);

  const ratingAvg = agg ? Math.round(agg.avg * 10) / 10 : 0;
  const ratingCount = agg ? agg.count : 0;

  await TechnicianProfile.updateOne(
    { _id: techObjId },
    { $set: { ratingAvg, ratingCount } }
  );

  return { ratingAvg, ratingCount };
}

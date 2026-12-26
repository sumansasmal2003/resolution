import mongoose, { Schema, type Document, type Model } from "mongoose";
import type {
  DailyCheckIn,
  Resolution,
  ResolutionCategory,
} from "@/types/resolution";

export interface ResolutionDocument extends Document {
  title: string;
  category: ResolutionCategory;
  targetDays: number;
  startDate: string;
  whyStatement: string;
  fallbackAction: string;
  email: string;
  startTime: string;
  endTime: string;
  reminderIntervalMinutes: number;
  reminderEnabled: boolean;
  timezone: string;
  lastReminderSentAt: Date | null;
  snoozedUntil: Date | null;
  remindersSentTodayDate: string | null;
  remindersSentTodayCount: number;
  checkIns: Map<string, DailyCheckIn>;
  createdAt: Date;
  updatedAt: Date;
}

const DailyCheckInSchema = new Schema<DailyCheckIn>(
  {
    date: { type: String, required: true },
    note: { type: String, default: undefined },
    usedFallback: { type: Boolean, default: false },
    completedAt: { type: String, required: true },
  },
  { _id: false }
);

const ResolutionSchema = new Schema<ResolutionDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    category: {
      type: String,
      required: true,
      enum: [
        "Health & Fitness",
        "Learning & Study",
        "Career & Focus",
        "Mindfulness",
        "Finance",
        "Creativity",
      ],
    },
    targetDays: { type: Number, required: true, min: 1, max: 365 },
    startDate: { type: String, required: true },
    whyStatement: { type: String, default: "", trim: true, maxlength: 400 },
    fallbackAction: { type: String, default: "", trim: true, maxlength: 240 },
    email: { type: String, default: "", trim: true, lowercase: true },
    startTime: { type: String, default: "09:00" },
    endTime: { type: String, default: "21:00" },
    reminderIntervalMinutes: { type: Number, default: 30, min: 5, max: 720 },
    reminderEnabled: { type: Boolean, default: true },
    timezone: { type: String, default: "Asia/Kolkata" },
    lastReminderSentAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    remindersSentTodayDate: { type: String, default: null },
    remindersSentTodayCount: { type: Number, default: 0 },
    checkIns: {
      type: Map,
      of: DailyCheckInSchema,
      default: () => new Map(),
    },
  },
  { timestamps: true }
);

ResolutionSchema.index({ reminderEnabled: 1, email: 1 });

export const ResolutionModel: Model<ResolutionDocument> =
  (mongoose.models.Resolution as Model<ResolutionDocument>) ||
  mongoose.model<ResolutionDocument>("Resolution", ResolutionSchema);

export function serializeResolution(doc: ResolutionDocument): Resolution {
  const plainCheckIns: Record<string, DailyCheckIn> = {};
  if (doc.checkIns instanceof Map) {
    for (const [key, val] of doc.checkIns.entries()) {
      plainCheckIns[key] = {
        date: val.date,
        note: val.note,
        usedFallback: val.usedFallback,
        completedAt: val.completedAt,
      };
    }
  } else if (doc.checkIns && typeof doc.checkIns === "object") {
    Object.assign(plainCheckIns, doc.checkIns);
  }

  return {
    id: doc._id.toString(),
    title: doc.title,
    category: doc.category,
    targetDays: doc.targetDays,
    startDate: doc.startDate,
    whyStatement: doc.whyStatement,
    fallbackAction: doc.fallbackAction,
    email: doc.email,
    startTime: doc.startTime,
    endTime: doc.endTime,
    reminderIntervalMinutes: doc.reminderIntervalMinutes,
    reminderEnabled: doc.reminderEnabled,
    timezone: doc.timezone,
    lastReminderSentAt: doc.lastReminderSentAt
      ? doc.lastReminderSentAt.toISOString()
      : null,
    snoozedUntil: doc.snoozedUntil ? doc.snoozedUntil.toISOString() : null,
    remindersSentTodayDate: doc.remindersSentTodayDate ?? null,
    remindersSentTodayCount: doc.remindersSentTodayCount ?? 0,
    checkIns: plainCheckIns,
    createdAt: doc.createdAt.toISOString(),
  };
}

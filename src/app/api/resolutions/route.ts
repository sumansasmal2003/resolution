import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";
import { getTodayKey } from "@/lib/motivation";

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  try {
    await connectDB();
    const docs = await ResolutionModel.find().sort({ createdAt: -1 });
    return NextResponse.json({
      resolutions: docs.map(serializeResolution),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load resolutions" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await connectDB();
    const body = await req.json();

    const title = String(body.title || "").trim();
    const targetDays = Number(body.targetDays);
    const startDate = String(body.startDate || getTodayKey()).trim();
    const startTime = String(body.startTime || "09:00");
    const endTime = String(body.endTime || "21:00");
    const email = String(body.email || "").trim().toLowerCase();

    if (!title) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }
    if (!Number.isInteger(targetDays) || targetDays < 1 || targetDays > 365) {
      return NextResponse.json(
        { error: "targetDays must be an integer between 1 and 365." },
        { status: 400 }
      );
    }
    if (!DATE_REGEX.test(startDate)) {
      return NextResponse.json(
        { error: "startDate must use YYYY-MM-DD format." },
        { status: 400 }
      );
    }
    if (!TIME_REGEX.test(startTime) || !TIME_REGEX.test(endTime)) {
      return NextResponse.json(
        { error: "startTime and endTime must use HH:mm 24-hour format." },
        { status: 400 }
      );
    }

    const doc = await ResolutionModel.create({
      title,
      category: body.category || "Learning & Study",
      targetDays,
      startDate,
      whyStatement: String(body.whyStatement || "").trim(),
      fallbackAction: String(body.fallbackAction || "").trim(),
      email,
      startTime,
      endTime,
      reminderIntervalMinutes: Number(body.reminderIntervalMinutes) || 30,
      reminderEnabled: Boolean(email) && body.reminderEnabled !== false,
      timezone: String(body.timezone || "Asia/Kolkata"),
      lastReminderSentAt: null,
      checkIns: new Map(),
    });

    return NextResponse.json(
      { resolution: serializeResolution(doc) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create resolution" },
      { status: 500 }
    );
  }
}

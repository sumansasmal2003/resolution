import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";
import { sendResolutionReminderEmail } from "@/lib/mailer";
import { getTodayKey } from "@/lib/motivation";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: RouteContext) {
  try {
    await connectDB();
    const { id } = await params;
    const doc = await ResolutionModel.findById(id);

    if (!doc) {
      return NextResponse.json({ error: "Resolution not found" }, { status: 404 });
    }

    const resolution = serializeResolution(doc);
    if (!resolution.email) {
      return NextResponse.json(
        { error: "No reminder email configured on this resolution." },
        { status: 400 }
      );
    }

    await sendResolutionReminderEmail(resolution, getTodayKey(), {
      isTest: true,
      escalation: {
        pingNumber: Math.max(resolution.remindersSentTodayCount, 1),
        minutesUntilEnd: 120,
      },
    });

    return NextResponse.json({ sent: true, to: resolution.email });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send test email" },
      { status: 500 }
    );
  }
}

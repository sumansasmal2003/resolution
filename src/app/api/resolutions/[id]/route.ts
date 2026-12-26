import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: RouteContext) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await req.json();

    const allowedFields: Record<string, unknown> = {};
    if (typeof body.reminderEnabled === "boolean") {
      allowedFields.reminderEnabled = body.reminderEnabled;
      if (body.reminderEnabled) {
        allowedFields.snoozedUntil = null;
      }
    }
    if (body.snoozedUntil === null) {
      allowedFields.snoozedUntil = null;
    }
    if (typeof body.startTime === "string") {
      allowedFields.startTime = body.startTime;
    }
    if (typeof body.endTime === "string") {
      allowedFields.endTime = body.endTime;
    }
    if (typeof body.reminderIntervalMinutes === "number") {
      allowedFields.reminderIntervalMinutes = body.reminderIntervalMinutes;
    }
    if (typeof body.email === "string") {
      allowedFields.email = body.email.trim().toLowerCase();
    }

    const updated = await ResolutionModel.findByIdAndUpdate(
      id,
      { $set: allowedFields },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ error: "Resolution not found" }, { status: 404 });
    }

    return NextResponse.json({ resolution: serializeResolution(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update resolution" },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: Request, { params }: RouteContext) {
  try {
    await connectDB();
    const { id } = await params;
    const deleted = await ResolutionModel.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json({ error: "Resolution not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete resolution" },
      { status: 500 }
    );
  }
}

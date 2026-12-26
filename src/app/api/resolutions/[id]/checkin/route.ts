import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: RouteContext) {
  try {
    await connectDB();
    const { id } = await params;
    const { dateKey, note, usedFallback } = await req.json();

    if (!dateKey || typeof dateKey !== "string") {
      return NextResponse.json({ error: "dateKey is required" }, { status: 400 });
    }

    const doc = await ResolutionModel.findById(id);
    if (!doc) {
      return NextResponse.json({ error: "Resolution not found" }, { status: 404 });
    }

    if (doc.checkIns.has(dateKey)) {
      doc.checkIns.delete(dateKey);
    } else {
      doc.checkIns.set(dateKey, {
        date: dateKey,
        note: note ? String(note).trim() : undefined,
        usedFallback: Boolean(usedFallback),
        completedAt: new Date().toISOString(),
      });
    }

    await doc.save();
    return NextResponse.json({ resolution: serializeResolution(doc) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to toggle check-in" },
      { status: 500 }
    );
  }
}

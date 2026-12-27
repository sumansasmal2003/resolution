import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { PushSubscriptionModel } from "@/models/PushSubscription";

export async function POST(req: Request) {
  try {
    await connectDB();
    const body = await req.json();
    const endpoint = String(body.endpoint || "").trim();
    const p256dh = String(body.keys?.p256dh || "").trim();
    const auth = String(body.keys?.auth || "").trim();

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "Invalid push subscription payload." },
        { status: 400 }
      );
    }

    await PushSubscriptionModel.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          endpoint,
          keys: { p256dh, auth },
          userAgent: req.headers.get("user-agent") || "",
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({ subscribed: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    await connectDB();
    const body = await req.json();
    const endpoint = String(body.endpoint || "").trim();

    if (!endpoint) {
      return NextResponse.json({ error: "endpoint is required." }, { status: 400 });
    }

    await PushSubscriptionModel.deleteOne({ endpoint });
    return NextResponse.json({ unsubscribed: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove subscription" },
      { status: 500 }
    );
  }
}

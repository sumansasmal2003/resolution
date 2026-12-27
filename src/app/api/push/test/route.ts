import { NextResponse } from "next/server";
import { sendTestPushNotification } from "@/lib/webpush";

export async function POST() {
  try {
    const result = await sendTestPushNotification();
    if (result.sent === 0) {
      return NextResponse.json(
        {
          error:
            "No active push subscriptions found or VAPID keys are missing in .env.local.",
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send test push" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel } from "@/models/Resolution";
import { verifyEmailActionToken } from "@/lib/emailTokens";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  const isJson = url.searchParams.get("mode") === "json";

  const respond = (params: Record<string, string>, httpStatus = 200) => {
    if (isJson) {
      return NextResponse.json(params, { status: httpStatus });
    }
    const target = new URL("/email-action", url.origin);
    for (const [k, v] of Object.entries(params)) {
      target.searchParams.set(k, v);
    }
    return NextResponse.redirect(target);
  };

  if (!token) {
    return respond({ status: "invalid" }, 400);
  }

  const payload = verifyEmailActionToken(token);
  if (!payload) {
    return respond({ status: "expired" }, 401);
  }

  try {
    await connectDB();
    const doc = await ResolutionModel.findById(payload.resolutionId);
    if (!doc) {
      return respond({ status: "not_found" }, 404);
    }

    if (payload.action === "checkin" || payload.action === "fallback") {
      const alreadyDone = doc.checkIns.has(payload.dateKey);
      if (!alreadyDone) {
        doc.checkIns.set(payload.dateKey, {
          date: payload.dateKey,
          usedFallback: payload.action === "fallback",
          note: isJson
            ? "Completed via push notification"
            : payload.action === "fallback"
            ? "Completed via email fallback link"
            : "Completed via 1-click email link",
          completedAt: new Date().toISOString(),
        });
      }
      doc.snoozedUntil = null;
      await doc.save();

      return respond({
        status: alreadyDone ? "already_checked_in" : payload.action,
        title: doc.title,
        date: payload.dateKey,
      });
    }

    if (payload.action === "snooze") {
      const snoozeMins = payload.snoozeMinutes || 120;
      doc.snoozedUntil = new Date(Date.now() + snoozeMins * 60_000);
      await doc.save();

      return respond({
        status: "snoozed",
        title: doc.title,
        minutes: String(snoozeMins),
      });
    }

    return respond({ status: "invalid" }, 400);
  } catch {
    return respond({ status: "error" }, 500);
  }
}

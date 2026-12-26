import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel } from "@/models/Resolution";
import { verifyEmailActionToken } from "@/lib/emailTokens";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");

  const redirectToResult = (params: Record<string, string>) => {
    const target = new URL("/email-action", url.origin);
    for (const [k, v] of Object.entries(params)) {
      target.searchParams.set(k, v);
    }
    return NextResponse.redirect(target);
  };

  if (!token) {
    return redirectToResult({ status: "invalid" });
  }

  const payload = verifyEmailActionToken(token);
  if (!payload) {
    return redirectToResult({ status: "expired" });
  }

  try {
    await connectDB();
    const doc = await ResolutionModel.findById(payload.resolutionId);
    if (!doc) {
      return redirectToResult({ status: "not_found" });
    }

    if (payload.action === "checkin" || payload.action === "fallback") {
      const alreadyDone = doc.checkIns.has(payload.dateKey);
      if (!alreadyDone) {
        doc.checkIns.set(payload.dateKey, {
          date: payload.dateKey,
          usedFallback: payload.action === "fallback",
          note:
            payload.action === "fallback"
              ? "Completed via email fallback link"
              : "Completed via 1-click email link",
          completedAt: new Date().toISOString(),
        });
      }
      doc.snoozedUntil = null;
      await doc.save();

      return redirectToResult({
        status: alreadyDone ? "already_checked_in" : payload.action,
        title: doc.title,
        date: payload.dateKey,
      });
    }

    if (payload.action === "snooze") {
      const snoozeMins = payload.snoozeMinutes || 120;
      const snoozedUntil = new Date(Date.now() + snoozeMins * 60_000);
      doc.snoozedUntil = snoozedUntil;
      await doc.save();

      return redirectToResult({
        status: "snoozed",
        title: doc.title,
        minutes: String(snoozeMins),
      });
    }

    return redirectToResult({ status: "invalid" });
  } catch {
    return redirectToResult({ status: "error" });
  }
}

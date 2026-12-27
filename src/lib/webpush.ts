// src/lib/webpush.ts
import {
  setVapidDetails,
  sendNotification,
  type PushSubscription as WebPushSub,
} from "web-push";
import { connectDB } from "@/lib/mongodb";
import { PushSubscriptionModel } from "@/models/PushSubscription";
import type { Resolution } from "@/types/resolution";
import { getResolutionStats } from "@/lib/motivation";
import { signEmailActionToken } from "@/lib/emailTokens";
import type { EscalationContext } from "@/lib/mailer";

let vapidConfigured = false;

function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject =
    process.env.VAPID_SUBJECT ||
    (process.env.SMTP_USER ? `mailto:${process.env.SMTP_USER}` : "");

  if (!publicKey || !privateKey || !subject) {
    return false;
  }

  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export interface PushSendResult {
  sent: number;
  removed: number;
  failed: number;
}

async function broadcastPush(
  payload: Record<string, unknown>
): Promise<PushSendResult> {
  if (!ensureVapid()) {
    return { sent: 0, removed: 0, failed: 0 };
  }

  await connectDB();
  const subs = await PushSubscriptionModel.find().lean();
  if (subs.length === 0) {
    return { sent: 0, removed: 0, failed: 0 };
  }

  const serialized = JSON.stringify(payload);
  let sent = 0;
  let removed = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      const target: WebPushSub = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
        },
      };

      try {
        await sendNotification(target, serialized, { TTL: 1800 });
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;

        if (statusCode === 404 || statusCode === 410) {
          await PushSubscriptionModel.deleteOne({ endpoint: sub.endpoint });
          removed += 1;
        } else {
          failed += 1;
        }
      }
    })
  );

  return { sent, removed, failed };
}

export async function sendResolutionPushNotification(
  resolution: Resolution,
  todayKey: string,
  escalation?: EscalationContext
): Promise<PushSendResult> {
  const stats = getResolutionStats(resolution, todayKey);
  const pingNumber = escalation?.pingNumber ?? 1;
  const minutesUntilEnd = escalation?.minutesUntilEnd ?? 240;

  let title = `Day ${stats.currentDayNumber}/${resolution.targetDays}: ${resolution.title}`;
  let body = resolution.whyStatement
    ? `Why: ${resolution.whyStatement}`
    : "Lock in today's tile to keep your streak growing.";

  if (minutesUntilEnd <= 60) {
    const mins = Math.max(minutesUntilEnd, 1);
    title = `Last ${mins}m: ${resolution.title}`;
    body = resolution.fallbackAction
      ? `Short on time? Do your fallback: "${resolution.fallbackAction}"`
      : `Protect your ${stats.currentStreak}-day streak before ${resolution.endTime}.`;
  } else if (pingNumber >= 2 && resolution.fallbackAction) {
    body = `Nudge #${pingNumber} · Or knock out your fallback: "${resolution.fallbackAction}"`;
  }

  const checkinToken = signEmailActionToken({
    resolutionId: resolution.id,
    dateKey: todayKey,
    action: "checkin",
  });
  const snoozeToken = signEmailActionToken({
    resolutionId: resolution.id,
    dateKey: todayKey,
    action: "snooze",
    snoozeMinutes: 120,
  });

  return broadcastPush({
    title,
    body,
    tag: `resolution-${resolution.id}`,
    url: "/",
    checkinUrl: `/api/email-action?token=${encodeURIComponent(checkinToken)}&mode=json`,
    snoozeUrl: `/api/email-action?token=${encodeURIComponent(snoozeToken)}&mode=json`,
    actions: [
      { action: "checkin", title: "✓ Mark Complete" },
      { action: "snooze", title: "Snooze 2h" },
    ],
  });
}

export async function sendTestPushNotification(): Promise<PushSendResult> {
  return broadcastPush({
    title: "Daymark Push Active",
    body: "Desktop & mobile notifications are ready alongside your email reminders.",
    tag: "daymark-test",
    url: "/",
  });
}

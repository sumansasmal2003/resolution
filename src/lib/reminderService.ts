// src/lib/reminderService.ts
import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";
import { PushSubscriptionModel } from "@/models/PushSubscription";
import { sendResolutionReminderEmail } from "@/lib/mailer";
import { sendResolutionPushNotification } from "@/lib/webpush";
import { getResolutionDates } from "@/lib/motivation";

function getLocalClock(now: Date, timeZone: string): {
  dateKey: string;
  timeText: string;
  minutesSinceMidnight: number;
} {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  }

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }

  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);

  return {
    dateKey: `${map.year}-${map.month}-${map.day}`,
    timeText: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function getWindowState(
  currentMinutes: number,
  startTime: string,
  endTime: string
): { inWindow: boolean; minutesUntilEnd: number } {
  const start = parseTimeToMinutes(startTime);
  const end = parseTimeToMinutes(endTime);

  if (start <= end) {
    const inWindow = currentMinutes >= start && currentMinutes <= end;
    return {
      inWindow,
      minutesUntilEnd: Math.max(end - currentMinutes, 0),
    };
  }

  const inWindow = currentMinutes >= start || currentMinutes <= end;
  const minutesUntilEnd =
    currentMinutes <= end
      ? end - currentMinutes
      : 1440 - currentMinutes + end;

  return { inWindow, minutesUntilEnd: Math.max(minutesUntilEnd, 0) };
}

export interface ReminderDetail {
  id: string;
  title: string;
  status: "sent" | "skipped" | "failed";
  reason?: string;
}

export interface ReminderRunSummary {
  checked: number;
  emailsSent: number;
  pushesSent: number;
  pushDevices: number;
  skipped: number;
  errors: string[];
  details: ReminderDetail[];
}

export async function processDueReminders(): Promise<ReminderRunSummary> {
  await connectDB();

  const now = new Date();
  const [candidates, pushDeviceCount] = await Promise.all([
    ResolutionModel.find({ reminderEnabled: true }),
    PushSubscriptionModel.countDocuments(),
  ]);

  const summary: ReminderRunSummary = {
    checked: candidates.length,
    emailsSent: 0,
    pushesSent: 0,
    pushDevices: pushDeviceCount,
    skipped: 0,
    errors: [],
    details: [],
  };

  for (const doc of candidates) {
    const resolution = serializeResolution(doc);
    const hasEmail = Boolean(resolution.email);
    const hasPush = pushDeviceCount > 0;

    if (!hasEmail && !hasPush) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: "no_email_and_no_push_devices",
      });
      continue;
    }

    const { dateKey: todayKey, timeText, minutesSinceMidnight } = getLocalClock(
      now,
      resolution.timezone
    );

    const allDates = getResolutionDates(
      resolution.startDate,
      resolution.targetDays
    );
    const endDate = allDates[allDates.length - 1];

    if (todayKey < resolution.startDate) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `upcoming_starts_${resolution.startDate}_today_${todayKey}`,
      });
      continue;
    }

    if (todayKey > endDate) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `ended_on_${endDate}`,
      });
      continue;
    }

    if (Boolean(resolution.checkIns[todayKey])) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `already_checked_in_${todayKey}`,
      });
      continue;
    }

    if (doc.snoozedUntil && doc.snoozedUntil > now) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `snoozed_until_${doc.snoozedUntil.toISOString()}`,
      });
      continue;
    }

    const { inWindow, minutesUntilEnd } = getWindowState(
      minutesSinceMidnight,
      resolution.startTime,
      resolution.endTime
    );

    if (!inWindow) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `outside_window_now_${timeText}_window_${resolution.startTime}-${resolution.endTime}_${resolution.timezone}`,
      });
      continue;
    }

    // 60s jitter tolerance for external cron schedulers
    const intervalMs = Math.max(resolution.reminderIntervalMinutes, 5) * 60_000;
    const cutoff = new Date(now.getTime() - (intervalMs - 60_000));

    const nextPingNumber =
      doc.remindersSentTodayDate === todayKey
        ? (doc.remindersSentTodayCount || 0) + 1
        : 1;

    const claimed = await ResolutionModel.findOneAndUpdate(
      {
        _id: doc._id,
        $and: [
          {
            $or: [
              { lastReminderSentAt: null },
              { lastReminderSentAt: { $lte: cutoff } },
            ],
          },
          {
            $or: [{ snoozedUntil: null }, { snoozedUntil: { $lte: now } }],
          },
        ],
      },
      {
        $set: {
          lastReminderSentAt: now,
          remindersSentTodayDate: todayKey,
          remindersSentTodayCount: nextPingNumber,
          snoozedUntil: null,
        },
      },
      { new: true }
    );

    if (!claimed) {
      summary.skipped += 1;
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "skipped",
        reason: `cooldown_active_last_sent_${doc.lastReminderSentAt?.toISOString() ?? "unknown"}`,
      });
      continue;
    }

    const serializedClaimed = serializeResolution(claimed);
    const escalation = { pingNumber: nextPingNumber, minutesUntilEnd };

    const [emailResult, pushResult] = await Promise.allSettled([
      hasEmail
        ? sendResolutionReminderEmail(serializedClaimed, todayKey, {
            isTest: false,
            escalation,
          })
        : Promise.resolve(),
      hasPush
        ? sendResolutionPushNotification(
            serializedClaimed,
            todayKey,
            escalation
          )
        : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    ]);

    let deliveredAny = false;

    if (hasEmail) {
      if (emailResult.status === "fulfilled") {
        summary.emailsSent += 1;
        deliveredAny = true;
      } else {
        summary.errors.push(
          `Email failed (${resolution.email}): ${
            emailResult.reason instanceof Error
              ? emailResult.reason.message
              : "SMTP error"
          }`
        );
      }
    }

    if (hasPush) {
      if (pushResult.status === "fulfilled") {
        summary.pushesSent += pushResult.value.sent;
        if (pushResult.value.sent > 0) deliveredAny = true;
      } else {
        summary.errors.push(
          `Push failed: ${
            pushResult.reason instanceof Error
              ? pushResult.reason.message
              : "WebPush error"
          }`
        );
      }
    }

    if (!deliveredAny) {
      await ResolutionModel.findByIdAndUpdate(doc._id, {
        $set: {
          lastReminderSentAt: doc.lastReminderSentAt,
          remindersSentTodayDate: doc.remindersSentTodayDate,
          remindersSentTodayCount: doc.remindersSentTodayCount,
        },
      });
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "failed",
        reason: "delivery_failed",
      });
    } else {
      summary.details.push({
        id: resolution.id,
        title: resolution.title,
        status: "sent",
      });
    }
  }

  return summary;
}

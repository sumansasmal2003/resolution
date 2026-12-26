import { connectDB } from "@/lib/mongodb";
import { ResolutionModel, serializeResolution } from "@/models/Resolution";
import { sendResolutionReminderEmail } from "@/lib/mailer";
import { getResolutionDates } from "@/lib/motivation";

function getLocalClock(now: Date, timeZone: string): {
  dateKey: string;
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

  // Overnight window (e.g., 22:00 -> 06:00)
  const inWindow = currentMinutes >= start || currentMinutes <= end;
  const minutesUntilEnd =
    currentMinutes <= end
      ? end - currentMinutes
      : 1440 - currentMinutes + end;

  return { inWindow, minutesUntilEnd: Math.max(minutesUntilEnd, 0) };
}

export interface ReminderRunSummary {
  checked: number;
  sent: number;
  skipped: number;
  errors: string[];
}

export async function processDueReminders(): Promise<ReminderRunSummary> {
  await connectDB();

  const now = new Date();
  const candidates = await ResolutionModel.find({
    reminderEnabled: true,
    email: { $exists: true, $ne: "" },
  });

  const summary: ReminderRunSummary = {
    checked: candidates.length,
    sent: 0,
    skipped: 0,
    errors: [],
  };

  for (const doc of candidates) {
    const resolution = serializeResolution(doc);
    const { dateKey: todayKey, minutesSinceMidnight } = getLocalClock(
      now,
      resolution.timezone
    );

    const allDates = getResolutionDates(
      resolution.startDate,
      resolution.targetDays
    );
    const endDate = allDates[allDates.length - 1];

    // Skip if upcoming, expired, already checked in, or currently snoozed
    if (
      todayKey < resolution.startDate ||
      todayKey > endDate ||
      Boolean(resolution.checkIns[todayKey]) ||
      (doc.snoozedUntil && doc.snoozedUntil > now)
    ) {
      summary.skipped += 1;
      continue;
    }

    const { inWindow, minutesUntilEnd } = getWindowState(
      minutesSinceMidnight,
      resolution.startTime,
      resolution.endTime
    );

    if (!inWindow) {
      summary.skipped += 1;
      continue;
    }

    const intervalMs = Math.max(resolution.reminderIntervalMinutes, 5) * 60_000;
    const cutoff = new Date(now.getTime() - (intervalMs - 30_000));

    const nextPingNumber =
      doc.remindersSentTodayDate === todayKey
        ? (doc.remindersSentTodayCount || 0) + 1
        : 1;

    // Atomically claim the send slot & increment daily escalation count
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
      continue;
    }

    try {
      await sendResolutionReminderEmail(serializeResolution(claimed), todayKey, {
        isTest: false,
        escalation: {
          pingNumber: nextPingNumber,
          minutesUntilEnd,
        },
      });
      summary.sent += 1;
    } catch (err) {
      // Roll back on SMTP failure so it retries on the next tick
      await ResolutionModel.findByIdAndUpdate(doc._id, {
        $set: {
          lastReminderSentAt: doc.lastReminderSentAt,
          remindersSentTodayDate: doc.remindersSentTodayDate,
          remindersSentTodayCount: doc.remindersSentTodayCount,
        },
      });
      summary.errors.push(
        `Failed for ${resolution.email}: ${
          err instanceof Error ? err.message : "Unknown SMTP error"
        }`
      );
    }
  }

  return summary;
}

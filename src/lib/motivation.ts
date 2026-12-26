import type { Resolution } from "@/types/resolution";

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayKey(): string {
  return formatLocalDateKey(new Date());
}

export function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysToKey(dateKey: string, days: number): string {
  const date = parseLocalDate(dateKey);
  date.setDate(date.getDate() + days);
  return formatLocalDateKey(date);
}

export function diffDays(startKey: string, endKey: string): number {
  const start = parseLocalDate(startKey).getTime();
  const end = parseLocalDate(endKey).getTime();
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(dateKey: string): string {
  const date = parseLocalDate(dateKey);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getResolutionDates(
  startDate: string,
  targetDays: number
): string[] {
  return Array.from({ length: targetDays }, (_, idx) =>
    addDaysToKey(startDate, idx)
  );
}

export interface ResolutionStats {
  completedCount: number;
  percentComplete: number;
  currentDayNumber: number; // 0 when upcoming, otherwise 1..targetDays
  daysRemaining: number;
  currentStreak: number;
  bestStreak: number;
  isCheckedInToday: boolean;
  isCompleted: boolean;
  isUpcoming: boolean;
  daysUntilStart: number;
  endDate: string;
  missedYesterday: boolean;
}

export function getResolutionStats(
  resolution: Resolution,
  todayKey = getTodayKey()
): ResolutionStats {
  const allDates = getResolutionDates(
    resolution.startDate,
    resolution.targetDays
  );
  const endDate = allDates[allDates.length - 1] ?? resolution.startDate;
  const completedCount = allDates.filter((d) =>
    Boolean(resolution.checkIns[d])
  ).length;
  const percentComplete = Math.round(
    (completedCount / resolution.targetDays) * 100
  );

  const elapsed = diffDays(resolution.startDate, todayKey);
  const isUpcoming = elapsed < 0;
  const daysUntilStart = isUpcoming ? Math.abs(elapsed) : 0;
  const currentDayNumber = isUpcoming
    ? 0
    : Math.min(elapsed + 1, resolution.targetDays);
  const daysRemaining = Math.max(resolution.targetDays - completedCount, 0);
  const isCheckedInToday = Boolean(resolution.checkIns[todayKey]);
  const isCompleted = completedCount >= resolution.targetDays;

  // Best streak across challenge dates
  let bestStreak = 0;
  let running = 0;
  for (const dateKey of allDates) {
    if (resolution.checkIns[dateKey]) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  // Active streak ending today or yesterday
  const yesterdayKey = addDaysToKey(todayKey, -1);
  let currentStreak = 0;
  if (!isUpcoming) {
    let cursor = isCheckedInToday ? todayKey : yesterdayKey;
    while (
      cursor >= resolution.startDate &&
      Boolean(resolution.checkIns[cursor])
    ) {
      currentStreak += 1;
      cursor = addDaysToKey(cursor, -1);
    }
  }

  const missedYesterday =
    !isUpcoming &&
    elapsed >= 1 &&
    yesterdayKey >= resolution.startDate &&
    yesterdayKey <= endDate &&
    !resolution.checkIns[yesterdayKey];

  return {
    completedCount,
    percentComplete,
    currentDayNumber,
    daysRemaining,
    currentStreak,
    bestStreak,
    isCheckedInToday,
    isCompleted,
    isUpcoming,
    daysUntilStart,
    endDate,
    missedYesterday,
  };
}

export interface MotivationPrompt {
  badge: string;
  message: string;
  tone: "emerald" | "amber" | "slate" | "indigo";
}

export function getMotivationPrompt(
  resolution: Resolution,
  stats: ResolutionStats
): MotivationPrompt {
  if (stats.isUpcoming) {
    return {
      badge:
        stats.daysUntilStart === 1
          ? "Starts Tomorrow"
          : `Starts in ${stats.daysUntilStart} Days`,
      message: `Scheduled to begin on ${formatDisplayDate(
        resolution.startDate
      )}. Daily check-ins and email reminders will activate automatically on Day 1.`,
      tone: "indigo",
    };
  }

  if (stats.isCompleted) {
    return {
      badge: "Challenge Complete",
      message: `You finished all ${resolution.targetDays} days. You kept the promise you made to yourself.`,
      tone: "emerald",
    };
  }

  if (stats.isCheckedInToday) {
    if (stats.currentStreak > 0 && stats.currentStreak % 7 === 0) {
      return {
        badge: `${stats.currentStreak}-Day Milestone`,
        message:
          "A full week locked in. Consistency compounds faster than intensity.",
        tone: "emerald",
      };
    }
    return {
      badge: "Done for Today",
      message: `Day logged (${stats.completedCount}/${resolution.targetDays}). Rest well and show up again tomorrow.`,
      tone: "emerald",
    };
  }

  if (stats.missedYesterday) {
    return {
      badge: "Never Miss Twice",
      message: resolution.fallbackAction
        ? `Yesterday slipped—that's fine. Reset momentum today with your fallback: "${resolution.fallbackAction}".`
        : "Missing one day is an accident; showing up today protects the habit.",
      tone: "amber",
    };
  }

  if (stats.completedCount === 0) {
    return {
      badge: "Day 1 Launch",
      message:
        "The hardest part is the first check-in. Keep it small and claim Day 1.",
      tone: "indigo",
    };
  }

  if (stats.currentDayNumber <= 7) {
    return {
      badge: "Early Friction Zone",
      message:
        "Initial excitement fades around days 3–7. Rely on routine, not mood.",
      tone: "slate",
    };
  }

  if (stats.percentComplete >= 50 && stats.percentComplete < 80) {
    return {
      badge: "Past Halfway",
      message: `You're ${stats.percentComplete}% through. Don't let the middle stretch blur your finish line.`,
      tone: "indigo",
    };
  }

  if (stats.percentComplete >= 80) {
    return {
      badge: "Final Stretch",
      message: `Only ${stats.daysRemaining} ${
        stats.daysRemaining === 1 ? "day" : "days"
      } left. Finish strong.`,
      tone: "emerald",
    };
  }

  return {
    badge: "Keep Momentum",
    message: `You have a ${stats.currentStreak}-day streak going. One simple check-in keeps it alive.`,
    tone: "slate",
  };
}

export type ResolutionCategory =
  | "Health & Fitness"
  | "Learning & Study"
  | "Career & Focus"
  | "Mindfulness"
  | "Finance"
  | "Creativity";

export interface DailyCheckIn {
  date: string; // Local YYYY-MM-DD
  note?: string;
  usedFallback?: boolean;
  completedAt: string;
}

export interface Resolution {
  id: string;
  title: string;
  category: ResolutionCategory;
  targetDays: number;
  startDate: string; // Local YYYY-MM-DD
  whyStatement: string;
  fallbackAction: string;
  email: string;
  startTime: string; // 24h "HH:mm"
  endTime: string; // 24h "HH:mm"
  reminderIntervalMinutes: number;
  reminderEnabled: boolean;
  timezone: string;
  lastReminderSentAt: string | null;
  snoozedUntil: string | null;
  remindersSentTodayDate: string | null;
  remindersSentTodayCount: number;
  checkIns: Record<string, DailyCheckIn>;
  createdAt: string;
}

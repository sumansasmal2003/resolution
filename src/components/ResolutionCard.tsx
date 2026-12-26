// src/components/ResolutionCard.tsx
"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Flame,
  Mail,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { Resolution } from "@/types/resolution";
import {
  formatDisplayDate,
  getMotivationPrompt,
  getResolutionDates,
  getResolutionStats,
} from "@/lib/motivation";

interface ResolutionCardProps {
  resolution: Resolution;
  todayKey: string;
  onToggleDay: (
    resolutionId: string,
    dateKey: string,
    note?: string,
    usedFallback?: boolean
  ) => Promise<void>;
  onToggleReminder: (resolutionId: string, enabled: boolean) => Promise<void>;
  onSendTestEmail: (resolutionId: string) => Promise<void>;
  onDelete: (resolutionId: string) => Promise<void>;
}

const TONE_STYLES = {
  emerald: "border-emerald-200 bg-emerald-50/70 text-emerald-900",
  amber: "border-amber-200 bg-amber-50/70 text-amber-900",
  indigo: "border-indigo-200 bg-indigo-50/70 text-indigo-900",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
};

const BADGE_STYLES = {
  emerald: "bg-emerald-100 text-emerald-800",
  amber: "bg-amber-100 text-amber-800",
  indigo: "bg-indigo-100 text-indigo-800",
  slate: "bg-slate-200 text-slate-800",
};

export function ResolutionCard({
  resolution,
  todayKey,
  onToggleDay,
  onToggleReminder,
  onSendTestEmail,
  onDelete,
}: ResolutionCardProps) {
  const dates = getResolutionDates(resolution.startDate, resolution.targetDays);
  const stats = getResolutionStats(resolution, todayKey);
  const prompt = getMotivationPrompt(resolution, stats);

  const [showNoteInput, setShowNoteInput] = useState(false);
  const [note, setNote] = useState("");
  const [usedFallback, setUsedFallback] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [snoozeLabel, setSnoozeLabel] = useState<string | null>(null);

  const isTodayWithinRange = dates.includes(todayKey);

  // Evaluate snooze expiry client-side in an effect to avoid render-time Date() warnings
  useEffect(() => {
    if (!resolution.snoozedUntil) {
      setSnoozeLabel(null);
      return;
    }

    const updateSnoozeState = () => {
      const target = new Date(resolution.snoozedUntil as string);
      if (Number.isNaN(target.getTime()) || target.getTime() <= Date.now()) {
        setSnoozeLabel(null);
        return;
      }

      const formatted = new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }).format(target);
      setSnoozeLabel(`Snoozed until ${formatted}`);
    };

    updateSnoozeState();
    const timer = setInterval(updateSnoozeState, 30_000);
    return () => clearInterval(timer);
  }, [resolution.snoozedUntil]);

  async function handleTodayCheckIn() {
    if (stats.isCheckedInToday) {
      await onToggleDay(resolution.id, todayKey);
      return;
    }
    await onToggleDay(
      resolution.id,
      todayKey,
      note.trim() || undefined,
      usedFallback
    );
    setNote("");
    setUsedFallback(false);
    setShowNoteInput(false);
  }

  async function handleTestMail() {
    setSendingTest(true);
    setTestSent(false);
    try {
      await onSendTestEmail(resolution.id);
      setTestSent(true);
      setTimeout(() => setTestSent(false), 3000);
    } finally {
      setSendingTest(false);
    }
  }

  const sentTodayCount =
    resolution.remindersSentTodayDate === todayKey
      ? resolution.remindersSentTodayCount || 0
      : 0;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md hover:shadow-slate-900/5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {resolution.category}
            </span>

            {stats.isUpcoming ? (
              <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                Starts in {stats.daysUntilStart}d
              </span>
            ) : (
              <span className="font-mono text-xs font-medium text-slate-500">
                Day {stats.currentDayNumber} of {resolution.targetDays}
              </span>
            )}
          </div>

          <h3 className="text-lg font-semibold tracking-tight text-slate-900">
            {resolution.title}
          </h3>

          <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>
              {formatDisplayDate(resolution.startDate)} &ndash;{" "}
              {formatDisplayDate(stats.endDate)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDelete(resolution.id)}
          title="Delete resolution"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* Time Window & Email Schedule Strip */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-mono font-medium text-slate-800">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            {resolution.startTime} – {resolution.endTime}
          </span>
          <span className="text-slate-500">
            Every {resolution.reminderIntervalMinutes}m
          </span>

          {sentTodayCount > 0 && (
            <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
              {sentTodayCount} sent today
            </span>
          )}

          {snoozeLabel && (
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
              {snoozeLabel}
            </span>
          )}

          {resolution.email && (
            <span className="max-w-[180px] truncate text-slate-500">
              {resolution.email}
            </span>
          )}
        </div>

        {resolution.email && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onToggleReminder(resolution.id, !resolution.reminderEnabled)
              }
              title={
                resolution.reminderEnabled
                  ? "Pause email reminders"
                  : "Resume email reminders"
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                resolution.reminderEnabled
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
              }`}
            >
              {resolution.reminderEnabled ? (
                <>
                  <Bell className="h-3 w-3" /> On
                </>
              ) : (
                <>
                  <BellOff className="h-3 w-3" /> Paused
                </>
              )}
            </button>

            <button
              type="button"
              disabled={sendingTest}
              onClick={handleTestMail}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-900 hover:text-slate-900 disabled:opacity-50"
            >
              <Mail className="h-3 w-3" />
              {sendingTest ? "Sending..." : testSent ? "Sent!" : "Test Email"}
            </button>
          </div>
        )}
      </div>

      {/* Why Anchor */}
      {resolution.whyStatement && (
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-800">Why:</span>{" "}
          {resolution.whyStatement}
        </p>
      )}

      {/* Metrics */}
      <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Progress
          </p>
          <p className="mt-0.5 text-base font-bold text-slate-900">
            {stats.percentComplete}%
            <span className="ml-1 text-xs font-normal text-slate-500">
              ({stats.completedCount}/{resolution.targetDays})
            </span>
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Streak
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-base font-bold text-slate-900">
            <Flame className="h-4 w-4 text-amber-500" />
            {stats.currentStreak}d
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Remaining
          </p>
          <p className="mt-0.5 text-base font-bold text-slate-900">
            {stats.daysRemaining}d
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${stats.percentComplete}%` }}
          transition={{ duration: 0.35 }}
          className="h-full rounded-full bg-emerald-600"
        />
      </div>

      {/* Day Matrix */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium">Day-by-Day Commitment Grid</span>
          <span>
            {stats.isUpcoming
              ? `Unlocks ${formatDisplayDate(resolution.startDate)}`
              : "Click any past/today tile to toggle"}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {dates.map((dateKey, idx) => {
            const checkIn = resolution.checkIns[dateKey];
            const isToday = dateKey === todayKey;
            const isFuture = dateKey > todayKey;
            const isMissed = !checkIn && dateKey < todayKey;

            let tileStyle =
              "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed";
            if (checkIn) {
              tileStyle = checkIn.usedFallback
                ? "border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                : "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700";
            } else if (isToday) {
              tileStyle =
                "border-slate-900 bg-white text-slate-900 ring-2 ring-slate-900/15 hover:bg-slate-50";
            } else if (isMissed) {
              tileStyle =
                "border-rose-200 bg-rose-50 text-rose-500 hover:bg-rose-100";
            }

            return (
              <button
                key={dateKey}
                type="button"
                disabled={isFuture}
                onClick={() => onToggleDay(resolution.id, dateKey)}
                title={`Day ${idx + 1} (${dateKey})${
                  checkIn?.note ? ` — ${checkIn.note}` : ""
                }`}
                className={`flex h-7 w-7 items-center justify-center rounded-md border font-mono text-[11px] font-semibold transition-colors ${tileStyle}`}
              >
                {checkIn ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contextual Motivation */}
      <div
        className={`mt-4 rounded-xl border p-3 text-xs leading-relaxed ${
          TONE_STYLES[prompt.tone]
        }`}
      >
        <div className="mb-1 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              BADGE_STYLES[prompt.tone]
            }`}
          >
            {prompt.badge}
          </span>
        </div>
        <p>{prompt.message}</p>
      </div>

      {/* Footer: Upcoming Status OR Active Check-In */}
      {stats.isUpcoming ? (
        <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600">
          <Calendar className="h-4 w-4 text-slate-400" />
          <span>
            Check-ins open on {formatDisplayDate(resolution.startDate)}
          </span>
        </div>
      ) : (
        isTodayWithinRange && (
          <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
            {!stats.isCheckedInToday && showNoteInput && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Quick reflection for today (optional)..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                {resolution.fallbackAction && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={usedFallback}
                      onChange={(e) => setUsedFallback(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 accent-slate-900"
                    />
                    <span>
                      Used minimum fallback ({resolution.fallbackAction})
                    </span>
                  </label>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTodayCheckIn}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                  stats.isCheckedInToday
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {stats.isCheckedInToday ? (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Checked In Today (Undo)
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    Mark Day {stats.currentDayNumber} Complete
                  </>
                )}
              </button>

              {!stats.isCheckedInToday && (
                <button
                  type="button"
                  onClick={() => setShowNoteInput((prev) => !prev)}
                  title="Add daily reflection"
                  className={`rounded-xl border px-3 py-2.5 text-slate-600 transition-colors ${
                    showNoteInput
                      ? "border-slate-900 bg-slate-100 text-slate-900"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <MessageSquareText className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )
      )}
    </motion.article>
  );
}

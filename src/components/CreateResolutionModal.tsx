"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, Target, BellRing, Calendar } from "lucide-react";
import type { ResolutionCategory } from "@/types/resolution";
import { addDaysToKey, formatDisplayDate } from "@/lib/motivation";
import { CustomSelect } from "./CustomSelect";

const DURATION_PRESETS = [7, 14, 21, 30, 66, 75];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const CATEGORY_OPTIONS: { value: ResolutionCategory; label: string }[] = [
  { value: "Health & Fitness", label: "Health & Fitness" },
  { value: "Learning & Study", label: "Learning & Study" },
  { value: "Career & Focus", label: "Career & Focus" },
  { value: "Mindfulness", label: "Mindfulness" },
  { value: "Finance", label: "Finance" },
  { value: "Creativity", label: "Creativity" },
];

const INTERVAL_OPTIONS = [
  { value: "15", label: "Every 15 mins" },
  { value: "30", label: "Every 30 mins" },
  { value: "60", label: "Every 1 hour" },
  { value: "120", label: "Every 2 hours" },
];

export interface CreateResolutionPayload {
  title: string;
  category: ResolutionCategory;
  targetDays: number;
  startDate: string;
  whyStatement: string;
  fallbackAction: string;
  email: string;
  startTime: string;
  endTime: string;
  reminderIntervalMinutes: number;
  reminderEnabled: boolean;
  timezone: string;
}

interface CreateResolutionModalProps {
  isOpen: boolean;
  todayKey: string;
  onClose: () => void;
  onCreate: (payload: CreateResolutionPayload) => Promise<void>;
}

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

export function CreateResolutionModal({
  isOpen,
  todayKey,
  onClose,
  onCreate,
}: CreateResolutionModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] =
    useState<ResolutionCategory>("Learning & Study");
  const [startDate, setStartDate] = useState<string>("");
  const [targetDays, setTargetDays] = useState<number>(30);
  const [customDays, setCustomDays] = useState<string>("");
  const [whyStatement, setWhyStatement] = useState("");
  const [fallbackAction, setFallbackAction] = useState("");

  // Time-wise email settings
  const [email, setEmail] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("21:00");
  const [interval, setInterval] = useState("30");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const tomorrowKey = todayKey ? addDaysToKey(todayKey, 1) : "";

  useEffect(() => {
    if (isOpen && todayKey) {
      setStartDate((prev) => prev || todayKey);
    }
  }, [isOpen, todayKey]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  const effectiveDays = customDays ? Number(customDays) : targetDays;
  const safeDays =
    Number.isFinite(effectiveDays) && effectiveDays >= 1
      ? Math.min(Math.floor(effectiveDays), 365)
      : targetDays;

  const hasValidStartDate = DATE_REGEX.test(startDate);
  const endDatePreview = hasValidStartDate
    ? addDaysToKey(startDate, safeDays - 1)
    : "";
  const isFutureStart = hasValidStartDate && Boolean(todayKey) && startDate > todayKey;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !title.trim() ||
      !hasValidStartDate ||
      !effectiveDays ||
      effectiveDays < 1 ||
      effectiveDays > 365
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const detectedTz =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";

      await onCreate({
        title: title.trim(),
        category,
        targetDays: Math.floor(effectiveDays),
        startDate,
        whyStatement: whyStatement.trim(),
        fallbackAction: fallbackAction.trim(),
        email: email.trim(),
        startTime,
        endTime,
        reminderIntervalMinutes: Number(interval),
        reminderEnabled: Boolean(email.trim()) && reminderEnabled,
        timezone: detectedTz,
      });

      setTitle("");
      setStartDate(todayKey);
      setWhyStatement("");
      setFallbackAction("");
      setCustomDays("");
      setTargetDays(30);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-resolution-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15"
          >
            {/* Sticky Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Target className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="create-resolution-title"
                    className="text-base font-semibold text-slate-900"
                  >
                    Start a Resolution
                  </h2>
                  <p className="text-xs text-slate-500">
                    Choose your start date, duration, and automated email nudges.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <form
              id="create-resolution-form"
              onSubmit={handleSubmit}
              className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
            >
              {/* Row 1: Title + Category */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Resolution Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Practice 1 hour of focused study every day"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Category
                  </label>
                  <CustomSelect
                    value={category}
                    onChange={setCategory}
                    options={CATEGORY_OPTIONS}
                  />
                </div>
              </div>

              {/* Row 2: Start Date + Calculated Challenge Window */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Start Date
                    </label>
                    {todayKey && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStartDate(todayKey)}
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            startDate === todayKey
                              ? "bg-slate-900 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          onClick={() => setStartDate(tomorrowKey)}
                          className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                            startDate === tomorrowKey
                              ? "bg-slate-900 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          Tomorrow
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className={`${INPUT_CLASS} font-mono`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Challenge Window
                  </label>
                  <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700">
                    <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">
                      {hasValidStartDate && endDatePreview
                        ? `${formatDisplayDate(startDate)} → ${formatDisplayDate(
                            endDatePreview
                          )}`
                        : "Select a start date"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 3: Target Duration */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Target Duration
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {DURATION_PRESETS.map((days) => {
                    const active = !customDays && targetDays === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => {
                          setTargetDays(days);
                          setCustomDays("");
                        }}
                        className={`h-9 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        {days}d
                      </button>
                    );
                  })}

                  <div className="relative ml-auto flex items-center">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      placeholder="Custom"
                      className="h-9 w-28 rounded-lg border border-slate-200 bg-white px-3 pr-11 text-xs font-medium text-slate-900 placeholder:text-slate-400 transition-all hover:border-slate-300 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                    <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-slate-400">
                      days
                    </span>
                  </div>
                </div>
              </div>

              {/* Row 4: Time-Wise Email Motivation */}
              <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-slate-700" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Time-Wise Email Motivation
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminderEnabled}
                    onClick={() => setReminderEnabled((prev) => !prev)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
                  >
                    <span>{reminderEnabled ? "Enabled" : "Paused"}</span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        reminderEnabled ? "bg-slate-900" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          reminderEnabled ? "translate-x-4.5" : "translate-x-1"
                        }`}
                      />
                    </span>
                  </button>
                </div>

                <div
                  className={`space-y-3 transition-opacity ${
                    reminderEnabled ? "opacity-100" : "opacity-50"
                  }`}
                >
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Notification Email
                    </label>
                    <input
                      type="email"
                      disabled={!reminderEnabled}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Start Time
                      </label>
                      <input
                        type="time"
                        disabled={!reminderEnabled}
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className={`${INPUT_CLASS} font-mono`}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        End Time
                      </label>
                      <input
                        type="time"
                        disabled={!reminderEnabled}
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className={`${INPUT_CLASS} font-mono`}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Frequency
                      </label>
                      <CustomSelect
                        disabled={!reminderEnabled}
                        value={interval}
                        onChange={setInterval}
                        options={INTERVAL_OPTIONS}
                        openDirection="up"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 5: Why Anchor + Minimum Fallback */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Your &ldquo;Why&rdquo; Anchor
                  </label>
                  <input
                    type="text"
                    value={whyStatement}
                    onChange={(e) => setWhyStatement(e.target.value)}
                    placeholder="Why does finishing this matter?"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Minimum Fallback
                  </label>
                  <input
                    type="text"
                    value={fallbackAction}
                    onChange={(e) => setFallbackAction(e.target.value)}
                    placeholder="e.g., 10 mins on low-energy days"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </form>

            {/* Sticky Footer */}
            <div className="flex shrink-0 items-center justify-between border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
              <p className="hidden text-xs text-slate-500 sm:block">
                {isFutureStart
                  ? `Scheduled for ${formatDisplayDate(startDate)}. Emails begin on Day 1.`
                  : "Emails pause automatically once you check in for the day."}
              </p>
              <div className="ml-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="create-resolution-form"
                  disabled={submitting}
                  className="h-9 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting
                    ? "Saving..."
                    : isFutureStart
                    ? `Schedule ${safeDays} Days`
                    : `Commit to ${safeDays} Days`}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

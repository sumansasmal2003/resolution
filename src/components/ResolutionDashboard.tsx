// src/components/ResolutionDashboard.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  Flame,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import type { Resolution, ResolutionCategory } from "@/types/resolution";
import { getResolutionStats, getTodayKey } from "@/lib/motivation";
import {
  CreateResolutionModal,
  type CreateResolutionPayload,
} from "./CreateResolutionModal";
import { ResolutionCard } from "./ResolutionCard";
import { CustomSelect } from "./CustomSelect";
import { PushNotificationButton } from "./PushNotificationButton";

type StatusFilter = "all" | "active" | "upcoming" | "completed";
type CategoryFilter = "All Categories" | ResolutionCategory;

const STATUS_TABS: StatusFilter[] = ["all", "active", "upcoming", "completed"];

const CATEGORY_FILTER_OPTIONS: { value: CategoryFilter; label: string }[] = [
  { value: "All Categories", label: "All Categories" },
  { value: "Health & Fitness", label: "Health & Fitness" },
  { value: "Learning & Study", label: "Learning & Study" },
  { value: "Career & Focus", label: "Career & Focus" },
  { value: "Mindfulness", label: "Mindfulness" },
  { value: "Finance", label: "Finance" },
  { value: "Creativity", label: "Creativity" },
];

const QUICK_TEMPLATES: Omit<
  CreateResolutionPayload,
  "startDate" | "email" | "timezone"
>[] = [
  {
    title: "30 Days of Deep Focus Study (60 mins)",
    category: "Learning & Study",
    targetDays: 30,
    whyStatement:
      "Build steady daily momentum instead of last-minute cramming.",
    fallbackAction: "Complete 10 practice questions",
    startTime: "08:00",
    endTime: "21:00",
    reminderIntervalMinutes: 30,
    reminderEnabled: true,
  },
  {
    title: "21 Days Morning Bodyweight Routine",
    category: "Health & Fitness",
    targetDays: 21,
    whyStatement: "Start every morning with higher energy and discipline.",
    fallbackAction: "Do 15 push-ups and stretch for 3 minutes",
    startTime: "06:30",
    endTime: "10:00",
    reminderIntervalMinutes: 30,
    reminderEnabled: true,
  },
  {
    title: "14 Days Zero Doomscrolling Before Bed",
    category: "Mindfulness",
    targetDays: 14,
    whyStatement: "Improve sleep quality and wake up mentally sharper.",
    fallbackAction: "Leave phone across the room 20 minutes before sleep",
    startTime: "21:00",
    endTime: "23:00",
    reminderIntervalMinutes: 30,
    reminderEnabled: true,
  },
];

export function ResolutionDashboard() {
  const [resolutions, setResolutions] = useState<Resolution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilter>("All Categories");
  const [todayKey, setTodayKey] = useState<string>("");
  const [formattedToday, setFormattedToday] = useState<string>("");

  async function fetchResolutions() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/resolutions", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load resolutions");
      setResolutions(data.resolutions || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Database connection error"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setTodayKey(getTodayKey());
    setFormattedToday(
      new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
      }).format(new Date())
    );
    fetchResolutions();
  }, []);

  async function handleCreate(payload: CreateResolutionPayload) {
    setError(null);
    const res = await fetch("/api/resolutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not create resolution");
      throw new Error(data.error);
    }
    setResolutions((prev) => [data.resolution, ...prev]);
  }

  async function handleQuickStart(
    template: Omit<CreateResolutionPayload, "startDate" | "email" | "timezone">
  ) {
    const detectedTz =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
    await handleCreate({
      ...template,
      startDate: todayKey || getTodayKey(),
      email: "",
      timezone: detectedTz,
    });
  }

  async function handleToggleDay(
    resolutionId: string,
    dateKey: string,
    note?: string,
    usedFallback?: boolean
  ) {
    setError(null);
    const res = await fetch(`/api/resolutions/${resolutionId}/checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dateKey, note, usedFallback }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not update check-in");
      return;
    }
    setResolutions((prev) =>
      prev.map((item) => (item.id === resolutionId ? data.resolution : item))
    );
  }

  async function handleToggleReminder(resolutionId: string, enabled: boolean) {
    setError(null);
    const res = await fetch(`/api/resolutions/${resolutionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reminderEnabled: enabled }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not update reminder setting");
      return;
    }
    setResolutions((prev) =>
      prev.map((item) => (item.id === resolutionId ? data.resolution : item))
    );
  }

  async function handleSendTestEmail(resolutionId: string) {
    setError(null);
    const res = await fetch(`/api/resolutions/${resolutionId}/test-email`, {
      method: "POST",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(
        data.error || "Test email failed. Check SMTP settings in .env.local"
      );
      throw new Error(data.error);
    }
  }

  async function handleDelete(resolutionId: string) {
    setError(null);
    const res = await fetch(`/api/resolutions/${resolutionId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("Failed to delete resolution");
      return;
    }
    setResolutions((prev) => prev.filter((item) => item.id !== resolutionId));
  }

  const summary = useMemo(() => {
    if (!todayKey) {
      return {
        activeCount: 0,
        checkedInToday: 0,
        longestStreak: 0,
        totalDaysLogged: 0,
      };
    }

    let activeCount = 0;
    let checkedInToday = 0;
    let longestStreak = 0;
    let totalDaysLogged = 0;

    for (const res of resolutions) {
      const stats = getResolutionStats(res, todayKey);
      if (!stats.isCompleted && !stats.isUpcoming) activeCount += 1;
      if (stats.isCheckedInToday) checkedInToday += 1;
      if (stats.bestStreak > longestStreak) longestStreak = stats.bestStreak;
      totalDaysLogged += stats.completedCount;
    }

    return { activeCount, checkedInToday, longestStreak, totalDaysLogged };
  }, [resolutions, todayKey]);

  const filteredResolutions = useMemo(() => {
    if (!todayKey) return [];

    return resolutions.filter((res) => {
      const stats = getResolutionStats(res, todayKey);
      if (statusFilter === "active" && (stats.isCompleted || stats.isUpcoming)) {
        return false;
      }
      if (statusFilter === "upcoming" && !stats.isUpcoming) return false;
      if (statusFilter === "completed" && !stats.isCompleted) return false;
      if (
        categoryFilter !== "All Categories" &&
        res.category !== categoryFilter
      ) {
        return false;
      }
      return true;
    });
  }, [resolutions, statusFilter, categoryFilter, todayKey]);

  const isLoadingView = loading || !todayKey;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                Daymark
              </span>
              <p className="min-h-4 text-xs text-slate-500">
                {formattedToday || "\u00A0"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PushNotificationButton />
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New Resolution</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Error Banner */}
        {error && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={fetchResolutions}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Hero Intro + Summary KPIs */}
        <section className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Turn intentions into completed days.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Pick a start date and target duration, set your daily active hours,
            and get timed email and push reminders until you check in.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Active Challenges</span>
                <Target className="h-4 w-4 text-slate-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.activeCount}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Checked In Today</span>
                <CalendarCheck2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.checkedInToday}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Best Streak</span>
                <Flame className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.longestStreak}d
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-medium">Total Days Won</span>
                <Trophy className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {summary.totalDaysLogged}
              </p>
            </div>
          </div>
        </section>

        {/* Filter Bar */}
        {!isLoadingView && resolutions.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    statusFilter === tab
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <CustomSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={CATEGORY_FILTER_OPTIONS}
              className="w-full sm:w-52"
            />
          </div>
        )}

        {/* Content Grid / Loading / Empty State */}
        {isLoadingView ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : resolutions.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-8">
            <div className="mx-auto max-w-xl text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-900">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                Start your first time-bound resolution
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Create a custom goal with your start date, email, and push
                schedule, or launch a quick template below.
              </p>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Create Custom Resolution
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
              {QUICK_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.title}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        {tpl.category}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 ring-1 ring-slate-200">
                        {tpl.targetDays}d
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900">
                      {tpl.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {tpl.whyStatement}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickStart(tpl)}
                    className="mt-4 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
                  >
                    Start This Challenge
                  </button>
                </div>
              ))}
            </div>
          </section>
        ) : filteredResolutions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              No resolutions match your current filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {filteredResolutions.map((resolution) => (
              <ResolutionCard
                key={resolution.id}
                resolution={resolution}
                todayKey={todayKey}
                onToggleDay={handleToggleDay}
                onToggleReminder={handleToggleReminder}
                onSendTestEmail={handleSendTestEmail}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </main>

      <CreateResolutionModal
        isOpen={isModalOpen}
        todayKey={todayKey}
        onClose={() => setIsModalOpen(false)}
        onCreate={handleCreate}
      />
    </div>
  );
}

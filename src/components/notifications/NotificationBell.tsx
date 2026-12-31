"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Ban,
  Bell,
  Briefcase,
  CheckCheck,
  FileText,
  Info,
  Loader2,
  Package,
  ReceiptText,
  ShieldCheck,
  Star,
  Trash2,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";

type CategoryKey =
  | "booking"
  | "quotation"
  | "invoice"
  | "order"
  | "review"
  | "payout"
  | "kyc"
  | "moderation"
  | "system";

interface NotificationItem {
  id: string;
  category: CategoryKey;
  title: string;
  message: string;
  href: string;
  isRead: boolean;
  createdAt: string;
}

const CATEGORY_META: Record<
  CategoryKey,
  { icon: LucideIcon; wrapClass: string }
> = {
  booking: { icon: Briefcase, wrapClass: "bg-blue-50 text-blue-600" },
  quotation: { icon: FileText, wrapClass: "bg-indigo-50 text-indigo-600" },
  invoice: { icon: ReceiptText, wrapClass: "bg-sky-50 text-sky-600" },
  order: { icon: Package, wrapClass: "bg-purple-50 text-purple-600" },
  review: { icon: Star, wrapClass: "bg-amber-50 text-amber-600" },
  payout: { icon: Wallet, wrapClass: "bg-emerald-50 text-emerald-600" },
  kyc: { icon: ShieldCheck, wrapClass: "bg-emerald-50 text-emerald-700" },
  moderation: { icon: Ban, wrapClass: "bg-red-50 text-red-600" },
  system: { icon: Info, wrapClass: "bg-zinc-100 text-zinc-600" },
};

function formatRelativeTime(isoDate: string, nowMs: number): string {
  if (!nowMs) return "";
  const createdMs = new Date(isoDate).getTime();
  if (!Number.isFinite(createdMs)) return "";

  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(createdMs).toLocaleDateString();
}

export function NotificationBell() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const fetchNotifications = useCallback(
    async (opts?: { silent?: boolean; overrideFilter?: "all" | "unread" }) => {
      const activeFilter = opts?.overrideFilter ?? filter;
      if (!opts?.silent) setLoading(true);

      try {
        const res = await fetch(
          `/api/v1/notifications?filter=${activeFilter}&limit=30`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();
        if (json.success && json.data) {
          setUnreadCount(json.data.unreadCount ?? 0);
          setNotifications(json.data.notifications ?? []);
          setNowMs(Date.now());
        }
      } catch {
        // Silent fail on transient background poll
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [filter]
  );

  // Initial load + visibility-aware polling (every 25s) + focus refresh
  useEffect(() => {
    setNowMs(Date.now());
    fetchNotifications({ silent: true });

    const pollInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchNotifications({ silent: true });
      }
    }, 25000);

    const clockInterval = setInterval(() => {
      setNowMs(Date.now());
    }, 60000);

    function handleFocus() {
      fetchNotifications({ silent: true });
    }

    window.addEventListener("focus", handleFocus);
    return () => {
      clearInterval(pollInterval);
      clearInterval(clockInterval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [fetchNotifications]);

  // Refetch immediately whenever popover opens
  useEffect(() => {
    if (open) {
      fetchNotifications({ silent: notifications.length > 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Outside click and Escape key handling
  useEffect(() => {
    if (!open) return;

    function handleMouseDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleMarkAllRead() {
    if (unreadCount === 0 || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });
      if (res.ok) {
        setUnreadCount(0);
        setNotifications((prev) =>
          filter === "unread" ? [] : prev.map((n) => ({ ...n, isRead: true }))
        );
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleClearRead() {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_read" }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.filter((n) => !n.isRead));
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDeleteOne(id: string) {
    const target = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (target && !target.isRead) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }

    try {
      const res = await fetch(`/api/v1/notifications/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && json.success && typeof json.data?.unreadCount === "number") {
        setUnreadCount(json.data.unreadCount);
      }
    } catch {
      fetchNotifications({ silent: true });
    }
  }

  async function handleItemClick(item: NotificationItem) {
    if (!item.isRead) {
      setNotifications((prev) =>
        filter === "unread"
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));

      fetch("/api/v1/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_read",
          notificationId: item.id,
        }),
      }).catch(() => {});
    }

    if (item.href && item.href.startsWith("/") && !item.href.startsWith("//")) {
      setOpen(false);
      router.push(item.href);
    }
  }

  const hasReadItems = notifications.some((n) => n.isRead);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
          open
            ? "border-blue-300 bg-blue-50 text-blue-700"
            : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
        }`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <motion.span
            key={unreadCount}
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 24 }}
            className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </motion.span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="fixed inset-x-3 top-[74px] z-50 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-slate-200/80 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[400px]"
          >
            {/* Header */}
            <div className="border-b border-zinc-100 px-4 pb-3 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-zinc-950">
                    Notifications
                  </h3>
                  {unreadCount > 0 && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                      {unreadCount} new
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Mark all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close notifications"
                    className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Animated Segmented Filter */}
              <div className="mt-3 grid grid-cols-2 rounded-xl border border-zinc-200/80 bg-zinc-50 p-1">
                {(["all", "unread"] as const).map((tabKey) => {
                  const active = filter === tabKey;
                  return (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => {
                        setFilter(tabKey);
                        fetchNotifications({ overrideFilter: tabKey });
                      }}
                      className={`relative rounded-lg py-1.5 text-xs font-semibold capitalize transition-colors ${
                        active
                          ? "text-zinc-950"
                          : "text-zinc-500 hover:text-zinc-800"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="notification-filter-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-lg bg-white shadow-2xs"
                        />
                      )}
                      <span className="relative z-10">
                        {tabKey === "all" ? "All Updates" : "Unread Only"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notification List */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-zinc-100">
              {loading && notifications.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-xs text-zinc-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
                  Loading updates...
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-zinc-400">
                    <Bell className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-zinc-800">
                    {filter === "unread"
                      ? "You're all caught up"
                      : "No notifications yet"}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {filter === "unread"
                      ? "All recent alerts have been read."
                      : "Booking updates, quotes, orders, and payouts will appear here."}
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const meta =
                    CATEGORY_META[item.category] ?? CATEGORY_META.system;
                  const Icon = meta.icon;

                  return (
                    <div
                      key={item.id}
                      className={`group relative flex items-start gap-3 px-4 py-3.5 transition-colors ${
                        item.isRead
                          ? "bg-white hover:bg-zinc-50/80"
                          : "bg-blue-50/45 hover:bg-blue-50/75"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                      >
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.wrapClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-xs leading-snug ${
                                item.isRead
                                  ? "font-semibold text-zinc-800"
                                  : "font-bold text-zinc-950"
                              }`}
                            >
                              {item.title}
                            </p>
                            {!item.isRead && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-600">
                            {item.message}
                          </p>
                          <p className="mt-1.5 text-[10px] font-medium text-zinc-400">
                            {formatRelativeTime(item.createdAt, nowMs)}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteOne(item.id);
                        }}
                        aria-label="Remove notification"
                        className="mt-0.5 shrink-0 rounded-lg p-1 text-zinc-300 opacity-100 transition-colors hover:bg-red-50 hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            {hasReadItems && filter === "all" && (
              <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5">
                <span className="text-[11px] text-zinc-400">
                  Live updates active
                </span>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={handleClearRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-red-600 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear read
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

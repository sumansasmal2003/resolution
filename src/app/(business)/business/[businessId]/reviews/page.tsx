"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquareReply,
  Send,
  Star,
  Wrench,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";
import { StarRating } from "@/components/reviews/StarRating";

interface BusinessReviewItem {
  id: string;
  sourceType: "booking" | "order";
  sourceNumber: string;
  customerName: string;
  technicianName: string | null;
  businessRating: number;
  technicianRating: number | null;
  tags: string[];
  comment: string;
  businessReply: string;
  repliedAt: string | null;
  createdAt: string;
}

const FILTER_OPTIONS: DropdownOption[] = [
  { value: "all", label: "All Reviews" },
  { value: "unanswered", label: "Needs Reply" },
  { value: "booking", label: "Service Bookings" },
  { value: "order", label: "Product Orders" },
];

export default function BusinessReviewsPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [filter, setFilter] = useState("all");
  const [summary, setSummary] = useState({
    ratingAvg: 0,
    ratingCount: 0,
    unansweredCount: 0,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } as Record<number, number>,
  });
  const [reviews, setReviews] = useState<BusinessReviewItem[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/reviews?filter=${filter}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load reviews.");
        return;
      }
      setSummary(json.data.summary);
      setReviews(json.data.reviews);
    } catch {
      setError("Network error while loading reviews.");
    } finally {
      setLoading(false);
    }
  }, [businessId, filter]);

  useEffect(() => {
    if (businessId) loadReviews();
  }, [businessId, loadReviews]);

  async function submitReply(reviewId: string) {
    const reply = (replyDrafts[reviewId] || "").trim();
    if (reply.length < 2) return;

    setBusyId(reviewId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/reviews/${reviewId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reply }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not post reply.");
        return;
      }
      setNotice(json.data.message);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: "" }));
      await loadReviews();
    } catch {
      setError("Network error while publishing reply.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Reviews & Customer Ratings
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Monitor verified service and order ratings, track technician scores,
            and reply directly to customers.
          </p>
        </div>

        <div className="w-52">
          <AnimatedDropdown
            options={FILTER_OPTIONS}
            value={filter}
            onChange={setFilter}
          />
        </div>
      </div>

      {/* Rating Overview Card */}
      <div className="grid gap-5 rounded-2xl border border-zinc-200 bg-white p-6 md:grid-cols-3">
        <div className="flex flex-col justify-center border-b border-zinc-100 pb-4 md:border-b-0 md:border-r md:pb-0 md:pr-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Overall Rating
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-zinc-950">
              {summary.ratingAvg.toFixed(1)}
            </span>
            <span className="text-sm text-zinc-400">/ 5.0</span>
          </div>
          <div className="mt-2">
            <StarRating value={Math.round(summary.ratingAvg)} readOnly size="md" />
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Based on {summary.ratingCount} verified review
            {summary.ratingCount === 1 ? "" : "s"} ·{" "}
            <strong className="text-amber-700">
              {summary.unansweredCount} awaiting reply
            </strong>
          </p>
        </div>

        <div className="space-y-2 md:col-span-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = summary.breakdown[star] || 0;
            const pct =
              summary.ratingCount > 0
                ? Math.round((count / summary.ratingCount) * 100)
                : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-10 font-semibold text-zinc-700">
                  {star} ★
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 text-right text-zinc-500">
                  {count} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading customer reviews...
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Star className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">
            No reviews in this view yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => {
            const isBusy = busyId === rev.id;
            const draft = replyDrafts[rev.id] ?? "";

            return (
              <div
                key={rev.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-950">
                        {rev.customerName}
                      </span>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-600">
                        {rev.sourceNumber}
                      </span>
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                        {rev.sourceType}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <StarRating value={rev.businessRating} readOnly size="sm" />
                      {rev.technicianName && rev.technicianRating && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <Wrench className="h-3 w-3" />
                          {rev.technicianName}: {rev.technicianRating}★
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="text-xs text-zinc-400">
                    {new Date(rev.createdAt).toLocaleDateString()}
                  </span>
                </div>

                {rev.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {rev.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {rev.comment && (
                  <p className="mt-3 text-sm leading-relaxed text-zinc-700">
                    {rev.comment}
                  </p>
                )}

                {rev.businessReply ? (
                  <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 text-xs">
                    <p className="flex items-center gap-1.5 font-bold text-blue-900">
                      <MessageSquareReply className="h-3.5 w-3.5" />
                      Your Published Reply
                    </p>
                    <p className="mt-1 text-zinc-700">{rev.businessReply}</p>
                  </div>
                ) : (
                  <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [rev.id]: e.target.value,
                        }))
                      }
                      placeholder="Write a public thank-you or follow-up reply..."
                      className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || draft.trim().length < 2}
                      onClick={() => submitReply(rev.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Reply
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

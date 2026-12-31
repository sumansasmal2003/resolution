"use client";

import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2, Star, X } from "lucide-react";
import { StarRating } from "./StarRating";

export interface ReviewTarget {
  sourceType: "booking" | "order";
  sourceId: string;
  sourceNumber: string;
  title: string;
  businessName: string;
  technicianName?: string | null;
}

interface ReviewModalProps {
  target: ReviewTarget | null;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

const SERVICE_TAGS = [
  "Punctual",
  "Clean Work",
  "Fair Pricing",
  "Polite Staff",
  "Quick Resolution",
];

const ORDER_TAGS = [
  "Genuine Product",
  "Fast Delivery",
  "Safe Packaging",
  "Great Value",
  "Helpful Seller",
];

export function ReviewModal({
  target,
  onClose,
  onSubmitted,
}: ReviewModalProps) {
  const [businessRating, setBusinessRating] = useState(5);
  const [technicianRating, setTechnicianRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;

    setSaving(true);
    setError("");

    try {
      const res = await fetch("/api/v1/customer/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: target.sourceType,
          sourceId: target.sourceId,
          businessRating,
          technicianRating:
            target.sourceType === "booking" && target.technicianName
              ? technicianRating
              : null,
          tags: selectedTags,
          comment,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not submit review.");
        return;
      }

      setSelectedTags([]);
      setComment("");
      setBusinessRating(5);
      setTechnicianRating(5);
      onSubmitted(json.data.message);
      onClose();
    } catch {
      setError("Network error while submitting review.");
    } finally {
      setSaving(false);
    }
  }

  const tagOptions =
    target?.sourceType === "booking" ? SERVICE_TAGS : ORDER_TAGS;

  return (
    <AnimatePresence>
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-zinc-950/50"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-zinc-100 pb-4">
              <div>
                <span className="font-mono text-xs font-bold text-blue-600">
                  {target.sourceNumber}
                </span>
                <h2 className="mt-0.5 text-lg font-bold text-zinc-950">
                  Rate Your Experience
                </h2>
                <p className="text-xs text-zinc-500">{target.title}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-5">
              {/* Business Rating */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <p className="text-xs font-semibold text-zinc-600">
                  {target.sourceType === "booking"
                    ? `Rate Service Provider (${target.businessName})`
                    : `Rate Seller (${target.businessName})`}
                </p>
                <div className="mt-2 flex items-center justify-between">
                  <StarRating
                    value={businessRating}
                    onChange={setBusinessRating}
                    size="lg"
                  />
                  <span className="text-sm font-bold text-zinc-900">
                    {businessRating} / 5
                  </span>
                </div>
              </div>

              {/* Dual Rating: Technician Rating (for service bookings) */}
              {target.sourceType === "booking" && target.technicianName && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                  <p className="text-xs font-semibold text-blue-950">
                    Rate Technician ({target.technicianName})
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <StarRating
                      value={technicianRating}
                      onChange={setTechnicianRating}
                      size="lg"
                    />
                    <span className="text-sm font-bold text-blue-950">
                      {technicianRating} / 5
                    </span>
                  </div>
                </div>
              )}

              {/* Quick Highlight Chips */}
              <div>
                <p className="mb-2 text-xs font-semibold text-zinc-700">
                  What stood out? (Optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  {tagOptions.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Comment */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Written Feedback (Optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share details that help other customers and the service team..."
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Star className="h-3.5 w-3.5" />
                  )}
                  Publish Review
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

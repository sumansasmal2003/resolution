"use client";

import { useState } from "react";
import { Star } from "lucide-react";

interface StarRatingProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md" | "lg";
  readOnly?: boolean;
}

const SIZE_MAP = {
  sm: "h-3.5 w-3.5",
  md: "h-5 w-5",
  lg: "h-7 w-7",
};

export function StarRating({
  value,
  onChange,
  size = "md",
  readOnly = false,
}: StarRatingProps) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;

  return (
    <div
      className="inline-flex items-center gap-1"
      onMouseLeave={() => setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= display;
        if (readOnly) {
          return (
            <Star
              key={star}
              className={`${SIZE_MAP[size]} ${
                filled
                  ? "fill-amber-400 text-amber-400"
                  : "fill-zinc-100 text-zinc-300"
              }`}
            />
          );
        }
        return (
          <button
            key={star}
            type="button"
            onMouseEnter={() => setHovered(star)}
            onClick={() => onChange?.(star)}
            aria-label={`Rate ${star} out of 5`}
            className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none"
          >
            <Star
              className={`${SIZE_MAP[size]} ${
                filled
                  ? "fill-amber-400 text-amber-400"
                  : "fill-zinc-100 text-zinc-300"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

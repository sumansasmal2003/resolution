"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";

export interface SwitcherBusinessItem {
  id: string;
  name: string;
  sectorName: string;
  kycStatus: "pending" | "approved" | "rejected";
  isActive?: boolean;
  suspensionReason?: string;
  suspendedAt?: string | null;
}


interface BusinessSwitcherProps {
  businesses: SwitcherBusinessItem[];
  activeBusinessId: string | null;
}

export function BusinessSwitcher({
  businesses,
  activeBusinessId,
}: BusinessSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const active = businesses.find((b) => b.id === activeBusinessId) ?? null;

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-100"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-zinc-950">
              {active ? active.name : "All Businesses"}
            </p>
            <p className="truncate text-[11px] text-zinc-500">
              {active
                ? active.sectorName
                : `${businesses.length} registered venture${businesses.length === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-400" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 right-0 z-50 mt-1.5 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg shadow-zinc-900/10"
          >
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                router.push("/business");
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                !activeBusinessId
                  ? "bg-blue-50 text-blue-700"
                  : "text-zinc-700 hover:bg-zinc-100"
              }`}
            >
              <span>All Businesses Overview</span>
              {!activeBusinessId && <Check className="h-3.5 w-3.5 text-blue-600" />}
            </button>

            {businesses.length > 0 && (
              <div className="my-1.5 border-t border-zinc-100 pt-1.5">
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Switch Workspace
                </p>
                <div className="max-h-52 space-y-0.5 overflow-y-auto">
                  {businesses.map((biz) => {
                    const isSelected = biz.id === activeBusinessId;
                    return (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(`/business/${biz.id}`);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? "bg-blue-50 text-blue-700"
                            : "text-zinc-700 hover:bg-zinc-100"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">
                            {biz.name}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {biz.sectorName} ·{" "}
                            <span
                              className={
                                biz.kycStatus === "approved"
                                  ? "text-emerald-600"
                                  : biz.kycStatus === "rejected"
                                  ? "text-red-600"
                                  : "text-amber-600"
                              }
                            >
                              {biz.kycStatus}
                            </span>
                          </p>
                          {biz.isActive === false && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">
                              Suspended
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-1.5 border-t border-zinc-100 pt-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push("/business/new");
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Register New Business
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

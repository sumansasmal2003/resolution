"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, ScrollText } from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";

interface AuditEntry {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  ipAddress: string;
  createdAt: string;
}

const ACTION_OPTIONS = [
  { value: "all", label: "All Actions" },
  { value: "ADMIN_CREATED", label: "Admin Created" },
  { value: "ADMIN_UPDATED", label: "Admin Updated" },
  { value: "SECTOR_CREATED", label: "Sector Created" },
  { value: "SECTOR_UPDATED", label: "Sector Updated" },
  { value: "SECTOR_DELETED", label: "Sector Deleted" },
  { value: "BUSINESS_KYC_APPROVED", label: "KYC Approved" },
  { value: "BUSINESS_KYC_REJECTED", label: "KYC Rejected" },
];

export default function AdminAuditLogsPage() {
  const [actionFilter, setActionFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/admin/audit-logs?action=${actionFilter}&page=${page}`
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setLogs(json.data.logs);
        setTotalPages(json.data.pagination.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, [actionFilter, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Audit Logs
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Immutable trail of every administrative action executed on the platform.
          </p>
        </div>

        <div className="w-56">
          <AnimatedDropdown
            options={ACTION_OPTIONS}
            value={actionFilter}
            onChange={(val) => {
              setActionFilter(val);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading audit trail...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <ScrollText className="mx-auto mb-2.5 h-8 w-8 text-zinc-300" />
            <p className="text-sm text-zinc-500">No audit records match this filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-zinc-900">
                        {log.actorEmail}
                      </p>
                      <p className="text-[11px] uppercase text-zinc-400">
                        {log.actorRole}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-800">
                      {log.summary}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-zinc-500">
                      {log.targetCollection}:{log.targetId.slice(-6)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 text-xs text-zinc-600">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-semibold hover:bg-zinc-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-semibold hover:bg-zinc-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Loader2,
  MapPin,
  Plus,
  Wrench,
} from "lucide-react";

interface OwnedBusiness {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: { city: string; state: string; pincode: string };
  kycStatus: "pending" | "approved" | "rejected";
  rejectionReason: string;
  walletBalance: number;
  technicianCount: number;
  sector: { id: string; name: string } | null;
}

export default function BusinessHubPage() {
  const [businesses, setBusinesses] = useState<OwnedBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/v1/business");
        const json = await res.json();
        if (!res.ok || !json.success) {
          setError(json.message || "Failed to load your businesses.");
          return;
        }
        setBusinesses(json.data.businesses);
      } catch {
        setError("Network error while loading businesses.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Your Businesses
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Operate multiple businesses across AC, Painting, Electrical, and other sectors from one account.
          </p>
        </div>

        <Link
          href="/business/new"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Register New Business
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading your workspaces...
        </div>
      ) : businesses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-zinc-950">
            Register your first business
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-500">
            Choose a sector, add your service pincodes and KYC details, and start managing technicians, customers, services, products, quotations, and invoices.
          </p>
          <Link
            href="/business/new"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Business Workspace
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {businesses.map((biz) => (
            <div
              key={biz.id}
              className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {biz.sector?.name || "General"}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      biz.kycStatus === "approved"
                        ? "bg-emerald-100 text-emerald-700"
                        : biz.kycStatus === "rejected"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    KYC {biz.kycStatus}
                  </span>
                </div>

                <h3 className="mt-3 text-lg font-bold text-zinc-950">
                  {biz.name}
                </h3>

                <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {biz.address.city}, {biz.address.state} ({biz.address.pincode})
                </p>

                {biz.kycStatus === "rejected" && biz.rejectionReason && (
                  <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                    <strong>KYC Feedback:</strong> {biz.rejectionReason}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                  <Wrench className="h-3.5 w-3.5 text-zinc-400" />
                  {biz.technicianCount} technician
                  {biz.technicianCount === 1 ? "" : "s"}
                </span>

                <Link
                  href={`/business/${biz.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

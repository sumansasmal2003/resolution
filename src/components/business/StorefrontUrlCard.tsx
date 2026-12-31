"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Share2,
  Sparkles,
} from "lucide-react";

interface StorefrontUrlCardProps {
  businessId: string;
}

export function StorefrontUrlCard({ businessId }: StorefrontUrlCardProps) {
  const [origin, setOrigin] = useState("");
  const [loading, setLoading] = useState(true);
  const [slug, setSlug] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [isLive, setIsLive] = useState(false);
  const [kycStatus, setKycStatus] = useState("pending");

  const [editing, setEditing] = useState(false);
  const [draftSlug, setDraftSlug] = useState("");
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const loadStorefrontMeta = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/storefront-url`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setSlug(json.data.slug);
        setDraftSlug(json.data.slug);
        setBusinessName(json.data.businessName);
        setIsLive(Boolean(json.data.isLive));
        setKycStatus(json.data.kycStatus);
      }
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    loadStorefrontMeta();
  }, [loadStorefrontMeta]);

  const publicPath = slug ? `/store/${slug}` : "";
  const fullUrl = origin && publicPath ? `${origin}${publicPath}` : publicPath;

  function handleCopy() {
    if (!fullUrl || typeof navigator === "undefined") return;
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    });
  }

  function handleShareWhatsApp() {
    if (!fullUrl) return;
    const text = `Book our services or order genuine products directly from ${businessName}'s official website: ${fullUrl}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function handleSaveSlug(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/storefront-url`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug: draftSlug }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not update website URL.");
        return;
      }
      setSlug(json.data.slug);
      setDraftSlug(json.data.slug);
      setEditing(false);
      setNotice(json.data.message);
    } catch {
      setError("Network error while saving custom URL.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-2xl border border-blue-200/80 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Globe className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-zinc-950">
                Your Free Business Website
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                <Sparkles className="h-3 w-3" />
                Included Free
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  isLive
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700"
                }`}
              >
                {isLive ? "Live & Public" : `KYC ${kycStatus}`}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              Share this unique link on WhatsApp, Instagram, or visiting cards.
              Outside customers can browse your services &amp; products, sign in
              securely, book or order, and automatically appear in your Clients
              CRM.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          Loading your website URL...
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {!isLive && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Your website link is reserved, and will automatically go public
                as soon as your business KYC is approved by Admin.
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {!editing ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-slate-50/80 p-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Public Website URL
                </p>
                <p className="mt-0.5 truncate font-mono text-sm font-bold text-blue-700">
                  {fullUrl}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied!" : "Copy Link"}
                </button>

                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  <Share2 className="h-3.5 w-3.5 text-emerald-600" />
                  Share
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDraftSlug(slug);
                    setError("");
                    setNotice("");
                    setEditing(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Customize URL
                </button>

                {isLive && (
                  <a
                    href={publicPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Open Website
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveSlug}
              className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
            >
              <label className="block text-xs font-semibold text-zinc-700">
                Customize Your Free Storefront Slug
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-[240px] flex-1 items-center overflow-hidden rounded-xl border border-zinc-300 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15">
                  <span className="border-r border-zinc-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-zinc-500">
                    {origin || ""}/store/
                  </span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={60}
                    value={draftSlug}
                    onChange={(e) =>
                      setDraftSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]/g, "-")
                          .replace(/-+/g, "-")
                      )
                    }
                    placeholder="your-business-name"
                    className="w-full px-3 py-2.5 font-mono text-sm text-zinc-950 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save URL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraftSlug(slug);
                    setError("");
                  }}
                  className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  KeyRound,
  Layers,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  Wallet,
  Wrench,
} from "lucide-react";

export type AuthPortalKey = "customer" | "business" | "technician" | "admin" | "delivery";

interface AuthSplitLayoutProps {
  mode: "login" | "register";
  activePortal: AuthPortalKey;
  children: ReactNode;
}

const PORTAL_SHOWCASE: Record<
  AuthPortalKey,
  {
    badge: string;
    headline: string;
    subtitle: string;
    cardEyebrow: string;
    cardTitle: string;
    cardMetricLabel: string;
    cardMetricValue: string;
    cardMetricTone: string;
    steps: Array<{ title: string; meta: string; status: string }>;
    floatingTop: { label: string; value: string };
    floatingBottom: { label: string; value: string };
  }
> = {
  customer: {
    badge: "Customer Marketplace",
    headline: "Verified local experts, protected from quote to invoice.",
    subtitle:
      "Book KYC-checked pros, approve itemized quotes upfront, and track every technician visit with 4-digit OTPs.",
    cardEyebrow: "Active Booking Protection",
    cardTitle: "Split AC Foam-Jet Servicing",
    cardMetricLabel: "Start OTP",
    cardMetricValue: "4829",
    cardMetricTone: "bg-blue-50 text-blue-700 border-blue-200",
    steps: [
      {
        title: "KYC-Verified Provider Assigned",
        meta: "CoolTech Solutions · 4.9★",
        status: "Verified",
      },
      {
        title: "Itemized Quotation Approved",
        meta: "Zero hidden charges · GST included",
        status: "₹699",
      },
      {
        title: "Instant Tax Invoice PDF",
        meta: "Emailed automatically on completion",
        status: "30d Warranty",
      },
    ],
    floatingTop: { label: "Quote Protection", value: "Approved First" },
    floatingBottom: { label: "Verified Rating", value: "4.9 ★ Dual Review" },
  },
  business: {
    badge: "Business Hub · Multi-Sector",
    headline: "Run dispatch, CRM, billing, and product orders in one hub.",
    subtitle:
      "Manage multiple storefronts, convert approved quotes into GST PDF invoices in one click, and withdraw earnings via UPI.",
    cardEyebrow: "Live Operations Pulse",
    cardTitle: "Daily Revenue & Dispatch",
    cardMetricLabel: "Wallet Ready",
    cardMetricValue: "₹48,250",
    cardMetricTone: "bg-emerald-50 text-emerald-700 border-emerald-200",
    steps: [
      {
        title: "Quotation #QT-1042 Approved",
        meta: "Technician unlocked automatically",
        status: "Cleared",
      },
      {
        title: "PDF Tax Invoice #INV-2088",
        meta: "Auto-emailed to customer CRM",
        status: "Paid",
      },
      {
        title: "Split Storefront Order #ORD-914",
        meta: "Inventory synced & ready to pack",
        status: "3 Items",
      },
    ],
    floatingTop: { label: "Private CRM", value: "100% Isolated" },
    floatingBottom: { label: "Settlements", value: "UPI & Bank Ready" },
  },
  delivery: {
    badge: "Delivery Partner Fleet",
    headline: "Smart nearby drops, live GPS routing, and instant OTP payouts.",
    subtitle:
      "Get matched to orders in your service pincodes, navigate store-to-door cleanly, and earn directly to your bank or UPI wallet.",
    cardEyebrow: "Hyperlocal Smart Dispatch",
    cardTitle: "Express Local Delivery · 2.4 km",
    cardMetricLabel: "Your Payout",
    cardMetricValue: "₹65",
    cardMetricTone: "bg-emerald-50 text-emerald-700 border-emerald-200",
    steps: [
      {
        title: "Matched by Live GPS & Pincode",
        meta: "1.1 km from store · Exact zone match",
        status: "Top Pick",
      },
      {
        title: "Store Pickup & Route Navigation",
        meta: "One-tap Maps directions to doorstep",
        status: "En Route",
      },
      {
        title: "4-Digit Delivery OTP Sign-Off",
        meta: "Earnings credited to wallet instantly",
        status: "Verified",
      },
    ],
    floatingTop: { label: "Zone Routing", value: "GPS + Pincode" },
    floatingBottom: { label: "Direct Payout", value: "Bank & UPI Ready" },
  },
  technician: {
    badge: "Field Technician Portal",
    headline: "Clear job offers, OTP sign-offs, and instant payout tracking.",
    subtitle:
      "Accept dispatches across affiliated businesses, chat directly with customers, and see every job credit hit your wallet.",
    cardEyebrow: "Field Job Execution",
    cardTitle: "Inverter & MCB Diagnostics",
    cardMetricLabel: "Your Payout",
    cardMetricValue: "₹850",
    cardMetricTone: "bg-emerald-50 text-emerald-700 border-emerald-200",
    steps: [
      {
        title: "Customer Quotation Approved",
        meta: "Start OTP verification unlocked",
        status: "Ready",
      },
      {
        title: "Arrival & Completion OTPs",
        meta: "Protected start and job sign-off",
        status: "Verified",
      },
      {
        title: "Wallet Credited Instantly",
        meta: "Withdraw anytime via UPI or NEFT",
        status: "Auto-Sync",
      },
    ],
    floatingTop: { label: "Job Protection", value: "Quote Locked" },
    floatingBottom: { label: "Technician Score", value: "4.9 ★ Rated" },
  },
  admin: {
    badge: "Platform Governance",
    headline: "Complete marketplace oversight with strict privacy isolation.",
    subtitle:
      "Verify business KYC, moderate catalog listings, settle UPI/bank payouts, and monitor GMV with immutable audit trails.",
    cardEyebrow: "Governance Telemetry",
    cardTitle: "Marketplace Controls",
    cardMetricLabel: "Audit Trail",
    cardMetricValue: "Active",
    cardMetricTone: "bg-slate-100 text-slate-800 border-slate-200",
    steps: [
      {
        title: "Business KYC Verification",
        meta: "GST, PAN & trade license review",
        status: "Guarded",
      },
      {
        title: "Payouts & UTR Settlement",
        meta: "Atomic balance lock & refund flow",
        status: "RBAC",
      },
      {
        title: "Business Privacy Boundary",
        meta: "CRM & private quotes stay isolated",
        status: "Enforced",
      },
    ],
    floatingTop: { label: "Access Control", value: "RBAC Protected" },
    floatingBottom: { label: "Compliance", value: "Audit Logged" },
  },
};

function getPortalIcon(portal: AuthPortalKey) {
  if (portal === "business") return Building2;
  if (portal === "technician") return Wrench;
  if (portal === "admin") return ShieldCheck;
  return User;
}

export function AuthSplitLayout({
  mode,
  activePortal,
  children,
}: AuthSplitLayoutProps) {
  const showcase = PORTAL_SHOWCASE[activePortal];
  const PortalIcon = getPortalIcon(activePortal);

  return (
    <div className="min-h-screen bg-white text-zinc-950 lg:grid lg:grid-cols-12">
      {/* LEFT PANEL: Modern Animated Light Showcase */}
      <aside className="relative hidden overflow-hidden border-r border-zinc-200/80 bg-gradient-to-br from-slate-50 via-blue-50/45 to-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* Subtle Architectural Dot Pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              "radial-gradient(#cbd5e1 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {/* Soft Drifting Ambient Light Orbs */}
        <motion.div
          aria-hidden="true"
          animate={{
            x: [0, 32, -16, 0],
            y: [0, -24, 18, 0],
            scale: [1, 1.08, 0.96, 1],
          }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-blue-200/45 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{
            x: [0, -28, 20, 0],
            y: [0, 26, -18, 0],
            scale: [1, 0.94, 1.08, 1],
          }}
          transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute -bottom-28 -right-24 h-[26rem] w-[26rem] rounded-full bg-sky-200/40 blur-3xl"
        />

        {/* Top Bar: Brand + Back Link */}
        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Layers className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-zinc-950">
              ServiceHub
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200/90 bg-white/85 px-3.5 py-2 text-xs font-semibold text-zinc-600 backdrop-blur-sm transition-colors hover:border-zinc-300 hover:text-zinc-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>

        {/* Centerpiece: Dynamic Role Copy + Floating Live Preview */}
        <div className="relative z-10 my-auto py-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${mode}-${activePortal}-copy`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
              className="max-w-lg"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs backdrop-blur-sm">
                <PortalIcon className="h-3.5 w-3.5" />
                {showcase.badge}
              </span>

              <h2 className="mt-5 text-3xl font-extrabold leading-[1.15] tracking-tight text-zinc-950 xl:text-4xl">
                {showcase.headline}
              </h2>

              <p className="mt-3.5 text-sm leading-relaxed text-zinc-600 xl:text-base">
                {showcase.subtitle}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Animated Floating UI Stage */}
          <div className="relative mt-10 max-w-lg">
            {/* Floating Top-Right Satellite Pill */}
            <motion.div
              animate={{ y: [0, -7, 0] }}
              transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}
              className="absolute -right-4 -top-5 z-20 hidden items-center gap-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 px-4 py-2.5 shadow-lg shadow-slate-200/70 backdrop-blur-md xl:flex"
            >
              <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100" />
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {showcase.floatingTop.label}
                </p>
                <p className="text-xs font-bold text-zinc-900">
                  {showcase.floatingTop.value}
                </p>
              </div>
            </motion.div>

            {/* Primary Elevated Card */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activePortal}-card`}
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.98 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="relative overflow-hidden rounded-3xl border border-zinc-200/90 bg-white/95 p-6 shadow-2xl shadow-slate-200/70 backdrop-blur-md"
              >
                {/* Top Shimmer Accent */}
                <div className="flex items-start justify-between gap-4 border-b border-zinc-100 pb-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                      {showcase.cardEyebrow}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-zinc-950">
                      {showcase.cardTitle}
                    </h3>
                  </div>

                  <div
                    className={`shrink-0 rounded-xl border px-3 py-1.5 text-right ${showcase.cardMetricTone}`}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
                      {showcase.cardMetricLabel}
                    </p>
                    <p className="font-mono text-sm font-extrabold tracking-wide">
                      {showcase.cardMetricValue}
                    </p>
                  </div>
                </div>

                {/* Staggered Status Rows */}
                <div className="mt-4 space-y-2.5">
                  {showcase.steps.map((step, index) => (
                    <motion.div
                      key={`${activePortal}-${step.title}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        delay: 0.08 * index,
                        duration: 0.25,
                        ease: "easeOut",
                      }}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-100 bg-slate-50/80 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-2xs">
                          {index === 0 ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : index === 1 ? (
                            <KeyRound className="h-4 w-4 text-blue-600" />
                          ) : (
                            <FileText className="h-4 w-4 text-zinc-700" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-zinc-900">
                            {step.title}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500">
                            {step.meta}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-800 shadow-2xs">
                        {step.status}
                      </span>
                    </motion.div>
                  ))}
                </div>

                {/* Animated Progress Accent Bar */}
                <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                  <motion.div
                    animate={{ x: ["-100%", "100%"] }}
                    transition={{
                      duration: 3.2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="h-full w-1/2 rounded-full bg-gradient-to-r from-blue-400 via-blue-600 to-sky-400"
                  />
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Floating Bottom-Left Satellite Pill */}
            <motion.div
              animate={{ y: [0, 7, 0] }}
              transition={{
                duration: 5.2,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 0.4,
              }}
              className="absolute -bottom-5 -left-4 z-20 hidden items-center gap-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 px-4 py-2.5 shadow-lg shadow-slate-200/70 backdrop-blur-md xl:flex"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
                {activePortal === "business" ? (
                  <Wallet className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                )}
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {showcase.floatingBottom.label}
                </p>
                <p className="text-xs font-bold text-zinc-900">
                  {showcase.floatingBottom.value}
                </p>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Trust Strip */}
        <div className="relative z-10 flex flex-wrap items-center gap-6 border-t border-zinc-200/70 pt-6 text-xs font-medium text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            KYC-Verified Providers
          </span>
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-4 w-4 text-blue-600" />
            OTP-Secured Visits
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-blue-600" />
            Instant GST Invoices
          </span>
        </div>
      </aside>

      {/* RIGHT PANEL: Spacious Auth Form Workspace */}
      <main className="flex min-h-screen flex-col justify-between bg-white px-5 py-8 sm:px-10 lg:col-span-6 lg:px-14 xl:px-20">
        {/* Mobile Header (visible below lg) */}
        <div className="flex items-center justify-between lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-zinc-950">
              ServiceHub
            </span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-600 hover:bg-zinc-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>

        {/* Form Container */}
        <div className="mx-auto my-auto w-full max-w-md py-10 lg:py-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        </div>

        {/* Subtle Legal / Portal Switch Footer */}
        <div className="mx-auto flex w-full max-w-md items-center justify-between border-t border-zinc-100 pt-5 text-xs text-zinc-400">
          <span>Encrypted Session · Multi-Portal Auth</span>
          <Link
            href={mode === "login" ? "/register" : "/login"}
            className="font-semibold text-zinc-600 hover:text-blue-600"
          >
            {mode === "login" ? "Create account →" : "Sign in instead →"}
          </Link>
        </div>
      </main>
    </div>
  );
}

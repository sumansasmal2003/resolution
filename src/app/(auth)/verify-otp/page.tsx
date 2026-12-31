"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, MailCheck, RefreshCw } from "lucide-react";

type VerifyPortal = "customer" | "business";

function VerifyOtpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email") || "";
  const initialPortal: VerifyPortal =
    searchParams.get("portal") === "business" ? "business" : "customer";

  const [portal, setPortal] = useState<VerifyPortal>(initialPortal);
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, portal, otp }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Verification failed.");
        return;
      }

      router.push(json.data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    if (!email || cooldown > 0) return;
    setError("");
    setNotice("");
    setResending(true);

    try {
      const res = await fetch("/api/v1/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, portal }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not resend OTP.");
        return;
      }

      setNotice("A fresh 6-digit code has been sent to your inbox.");
      setCooldown(60);
    } catch {
      setError("Network error while resending code.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <MailCheck className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Verify your email
        </h1>
        <p className="mt-1.5 text-sm text-zinc-500">
          Enter the 6-digit verification code sent to your email address.
        </p>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Account Portal
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(["customer", "business"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPortal(p)}
                className={`rounded-lg border py-2 text-xs font-semibold capitalize transition-colors ${
                  portal === p
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                }`}
              >
                {p} Portal
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="verify-email"
            className="mb-1.5 block text-sm font-medium text-zinc-800"
          >
            Email address
          </label>
          <input
            id="verify-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="otp"
            className="mb-1.5 block text-sm font-medium text-zinc-800"
          >
            6-digit OTP
          </label>
          <input
            id="otp"
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-3 text-center text-2xl font-bold tracking-[0.45em] text-zinc-950 placeholder:tracking-normal placeholder:text-zinc-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading || otp.length !== 6}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying...
            </>
          ) : (
            "Verify & Continue"
          )}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4 text-sm">
        <span className="text-zinc-500">Didn&apos;t receive the code?</span>
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || cooldown > 0 || !email}
          className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-zinc-400"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
        </button>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500">
          Loading verification...
        </div>
      }
    >
      <VerifyOtpForm />
    </Suspense>
  );
}

"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User,
  Wrench,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";

type RegisterRole = "customer" | "business_owner";

function getPasswordStrength(pw: string): {
  score: number;
  label: string;
  barClass: string;
} {
  if (!pw) return { score: 0, label: "", barClass: "bg-zinc-200" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { score: 1, label: "Weak", barClass: "bg-red-500" };
  if (score === 2) return { score: 2, label: "Fair", barClass: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Good", barClass: "bg-blue-500" };
  return { score: 4, label: "Strong", barClass: "bg-emerald-500" };
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get("role");
  const portalParam = searchParams.get("portal");

  const [role, setRole] = useState<RegisterRole>(() =>
    roleParam === "business_owner" || portalParam === "business"
      ? "business_owner"
      : "customer"
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [verifyStep, setVerifyStep] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (roleParam === "business_owner" || portalParam === "business") {
      setRole("business_owner");
    } else if (roleParam === "customer" || portalParam === "customer") {
      setRole("customer");
    }
  }, [roleParam, portalParam]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const activePortal = role === "business_owner" ? "business" : "customer";
  const strength = getPasswordStrength(password);

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: normalizedEmail,
          phone: phone.trim(),
          password,
          role,
          portal: activePortal,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const firstFieldErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setError(firstFieldErr || json.message || "Could not create account.");
        return;
      }

      const payload = json?.data ?? {};
      const userObj = payload.user ?? json?.user;
      const messageText = String(
        payload.message || json?.message || ""
      ).toLowerCase();
      const statusText = String(
        payload.status || userObj?.status || json?.status || ""
      ).toLowerCase();
      const nextStep = String(
        payload.nextStep || json?.nextStep || ""
      ).toLowerCase();
      const redirectTo =
        typeof payload.redirectTo === "string"
          ? payload.redirectTo
          : typeof json?.redirectTo === "string"
          ? json.redirectTo
          : "";

      if (redirectTo && redirectTo.toLowerCase().includes("verify")) {
        router.push(redirectTo);
        return;
      }

      const alreadyVerified = userObj?.isEmailVerified === true;
      const needsOtp =
        !alreadyVerified &&
        Boolean(
          payload.requiresVerification ||
            payload.otpSent ||
            payload.requiresOtp ||
            payload.verificationRequired ||
            payload.needsVerification ||
            payload.requiresEmailVerification ||
            json?.requiresVerification ||
            json?.otpSent ||
            json?.requiresOtp ||
            json?.verificationRequired ||
            userObj?.isEmailVerified === false ||
            statusText === "pending" ||
            nextStep.includes("verify") ||
            nextStep.includes("otp") ||
            messageText.includes("otp") ||
            messageText.includes("verif")
        );

      if (needsOtp) {
        setVerifyStep(true);
        setOtpCode("");
        setResendCooldown(30);
        setNotice(
          payload.message ||
            json?.message ||
            `Verification code sent to ${normalizedEmail}. Enter it below to activate your account.`
        );
        return;
      }

      const fallbackTarget =
        role === "business_owner" ? "/business/new" : "/customer";
      router.push(redirectTo || fallbackTarget);
      router.refresh();
    } catch {
      setError("Network error while creating your account.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (resendCooldown > 0 || resending) return;

    setError("");
    setNotice("");
    setResending(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/v1/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: activePortal,
          email: normalizedEmail,
          purpose: "verify_email",
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        if (typeof json.data?.retryAfterSeconds === "number") {
          setResendCooldown(json.data.retryAfterSeconds);
        }
        setError(json.message || "Could not resend verification code.");
        return;
      }

      setResendCooldown(30);
      setOtpCode("");
      setNotice(
        json.data?.message ||
          `A fresh 6-digit verification code has been sent to ${normalizedEmail}.`
      );
    } catch {
      setError("Network error while resending verification code.");
    } finally {
      setResending(false);
    }
  }

  async function handleVerifySignupOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: activePortal,
          email: normalizedEmail,
          otp: otpCode.trim(),
          purpose: "verify_email",
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Invalid or expired verification code.");
        return;
      }

      const fallbackTarget =
        role === "business_owner" ? "/business/new" : "/customer";
      const target =
        typeof json.data?.redirectTo === "string" &&
        json.data.redirectTo.startsWith("/") &&
        !json.data.redirectTo.startsWith("//")
          ? json.data.redirectTo
          : fallbackTarget;

      window.location.assign(target);
      return;
    } catch {
      setError("Network error while verifying your email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthSplitLayout mode="register" activePortal={activePortal}>
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight text-zinc-950">
          {verifyStep ? "Verify your email" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          {verifyStep
            ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()}.`
            : "Choose how you want to use ServiceHub—you can hold separate Customer and Business accounts with the same email."}
        </p>
      </div>

      {error && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {verifyStep ? (
          <motion.form
            key="verify-otp-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleVerifySignupOtp}
            className="mt-6 space-y-5"
          >
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-700">
                  6-Digit Verification Code
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyStep(false);
                    setOtpCode("");
                    setResendCooldown(0);
                    setError("");
                    setNotice("");
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  Change email
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                autoFocus
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="• • • • • •"
                className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3.5 text-center font-mono text-lg font-bold tracking-[0.45em] text-zinc-950 placeholder:tracking-widest focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Verify & Continue
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-4 py-3 text-xs text-zinc-600">
              <span>Didn&apos;t receive the email?</span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-zinc-400"
              >
                {resending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : "Resend code"}
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.form
            key="register-fields"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleRegister}
            className="mt-6 space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  key: "customer" as const,
                  title: "Customer",
                  desc: "Book services & shop parts",
                  icon: User,
                },
                {
                  key: "business_owner" as const,
                  title: "Business Owner",
                  desc: "List services, team & store",
                  icon: Building2,
                },
              ].map((card) => {
                const Icon = card.icon;
                const active = role === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => setRole(card.key)}
                    className={`relative rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-600/15"
                        : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          active
                            ? "bg-blue-600 text-white"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      {active && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    <p className="mt-3 text-sm font-bold text-zinc-950">
                      {card.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      {card.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Full Name *
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Phone Number *
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Password *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>

              {password.length > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="grid flex-1 grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((idx) => (
                      <div
                        key={idx}
                        className={`h-1.5 rounded-full transition-colors ${
                          idx <= strength.score
                            ? strength.barClass
                            : "bg-zinc-100"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-zinc-500">
                    {strength.label}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Confirm Password *
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {role === "business_owner"
                    ? "Create Business Account"
                    : "Create Customer Account"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/80 px-3.5 py-2.5 text-xs text-zinc-600">
              <span className="flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-emerald-600" />
                Invited as a Technician?
              </span>
              <Link
                href="/login?next=/technician"
                className="font-semibold text-blue-600 hover:text-blue-700"
              >
                Technician Login →
              </Link>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-3.5 py-2.5 text-xs text-zinc-700">
              <span className="flex items-center gap-2 font-medium">
                Want to deliver product orders?
              </span>
              <Link
                href="/register/delivery"
                className="font-semibold text-blue-600 hover:text-blue-700"
              >
                Apply as Delivery Partner →
              </Link>
            </div>

          </motion.form>
        )}
      </AnimatePresence>

      <p className="mt-6 text-center text-sm text-zinc-500">
        Already have an account?{" "}
        <Link
          href={
            role === "business_owner" ? "/login?next=/business" : "/login"
          }
          className="font-semibold text-blue-600 hover:text-blue-700"
        >
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading registration...
        </div>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}

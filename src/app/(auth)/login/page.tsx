"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Wrench,
} from "lucide-react";
import {
  AuthSplitLayout,
  type AuthPortalKey,
} from "@/components/auth/AuthSplitLayout";

interface PortalChoiceOption {
  userId: string;
  portal: AuthPortalKey;
  portalLabel: string;
  role: string;
  name: string;
  redirectTo: string;
}

const PORTAL_META: Record<
  AuthPortalKey,
  {
    prefix: string;
    subtitle: string;
    icon: typeof User;
  }
> = {
  customer: {
    prefix: "/customer",
    subtitle: "Book services, shop spare parts, and track deliveries",
    icon: User,
  },
  business: {
    prefix: "/business",
    subtitle: "Manage store catalog, bookings, fleet & revenue ledger",
    icon: Building2,
  },
  technician: {
    prefix: "/technician",
    subtitle: "View assigned service jobs, checklists & job earnings",
    icon: Wrench,
  },
  delivery: {
    prefix: "/delivery",
    subtitle: "Go online, navigate drops, verify OTPs & withdraw payouts",
    icon: Bike,
  },
  admin: {
    prefix: "/admin",
    subtitle: "Platform governance, KYC approvals, payouts & global ledger",
    icon: ShieldCheck,
  },
};

function inferPreviewPortal(
  nextPath: string | null,
  portalParam: string | null
): AuthPortalKey {
  if (
    portalParam === "customer" ||
    portalParam === "business" ||
    portalParam === "technician" ||
    portalParam === "delivery" ||
    portalParam === "admin"
  ) {
    return portalParam;
  }
  if (nextPath?.startsWith("/business")) return "business";
  if (nextPath?.startsWith("/technician")) return "technician";
  if (nextPath?.startsWith("/delivery")) return "delivery";
  if (nextPath?.startsWith("/admin")) return "admin";
  return "customer";
}

function resolvePostLoginTarget(
  portal: AuthPortalKey,
  apiRedirect: string | undefined,
  nextParam: string | null
): string {
  const prefix = PORTAL_META[portal].prefix;
  if (
    nextParam &&
    nextParam.startsWith("/") &&
    !nextParam.startsWith("//") &&
    (nextParam === prefix || nextParam.startsWith(`${prefix}/`))
  ) {
    return nextParam;
  }
  if (
    portal === "customer" &&
    nextParam &&
    nextParam.startsWith("/store/") &&
    !nextParam.startsWith("//")
  ) {
    return nextParam;
  }

  return apiRedirect || prefix;
}

function LoginFormContent() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const portalParam = searchParams.get("portal");
  const pendingParam = searchParams.get("pending");

  const requestedPortal = inferPreviewPortal(nextParam, portalParam);
  const [previewPortal, setPreviewPortal] =
    useState<AuthPortalKey>(requestedPortal);

  const [authMethod, setAuthMethod] = useState<"password" | "otp">("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  // Multi-portal selection state (only shown when credentials match 2+ portals)
  const [selectionToken, setSelectionToken] = useState<string | null>(null);
  const [portalChoices, setPortalChoices] = useState<PortalChoiceOption[]>([]);
  const [selectingUserId, setSelectingUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(
    pendingParam === "1"
      ? "Your email is verified! Sign in once your business approves your delivery partner profile."
      : ""
  );

  function resetPortalSelection() {
    setSelectionToken(null);
    setPortalChoices([]);
    setSelectingUserId(null);
    setError("");
    setNotice("");
    setOtpSent(false);
    setOtpCode("");
  }

  async function handlePasswordLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Invalid credentials. Please try again.");
        return;
      }

      if (json.data?.requiresPortalSelection) {
        const choices: PortalChoiceOption[] = json.data.portals ?? [];
        setSelectionToken(json.data.selectionToken);
        setPortalChoices(choices);
        if (choices.length > 0) {
          setPreviewPortal(choices[0].portal);
        }
        return;
      }

      const resolvedPortal: AuthPortalKey =
        json.data?.user?.portal || requestedPortal;
      const target = resolvePostLoginTarget(
        resolvedPortal,
        json.data?.redirectTo,
        nextParam
      );
      window.location.assign(target);
      return;
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) {
      setError("Please enter your registered email address.");
      return;
    }

    setError("");
    setNotice("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          purpose: "login",
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Could not send login OTP.");
        return;
      }

      setOtpSent(true);
      setNotice(
        json.data?.message ||
          `A 6-digit sign-in code has been sent to ${email.trim()}.`
      );
    } catch {
      setError("Network error while sending OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp: otpCode.trim(),
          purpose: "login",
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Invalid or expired OTP code.");
        return;
      }

      if (json.data?.requiresPortalSelection) {
        const choices: PortalChoiceOption[] = json.data.portals ?? [];
        setSelectionToken(json.data.selectionToken);
        setPortalChoices(choices);
        setNotice("");
        if (choices.length > 0) {
          setPreviewPortal(choices[0].portal);
        }
        return;
      }

      const resolvedPortal: AuthPortalKey =
        json.data?.user?.portal || requestedPortal;
      const target = resolvePostLoginTarget(
        resolvedPortal,
        json.data?.redirectTo,
        nextParam
      );
      window.location.assign(target);
      return;
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleChoosePortal(choice: PortalChoiceOption) {
    if (!selectionToken || selectingUserId) return;

    setSelectingUserId(choice.userId);
    setError("");

    try {
      const res = await fetch("/api/v1/auth/select-portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectionToken,
          userId: choice.userId,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(
          json.message || "Session expired. Please enter your credentials again."
        );
        if (res.status === 401) {
          setSelectionToken(null);
          setPortalChoices([]);
        }
        return;
      }

      const target = resolvePostLoginTarget(
        choice.portal,
        json.data?.redirectTo || choice.redirectTo,
        nextParam
      );
      window.location.assign(target);
      return;
    } catch {
      setError("Network error while opening selected portal.");
    } finally {
      setSelectingUserId(null);
    }
  }

  const showingChooser = Boolean(selectionToken && portalChoices.length > 1);

  return (
    <AuthSplitLayout mode="login" activePortal={previewPortal}>
      <AnimatePresence mode="wait">
        {showingChooser ? (
          <motion.div
            key="portal-chooser-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            <button
              type="button"
              onClick={resetPortalSelection}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 transition-colors hover:text-zinc-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Use a different account
            </button>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950">
              Choose your portal
            </h1>
            <p className="mt-2 text-sm text-zinc-500">
              Your credentials for{" "}
              <strong className="font-semibold text-zinc-800">
                {email.trim().toLowerCase()}
              </strong>{" "}
              have access to multiple portals. Select where you want to go.
            </p>

            {error && (
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-6 space-y-3">
              {portalChoices.map((choice) => {
                const meta = PORTAL_META[choice.portal];
                const Icon = meta.icon;
                const isBusy = selectingUserId === choice.userId;
                const isRequested =
                  Boolean(nextParam || portalParam) &&
                  choice.portal === requestedPortal;

                return (
                  <button
                    key={choice.userId}
                    type="button"
                    disabled={selectingUserId !== null}
                    onMouseEnter={() => setPreviewPortal(choice.portal)}
                    onFocus={() => setPreviewPortal(choice.portal)}
                    onClick={() => handleChoosePortal(choice)}
                    className={`group flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-all disabled:opacity-60 ${
                      isRequested
                        ? "border-blue-300 bg-blue-50/40 hover:border-blue-600 hover:bg-blue-50/80"
                        : "border-zinc-200 bg-white hover:border-blue-600 hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-zinc-950">
                            {choice.portalLabel}
                          </span>
                          {isRequested && (
                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                              Requested
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                          {meta.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600">
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="credentials-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18 }}
          >
            {/* Heading */}
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-zinc-950">
                Welcome back
              </h1>
              <p className="mt-2 text-sm text-zinc-500">
                Sign in with your email and we&apos;ll take you straight to your
                portal.
              </p>
            </div>

            {/* Password vs Email OTP Switcher */}
            <div className="mt-7 grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-1">
              {(
                [
                  { key: "password", label: "Password", icon: Lock },
                  { key: "otp", label: "Email OTP", icon: KeyRound },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = authMethod === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setAuthMethod(tab.key);
                      setError("");
                      setNotice("");
                    }}
                    className={`relative flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? "text-zinc-950"
                        : "text-zinc-500 hover:text-zinc-800"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="login-method-tab"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-lg bg-white shadow-xs"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Alerts */}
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

            {/* Forms */}
            <AnimatePresence mode="wait">
              {authMethod === "password" ? (
                <motion.form
                  key="password-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={handlePasswordLogin}
                  className="mt-6 space-y-5"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                      Email Address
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
                        className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-4 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-semibold text-zinc-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod("otp");
                          setError("");
                        }}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Use OTP instead?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        Sign In
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="otp-form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp}
                  className="mt-6 space-y-5"
                >
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                      Registered Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="email"
                        required
                        disabled={otpSent}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-4 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-zinc-50 disabled:text-zinc-500"
                      />
                    </div>
                  </div>

                  {otpSent && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label className="text-xs font-semibold text-zinc-700">
                          6-Digit Verification Code
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtpCode("");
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
                        maxLength={6}
                        required
                        autoFocus
                        value={otpCode}
                        onChange={(e) =>
                          setOtpCode(
                            e.target.value.replace(/\D/g, "").slice(0, 6)
                          )
                        }
                        placeholder="• • • • • •"
                        className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.45em] text-zinc-950 placeholder:tracking-widest focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || (otpSent && otpCode.length < 6)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : otpSent ? (
                      <>
                        Verify Code &amp; Sign In
                        <ArrowRight className="h-4 w-4" />
                      </>
                    ) : (
                      <>
                        Send 6-Digit Login Code
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Bottom Sign-Up Prompt */}
            <p className="mt-7 text-center text-sm text-zinc-500">
              New to ServiceHub?{" "}
              <Link
                href="/register"
                className="font-semibold text-blue-600 hover:text-blue-700"
              >
                Create a free account
              </Link>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading sign-in...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}

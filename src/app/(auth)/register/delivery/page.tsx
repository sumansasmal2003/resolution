"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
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
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";

interface EligibleBusiness {
  id: string;
  name: string;
  city: string;
  state: string;
  pincode: string;
  productCount: number;
}

const VEHICLE_OPTIONS: DropdownOption[] = [
  { value: "two_wheeler", label: "Two-Wheeler (Bike / Scooter)" },
  { value: "bicycle", label: "Bicycle / E-Cycle" },
  { value: "three_wheeler", label: "Three-Wheeler (Cargo Auto)" },
  { value: "mini_truck", label: "Mini Truck / Pickup Van" },
];

const PAYOUT_METHOD_OPTIONS: DropdownOption[] = [
  { value: "bank_transfer", label: "Bank Account Transfer (NEFT / IMPS)" },
  { value: "upi", label: "UPI Transfer (Instant)" },
];

function DeliveryRegisterContent() {
  const searchParams = useSearchParams();
  const preselectedBiz = searchParams.get("businessId") || "";

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [businesses, setBusinesses] = useState<EligibleBusiness[]>([]);
  const [loadingBiz, setLoadingBiz] = useState(true);

  // Step 1: Account & Business
  const [businessId, setBusinessId] = useState(preselectedBiz);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: KYC & Vehicle
  const [panNumber, setPanNumber] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [drivingLicenseNumber, setDrivingLicenseNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [vehicleType, setVehicleType] = useState("two_wheeler");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");

  // Step 3: Bank & Coverage Location
  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [upiId, setUpiId] = useState("");
  const [preferredMethod, setPreferredMethod] = useState("bank_transfer");

  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [extraPincodesText, setExtraPincodesText] = useState("");
  const [maxRadiusKm, setMaxRadiusKm] = useState("12");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [locating, setLocating] = useState(false);

  // Step 4: OTP Verification
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [approvedBizName, setApprovedBizName] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function loadBusinesses() {
      try {
        const res = await fetch("/api/v1/marketplace/delivery-businesses", {
          cache: "no-store",
        });
        const json = await res.json();
        if (active && res.ok && json.success) {
          const list: EligibleBusiness[] = json.data?.businesses ?? [];
          setBusinesses(list);
          if (!businessId && list.length === 1) {
            setBusinessId(list[0].id);
          }
        }
      } catch {
        // Handled by empty list state
      } finally {
        if (active) setLoadingBiz(false);
      }
    }
    loadBusinesses();
    return () => {
      active = false;
    };
  }, [businessId]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(
      () => setResendCooldown((prev) => Math.max(0, prev - 1)),
      1000
    );
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const businessOptions: DropdownOption[] = businesses.map((b) => ({
    value: b.id,
    label: `${b.name} — ${b.city}, ${b.pincode} (${b.productCount} product${
      b.productCount === 1 ? "" : "s"
    })`,
  }));

    function handleDetectLocation() {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setNotice(
        "Geolocation is not supported in this browser. Your address will be geocoded automatically when you submit."
      );
      return;
    }

    if (!window.isSecureContext) {
      setError(
        "Browser GPS requires HTTPS or http://localhost. Open via localhost or just enter your address below—it will be geocoded automatically."
      );
      return;
    }

    setLocating(true);
    setError("");
    setNotice("");

    const onSuccess = (pos: GeolocationPosition) => {
      setCoords({
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      });
      setNotice(
        `GPS locked (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}).`
      );
      setLocating(false);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setLocating(false);

      if (err.code === err.PERMISSION_DENIED) {
        setError(
          "Location permission was denied. Click the lock/site icon in your browser address bar to allow Location, or skip GPS—we'll geocode your address automatically."
        );
        return;
      }

      if (err.code === err.TIMEOUT) {
        setNotice(
          "GPS lookup timed out. No problem—your address and pincode will be geocoded automatically on submit."
        );
        return;
      }

      // POSITION_UNAVAILABLE (common on desktops with OS Location Services off)
      setNotice(
        "Device location is currently unavailable (check OS Location Services). You can continue—your address will be geocoded automatically on submit."
      );
    };

    // Pass 1: Fast cached / network-assisted fix first (works reliably on desktops & phones)
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (firstErr) => {
        if (firstErr.code === firstErr.PERMISSION_DENIED) {
          onFinalError(firstErr);
          return;
        }
        // Pass 2: Retry with high-accuracy GPS and a longer timeout
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000,
      }
    );
  }


  function validateStep1(): boolean {
    if (!businessId) {
      setError("Please select a business you want to deliver for.");
      return false;
    }
    if (name.trim().length < 2) {
      setError("Enter your full legal name.");
      return false;
    }
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return false;
    }
    if (phone.trim().length < 7) {
      setError("Enter a valid phone number.");
      return false;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return false;
    }
    return true;
  }

  function validateStep2(): boolean {
    const cleanPan = panNumber.trim().toUpperCase();
    const cleanAadhaar = aadhaarNumber.replace(/\D/g, "");
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setError("Enter a valid 10-character PAN number.");
      return false;
    }
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      setError("Enter a valid 12-digit Aadhaar number.");
      return false;
    }
    if (vehicleType !== "bicycle" && vehicleNumber.trim().length < 4) {
      setError("Vehicle registration number is required.");
      return false;
    }
    return true;
  }

  function handleNextStep() {
    setError("");
    if (step === 1 && validateStep1()) {
      if (!accountHolderName) setAccountHolderName(name.trim());
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    }
  }

  async function handleSubmitApplication(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");

    const parsedExtraPins = extraPincodesText
      .split(/[,\s]+/)
      .map((p) => p.trim())
      .filter((p) => /^\d{6}$/.test(p));

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register-delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId,
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          password,
          panNumber: panNumber.trim().toUpperCase(),
          aadhaarNumber: aadhaarNumber.replace(/\D/g, ""),
          drivingLicenseNumber: drivingLicenseNumber.trim().toUpperCase(),
          dateOfBirth: dateOfBirth.trim(),
          vehicleType,
          vehicleNumber: vehicleNumber.trim().toUpperCase(),
          vehicleModel: vehicleModel.trim(),
          accountHolderName: accountHolderName.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.replace(/\s+/g, ""),
          ifscCode: ifscCode.trim().toUpperCase(),
          upiId: upiId.trim(),
          preferredMethod,
          address: {
            line1: line1.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: pincode.trim(),
          },
          servicePincodes: parsedExtraPins,
          maxRadiusKm: Number(maxRadiusKm) || 12,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const firstErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setError(
          firstErr || json.message || "Could not submit your application."
        );
        return;
      }

      setApprovedBizName(json.data?.businessName || "the business");
      if (json.data?.requiresVerification) {
        setStep(4);
        setResendCooldown(30);
        setNotice(
          json.data?.message ||
            `Enter the 6-digit code sent to ${email.trim().toLowerCase()}.`
        );
      } else {
        setStep(5);
      }
    } catch {
      setError("Network error while submitting application.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: "delivery",
          email: email.trim().toLowerCase(),
          otp: otpCode.trim(),
          purpose: "verify_email",
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Invalid or expired verification code.");
        return;
      }

      setStep(5);
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    setError("");
    try {
      const res = await fetch("/api/v1/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: "delivery",
          email: email.trim().toLowerCase(),
          purpose: "verify_email",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not resend code.");
        return;
      }
      setResendCooldown(30);
      setNotice(`Fresh 6-digit code sent to ${email.trim().toLowerCase()}.`);
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthSplitLayout mode="register" activePortal="delivery">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
          <Bike className="h-3.5 w-3.5" />
          Delivery Partner Onboarding
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950">
          {step === 4
            ? "Verify your email"
            : step === 5
            ? "Application submitted"
            : "Join a delivery fleet"}
        </h1>
        <p className="mt-1.5 text-sm text-zinc-500">
          {step === 4
            ? `Enter the 6-digit verification code sent to ${email.trim().toLowerCase()}.`
            : step === 5
            ? `Your profile is awaiting approval from ${approvedBizName}.`
            : "Submit your encrypted KYC, vehicle, zone coverage, and bank payout details for business approval."}
        </p>
      </div>

      {/* Progress Stepper (Steps 1–3) */}
      {step <= 3 && (
        <div className="mt-6 grid grid-cols-3 gap-2">
          {[
            { num: 1, label: "Account" },
            { num: 2, label: "KYC & Vehicle" },
            { num: 3, label: "Bank & Location" },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <div
                key={item.num}
                className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold transition-colors ${
                  active
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : done
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-zinc-200 bg-zinc-50 text-zinc-400"
                }`}
              >
                {item.num}. {item.label}
              </div>
            );
          })}
        </div>
      )}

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
        {step === 1 && (
          <motion.div
            key="delivery-step-1"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            className="mt-6 space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Select Product Business *
              </label>
              {loadingBiz ? (
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  Loading verified product businesses...
                </div>
              ) : businessOptions.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
                  No KYC-approved businesses have active products listed yet.
                </div>
              ) : (
                <AnimatedDropdown
                  options={businessOptions}
                  value={businessId}
                  onChange={setBusinessId}
                  placeholder="Choose a storefront to deliver for"
                />
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Full Legal Name *
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Name as on PAN / Aadhaar"
                  className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-4 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Mobile Number *
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full rounded-xl border border-zinc-300 bg-white py-3 pl-10 pr-10 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Confirm Password *
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={businessOptions.length === 0}
              onClick={handleNextStep}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              Continue to KYC & Vehicle
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="delivery-step-2"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            className="mt-6 space-y-4"
          >
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-800">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>
                Your PAN, Aadhaar, and bank details are encrypted with
                AES-256-GCM and shared only with your selected business for
                approval.
              </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  PAN Number *
                </label>
                <input
                  type="text"
                  maxLength={10}
                  required
                  value={panNumber}
                  onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                  placeholder="10-character PAN"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 font-mono text-sm uppercase text-zinc-950 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Aadhaar Number *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  required
                  value={aadhaarNumber}
                  onChange={(e) =>
                    setAadhaarNumber(e.target.value.replace(/\D/g, "").slice(0, 12))
                  }
                  placeholder="Enter 12-digit Aadhaar number"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Driving License (Optional)
                </label>
                <input
                  type="text"
                  value={drivingLicenseNumber}
                  onChange={(e) =>
                    setDrivingLicenseNumber(e.target.value.toUpperCase())
                  }
                  placeholder="DL number"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm uppercase text-zinc-950 placeholder:normal-case placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm text-zinc-950 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Vehicle Type *
              </label>
              <AnimatedDropdown
                options={VEHICLE_OPTIONS}
                value={vehicleType}
                onChange={setVehicleType}
              />
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Vehicle Number {vehicleType !== "bicycle" ? "*" : "(Optional)"}
                </label>
                <input
                  type="text"
                  value={vehicleNumber}
                  onChange={(e) =>
                    setVehicleNumber(e.target.value.toUpperCase())
                  }
                  placeholder="Registration plate"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 font-mono text-sm uppercase text-zinc-950 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                  Vehicle Model (Optional)
                </label>
                <input
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  placeholder="e.g., Honda Activa"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(1);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Continue to Bank & Location
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.form
            key="delivery-step-3"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            onSubmit={handleSubmitApplication}
            className="mt-6 space-y-4"
          >
            {/* Bank Payout Section */}
            <div className="rounded-2xl border border-zinc-200 bg-slate-50/60 p-4 space-y-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600">
                <CreditCard className="h-3.5 w-3.5 text-blue-600" />
                Bank Account & Payout Details
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Account Holder Name *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Bank Name *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={accountNumber}
                  onChange={(e) =>
                    setAccountNumber(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Bank Account Number *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <input
                  type="text"
                  maxLength={11}
                  required
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  placeholder="IFSC Code (11 chars) *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-zinc-950 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <AnimatedDropdown
                  options={PAYOUT_METHOD_OPTIONS}
                  value={preferredMethod}
                  onChange={setPreferredMethod}
                />
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder={
                    preferredMethod === "upi"
                      ? "UPI ID (Required) *"
                      : "UPI ID (Optional)"
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            {/* Location & Zone Section */}
            <div className="rounded-2xl border border-zinc-200 bg-slate-50/60 p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600">
                  <MapPin className="h-3.5 w-3.5 text-blue-600" />
                  Location & Delivery Zone
                </p>
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleDetectLocation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-60"
                >
                  {locating ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Navigation className="h-3 w-3" />
                  )}
                  {coords ? "GPS Locked ✓" : "Detect GPS"}
                </button>
              </div>

              <input
                type="text"
                required
                value={line1}
                onChange={(e) => setLine1(e.target.value)}
                placeholder="Street / Area Address *"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <input
                  type="text"
                  required
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="State *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pincode}
                  onChange={(e) =>
                    setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Pincode *"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={extraPincodesText}
                    onChange={(e) => setExtraPincodesText(e.target.value)}
                    placeholder="Extra Service Pincodes (comma separated)"
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={maxRadiusKm}
                  onChange={(e) => setMaxRadiusKm(e.target.value)}
                  placeholder="Radius (km)"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setStep(2);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    Submit Application
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </motion.form>
        )}

        {step === 4 && (
          <motion.form
            key="delivery-step-4"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            onSubmit={handleVerifyOtp}
            className="mt-6 space-y-5"
          >
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
                6-Digit Verification Code
              </label>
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
              disabled={submitting || otpCode.length < 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Verify Email & Finish
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-3 text-xs text-zinc-600">
              <span>Didn&apos;t get the email?</span>
              <button
                type="button"
                disabled={resendCooldown > 0 || resending}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:text-zinc-400"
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
        )}

        {step === 5 && (
          <motion.div
            key="delivery-step-5"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-extrabold text-zinc-950">
              Pending Business Approval
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600">
              Your email is verified and your KYC, vehicle, and bank payout
              details have been securely forwarded to{" "}
              <strong className="text-zinc-900">{approvedBizName}</strong>.
              You&apos;ll receive an email notification as soon as they approve
              your account, after which you can sign in to the Delivery Partner
              Portal.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <Link
                href="/login?portal=delivery"
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Go to Delivery Login
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/"
                className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                <Building2 className="h-3.5 w-3.5" />
                Back to Home
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {step <= 3 && (
        <p className="mt-6 text-center text-sm text-zinc-500">
          Already approved?{" "}
          <Link
            href="/login?portal=delivery"
            className="font-semibold text-blue-600 hover:text-blue-700"
          >
            Sign in to Delivery Portal
          </Link>
        </p>
      )}
    </AuthSplitLayout>
  );
}

export default function RegisterDeliveryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading delivery onboarding...
        </div>
      }
    >
      <DeliveryRegisterContent />
    </Suspense>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import {
  AddressLocationPicker,
  type ShippingAddressValue,
} from "@/components/location/AddressLocationPicker";

interface StorefrontBusiness {
  id: string;
  slug: string;
  name: string;
  description: string;
  logoUrl: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  servicePincodes: string[];
  ratingAvg: number;
  ratingCount: number;
  isGstRegistered: boolean;
  sector: { id: string; name: string; slug: string } | null;
}

interface StorefrontService {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  taxRate: number;
  durationMinutes: number;
  warrantyDays: number;
}

interface StorefrontProduct {
  id: string;
  title: string;
  sku: string;
  category: string;
  description: string;
  price: number;
  compareAtPrice: number;
  taxRate: number;
  shippingFee: number;
  stockQty: number;
  unit: string;
  warrantyMonths: number;
  imageUrl: string;
}

interface StorefrontReview {
  id: string;
  customerName: string;
  rating: number;
  tags: string[];
  comment: string;
  businessReply: string;
  createdAt: string;
}

interface ViewerSession {
  authenticated: boolean;
  role: string | null;
  name: string;
  email: string;
  phone: string;
}

interface CartRow {
  product: StorefrontProduct;
  quantity: number;
}

type PendingIntent =
  | { type: "checkout" }
  | { type: "book"; service: StorefrontService }
  | null;

const EMPTY_ADDRESS: ShippingAddressValue = {
  line1: "",
  line2: "",
  city: "",
  state: "",
  pincode: "",
  latitude: null,
  longitude: null,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function PublicStorefrontClient({ slug }: { slug: string }) {
  const [loading, setLoading] = useState(true);
  const [notFoundMsg, setNotFoundMsg] = useState("");
  const [business, setBusiness] = useState<StorefrontBusiness | null>(null);
  const [services, setServices] = useState<StorefrontService[]>([]);
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [reviews, setReviews] = useState<StorefrontReview[]>([]);
  const [viewer, setViewer] = useState<ViewerSession>({
    authenticated: false,
    role: null,
    name: "",
    email: "",
    phone: "",
  });

  const [cart, setCart] = useState<CartRow[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [bookingService, setBookingService] =
    useState<StorefrontService | null>(null);
  const [notice, setNotice] = useState("");

  // Customer Auth Gate Modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent>(null);
  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authOtpStage, setAuthOtpStage] = useState(false);
  const [authOtpCode, setAuthOtpCode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authInfo, setAuthInfo] = useState("");

  // Shared Shipping / Service Address & Phone
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState<ShippingAddressValue>(EMPTY_ADDRESS);
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">("cod");
  const [orderNotes, setOrderNotes] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  // Booking Form State
  const [scheduledDate, setScheduledDate] = useState(() =>
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [timeSlot, setTimeSlot] = useState("10:00 AM - 12:00 PM");
  const [bookingNotes, setBookingNotes] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    setNotFoundMsg("");
    try {
      const res = await fetch(`/api/v1/store/${encodeURIComponent(slug)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setNotFoundMsg(json.message || "Business website not found.");
        return;
      }
      setBusiness(json.data.business);
      setServices(json.data.services || []);
      setProducts(json.data.products || []);
      setReviews(json.data.reviews || []);
      const v: ViewerSession = json.data.viewer;
      setViewer(v);
      if (v.phone) {
        setContactPhone((prev) => prev || v.phone);
      }
    } catch {
      setNotFoundMsg("Could not load this business website.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadStorefront();
  }, [loadStorefront]);

  // Auto-connect authenticated customer into this business's Client Portal CRM
  const connectCustomerToBusiness = useCallback(async () => {
    try {
      await fetch(`/api/v1/store/${encodeURIComponent(slug)}/connect-client`, {
        method: "POST",
      });
    } catch {
      // Non-blocking; checkout & booking also ensure CRM creation
    }
  }, [slug]);

  useEffect(() => {
    if (viewer.authenticated && viewer.role === "customer" && business) {
      connectCustomerToBusiness();
    }
  }, [viewer.authenticated, viewer.role, business, connectCustomerToBusiness]);

  const isCustomerSignedIn =
    viewer.authenticated && viewer.role === "customer";

  // Cart Calculations
  const cartSummary = useMemo(() => {
    const itemCount = cart.reduce((s, r) => s + r.quantity, 0);
    const subtotal = round2(
      cart.reduce((s, r) => s + r.product.price * r.quantity, 0)
    );
    const taxTotal = round2(
      cart.reduce(
        (s, r) =>
          s + round2((r.product.price * r.quantity * r.product.taxRate) / 100),
        0
      )
    );
    const shippingFee = round2(
      cart.reduce((max, r) => Math.max(max, r.product.shippingFee || 0), 0)
    );
    const grandTotal = round2(subtotal + taxTotal + shippingFee);
    return { itemCount, subtotal, taxTotal, shippingFee, grandTotal };
  }, [cart]);

  function addToCart(product: StorefrontProduct) {
    if (product.stockQty <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((r) => r.product.id === product.id);
      if (idx === -1) return [...prev, { product, quantity: 1 }];
      const next = Math.min(product.stockQty, prev[idx].quantity + 1);
      return prev.map((r, i) => (i === idx ? { product, quantity: next } : r));
    });
  }

  function updateCartQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((r) => {
          if (r.product.id !== productId) return r;
          const next = Math.min(r.product.stockQty, r.quantity + delta);
          return { ...r, quantity: next };
        })
        .filter((r) => r.quantity > 0)
    );
  }

  function openAuthGate(intent: PendingIntent) {
    setPendingIntent(intent);
    setAuthError("");
    setAuthInfo("");
    setAuthOtpStage(false);
    setAuthOtpCode("");
    setAuthModalOpen(true);
  }

  function handleRequestBookService(service: StorefrontService) {
    if (!isCustomerSignedIn) {
      openAuthGate({ type: "book", service });
      return;
    }
    setBookingError("");
    setBookingService(service);
  }

  function handleRequestCheckout() {
    if (!isCustomerSignedIn) {
      setCartOpen(false);
      openAuthGate({ type: "checkout" });
      return;
    }
    setCheckoutError("");
    setCartOpen(true);
  }

  async function finalizeInlineAuthSuccess() {
    await connectCustomerToBusiness();
    await loadStorefront();
    setAuthModalOpen(false);
    setAuthOtpStage(false);
    setAuthOtpCode("");
    setNotice(
      `Welcome! You're signed in and connected to ${business?.name ?? "this store"}'s client portal.`
    );

    if (pendingIntent?.type === "book") {
      setBookingService(pendingIntent.service);
    } else if (pendingIntent?.type === "checkout") {
      setCartOpen(true);
    }
    setPendingIntent(null);
  }

  async function handleInlineSignIn(e: FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthInfo("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal: "customer",
          email: authEmail.trim().toLowerCase(),
          password: authPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAuthError(
          json.message || "Invalid customer email or password. Try signing up."
        );
        return;
      }
      await finalizeInlineAuthSuccess();
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleInlineSignUp(e: FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthInfo("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: authName.trim(),
          email: authEmail.trim().toLowerCase(),
          phone: authPhone.trim(),
          password: authPassword,
          role: "customer",
          portal: "customer",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const firstErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setAuthError(firstErr || json.message || "Could not create account.");
        return;
      }

      if (json.data?.requiresVerification === false) {
        await finalizeInlineAuthSuccess();
        return;
      }

      setAuthOtpStage(true);
      setAuthInfo(
        `Enter the 6-digit verification code sent to ${authEmail.trim().toLowerCase()}.`
      );
    } catch {
      setAuthError("Network error while creating your customer account.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleInlineVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/v1/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: authEmail.trim().toLowerCase(),
          portal: "customer",
          otp: authOtpCode.trim(),
          purpose: "verify_email",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAuthError(json.message || "Invalid or expired 6-digit code.");
        return;
      }
      await finalizeInlineAuthSuccess();
    } catch {
      setAuthError("Network error while verifying OTP.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handlePlaceOrder(e: FormEvent) {
    e.preventDefault();
    if (!isCustomerSignedIn) {
      openAuthGate({ type: "checkout" });
      return;
    }

    setCheckoutError("");
    if (cart.length === 0) {
      setCheckoutError("Your cart is empty.");
      return;
    }
    if (contactPhone.trim().length < 7) {
      setCheckoutError("Enter a valid phone number.");
      return;
    }
    if (
      address.line1.trim().length < 3 ||
      address.city.trim().length < 2 ||
      address.state.trim().length < 2 ||
      address.pincode.trim().length < 4
    ) {
      setCheckoutError("Please complete all required shipping address fields.");
      return;
    }

    setCheckingOut(true);
    try {
      const res = await fetch("/api/v1/customer/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((r) => ({
            productId: r.product.id,
            quantity: r.quantity,
          })),
          paymentMethod,
          customerPhone: contactPhone.trim(),
          customerNotes: orderNotes.trim(),
          shippingAddress: {
            line1: address.line1.trim(),
            line2: address.line2.trim(),
            city: address.city.trim(),
            state: address.state.trim(),
            pincode: address.pincode.trim(),
          },
          shippingLatitude: address.latitude,
          shippingLongitude: address.longitude,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const firstErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setCheckoutError(firstErr || json.message || "Could not place order.");
        return;
      }

      setCart([]);
      setOrderNotes("");
      setCartOpen(false);
      setNotice(
        json.data?.message ||
          "Order placed! Open your Customer Portal to track live delivery and view your 4-digit OTP."
      );
      await loadStorefront();
    } catch {
      setCheckoutError("Network error while placing order.");
    } finally {
      setCheckingOut(false);
    }
  }

    async function handleSubmitServiceBooking(e: FormEvent) {
    e.preventDefault();
    if (!bookingService || !business) return;
    if (!isCustomerSignedIn) {
      openAuthGate({ type: "book", service: bookingService });
      return;
    }

    setBookingError("");
    if (contactPhone.trim().length < 7) {
      setBookingError("Enter a valid contact phone number.");
      return;
    }
    if (
      address.line1.trim().length < 3 ||
      address.city.trim().length < 2 ||
      address.state.trim().length < 2 ||
      address.pincode.trim().length < 4
    ) {
      setBookingError("Please enter your complete service address.");
      return;
    }

    setBookingBusy(true);
    try {
      const addressObj = {
        line1: address.line1.trim(),
        line2: address.line2.trim(),
        city: address.city.trim(),
        state: address.state.trim(),
        pincode: address.pincode.trim(),
      };
      const cleanNotes = bookingNotes.trim();

      const res = await fetch("/api/v1/customer/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: business.id,
          serviceId: bookingService.id,
          scheduledDate,
          preferredDate: scheduledDate,
          scheduledSlot: timeSlot,
          timeSlot,
          preferredSlot: timeSlot,
          customerPhone: contactPhone.trim(),
          customerNotes: cleanNotes,
          problemDescription: cleanNotes,
          notes: cleanNotes,
          paymentMethod: "cod",
          address: addressObj,
          serviceAddress: addressObj,
          ...(typeof address.latitude === "number" &&
          typeof address.longitude === "number"
            ? {
                latitude: address.latitude,
                longitude: address.longitude,
              }
            : {}),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        const fieldEntries = json.errors
          ? Object.entries(json.errors as Record<string, string[]>).filter(
              ([, msgs]) => Array.isArray(msgs) && msgs.length > 0
            )
          : [];

        const detailedErr =
          fieldEntries.length > 0
            ? fieldEntries
                .map(([field, msgs]) => `${field}: ${msgs[0]}`)
                .join(" · ")
            : null;

        setBookingError(
          detailedErr || json.message || "Could not submit booking."
        );
        return;
      }

      setBookingService(null);
      setBookingNotes("");
      setNotice(
        json.data?.message ||
          `Service "${bookingService.title}" booked! Track technician assignment in your Customer Portal.`
      );
    } catch {
      setBookingError("Network error while booking service.");
    } finally {
      setBookingBusy(false);
    }
  }


  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-zinc-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Loading business storefront...
      </div>
    );
  }

  if (!business || notFoundMsg) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-5 text-center">
        <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8">
          <Store className="mx-auto h-10 w-10 text-zinc-300" />
          <h1 className="mt-4 text-xl font-extrabold text-zinc-950">
            Storefront Unavailable
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-zinc-500">
            {notFoundMsg ||
              "This business website does not exist or is awaiting verification."}
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Back to ServiceHub
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      {/* Top Website Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-18 max-w-6xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {business.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={business.logoUrl}
                alt={business.name}
                className="h-10 w-10 rounded-xl border border-zinc-200 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-extrabold text-white">
                {business.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-base font-extrabold tracking-tight text-zinc-950">
                  {business.name}
                </span>
                <BadgeCheck className="h-4 w-4 shrink-0 text-blue-600" />
              </div>
              <p className="truncate text-[11px] text-zinc-500">
                {business.sector?.name || "Verified Business"} ·{" "}
                {business.address.city}
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-semibold text-zinc-600 md:flex">
            {services.length > 0 && (
              <a href="#services" className="hover:text-zinc-950">
                Services ({services.length})
              </a>
            )}
            {products.length > 0 && (
              <a href="#products" className="hover:text-zinc-950">
                Products ({products.length})
              </a>
            )}
            <a href="#reviews" className="hover:text-zinc-950">
              Reviews
            </a>
            <a href="#contact" className="hover:text-zinc-950">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isCustomerSignedIn ? (
              <Link
                href="/customer/orders"
                className="hidden items-center gap-1.5 rounded-xl border border-zinc-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 sm:inline-flex"
              >
                <LayoutDashboard className="h-3.5 w-3.5 text-blue-600" />
                {viewer.name.split(" ")[0]}&apos;s Portal
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthGate(null)}
                className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                Customer Sign In
              </button>
            )}

            {products.length > 0 && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                Cart
                {cartSummary.itemCount > 0 && (
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-blue-700">
                    {cartSummary.itemCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Live Notice Banner */}
      {notice && (
        <div className="border-b border-emerald-200 bg-emerald-50 px-5 py-3">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-xs font-medium text-emerald-900">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              {notice}
            </span>
            <div className="flex items-center gap-3">
              <Link
                href="/customer/orders"
                className="font-bold text-emerald-700 underline hover:text-emerald-950"
              >
                My Orders &amp; OTP →
              </Link>
              <Link
                href="/customer/bookings"
                className="font-bold text-emerald-700 underline hover:text-emerald-950"
              >
                My Bookings →
              </Link>
              <button
                type="button"
                onClick={() => setNotice("")}
                className="text-emerald-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section className="border-b border-zinc-100 bg-slate-50/70">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                KYC Verified Business
              </span>
              {business.isGstRegistered && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  GST Billing Ready
                </span>
              )}
              {business.ratingAvg > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  {business.ratingAvg.toFixed(1)} ({business.ratingCount} review
                  {business.ratingCount === 1 ? "" : "s"})
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-5xl">
              {business.name}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-zinc-600 sm:text-base">
              {business.description ||
                `Trusted local ${business.sector?.name?.toLowerCase() || "service"} provider in ${business.address.city}. Book certified technicians or order genuine products online with instant digital invoices.`}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {services.length > 0 && (
                <a
                  href="#services"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                >
                  <Wrench className="h-4 w-4" />
                  Book a Service
                </a>
              )}
              {products.length > 0 && (
                <a
                  href="#products"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-50"
                >
                  <Package className="h-4 w-4 text-blue-600" />
                  Shop Products
                </a>
              )}
              {business.contactPhone && (
                <a
                  href={`tel:${business.contactPhone}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  <Phone className="h-4 w-4 text-emerald-600" />
                  {business.contactPhone}
                </a>
              )}
            </div>
          </div>

          {/* Store Details Card */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs lg:col-span-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Location &amp; Service Coverage
            </p>
            <div className="mt-4 space-y-3.5 text-xs text-zinc-700">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <div>
                  <p className="font-semibold text-zinc-900">Store Address</p>
                  <p className="mt-0.5 text-zinc-600">
                    {business.address.line1}
                    {business.address.line2
                      ? `, ${business.address.line2}`
                      : ""}
                    , {business.address.city}, {business.address.state} —{" "}
                    <span className="font-mono font-bold text-zinc-900">
                      {business.address.pincode}
                    </span>
                  </p>
                </div>
              </div>

              {business.servicePincodes.length > 0 && (
                <div className="border-t border-zinc-100 pt-3">
                  <p className="font-semibold text-zinc-900">
                    Active Service Pincodes
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {business.servicePincodes.slice(0, 8).map((pin) => (
                      <span
                        key={pin}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-700"
                      >
                        {pin}
                      </span>
                    ))}
                    {business.servicePincodes.length > 8 && (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-500">
                        +{business.servicePincodes.length - 8} more
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-100 pt-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">
                    Services
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-zinc-950">
                    {services.length}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">
                    Products
                  </p>
                  <p className="mt-0.5 text-lg font-extrabold text-zinc-950">
                    {products.length}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      {services.length > 0 && (
        <section id="services" className="mx-auto max-w-6xl px-5 py-14 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Book Certified Technicians
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-zinc-950">
                Our Services
              </h2>
            </div>
            <p className="text-xs text-zinc-500">
              Transparent base pricing with verified OTP job completion.
            </p>
          </div>

          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((srv) => (
              <div
                key={srv.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 transition-colors hover:border-blue-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                      {srv.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                      <Clock className="h-3 w-3" />~{srv.durationMinutes} min
                    </span>
                  </div>

                  <h3 className="mt-3 text-base font-bold text-zinc-950">
                    {srv.title}
                  </h3>
                  {srv.description && (
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-zinc-500">
                      {srv.description}
                    </p>
                  )}
                  {srv.warrantyDays > 0 && (
                    <p className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {srv.warrantyDays}-day service warranty
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                  <div>
                    <p className="text-lg font-extrabold text-zinc-950">
                      ₹{srv.price.toLocaleString("en-IN")}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      Base price · +{srv.taxRate}% GST
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRequestBookService(srv)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Book Now
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Products Section */}
      {products.length > 0 && (
        <section
          id="products"
          className="border-t border-zinc-100 bg-slate-50/50 py-14"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Direct Storefront Orders
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-zinc-950">
                  Products &amp; Spare Parts
                </h2>
              </div>
              <p className="text-xs text-zinc-500">
                Pin your GPS location at checkout for fast doorstep delivery.
              </p>
            </div>

            <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((prod) => {
                const inCart = cart.find((r) => r.product.id === prod.id);
                const outOfStock = prod.stockQty <= 0;
                const hasDiscount =
                  prod.compareAtPrice > 0 && prod.compareAtPrice > prod.price;

                return (
                  <div
                    key={prod.id}
                    className="flex flex-col justify-between overflow-hidden rounded-2xl border border-zinc-200 bg-white transition-colors hover:border-blue-300"
                  >
                    <div>
                      {prod.imageUrl ? (
                        <div className="h-44 w-full overflow-hidden border-b border-zinc-100 bg-zinc-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={prod.imageUrl}
                            alt={prod.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-36 items-center justify-center border-b border-zinc-100 bg-slate-50 text-zinc-300">
                          <Package className="h-10 w-10" />
                        </div>
                      )}

                      <div className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700">
                            {prod.category}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              outOfStock ? "text-red-600" : "text-emerald-700"
                            }`}
                          >
                            {outOfStock
                              ? "Out of stock"
                              : `${prod.stockQty} in stock`}
                          </span>
                        </div>

                        <h3 className="mt-2.5 text-base font-bold text-zinc-950">
                          {prod.title}
                        </h3>
                        {prod.description && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-zinc-500">
                            {prod.description}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-zinc-500">
                          {prod.warrantyMonths > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {prod.warrantyMonths}m warranty
                            </span>
                          )}
                          <span>
                            {prod.shippingFee > 0
                              ? `₹${prod.shippingFee} shipping`
                              : "Free delivery"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-4">
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-lg font-extrabold text-zinc-950">
                            ₹{prod.price.toLocaleString("en-IN")}
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-zinc-400 line-through">
                              ₹{prod.compareAtPrice.toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-zinc-400">
                          +{prod.taxRate}% GST / {prod.unit}
                        </p>
                      </div>

                      {inCart ? (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQty(prod.id, -1)}
                            className="rounded-lg p-1 text-blue-700 hover:bg-blue-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[20px] text-center text-xs font-bold text-blue-950">
                            {inCart.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={inCart.quantity >= prod.stockQty}
                            onClick={() => updateCartQty(prod.id, 1)}
                            className="rounded-lg p-1 text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => addToCart(prod)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-zinc-200 disabled:text-zinc-500"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {outOfStock ? "Sold Out" : "Add to Cart"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Reviews Section */}
      <section
        id="reviews"
        className="mx-auto max-w-6xl border-t border-zinc-100 px-5 py-14 sm:px-8"
      >
        <h2 className="text-2xl font-extrabold tracking-tight text-zinc-950">
          Verified Customer Reviews
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            No reviews yet. Be the first verified customer to book or order from{" "}
            {business.name}.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-zinc-950">
                    {rev.customerName}
                  </p>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-3.5 w-3.5 ${
                          s <= rev.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-zinc-200"
                        }`}
                      />
                    ))}
                  </div>
                </div>
                {rev.comment && (
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-600">
                    &ldquo;{rev.comment}&rdquo;
                  </p>
                )}
                {rev.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {rev.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-600"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Contact Footer */}
      <footer
        id="contact"
        className="border-t border-zinc-200 bg-slate-50 px-5 py-10 sm:px-8"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 text-xs text-zinc-600">
          <div>
            <p className="text-base font-extrabold text-zinc-950">
              {business.name}
            </p>
            <p className="mt-1">
              {business.address.line1}, {business.address.city},{" "}
              {business.address.state} — {business.address.pincode}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {business.contactPhone && (
                <a
                  href={`tel:${business.contactPhone}`}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-blue-600"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {business.contactPhone}
                </a>
              )}
              {business.contactEmail && (
                <a
                  href={`mailto:${business.contactEmail}`}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-800 hover:text-blue-600"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {business.contactEmail}
                </a>
              )}
            </div>
          </div>

          <p className="text-[11px] text-zinc-400">
            Powered by{" "}
            <Link href="/" className="font-bold text-blue-600 hover:underline">
              ServiceHub
            </Link>
          </p>
        </div>
      </footer>

      {/* Cart & GPS Checkout Drawer */}
      <AnimatePresence>
        {cartOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
              className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.2 }}
              className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-extrabold text-zinc-950">
                    {business.name} Cart ({cartSummary.itemCount})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isCustomerSignedIn
                      ? `Ordering as ${viewer.name}`
                      : "Sign in as a customer to complete your order."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                {cart.length === 0 ? (
                  <p className="py-16 text-center text-sm text-zinc-500">
                    Your cart is empty. Add products from {business.name} to
                    place an order.
                  </p>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      {cart.map(({ product, quantity }) => (
                        <div
                          key={product.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-slate-50/70 p-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-bold text-zinc-900">
                              {product.title}
                            </p>
                            <p className="text-zinc-500">
                              ₹{product.price.toLocaleString("en-IN")} ×{" "}
                              {quantity} (+{product.taxRate}% GST)
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateCartQty(product.id, -1)}
                              className="rounded border border-zinc-200 bg-white p-1"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center font-bold">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              disabled={quantity >= product.stockQty}
                              onClick={() => updateCartQty(product.id, 1)}
                              className="rounded border border-zinc-200 bg-white p-1 disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.filter((r) => r.product.id !== product.id)
                                )
                              }
                              className="ml-1 text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {isCustomerSignedIn ? (
                      <form
                        id="storefront-checkout-form"
                        onSubmit={handlePlaceOrder}
                        className="space-y-4 border-t border-zinc-200 pt-4"
                      >
                        {checkoutError && (
                          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{checkoutError}</span>
                          </div>
                        )}

                        <AddressLocationPicker
                          value={address}
                          onChange={setAddress}
                          title="Delivery Address & Exact GPS Pin"
                        />

                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            type="tel"
                            required
                            value={contactPhone}
                            onChange={(e) => setContactPhone(e.target.value)}
                            placeholder="Contact Mobile Number *"
                            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={orderNotes}
                            onChange={(e) => setOrderNotes(e.target.value)}
                            placeholder="Delivery instructions (optional)"
                            className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("cod")}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold ${
                              paymentMethod === "cod"
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-zinc-200 bg-white text-zinc-600"
                            }`}
                          >
                            <Banknote className="h-4 w-4 text-blue-600" />
                            Cash on Delivery
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("online")}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold ${
                              paymentMethod === "online"
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-zinc-200 bg-white text-zinc-600"
                            }`}
                          >
                            <CreditCard className="h-4 w-4 text-blue-600" />
                            Pay Online
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
                        <p className="font-bold">
                          Customer Authentication Required
                        </p>
                        <p className="mt-1 text-blue-800">
                          Sign in or create a free customer account to place
                          your order, receive PDF invoices, and get your 4-digit
                          Delivery OTP.
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {cart.length > 0 && (
                <div className="border-t border-zinc-200 bg-slate-50 p-5">
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-zinc-600">
                      <span>Subtotal + GST</span>
                      <span>
                        ₹
                        {round2(
                          cartSummary.subtotal + cartSummary.taxTotal
                        ).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Shipping</span>
                      <span>
                        {cartSummary.shippingFee > 0
                          ? `₹${cartSummary.shippingFee}`
                          : "Free"}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-extrabold text-zinc-950">
                      <span>Total</span>
                      <span>
                        ₹{cartSummary.grandTotal.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>

                  {isCustomerSignedIn ? (
                    <button
                      type="submit"
                      form="storefront-checkout-form"
                      disabled={checkingOut}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {checkingOut ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          Place Order · ₹
                          {cartSummary.grandTotal.toLocaleString("en-IN")}
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRequestCheckout}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Sign In / Register to Checkout
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Service Booking Modal */}
      <AnimatePresence>
        {bookingService && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setBookingService(null)}
              className="fixed inset-0 bg-zinc-950/45 backdrop-blur-[2px]"
            />
            <motion.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onSubmit={handleSubmitServiceBooking}
              className="relative z-10 flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-zinc-100 px-6 py-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Book Service · {business.name}
                  </p>
                  <h2 className="mt-0.5 text-lg font-extrabold text-zinc-950">
                    {bookingService.title} — ₹
                    {bookingService.price.toLocaleString("en-IN")}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingService(null)}
                  className="rounded-xl border border-zinc-200 p-2 text-zinc-500 hover:bg-zinc-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {bookingError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700">
                      Preferred Date *
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        type="date"
                        required
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-xs focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-700">
                      Preferred Time Slot *
                    </label>
                    <input
                      type="text"
                      required
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      placeholder="e.g., 10:00 AM - 12:00 PM"
                      className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                <AddressLocationPicker
                  value={address}
                  onChange={setAddress}
                  title="Service Visit Address"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Contact Mobile Number *"
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    placeholder="Describe the issue (optional)"
                    className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-zinc-100 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setBookingService(null)}
                  className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {bookingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Booking
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Inline Customer Authentication Gate Modal */}
      <AnimatePresence>
        {authModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAuthModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Customer Verification
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold text-zinc-950">
                    {authOtpStage
                      ? "Verify Your Email"
                      : authTab === "signin"
                      ? `Sign in to ${business.name}`
                      : `Create a Customer Account`}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500">
                    Required to book services, order products, receive invoices,
                    and track deliveries.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(false)}
                  className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {viewer.authenticated && viewer.role !== "customer" && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  You are currently signed in as{" "}
                  <strong className="uppercase">
                    {viewer.role?.replace(/_/g, " ")}
                  </strong>
                  . Sign in with a Customer account below to place bookings or
                  orders.
                </div>
              )}

              {!authOtpStage && (
                <div className="mt-5 grid grid-cols-2 rounded-xl border border-zinc-200 bg-slate-50 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("signin");
                      setAuthError("");
                    }}
                    className={`rounded-lg py-2 ${
                      authTab === "signin"
                        ? "bg-white text-zinc-950 shadow-2xs"
                        : "text-zinc-500"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab("signup");
                      setAuthError("");
                    }}
                    className={`rounded-lg py-2 ${
                      authTab === "signup"
                        ? "bg-white text-zinc-950 shadow-2xs"
                        : "text-zinc-500"
                    }`}
                  >
                    New Customer
                  </button>
                </div>
              )}

              {authError && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              {authInfo && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{authInfo}</span>
                </div>
              )}

              {authOtpStage ? (
                <form
                  onSubmit={handleInlineVerifyOtp}
                  className="mt-5 space-y-4"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={authOtpCode}
                    onChange={(e) =>
                      setAuthOtpCode(
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    placeholder="• • • • • •"
                    className="w-full rounded-xl border border-zinc-300 py-3 text-center font-mono text-lg font-bold tracking-[0.45em] focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authBusy || authOtpCode.length < 6}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {authBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <KeyRound className="h-4 w-4" />
                        Verify &amp; Continue
                      </>
                    )}
                  </button>
                </form>
              ) : authTab === "signin" ? (
                <form onSubmit={handleInlineSignIn} className="mt-5 space-y-3.5">
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="Email Address"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type={showAuthPassword ? "text" : "password"}
                      required
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
                    >
                      {showAuthPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Sign In &amp; Continue
                  </button>
                </form>
              ) : (
                <form onSubmit={handleInlineSignUp} className="mt-5 space-y-3">
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="Email Address *"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="tel"
                      required
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="10-Digit Mobile Number *"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type={showAuthPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Create Password (min 8 chars) *"
                      className="w-full rounded-xl border border-zinc-300 py-2.5 pl-9 pr-10 text-sm focus:border-blue-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAuthPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400"
                    >
                      {showAuthPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Account &amp; Send OTP
                  </button>
                </form>
              )}

              <p className="mt-4 text-center text-[11px] text-zinc-400">
                Or open full{" "}
                <Link
                  href={`/login?next=${encodeURIComponent(`/store/${business.slug}`)}`}
                  className="font-semibold text-blue-600 hover:underline"
                >
                  Login / Email OTP page
                </Link>
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

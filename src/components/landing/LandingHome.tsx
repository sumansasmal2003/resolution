"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  KeyRound,
  MapPin,
  Package,
  Paintbrush,
  Plug,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Wind,
  Wrench,
} from "lucide-react";
import { LandingNavbar } from "./LandingNavbar";
import { LandingFooter } from "./LandingFooter";

type SubCategoryEntry =
  | string
  | {
      _id?: string;
      id?: string;
      name?: string;
      title?: string;
      slug?: string;
    };

interface SectorItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  subCategories?: SubCategoryEntry[];
}

function getSubCategoryLabel(sub: SubCategoryEntry): string {
  if (typeof sub === "string") return sub;
  return sub.name || sub.title || sub.slug || "";
}

function getSubCategoryKey(
  sectorId: string,
  sub: SubCategoryEntry,
  index: number
): string {
  if (typeof sub === "string") return `${sectorId}-${sub}-${index}`;
  const identifier = sub._id || sub.id || sub.slug || sub.name || sub.title || "item";
  return `${sectorId}-${identifier}-${index}`;
}

const ROTATING_SERVICES = [
  "AC Servicing & Repair",
  "Home & Office Painting",
  "Electrical Diagnostics",
  "Plumbing & Fixtures",
  "Appliance Installation",
];

const FALLBACK_SECTORS: SectorItem[] = [
  {
    id: "ac-repair",
    name: "AC & Cooling",
    slug: "ac-repair",
    description:
      "Foam-jet servicing, gas refilling, PCB repair, and split/window installations.",
    subCategories: ["Split AC Service", "Gas Refill", "Installation"],
  },
  {
    id: "painting",
    name: "Interior & Exterior Painting",
    slug: "painting",
    description:
      "Site inspection, itemized wall-putty & emulsion quotes, and dust-free execution.",
    subCategories: ["Full Home", "Waterproofing", "Texture"],
  },
  {
    id: "electrical",
    name: "Electrical & Wiring",
    slug: "electrical",
    description:
      "MCB & switchgear upgrades, inverter setup, lighting, and fault troubleshooting.",
    subCategories: ["Wiring", "Inverter Setup", "Appliance Points"],
  },
  {
    id: "plumbing",
    name: "Plumbing & Sanitary",
    slug: "plumbing",
    description:
      "Leak detection, motor & tank fittings, bathroom fixtures, and pipeline repair.",
    subCategories: ["Leak Repair", "Motor Fitting", "Bath Fixtures"],
  },
  {
    id: "cleaning",
    name: "Deep Cleaning",
    slug: "cleaning",
    description:
      "Kitchen degreasing, bathroom sanitization, sofa shampooing, and move-in cleans.",
    subCategories: ["Full Home", "Kitchen", "Sofa & Carpet"],
  },
  {
    id: "parts",
    name: "Genuine Parts & Hardware",
    slug: "parts",
    description:
      "Order stabilizers, filters, paints, and spares directly from KYC-verified sellers.",
    subCategories: ["Stabilizers", "Filters", "Paints & Tools"],
  },
];

function getSectorIcon(slugOrName: string) {
  const key = slugOrName.toLowerCase();
  if (key.includes("ac") || key.includes("cool") || key.includes("hvac")) {
    return Wind;
  }
  if (key.includes("paint") || key.includes("decor")) return Paintbrush;
  if (key.includes("electr") || key.includes("wire") || key.includes("power")) {
    return Plug;
  }
  if (key.includes("clean") || key.includes("sanit")) return Sparkles;
  if (key.includes("part") || key.includes("product") || key.includes("store")) {
    return Package;
  }
  return Wrench;
}

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "100% KYC-Verified Providers",
    desc: "Every business is reviewed and verified before going live.",
  },
  {
    icon: KeyRound,
    title: "Start & Completion OTPs",
    desc: "Technicians verify arrival and completion with your private 4-digit codes.",
  },
  {
    icon: FileText,
    title: "Upfront Quote Approval",
    desc: "For custom jobs, work stays locked until you approve the itemized quote.",
  },
  {
    icon: Star,
    title: "Dual Verified Ratings",
    desc: "Rate both the service business and your assigned technician independently.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Search & Book in Seconds",
    description:
      "Filter KYC-verified providers by service sector and your pincode. Pick a transparent fixed-rate slot or request a site inspection.",
  },
  {
    step: "02",
    title: "Approve Quote & Verify with OTP",
    description:
      "For custom work, review and approve the itemized PDF quotation first. Share your Start OTP when your technician arrives.",
  },
  {
    step: "03",
    title: "Sign Off & Get Instant Tax Invoice",
    description:
      "Confirm completion with your Completion OTP. Receive an official, downloadable PDF tax invoice by email and rate your experience.",
  },
];

export function LandingHome() {
  const router = useRouter();
  const [wordIndex, setWordIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [pincode, setPincode] = useState("");
  const [sectors, setSectors] = useState<SectorItem[]>(FALLBACK_SECTORS);

  // Subtle hero keyword rotation
  useEffect(() => {
    const interval = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_SERVICES.length);
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  // Load live sectors from platform API (gracefully keeps defaults if empty/unseeded)
  useEffect(() => {
    let active = true;
    async function loadSectors() {
      try {
        const res = await fetch("/api/v1/sectors");
        const json = await res.json();
        if (
          active &&
          res.ok &&
          json.success &&
          Array.isArray(json.data?.sectors) &&
          json.data.sectors.length > 0
        ) {
          setSectors(json.data.sectors.slice(0, 6));
        }
      } catch {
        // retain clean default categories
      }
    }
    loadSectors();
    return () => {
      active = false;
    };
  }, []);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (pincode.trim()) params.set("pincode", pincode.trim());
    const qs = params.toString();
    router.push(qs ? `/customer?${qs}` : "/customer");
  }

  return (
    <div className="min-h-screen bg-white text-zinc-950">
      <LandingNavbar />

      <main>
        {/* HERO SECTION */}
        <section className="relative overflow-hidden border-b border-zinc-100 bg-gradient-to-b from-slate-50/90 via-white to-white">
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="grid items-center gap-14 lg:grid-cols-12">
              {/* Left Column: Oversized Headline + Search */}
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/80 px-4 py-1.5 text-xs font-semibold text-blue-700">
                  <ShieldCheck className="h-4 w-4" />
                  Verified Local Professionals · Transparent Pricing
                </div>

                <h1 className="mt-7 text-4xl font-extrabold leading-[1.08] tracking-tight text-zinc-950 sm:text-5xl lg:text-6xl">
                  Trusted experts for
                  <span className="mt-1.5 block h-[1.22em] overflow-hidden text-blue-600">
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={ROTATING_SERVICES[wordIndex]}
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -18 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="block"
                      >
                        {ROTATING_SERVICES[wordIndex]}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </h1>

                <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg">
                  Book KYC-verified local businesses, approve itemized
                  quotations before work starts, verify technicians with secure
                  OTPs, and order genuine spare parts—all in one place.
                </p>

                {/* Unified Search Bar */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="mt-9 rounded-2xl border border-zinc-200 bg-white p-2.5 shadow-lg shadow-zinc-200/50 sm:flex sm:items-center sm:gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="What service do you need? (e.g. Split AC, Painting)"
                      className="w-full rounded-xl py-3.5 pl-12 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none sm:text-base"
                    />
                  </div>

                  <div className="hidden h-8 w-px bg-zinc-200 sm:block" />

                  <div className="relative mt-2 border-t border-zinc-100 pt-2 sm:mt-0 sm:w-44 sm:border-t-0 sm:pt-0">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) =>
                        setPincode(e.target.value.replace(/\s+/g, "").slice(0, 10))
                      }
                      placeholder="Pincode"
                      className="w-full rounded-xl py-3.5 pl-10 pr-3 font-mono text-sm text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 sm:mt-0 sm:w-auto sm:text-base"
                  >
                    Find Pros
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>

                {/* Popular Quick Searches */}
                <div className="mt-5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-zinc-400">Popular:</span>
                  {["AC Service", "Full Home Painting", "Wiring Check", "Stabilizer"].map(
                    (term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() =>
                          router.push(`/customer?q=${encodeURIComponent(term)}`)
                        }
                        className="rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 font-medium text-zinc-600 transition-colors hover:border-blue-300 hover:text-blue-700"
                      >
                        {term}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Right Column: Clean Architectural Preview Card */}
              <div className="lg:col-span-5">
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: "easeOut" }}
                  className="rounded-3xl border border-zinc-200/90 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8"
                >
                  <div className="flex items-center justify-between border-b border-zinc-100 pb-5">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                        Live Service Protection
                      </span>
                      <h2 className="mt-1 text-lg font-bold text-zinc-950">
                        Split AC Foam-Jet Service
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      KYC Verified
                    </span>
                  </div>

                  {/* Clean Step Checklist Preview */}
                  <div className="mt-6 space-y-4">
                    <div className="flex items-center justify-between rounded-2xl border border-zinc-100 bg-zinc-50/80 p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-600 shadow-xs">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-zinc-900">
                            Quotation Approved
                          </p>
                          <p className="text-xs text-zinc-500">
                            Itemized GST breakdown locked upfront
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-zinc-950">
                        ₹699
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                          <KeyRound className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-blue-950">
                            Technician Start OTP
                          </p>
                          <p className="text-xs text-blue-700">
                            Share only when pro arrives at your door
                          </p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-extrabold tracking-widest text-blue-950 shadow-xs">
                        4829
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl border border-zinc-100 bg-zinc-50/80 p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-xs">
                          <CheckCircle2 className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-zinc-900">
                            Official PDF Tax Invoice
                          </p>
                          <p className="text-xs text-zinc-500">
                            Emailed automatically upon Completion OTP
                          </p>
                        </div>
                      </div>
                      <span className="rounded-md bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        30d Warranty
                      </span>
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>

            {/* Trust Pillars Strip */}
            <div className="mt-20 grid gap-6 border-t border-zinc-200/80 pt-12 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-blue-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-zinc-950">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CATEGORIES / SECTORS SECTION */}
        <section id="services" className="py-24 lg:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
                  Explore Categories
                </span>
                <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl">
                  Services & genuine parts across every sector
                </h2>
                <p className="mt-3 text-base text-zinc-500">
                  Choose a category to discover verified local businesses and
                  transparent rates in your pincode.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/customer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-semibold text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-50"
                >
                  All Services
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/customer/products"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                >
                  <Package className="h-4 w-4" />
                  Shop Storefront
                </Link>
              </div>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {sectors.map((sector) => {
                const Icon = getSectorIcon(sector.slug || sector.name);
                const isProductsCard = sector.slug === "parts";
                const href = isProductsCard
                  ? "/customer/products"
                  : `/customer?q=${encodeURIComponent(sector.name)}`;

                return (
                  <Link
                    key={sector.id}
                    href={href}
                    className="group flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-slate-200/60"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-zinc-900 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                          <Icon className="h-6 w-6" />
                        </div>
                        <ArrowRight className="h-5 w-5 text-zinc-300 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
                      </div>

                      <h3 className="mt-6 text-xl font-bold text-zinc-950">
                        {sector.name}
                      </h3>

                      {sector.description && (
                        <p className="mt-2.5 text-sm leading-relaxed text-zinc-500">
                          {sector.description}
                        </p>
                      )}
                    </div>

                                        {sector.subCategories && sector.subCategories.length > 0 && (
                      <div className="mt-6 flex flex-wrap gap-2 border-t border-zinc-100 pt-5">
                        {sector.subCategories.slice(0, 3).map((sub, idx) => {
                          const label = getSubCategoryLabel(sub);
                          if (!label) return null;
                          return (
                            <span
                              key={getSubCategoryKey(sector.id, sub, idx)}
                              className="rounded-lg bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-600"
                            >
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    )}

                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS SECTION */}
        <section
          id="how-it-works"
          className="border-y border-zinc-200/80 bg-slate-50/70 py-24 lg:py-32"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-blue-600">
                Simple & Accountable
              </span>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl">
                How ServiceHub protects every booking
              </h2>
              <p className="mt-4 text-base text-zinc-500">
                Zero surprise billing, verified doorstep arrival, and permanent
                invoice records from start to finish.
              </p>
            </div>

            <div className="mt-16 grid gap-8 lg:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-zinc-200/90 bg-white p-8"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 font-mono text-sm font-extrabold text-blue-600">
                    {item.step}
                  </span>
                  <h3 className="mt-6 text-xl font-bold text-zinc-950">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* TWO-COLUMN ECOSYSTEM SECTION (CUSTOMERS vs BUSINESSES) */}
        <section id="for-businesses" className="py-24 lg:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid gap-8 lg:grid-cols-2">
              {/* For Customers */}
              <div className="flex flex-col justify-between rounded-3xl border border-zinc-200 bg-white p-8 sm:p-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1 text-xs font-bold text-blue-700">
                    For Homeowners & Teams
                  </span>
                  <h3 className="mt-5 text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
                    Book reliable services & shop parts with confidence
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
                    Everything stays tracked inside your Customer Portal—from
                    live technician chat to multi-seller order delivery and PDF
                    tax receipts.
                  </p>

                  <ul className="mt-7 space-y-3.5 text-sm text-zinc-700">
                    {[
                      "Instant pincode matching with KYC-verified businesses",
                      "Approve or request revisions on itemized quotations online",
                      "Live booking progress stepper & direct technician chat",
                      "Multi-vendor cart with genuine spare parts & tracking",
                    ].map((point) => (
                      <li key={point} className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-9 flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                  >
                    Create Free Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login?next=/customer"
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 px-6 py-3.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50"
                  >
                    Customer Sign In
                  </Link>
                </div>
              </div>

              {/* For Businesses */}
              <div className="flex flex-col justify-between rounded-3xl border border-zinc-200 bg-slate-50/80 p-8 sm:p-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1 text-xs font-bold text-white">
                    <Building2 className="h-3.5 w-3.5" />
                    For Service Businesses
                  </span>
                  <h3 className="mt-5 text-2xl font-extrabold tracking-tight text-zinc-950 sm:text-3xl">
                    Run your entire service & parts operation from one hub
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
                    Launch multi-sector storefronts, dispatch field technicians,
                    manage private CRM clients, send PDF quotations & invoices,
                    and withdraw earnings via UPI or bank transfer.
                  </p>

                  <ul className="mt-7 space-y-3.5 text-sm text-zinc-700">
                    {[
                      "Multi-business workspace switcher with private CRM & billing",
                      "Onboard technicians with automated payouts & OTP job tracking",
                      "1-click Quotation → Tax Invoice conversion with PDF emails",
                      "Built-in product inventory, low-stock alerts & UPI payouts",
                    ].map((point) => (
                      <li key={point} className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-zinc-900" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-9 flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/register?role=business_owner"
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-800"
                  >
                    Register Your Business
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login?next=/business"
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-6 py-3.5 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50"
                  >
                    Business Sign In
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA BANNER */}
        <section className="pb-24 lg:pb-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="rounded-3xl border border-blue-200/80 bg-blue-600 px-8 py-14 text-center text-white sm:px-14 sm:py-16">
              <h2 className="mx-auto max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
                Ready to experience accountable local service?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base text-blue-100">
                Join customers booking verified pros and businesses scaling
                their operations on ServiceHub.
              </p>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                <Link
                  href="/customer"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-bold text-blue-700 transition-colors hover:bg-blue-50 sm:text-base"
                >
                  Browse Services
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register?role=business_owner"
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-400 bg-blue-700/60 px-7 py-3.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 sm:text-base"
                >
                  List Your Business
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

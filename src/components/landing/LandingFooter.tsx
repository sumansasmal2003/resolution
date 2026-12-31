"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Layers } from "lucide-react";

export function LandingFooter() {
  const [year, setYear] = useState(2026);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <footer className="border-t border-zinc-200 bg-zinc-50/70">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Layers className="h-4 w-4" />
              </div>
              <span className="text-lg font-extrabold tracking-tight text-zinc-950">
                ServiceHub
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-500">
              Verified home and commercial services paired with transparent
              quotations, genuine spare parts, and instant tax invoicing.
            </p>
          </div>

          {/* Marketplace */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Marketplace
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-zinc-600">
              <li>
                <Link href="/customer" className="hover:text-blue-600">
                  Explore Services
                </Link>
              </li>
              <li>
                <Link href="/customer/products" className="hover:text-blue-600">
                  Shop Genuine Parts
                </Link>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-blue-600">
                  OTP Protection
                </a>
              </li>
              <li>
                <Link href="/register" className="hover:text-blue-600">
                  Create Customer Account
                </Link>
              </li>
            </ul>
          </div>

          {/* For Partners */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              For Partners
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-zinc-600">
              <li>
                <Link
                  href="/register?role=business_owner"
                  className="hover:text-blue-600"
                >
                  Register Your Business
                </Link>
              </li>
              <li>
                <Link
                  href="/login?next=/business"
                  className="hover:text-blue-600"
                >
                  Business Hub Login
                </Link>
              </li>
              <li>
                <Link
                  href="/login?next=/technician"
                  className="hover:text-blue-600"
                >
                  Technician Portal Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Portals */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
              Quick Portal Access
            </h3>
            <div className="mt-4 flex flex-col gap-2.5 text-sm">
              <Link
                href="/login?next=/customer"
                className="text-zinc-600 hover:text-blue-600"
              >
                Customer Portal →
              </Link>
              <Link
                href="/login?next=/business"
                className="text-zinc-600 hover:text-blue-600"
              >
                Business Owner Console →
              </Link>
              <Link
                href="/login?next=/technician"
                className="text-zinc-600 hover:text-blue-600"
              >
                Field Technician App →
              </Link>
              <Link
                href="/login?next=/admin"
                className="text-zinc-400 hover:text-zinc-700"
              >
                Platform Admin
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-zinc-200 pt-8 text-xs text-zinc-500 sm:flex-row">
          <p>© {year} ServiceHub. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span>KYC-Verified Providers</span>
            <span>OTP-Secured Visits</span>
            <span>GST-Ready Billing</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

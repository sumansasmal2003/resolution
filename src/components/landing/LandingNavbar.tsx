"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from "lucide-react";

const NAV_LINKS = [
  { label: "Services", href: "#services" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Businesses", href: "#for-businesses" },
];

interface ActiveSessionInfo {
  name: string;
  email: string;
  portalLabel: string;
  redirectTo: string;
}

export function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionUser, setSessionUser] = useState<ActiveSessionInfo | null>(
    null
  );
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const res = await fetch("/api/v1/auth/me", { cache: "no-store" });
        const json = await res.json();
        if (active && res.ok && json.success && json.data?.authenticated) {
          setSessionUser({
            name: json.data.user.name,
            email: json.data.user.email,
            portalLabel: json.data.portalLabel || "Dashboard",
            redirectTo: json.data.redirectTo || "/customer",
          });
        }
      } catch {
        // Treat as logged out on transient error
      } finally {
        if (active) setAuthChecked(true);
      }
    }

    checkSession();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
      setSessionUser(null);
      setMobileOpen(false);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Layers className="h-5 w-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-zinc-950">
            ServiceHub
          </span>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden items-center gap-9 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950"
            >
              {item.label}
            </a>
          ))}
          <Link
            href="/customer/products"
            className="text-sm font-medium text-zinc-600 transition-colors hover:text-zinc-950"
          >
            Shop Parts
          </Link>
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {!authChecked ? (
            <div className="h-10 w-44 animate-pulse rounded-xl bg-zinc-100" />
          ) : sessionUser ? (
            <>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm font-semibold text-zinc-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
              <Link
                href={sessionUser.redirectTo}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <LayoutDashboard className="h-4 w-4" />
                {sessionUser.portalLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-xl border border-zinc-200 p-2.5 text-zinc-700 hover:bg-zinc-50 md:hidden"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile Dropdown */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-t border-zinc-200 bg-white md:hidden"
          >
            <div className="space-y-1 px-5 py-5">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
                >
                  {item.label}
                </a>
              ))}
              <Link
                href="/customer/products"
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
              >
                Shop Parts
              </Link>

              <div className="mt-4 border-t border-zinc-100 pt-4">
                {sessionUser ? (
                  <div className="space-y-2.5">
                    <Link
                      href={sessionUser.redirectTo}
                      onClick={() => setMobileOpen(false)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Open {sessionUser.portalLabel}
                    </Link>
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={handleSignOut}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-red-50 hover:text-red-600"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out ({sessionUser.name})
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-zinc-200 py-2.5 text-center text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl bg-blue-600 py-2.5 text-center text-sm font-semibold text-white hover:bg-blue-700"
                    >
                      Get Started
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

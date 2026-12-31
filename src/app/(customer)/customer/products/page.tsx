"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import {
  AnimatedDropdown,
  type DropdownOption,
} from "@/components/ui/AnimatedDropdown";
import {
  AddressLocationPicker,
  type ShippingAddressValue,
} from "@/components/location/AddressLocationPicker";

interface StoreProduct {
  id: string;
  title: string;
  sku: string;
  category: string;
  brand: string;
  description: string;
  price: number;
  compareAtPrice: number;
  taxRate: number;
  stockQty: number;
  unit: string;
  imageUrl: string;
  warrantyMonths: number;
  shippingFee: number;
  sector: { id: string; name: string } | null;
  business: {
    id: string;
    name: string;
    city: string;
    state: string;
    servicePincodes: string[];
  } | null;
}

interface CartEntry {
  product: StoreProduct;
  quantity: number;
}

const CART_STORAGE_KEY = "servicehub_cart_v1";

const EMPTY_SHIPPING: ShippingAddressValue = {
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

export default function CustomerProductsStorefrontPage() {
  const router = useRouter();

  const [sectorOptions, setSectorOptions] = useState<DropdownOption[]>([
    { value: "all", label: "All Sectors" },
  ]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState("");
  const [sectorId, setSectorId] = useState("all");
  const [pincode, setPincode] = useState("");

  // Cart & Drawer State
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout Form
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">("cod");
  const [customerPhone, setCustomerPhone] = useState("");
  const [shipping, setShipping] =
    useState<ShippingAddressValue>(EMPTY_SHIPPING);
  const [customerNotes, setCustomerNotes] = useState("");
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  // Hydrate persisted cart
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setCartHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart, cartHydrated]);

  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const [secRes, meRes] = await Promise.all([
          fetch("/api/v1/sectors"),
          fetch("/api/v1/auth/me", { cache: "no-store" }),
        ]);
        const [secJson, meJson] = await Promise.all([
          secRes.json(),
          meRes.json(),
        ]);

        if (active && secRes.ok && secJson.success) {
          setSectorOptions([
            { value: "all", label: "All Sectors" },
            ...secJson.data.sectors.map((s: { id: string; name: string }) => ({
              value: s.id,
              label: s.name,
            })),
          ]);
        }

        if (active && meRes.ok && meJson.success && meJson.data?.user?.phone) {
          setCustomerPhone((prev) => prev || meJson.data.user.phone);
        }
      } catch {
        // non-blocking
      }
    }
    loadMeta();
    return () => {
      active = false;
    };
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (sectorId !== "all") params.set("sectorId", sectorId);
      if (pincode.trim()) params.set("pincode", pincode.trim());

      const res = await fetch(
        `/api/v1/marketplace/products?${params.toString()}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setProducts(json.data.products || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q, sectorId, pincode]);

  useEffect(() => {
    const timer = setTimeout(fetchProducts, 250);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  function addToCart(product: StoreProduct) {
    if (product.stockQty <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id);
      if (idx >= 0) {
        const nextQty = Math.min(product.stockQty, prev[idx].quantity + 1);
        return prev.map((c, i) =>
          i === idx ? { product, quantity: nextQty } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function adjustCartQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((entry) => {
          if (entry.product.id !== productId) return entry;
          const next = Math.min(entry.product.stockQty, entry.quantity + delta);
          return { ...entry, quantity: next };
        })
        .filter((entry) => entry.quantity > 0)
    );
  }

  function removeCartItem(productId: string) {
    setCart((prev) => prev.filter((e) => e.product.id !== productId));
  }

  // Group cart items by seller to preview multi-vendor split checkout
  const vendorGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        businessId: string;
        businessName: string;
        entries: CartEntry[];
        subtotal: number;
        taxTotal: number;
        shippingFee: number;
      }
    >();

    for (const entry of cart) {
      const bId = entry.product.business?.id ?? "unknown";
      const bName = entry.product.business?.name ?? "Seller";
      const existing = map.get(bId) ?? {
        businessId: bId,
        businessName: bName,
        entries: [],
        subtotal: 0,
        taxTotal: 0,
        shippingFee: 0,
      };
      const base = round2(entry.product.price * entry.quantity);
      const tax = round2((base * entry.product.taxRate) / 100);
      existing.entries.push(entry);
      existing.subtotal = round2(existing.subtotal + base);
      existing.taxTotal = round2(existing.taxTotal + tax);
      existing.shippingFee = Math.max(
        existing.shippingFee,
        entry.product.shippingFee || 0
      );
      map.set(bId, existing);
    }

    return Array.from(map.values());
  }, [cart]);

  const totalCartItems = cart.reduce((sum, e) => sum + e.quantity, 0);
  const cartSubtotal = round2(
    vendorGroups.reduce((sum, g) => sum + g.subtotal, 0)
  );
  const cartTax = round2(vendorGroups.reduce((sum, g) => sum + g.taxTotal, 0));
  const cartShipping = round2(
    vendorGroups.reduce((sum, g) => sum + g.shippingFee, 0)
  );
  const cartGrandTotal = round2(cartSubtotal + cartTax + cartShipping);

  async function handleCheckout(e: FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;

    setCheckoutError("");

    if (customerPhone.trim().length < 7) {
      setCheckoutError("Enter a valid contact phone number for delivery.");
      return;
    }

    if (
      shipping.line1.trim().length < 3 ||
      shipping.city.trim().length < 2 ||
      shipping.state.trim().length < 2 ||
      shipping.pincode.trim().length < 4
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
          items: cart.map((entry) => ({
            productId: entry.product.id,
            quantity: entry.quantity,
          })),
          paymentMethod,
          customerPhone: customerPhone.trim(),
          customerNotes: customerNotes.trim(),
          shippingAddress: {
            line1: shipping.line1.trim(),
            line2: shipping.line2.trim(),
            city: shipping.city.trim(),
            state: shipping.state.trim(),
            pincode: shipping.pincode.trim(),
          },
          shippingLatitude: shipping.latitude,
          shippingLongitude: shipping.longitude,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const firstErr = json.errors
          ? Object.values(json.errors as Record<string, string[]>).flat()[0]
          : null;
        setCheckoutError(firstErr || json.message || "Checkout failed.");
        return;
      }

      setCart([]);
      setCustomerNotes("");
      setCartOpen(false);
      router.push(
        `/customer/orders?placed=${encodeURIComponent(json.data.orderGroupId)}`
      );
    } catch {
      setCheckoutError("Network error while placing order.");
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Shop Verified Products
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Order genuine spare parts, paints, stabilizers, and hardware with
            GPS-matched hyperlocal delivery and automatic tax invoices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/customer/orders"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <Truck className="h-3.5 w-3.5 text-blue-600" />
            My Orders
          </Link>

          <button
            type="button"
            onClick={() => {
              setCheckoutError("");
              setCartOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <ShoppingCart className="h-4 w-4" />
            Cart
            <span className="rounded-full bg-blue-500 px-2 py-0.5 text-xs font-bold">
              {totalCartItems}
            </span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search stabilizers, paints, filters..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <AnimatedDropdown
          options={sectorOptions}
          value={sectorId}
          onChange={setSectorId}
        />

        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\s+/g, ""))}
            placeholder="Filter by seller pincode"
            className="w-full rounded-lg border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-zinc-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
          Loading marketplace catalog...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <Package className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
          <p className="text-sm font-semibold text-zinc-800">
            No products match your search
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Try clearing your filters. Only in-stock products from Admin-verified
            businesses appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((prod) => {
            const inCart = cart.find((c) => c.product.id === prod.id);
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
                    <div className="flex h-32 items-center justify-center border-b border-zinc-100 bg-zinc-50 text-zinc-300">
                      <Package className="h-10 w-10" />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                        {prod.sector?.name || prod.category || "General"}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {prod.stockQty} in stock
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-base font-bold text-zinc-950">
                      {prod.title}
                    </h3>

                    {prod.business && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                        <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                        {prod.business.name} · {prod.business.city}
                      </p>
                    )}

                    {prod.description && (
                      <p className="mt-2 line-clamp-2 text-xs text-zinc-600">
                        {prod.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-zinc-500">
                      {prod.warrantyMonths > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {prod.warrantyMonths}m warranty
                        </span>
                      )}
                      <span>
                        {prod.shippingFee > 0
                          ? `₹${prod.shippingFee} shipping`
                          : "Free shipping"}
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
                    <div className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1">
                      <button
                        type="button"
                        onClick={() => adjustCartQty(prod.id, -1)}
                        className="rounded p-1 text-blue-700 hover:bg-blue-100"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[20px] text-center text-xs font-bold text-blue-950">
                        {inCart.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={inCart.quantity >= prod.stockQty}
                        onClick={() => adjustCartQty(prod.id, 1)}
                        className="rounded p-1 text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={prod.stockQty <= 0}
                      onClick={() => addToCart(prod)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add to Cart
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-Vendor Cart & Smart GPS Location Checkout Drawer */}
      <AnimatePresence>
        {cartOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.22 }}
              className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-zinc-950">
                    Shopping Cart ({totalCartItems})
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {vendorGroups.length > 1
                      ? `Split automatically across ${vendorGroups.length} sellers`
                      : "Pin your exact GPS location for smart nearby rider matching."}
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
                  <div className="py-16 text-center text-sm text-zinc-500">
                    Your cart is empty. Add products from the storefront to
                    check out.
                  </div>
                ) : (
                  <>
                    {/* Items grouped by vendor */}
                    <div className="space-y-4">
                      {vendorGroups.map((group) => (
                        <div
                          key={group.businessId}
                          className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5"
                        >
                          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-zinc-800">
                            <Building2 className="h-3.5 w-3.5 text-blue-600" />
                            Seller: {group.businessName}
                          </p>
                          <div className="space-y-2.5">
                            {group.entries.map(({ product, quantity }) => (
                              <div
                                key={product.id}
                                className="flex items-center justify-between gap-3 rounded-lg bg-white p-2.5 text-xs"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold text-zinc-900">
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
                                    onClick={() =>
                                      adjustCartQty(product.id, -1)
                                    }
                                    className="rounded border border-zinc-200 p-1 hover:bg-zinc-50"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="w-5 text-center font-bold">
                                    {quantity}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={quantity >= product.stockQty}
                                    onClick={() => adjustCartQty(product.id, 1)}
                                    className="rounded border border-zinc-200 p-1 hover:bg-zinc-50 disabled:opacity-40"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeCartItem(product.id)}
                                    className="ml-1 text-red-500 hover:text-red-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Checkout Form with Smart Location Picker */}
                    <form
                      id="checkout-form"
                      onSubmit={handleCheckout}
                      className="space-y-4 border-t border-zinc-200 pt-4"
                    >
                      {checkoutError && (
                        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{checkoutError}</span>
                        </div>
                      )}

                      <AddressLocationPicker
                        value={shipping}
                        onChange={setShipping}
                        title="Shipping Address & Exact GPS Pin"
                      />

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-700">
                            Delivery Phone Number *
                          </label>
                          <div className="relative">
                            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                            <input
                              type="tel"
                              required
                              value={customerPhone}
                              onChange={(e) => setCustomerPhone(e.target.value)}
                              placeholder="10-digit mobile number"
                              className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-xs text-zinc-950 focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-zinc-700">
                            Delivery Notes (Optional)
                          </label>
                          <input
                            type="text"
                            value={customerNotes}
                            onChange={(e) => setCustomerNotes(e.target.value)}
                            placeholder="Gate code, call on arrival..."
                            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-xs text-zinc-950 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <p className="mb-2 text-xs font-semibold text-zinc-700">
                          Payment Method
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("cod")}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold ${
                              paymentMethod === "cod"
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-zinc-200 bg-white text-zinc-600"
                            }`}
                          >
                            <Banknote className="h-4 w-4 shrink-0 text-blue-600" />
                            <div>
                              <p className="font-bold">Cash on Delivery</p>
                              <p className="text-[10px] font-normal text-zinc-500">
                                Pay rider on OTP handoff
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPaymentMethod("online")}
                            className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-semibold ${
                              paymentMethod === "online"
                                ? "border-blue-600 bg-blue-50 text-blue-800"
                                : "border-zinc-200 bg-white text-zinc-600"
                            }`}
                          >
                            <CreditCard className="h-4 w-4 shrink-0 text-blue-600" />
                            <div>
                              <p className="font-bold">Pay Online</p>
                              <p className="text-[10px] font-normal text-zinc-500">
                                Instant prepaid checkout
                              </p>
                            </div>
                          </button>
                        </div>
                      </div>
                    </form>
                  </>
                )}
              </div>

              {cart.length > 0 && (
                <div className="border-t border-zinc-200 bg-zinc-50 p-5">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-zinc-600">
                      <span>Subtotal</span>
                      <span>
                        ₹
                        {cartSubtotal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Estimated GST</span>
                      <span>
                        ₹
                        {cartTax.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>Shipping</span>
                      <span>
                        {cartShipping > 0
                          ? `₹${cartShipping.toLocaleString("en-IN")}`
                          : "Free"}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-extrabold text-zinc-950">
                      <span>Total Payable</span>
                      <span>
                        ₹
                        {cartGrandTotal.toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={checkingOut}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {checkingOut ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Placing Order...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Place Order ({vendorGroups.length} Seller
                        {vendorGroups.length === 1 ? "" : "s"})
                      </>
                    )}
                  </button>
                </div>
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

"use client";

import { LedgerBoard } from "@/components/ledger/LedgerBoard";
import type { DropdownOption } from "@/components/ui/AnimatedDropdown";

const DELIVERY_CATEGORIES: DropdownOption[] = [
  { value: "all", label: "All Categories" },
  { value: "delivery_order_earning", label: "Delivery Drop Earnings" },
  { value: "payout_withdrawal", label: "Payout Withdrawals" },
];

export default function DeliveryPartnerLedgerPage() {
  return (
    <LedgerBoard
      endpoint="/api/v1/delivery/ledger"
      title="Delivery Partner Earnings Ledger"
      subtitle="View per-delivery payouts, distance drops, withdrawals, and your running wallet balance."
      mode="delivery_partner"
      categoryOptions={DELIVERY_CATEGORIES}
    />
  );
}

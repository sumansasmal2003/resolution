"use client";

import { useParams } from "next/navigation";
import { LedgerBoard } from "@/components/ledger/LedgerBoard";
import type { DropdownOption } from "@/components/ui/AnimatedDropdown";

const BUSINESS_CATEGORIES: DropdownOption[] = [
  { value: "all", label: "All Categories" },
  { value: "product_order_revenue", label: "Product Orders" },
  { value: "service_booking_revenue", label: "Service Bookings" },
  { value: "direct_invoice_revenue", label: "Direct Invoices" },
  { value: "payout_withdrawal", label: "Payout Withdrawals" },
];

export default function BusinessLedgerPage() {
  const params = useParams<{ businessId: string }>();

  return (
    <LedgerBoard
      endpoint={`/api/v1/business/${params.businessId}/ledger`}
      title="Business Revenue & Earnings Ledger"
      subtitle="Audit every product sale, service booking, platform commission, fleet payout deduction, and withdrawal."
      mode="business"
      categoryOptions={BUSINESS_CATEGORIES}
    />
  );
}

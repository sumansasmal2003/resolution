"use client";

import { LedgerBoard } from "@/components/ledger/LedgerBoard";
import type { DropdownOption } from "@/components/ui/AnimatedDropdown";

const TECHNICIAN_CATEGORIES: DropdownOption[] = [
  { value: "all", label: "All Categories" },
  { value: "technician_job_earning", label: "Completed Job Earnings" },
  { value: "payout_withdrawal", label: "Payout Withdrawals" },
];

export default function TechnicianLedgerPage() {
  return (
    <LedgerBoard
      endpoint="/api/v1/technician/ledger"
      title="Technician Earnings Ledger"
      subtitle="Track every completed service job credit, payout withdrawal, and running wallet balance."
      mode="technician"
      categoryOptions={TECHNICIAN_CATEGORIES}
    />
  );
}

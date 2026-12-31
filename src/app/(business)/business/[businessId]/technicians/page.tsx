"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Power,
  UserPlus,
  Wrench,
} from "lucide-react";
import { AnimatedDropdown } from "@/components/ui/AnimatedDropdown";

interface TechnicianRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  skills: string[];
  payoutType: "fixed_per_job" | "commission_percent" | "salaried";
  payoutValue: number;
  availabilityStatus: "available" | "on_job" | "offline";
  totalJobsCompleted: number;
  walletBalance: number;
  isActive: boolean;
}

const PAYOUT_OPTIONS = [
  { value: "fixed_per_job", label: "Fixed Fee per Job (₹)" },
  { value: "commission_percent", label: "Commission per Job (%)" },
  { value: "salaried", label: "Monthly Salaried (₹)" },
];

export default function BusinessTechniciansPage() {
  const params = useParams<{ businessId: string }>();
  const businessId = params.businessId;

  const [technicians, setTechnicians] = useState<TechnicianRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Onboarding Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [designation, setDesignation] = useState("Senior Technician");
  const [skillsInput, setSkillsInput] = useState("");
  const [payoutType, setPayoutType] = useState("fixed_per_job");
  const [payoutValue, setPayoutValue] = useState("300");
  const [password, setPassword] = useState("");

  const fetchTechnicians = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/business/${businessId}/technicians`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load technicians.");
        return;
      }
      setTechnicians(json.data.technicians);
    } catch {
      setError("Network error while loading technicians.");
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    if (businessId) fetchTechnicians();
  }, [businessId, fetchTechnicians]);

  async function handleOnboard(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    const skills = skillsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch(`/api/v1/business/${businessId}/technicians`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          designation,
          skills,
          payoutType,
          payoutValue: Number(payoutValue),
          password,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Failed to onboard technician.");
        return;
      }

      const devInfo = json.data.devPassword
        ? ` (Dev temp password: ${json.data.devPassword})`
        : "";
      setNotice(`${json.data.message}${devInfo}`);
      setName("");
      setEmail("");
      setPhone("");
      setSkillsInput("");
      setPassword("");
      await fetchTechnicians();
    } catch {
      setError("Network error while onboarding technician.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAction(
    techId: string,
    payload: { isActive?: boolean; resetPassword?: boolean }
  ) {
    setBusyId(techId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(
        `/api/v1/business/${businessId}/technicians/${techId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Action failed.");
        return;
      }
      const devInfo = json.data.devPassword
        ? ` (Dev new password: ${json.data.devPassword})`
        : "";
      setNotice(`${json.data.message}${devInfo}`);
      await fetchTechnicians();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Technicians & Field Team
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Onboard technicians directly into this business. Their login email and password are sent automatically via email.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Onboard Technician Form */}
      <form
        onSubmit={handleOnboard}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-950">
          <UserPlus className="h-4 w-4 text-blue-600" />
          Onboard New Technician
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rahul Das"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rahul.tech@example.com"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 00001"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Designation
            </label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="Split AC Specialist"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Skills (comma separated)
            </label>
            <input
              type="text"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="Split AC Servicing, Gas Refill, PCB Diagnostics"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <AnimatedDropdown
            label="Payout Model"
            options={PAYOUT_OPTIONS}
            value={payoutType}
            onChange={setPayoutType}
          />

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Payout Rate ({payoutType === "commission_percent" ? "%" : "₹"})
            </label>
            <input
              type="number"
              min={0}
              required
              value={payoutValue}
              onChange={(e) => setPayoutValue(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Initial Password (Leave blank to auto-generate & email)
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Auto-generated strong password will be sent to technician's inbox"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Onboard & Email Login Credentials
          </button>
        </div>
      </form>

      {/* Technician Roster */}
      <div className="rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-4">
          <h2 className="text-sm font-bold text-zinc-950">
            Team Roster ({technicians.length})
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading technicians...
          </div>
        ) : technicians.length === 0 ? (
          <div className="p-12 text-center">
            <Wrench className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
            <p className="text-sm font-medium text-zinc-700">
              No technicians onboarded yet.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Add your first field technician above so you can assign service bookings to them.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {technicians.map((tech) => {
              const isBusy = busyId === tech.id;
              return (
                <div
                  key={tech.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-950">
                        {tech.name}
                      </span>
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700">
                        {tech.designation}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          tech.isActive
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-zinc-200 text-zinc-600"
                        }`}
                      >
                        {tech.isActive ? tech.availabilityStatus : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {tech.email} · {tech.phone} · Payout:{" "}
                      <strong className="text-zinc-700">
                        {tech.payoutType === "commission_percent"
                          ? `${tech.payoutValue}%`
                          : `₹${tech.payoutValue}`}{" "}
                        ({tech.payoutType.replace(/_/g, " ")})
                      </strong>
                    </p>
                    {tech.skills.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {tech.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleAction(tech.id, { resetPassword: true })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset & Email Password
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleAction(tech.id, { isActive: !tech.isActive })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                        tech.isActive
                          ? "border-red-200 text-red-600 hover:bg-red-50"
                          : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {tech.isActive ? "Deactivate" : "Reactivate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

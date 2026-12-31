"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  UserCheck,
  UserX,
} from "lucide-react";

type AdminPermission =
  | "manage_kyc"
  | "manage_sectors"
  | "manage_disputes"
  | "manage_payouts"
  | "manage_moderation";

const ALL_PERMISSIONS: Array<{ key: AdminPermission; label: string }> = [
  { key: "manage_kyc", label: "Business KYC" },
  { key: "manage_sectors", label: "Sectors & Categories" },
  { key: "manage_disputes", label: "Disputes" },
  { key: "manage_payouts", label: "Payouts" },
  { key: "manage_moderation", label: "Moderation" },
];

interface AdminRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "super_admin" | "admin";
  permissions: AdminPermission[];
  status: "active" | "suspended";
  lastLoginAt: string | null;
}

export default function AdminTeamPage() {
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // New Normal Admin Form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [permissions, setPermissions] = useState<AdminPermission[]>([
    "manage_kyc",
    "manage_sectors",
  ]);

  async function fetchAdmins() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/v1/admin/admins");
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to load admin team.");
        return;
      }
      setAdmins(json.data.admins);
    } catch {
      setError("Network error while loading admin team.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchAdmins();
  }, []);

  function toggleFormPermission(perm: AdminPermission) {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  }

  async function handleCreateAdmin(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    try {
      const res = await fetch("/api/v1/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password, permissions }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        setError(json.message || "Could not create Normal Admin.");
        return;
      }

      const devInfo = json.data.devPassword
        ? ` (Dev temp password: ${json.data.devPassword})`
        : "";
      setNotice(`Normal Admin created & credentials emailed.${devInfo}`);
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      await fetchAdmins();
    } catch {
      setError("Network error while creating admin.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateAdmin(
    adminId: string,
    payload: { permissions?: AdminPermission[]; status?: "active" | "suspended" }
  ) {
    setBusyId(adminId);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/v1/admin/admins/${adminId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to update admin.");
        return;
      }
      setNotice("Admin permissions/status updated.");
      await fetchAdmins();
    } catch {
      setError("Network error while updating admin.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
          Admin Team & Permissions
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Super Admin control: onboard Normal Admins and scope their operational permissions.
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

      {/* Create Normal Admin Form */}
      <form
        onSubmit={handleCreateAdmin}
        className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6"
      >
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-zinc-950">
          <Plus className="h-4 w-4 text-blue-600" />
          Add Normal Admin
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Operations Manager"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ops@servicehub.local"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Phone (Optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700">
              Password (Leave blank to auto-generate)
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Auto-generated & emailed"
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-zinc-700">
            Assign Permissions
          </p>
          <div className="flex flex-wrap gap-2">
            {ALL_PERMISSIONS.map((perm) => {
              const active = permissions.includes(perm.key);
              return (
                <button
                  key={perm.key}
                  type="button"
                  onClick={() => toggleFormPermission(perm.key)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
                  }`}
                >
                  {perm.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={saving || permissions.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Create & Email Credentials
          </button>
        </div>
      </form>

      {/* Admin List */}
      <div className="rounded-xl border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 px-5 py-4">
          <h2 className="text-sm font-bold text-zinc-950">Existing Administrators</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-10 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading admins...
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {admins.map((admin) => {
              const isSuper = admin.role === "super_admin";
              const isBusy = busyId === admin.id;
              return (
                <div
                  key={admin.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-950">
                        {admin.name}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          isSuper
                            ? "bg-blue-100 text-blue-700"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {isSuper ? "Super Admin" : "Normal Admin"}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                          admin.status === "active"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {admin.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500">{admin.email}</p>

                    {!isSuper && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {ALL_PERMISSIONS.map((perm) => {
                          const enabled = admin.permissions.includes(perm.key);
                          return (
                            <button
                              key={perm.key}
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                const next = enabled
                                  ? admin.permissions.filter((p) => p !== perm.key)
                                  : [...admin.permissions, perm.key];
                                if (next.length === 0) return;
                                handleUpdateAdmin(admin.id, { permissions: next });
                              }}
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                                enabled
                                  ? "border-blue-200 bg-blue-50 text-blue-700"
                                  : "border-zinc-200 bg-zinc-50 text-zinc-400 hover:text-zinc-700"
                              }`}
                            >
                              {perm.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    {isSuper ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                        <ShieldCheck className="h-4 w-4 text-blue-600" />
                        Unrestricted
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleUpdateAdmin(admin.id, {
                            status: admin.status === "active" ? "suspended" : "active",
                          })
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          admin.status === "active"
                            ? "border-red-200 bg-white text-red-600 hover:bg-red-50"
                            : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {admin.status === "active" ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            Suspend
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            Reactivate
                          </>
                        )}
                      </button>
                    )}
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

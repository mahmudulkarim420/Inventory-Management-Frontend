"use client";

import { useEffect, useState } from "react";
import { Users, Plus, Trash2, Phone, Mail, MapPin, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { ApiError } from "@/lib/api";
import { Customer, customerService } from "@/services/backend";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const fetchCustomers = () => {
    setLoading(true);
    customerService
      .getAll()
      .then((res) => {
        setError(null);
        setCustomers(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load customers.",
          auth: isAuth,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    customerService
      .getAll()
      .then((res) => {
        if (!active) return;
        setError(null);
        setCustomers(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load customers.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await customerService.create({
        name,
        phone,
        email: email || undefined,
        address: address || undefined,
      });
      setCustomers((prev) => [res.data, ...prev]);
      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setShowForm(false);
      setToast(`Added customer ${res.data.name}`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Failed to add customer");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customerService.remove(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setToast("Customer deleted");
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Delete requires OWNER role");
    }
  };

  return (
    <AppShell
      title="Customers"
      titleMuted="Directory"
      subtitle="Manage buyer accounts (/api/v1/customers)"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Customer</span>
        </button>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={fetchCustomers}
        />
      )}

      {toast && (
        <div className="flex items-center justify-between rounded-2xl bg-[#E7F4ED] px-4 py-2.5 text-[13px] font-medium text-[#0D7A47]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="gsap-bento-card bento-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Apex Computers"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Phone
            </label>
            <input
              type="text"
              required
              minLength={6}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+8801711000001"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@apex.com"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Dhaka"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2 text-sm outline-none focus:border-[#0D7A47]"
            />
          </div>
          <button
            type="submit"
            className="rounded-full bg-[#0D7A47] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            Save Customer
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {customers.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {loading ? "Loading customers..." : "No customers added yet."}
          </div>
        ) : (
          customers.map((c) => (
            <div
              key={c.id}
              className="gsap-bento-card bento-card p-5 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                  <Users className="h-4 w-4" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-[15px] font-semibold text-zinc-900">
                    {c.name}
                  </h3>
                  <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Phone className="h-3 w-3" />
                    <span>{c.phone}</span>
                  </p>
                  {c.email && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Mail className="h-3 w-3" />
                      <span>{c.email}</span>
                    </p>
                  )}
                  {c.address && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <MapPin className="h-3 w-3" />
                      <span>{c.address}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(c.id)}
                aria-label={`Delete ${c.name}`}
                className="rounded-full p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}

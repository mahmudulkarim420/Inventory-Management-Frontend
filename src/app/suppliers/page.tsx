"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Users, Plus, Trash2, Phone, Mail, MapPin } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  Supplier,
  supplierService,
} from "@/services/backend";

export default function SuppliersPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"suppliers" | "customers">("suppliers");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [supRes, cusRes] = await Promise.all([
        supplierService.getAll(),
        customerService.getAll(),
      ]);
      setSuppliers(Array.isArray(supRes.data) ? supRes.data : []);
      setCustomers(Array.isArray(cusRes.data) ? cusRes.data : []);
    } catch (err) {
      const isAuth = err instanceof ApiError && err.status === 401;
      setError({
        msg:
          err instanceof Error
            ? err.message
            : "Unable to load suppliers & customers.",
        auth: isAuth,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([supplierService.getAll(), customerService.getAll()])
      .then(([supRes, cusRes]) => {
        if (!active) return;
        setError(null);
        setSuppliers(Array.isArray(supRes.data) ? supRes.data : []);
        setCustomers(Array.isArray(cusRes.data) ? cusRes.data : []);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Unable to load suppliers & customers.",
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
      const payload = {
        name,
        phone,
        email: email || undefined,
        address: address || undefined,
      };
      if (tab === "suppliers") {
        const res = await supplierService.create(payload);
        setSuppliers((prev) => [res.data, ...prev]);
        toast.success(`Added supplier "${res.data.name}".`);
      } else {
        const res = await customerService.create(payload);
        setCustomers((prev) => [res.data, ...prev]);
        toast.success(`Added customer "${res.data.name}".`);
      }
      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setShowForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save contact.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (tab === "suppliers") {
        await supplierService.remove(id);
        setSuppliers((prev) => prev.filter((s) => s.id !== id));
        toast.success("Supplier deleted successfully.");
      } else {
        await customerService.remove(id);
        setCustomers((prev) => prev.filter((c) => c.id !== id));
        toast.success("Customer deleted successfully.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete requires OWNER role.");
    }
  };

  const activeList = tab === "suppliers" ? suppliers : customers;

  return (
    <AppShell
      title="Suppliers"
      titleMuted="& Customers"
      subtitle="Manage vendor contacts (/suppliers) and buyer accounts (/customers)"
      actions={
        <>
          <div className="flex rounded-full bg-white p-1 border border-zinc-200/80">
            <button
              type="button"
              onClick={() => setTab("suppliers")}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                tab === "suppliers"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Suppliers ({suppliers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("customers")}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium cursor-pointer transition-colors ${
                tab === "customers"
                  ? "bg-[#0D7A47] text-white"
                  : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Customers ({customers.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add {tab === "suppliers" ? "Supplier" : "Customer"}</span>
          </button>
        </>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void loadData()}
        />
      )}

      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={tab === "suppliers" ? "Add Supplier" : "Add Customer"}
        subtitle="Save contact details to the directory"
        icon={
          tab === "suppliers" ? (
            <Building2 className="h-4 w-4" />
          ) : (
            <Users className="h-4 w-4" />
          )
        }
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder="Global Tech Supply"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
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
                placeholder="+8801711000000"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@vendor.com"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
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
                placeholder="Dhaka, BD"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              Save Contact
            </button>
          </div>
        </form>
      </AnimatedModal>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {activeList.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {loading
              ? `Loading ${tab}...`
              : `No ${tab} found yet. Click 'Add' above to create one.`}
          </div>
        ) : (
          activeList.map((entry) => (
            <div
              key={entry.id}
              className="gsap-bento-card bento-card p-5 flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                  {tab === "suppliers" ? (
                    <Building2 className="h-4 w-4" />
                  ) : (
                    <Users className="h-4 w-4" />
                  )}
                </span>
                <div className="space-y-1">
                  <h3 className="text-[15px] font-semibold text-zinc-900">
                    {entry.name}
                  </h3>
                  <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Phone className="h-3 w-3" />
                    <span>{entry.phone}</span>
                  </p>
                  {entry.email && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Mail className="h-3 w-3" />
                      <span>{entry.email}</span>
                    </p>
                  )}
                  {entry.address && (
                    <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <MapPin className="h-3 w-3" />
                      <span>{entry.address}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDelete(entry.id)}
                aria-label={`Delete ${entry.name}`}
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

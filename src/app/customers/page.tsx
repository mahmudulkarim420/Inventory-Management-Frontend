"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Plus,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Search,
  RefreshCw,
  Pencil,
  Eye,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import {
  Customer,
  customerService,
  SaleInvoice,
} from "@/services/backend";

export default function CustomersPage() {
  const toast = useToast();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // Customer Sales History Inspector Modal (GET /customers/:id)
  const [inspectedCustomer, setInspectedCustomer] = useState<
    (Customer & { sales?: SaleInvoice[] }) | null
  >(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchCustomers = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await customerService.getAll(debouncedQuery || undefined);
        setError(null);
        setCustomers(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: err instanceof Error ? err.message : "Failed to load customers.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQuery]
  );

  useEffect(() => {
    let active = true;
    customerService
      .getAll(debouncedQuery || undefined)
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
  }, [debouncedQuery]);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setShowForm(true);
  };

  const openEditModal = (c: Customer) => {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone);
    setEmail(c.email || "");
    setAddress(c.address || "");
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name,
        phone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      };
      if (editingId) {
        const res = await customerService.update(editingId, payload);
        setCustomers((prev) =>
          prev.map((c) => (c.id === editingId ? res.data : c))
        );
        toast.success(`Updated customer "${res.data.name}".`);
      } else {
        const res = await customerService.create(payload);
        setCustomers((prev) => [res.data, ...prev]);
        toast.success(`Added customer "${res.data.name}".`);
      }
      setShowForm(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save customer."
      );
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await customerService.remove(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      toast.success("Customer deleted successfully.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Delete requires OWNER role."
      );
    }
  };

  const handleInspect = async (id: string) => {
    setInspectLoading(true);
    setInspectedCustomer(null);
    try {
      const res = await customerService.getById(id);
      setInspectedCustomer(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load customer history."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const withEmailCount = customers.filter((c) => Boolean(c.email)).length;

  return (
    <AppShell
      title="Customers"
      titleMuted="Directory"
      subtitle="Manage buyer accounts (/api/v1/customers)"
      actions={
        <>
          <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2 border border-zinc-200/80">
            <Search className="h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or phone..."
              className="w-36 sm:w-44 bg-transparent text-xs text-zinc-800 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void fetchCustomers(false)}
            aria-label="Refresh customers"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Customer</span>
          </button>
        </>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void fetchCustomers(false)}
        />
      )}

      {/* Dynamic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Total Customers
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold">
            <AnimatedNumber value={customers.length} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            With Email Contact
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={withEmailCount} />
          </div>
        </div>
      </div>

      {/* Create / Edit Customer Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? "Edit Customer" : "Add New Customer"}
        subtitle="Save buyer account details"
        icon={<Users className="h-4 w-4" />}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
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
                placeholder="Apex Computers"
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
                placeholder="+8801711000001"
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
                placeholder="buyer@apex.com"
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
                placeholder="Dhaka"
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
              {editingId ? "Update Customer" : "Save Customer"}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Customer Sales History Inspector Modal */}
      <AnimatedModal
        open={Boolean(inspectedCustomer) || inspectLoading}
        onClose={() => setInspectedCustomer(null)}
        title={inspectedCustomer?.name || "Customer History"}
        subtitle={
          inspectedCustomer
            ? `${inspectedCustomer.phone} · Recent Sales Invoices`
            : "Loading sales history..."
        }
        icon={<Users className="h-4 w-4" />}
      >
        {inspectLoading ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading sales history...
          </p>
        ) : inspectedCustomer ? (
          <div className="space-y-2.5 max-h-64 overflow-y-auto thin-scrollbar">
            {!inspectedCustomer.sales ||
            inspectedCustomer.sales.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No sales invoices recorded with this customer yet.
              </p>
            ) : (
              inspectedCustomer.sales.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {s.invoiceNumber}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {new Date(s.saleDate).toLocaleDateString()} · Due ৳
                      {Number(s.dueAmount).toFixed(2)}
                    </p>
                  </div>
                  <span className="font-semibold text-[#0D7A47] tabular-nums">
                    ৳{Number(s.totalAmount).toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        ) : null}
      </AnimatedModal>

      {/* Customer Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {customers.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {loading
              ? "Loading customers..."
              : "No customers match your search."}
          </div>
        ) : (
          customers.map((c) => (
            <div
              key={c.id}
              className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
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
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(c)}
                    aria-label={`Edit ${c.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(c.id)}
                    aria-label={`Delete ${c.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                <span className="text-zinc-400">
                  Added {new Date(c.createdAt).toLocaleDateString()}
                </span>
                <button
                  type="button"
                  onClick={() => void handleInspect(c.id)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Invoices</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}

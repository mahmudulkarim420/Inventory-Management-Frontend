"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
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
  PurchaseOrder,
  SaleInvoice,
  Supplier,
  supplierService,
} from "@/services/backend";

export default function SuppliersPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"suppliers" | "customers">("suppliers");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Contact Modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // Contact History Inspector Modal (GET /suppliers/:id or /customers/:id)
  const [inspectedSupplier, setInspectedSupplier] = useState<
    (Supplier & { purchases?: PurchaseOrder[] }) | null
  >(null);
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

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [supRes, cusRes] = await Promise.all([
          supplierService.getAll(debouncedQuery || undefined),
          customerService.getAll(debouncedQuery || undefined),
        ]);
        setError(null);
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
        setRefreshing(false);
      }
    },
    [debouncedQuery]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      supplierService.getAll(debouncedQuery || undefined),
      customerService.getAll(debouncedQuery || undefined),
    ])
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
  }, [debouncedQuery]);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setShowForm(true);
  };

  const openEditModal = (entry: Supplier | Customer) => {
    setEditingId(entry.id);
    setName(entry.name);
    setPhone(entry.phone);
    setEmail(entry.email || "");
    setAddress(entry.address || "");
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
        if (tab === "suppliers") {
          const res = await supplierService.update(editingId, payload);
          setSuppliers((prev) =>
            prev.map((s) => (s.id === editingId ? res.data : s))
          );
          toast.success(`Updated supplier "${res.data.name}".`);
        } else {
          const res = await customerService.update(editingId, payload);
          setCustomers((prev) =>
            prev.map((c) => (c.id === editingId ? res.data : c))
          );
          toast.success(`Updated customer "${res.data.name}".`);
        }
      } else if (tab === "suppliers") {
        const res = await supplierService.create(payload);
        setSuppliers((prev) => [res.data, ...prev]);
        toast.success(`Added supplier "${res.data.name}".`);
      } else {
        const res = await customerService.create(payload);
        setCustomers((prev) => [res.data, ...prev]);
        toast.success(`Added customer "${res.data.name}".`);
      }
      setShowForm(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save contact."
      );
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
      toast.error(
        err instanceof Error ? err.message : "Delete requires OWNER role."
      );
    }
  };

  const handleInspect = async (id: string) => {
    setInspectLoading(true);
    setInspectedSupplier(null);
    setInspectedCustomer(null);
    try {
      if (tab === "suppliers") {
        const res = await supplierService.getById(id);
        setInspectedSupplier(res.data);
      } else {
        const res = await customerService.getById(id);
        setInspectedCustomer(res.data);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load contact history."
      );
    } finally {
      setInspectLoading(false);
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
            onClick={() => void loadData(false)}
            aria-label="Refresh directory"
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
            <span>Add {tab === "suppliers" ? "Supplier" : "Customer"}</span>
          </button>
        </>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void loadData(false)}
        />
      )}

      {/* Dynamic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="gsap-bento-card rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11.5px] font-medium text-emerald-100/85">
            Active Suppliers
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold">
            <AnimatedNumber value={suppliers.length} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Active Customers
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-zinc-900">
            <AnimatedNumber value={customers.length} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-4 sm:p-5">
          <p className="text-[11.5px] font-medium text-zinc-400">
            Total Contacts
          </p>
          <div className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-[#0D7A47]">
            <AnimatedNumber value={suppliers.length + customers.length} />
          </div>
        </div>
      </div>

      {/* Create / Edit Contact Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={
          editingId
            ? `Edit ${tab === "suppliers" ? "Supplier" : "Customer"}`
            : `Add ${tab === "suppliers" ? "Supplier" : "Customer"}`
        }
        subtitle="Save contact details to the directory"
        icon={
          tab === "suppliers" ? (
            <Building2 className="h-4 w-4" />
          ) : (
            <Users className="h-4 w-4" />
          )
        }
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
              {editingId ? "Update Contact" : "Save Contact"}
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Supplier / Customer History Inspector Modal */}
      <AnimatedModal
        open={
          Boolean(inspectedSupplier) ||
          Boolean(inspectedCustomer) ||
          inspectLoading
        }
        onClose={() => {
          setInspectedSupplier(null);
          setInspectedCustomer(null);
        }}
        title={
          inspectedSupplier?.name ||
          inspectedCustomer?.name ||
          "Contact History"
        }
        subtitle={
          inspectedSupplier
            ? `${inspectedSupplier.phone} · Recent Purchase Orders`
            : inspectedCustomer
              ? `${inspectedCustomer.phone} · Recent Sales Invoices`
              : "Loading transaction history..."
        }
        icon={
          tab === "suppliers" ? (
            <Building2 className="h-4 w-4" />
          ) : (
            <Users className="h-4 w-4" />
          )
        }
      >
        {inspectLoading ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading history...
          </p>
        ) : inspectedSupplier ? (
          <div className="space-y-2.5 max-h-64 overflow-y-auto thin-scrollbar">
            {!inspectedSupplier.purchases ||
            inspectedSupplier.purchases.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-400">
                No purchase orders recorded with this supplier yet.
              </p>
            ) : (
              inspectedSupplier.purchases.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-zinc-900">
                      {p.invoiceNumber || `Order #${p.id.slice(0, 8)}`}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {new Date(p.purchaseDate).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="font-semibold text-zinc-900 tabular-nums">
                    ৳{Number(p.totalAmount).toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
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

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {activeList.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            {loading
              ? `Loading ${tab}...`
              : `No ${tab} match your search. Click 'Add' above to create one.`}
          </div>
        ) : (
          activeList.map((entry) => (
            <div
              key={entry.id}
              className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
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
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    aria-label={`Edit ${entry.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(entry.id)}
                    aria-label={`Delete ${entry.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-xs">
                <span className="text-zinc-400">
                  Added {new Date(entry.createdAt).toLocaleDateString()}
                </span>
                <button
                  type="button"
                  onClick={() => void handleInspect(entry.id)}
                  className="inline-flex items-center gap-1 font-semibold text-[#0D7A47] hover:underline cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>History</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </AppShell>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  Building2,
  Calendar,
  Eye,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import {
  NormalizedPaginationMeta,
  PaginationControls,
  resolvePaginatedList,
} from "@/components/ui/PaginationControls";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  ApiError,
  buildQueryCacheKey,
  getActionErrorMessage,
  getQueryCache,
  setQueryCache,
} from "@/lib/api";
import {
  PurchaseOrder,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

interface SuppliersCacheEntry {
  suppliers: Supplier[];
  meta: NormalizedPaginationMeta;
  purchases: PurchaseOrder[];
  totalOrders?: number;
}

export default function SuppliersPage() {
  const toast = useToast();

  const initialCache = getQueryCache<SuppliersCacheEntry>(
    buildQueryCacheKey("suppliers", { page: 1, limit: 10 })
  );

  const [suppliers, setSuppliers] = useState<Supplier[]>(
    () => initialCache?.suppliers ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [purchases, setPurchases] = useState<PurchaseOrder[]>(
    () => initialCache?.purchases ?? []
  );
  const [totalOrders, setTotalOrders] = useState<number>(
    () => initialCache?.totalOrders ?? initialCache?.purchases.length ?? 0
  );

  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Create / Edit Supplier Modal
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  // Delete confirmation modal (OWNER only)
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteLockRef = useRef(false);

  // Supplier History Modal (GET /suppliers/:id)
  const [inspectedSupplier, setInspectedSupplier] = useState<
    (Supplier & { purchases?: PurchaseOrder[] }) | null
  >(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const cacheKey = useMemo(
    () =>
      buildQueryCacheKey("suppliers", {
        page,
        limit: pageSize,
        search: debouncedQuery || undefined,
      }),
    [page, pageSize, debouncedQuery]
  );

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const [supRes, purRes] = await Promise.all([
          supplierService.getAll({
            search: debouncedQuery || undefined,
            page,
            limit: pageSize,
          }),
          purchaseService.getAll({ limit: 100 }),
        ]);
        const list = Array.isArray(supRes.data) ? supRes.data : [];
        const resolved = resolvePaginatedList(list, supRes.meta, page, pageSize);
        const purchaseList = Array.isArray(purRes.data) ? purRes.data : [];
        const resolvedOrderTotal = Number(purRes.meta?.total ?? purchaseList.length);
        setError(null);
        setSuppliers(resolved.items);
        setMeta(resolved.meta);
        setPurchases(purchaseList);
        setTotalOrders(resolvedOrderTotal);
        setQueryCache<SuppliersCacheEntry>(cacheKey, {
          suppliers: resolved.items,
          meta: resolved.meta,
          purchases: purchaseList,
          totalOrders: resolvedOrderTotal,
        });
      } catch (err) {
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Unable to load suppliers."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQuery, page, pageSize, cacheKey]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<SuppliersCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setSuppliers(cached.suppliers);
        setMeta(cached.meta);
        setPurchases(cached.purchases);
        setTotalOrders(cached.totalOrders ?? cached.purchases.length);
        setLoading(false);
      });
    }
    Promise.all([
      supplierService.getAll({
        search: debouncedQuery || undefined,
        page,
        limit: pageSize,
      }),
      purchaseService.getAll({ limit: 100 }),
    ])
      .then(([supRes, purRes]) => {
        if (!active) return;
        const list = Array.isArray(supRes.data) ? supRes.data : [];
        const resolved = resolvePaginatedList(list, supRes.meta, page, pageSize);
        const purchaseList = Array.isArray(purRes.data) ? purRes.data : [];
        const resolvedOrderTotal = Number(purRes.meta?.total ?? purchaseList.length);
        setError(null);
        setSuppliers(resolved.items);
        setMeta(resolved.meta);
        setPurchases(purchaseList);
        setTotalOrders(resolvedOrderTotal);
        setQueryCache<SuppliersCacheEntry>(cacheKey, {
          suppliers: resolved.items,
          meta: resolved.meta,
          purchases: purchaseList,
          totalOrders: resolvedOrderTotal,
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth = err instanceof ApiError && err.status === 401;
        setError({
          msg: getActionErrorMessage(err, "Unable to load suppliers."),
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, page, pageSize, cacheKey]);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setShowForm(true);
  };

  const openEditModal = (sup: Supplier) => {
    setEditingId(sup.id);
    setName(sup.name);
    setPhone(sup.phone);
    setEmail(sup.email || "");
    setAddress(sup.address || "");
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      };
      if (editingId) {
        const res = await supplierService.update(editingId, payload);
        setSuppliers((prev) =>
          prev.map((s) => (s.id === editingId ? res.data : s))
        );
        setShowForm(false);
        toast.success(`Updated supplier "${res.data.name}".`);
      } else {
        const res = await supplierService.create(payload);
        setSuppliers((prev) => [res.data, ...prev]);
        setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
        setShowForm(false);
        toast.success(`Added supplier "${res.data.name}".`);
      }
      void loadData(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save supplier."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteLockRef.current || deleting) return;
    const target = deleteTarget;
    const previousSuppliers = suppliers;
    const previousMeta = meta;

    deleteLockRef.current = true;
    setDeleting(true);
    setSuppliers((prev) => prev.filter((s) => s.id !== target.id));
    setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    setDeleteTarget(null);

    try {
      await supplierService.remove(target.id);
      toast.success(`Deleted supplier "${target.name}".`);
      void loadData(true);
    } catch (err) {
      setSuppliers(previousSuppliers);
      setMeta(previousMeta);
      const raw = getActionErrorMessage(err, "Failed to delete supplier.");
      const isConstraint =
        /foreign key|constraint|referenced|purchase/i.test(raw) ||
        (err instanceof ApiError && (err.status === 409 || err.status === 400 || err.status === 500));
      toast.error(
        isConstraint
          ? "Cannot delete this supplier because it already has purchase orders recorded."
          : raw
      );
    } finally {
      deleteLockRef.current = false;
      setDeleting(false);
    }
  };

  const handleInspect = async (id: string) => {
    setInspectLoading(true);
    setInspectedSupplier(null);
    try {
      const res = await supplierService.getById(id);
      setInspectedSupplier(res.data);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load supplier history."
      );
    } finally {
      setInspectLoading(false);
    }
  };

  const stats = useMemo(() => {
    const totalSpend = purchases.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0
    );
    return {
      totalSuppliers: meta.total > 0 ? meta.total : suppliers.length,
      totalOrders: totalOrders > 0 ? totalOrders : purchases.length,
      totalSpend,
    };
  }, [suppliers, purchases, totalOrders, meta.total]);

  return (
    <AppShell
      title="Suppliers"
      titleMuted="Directory"
      subtitle="Manage hardware distributors, vendors, contact details, and purchase history"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void loadData(false)}
            aria-label="Refresh suppliers"
            title="Refresh suppliers"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white text-zinc-600 border border-zinc-200/80 hover:bg-zinc-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${refreshing ? "animate-spin text-[#0D7A47]" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-[#0D7A47] px-3 py-1.5 sm:px-4 sm:py-2 text-[11.5px] sm:text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Add Supplier</span>
          </button>
        </div>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={() => void loadData(false)}
        />
      )}

      {/* Supplier-Specific KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="gsap-bento-card rounded-[20px] sm:rounded-[22px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-3.5 sm:p-5 text-white shadow-[0_8px_20px_rgba(13,122,71,0.2)]">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-emerald-100/85">
            Total Suppliers
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold">
            <AnimatedNumber value={stats.totalSuppliers} />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Purchase Orders
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-zinc-900">
            <AnimatedNumber value={stats.totalOrders} />
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Purchase Spend
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-[#0D7A47]">
            <AnimatedNumber
              value={stats.totalSpend}
              decimals={2}
              prefix="৳"
              mutedDecimals
            />
          </div>
        </div>
      </div>

      {/* Create / Edit Supplier Modal */}
      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? "Edit Supplier" : "Add Supplier"}
        subtitle="Save distributor or vendor contact details"
        icon={<Building2 className="h-4 w-4" />}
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
                Email (optional)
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
                Address (optional)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Multiplan Center, Dhaka"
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
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {submitting
                  ? "Saving..."
                  : editingId
                    ? "Update Supplier"
                    : "Save Supplier"}
              </span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Delete Confirmation Modal (OWNER Only) */}
      <AnimatedModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Supplier"
        subtitle="Confirm distributor removal"
        icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-zinc-600">
              Are you sure you want to delete{" "}
              <strong className="font-semibold text-zinc-900">
                {deleteTarget.name}
              </strong>
              ? Suppliers with existing purchase orders cannot be deleted.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? "Deleting..." : "Delete Supplier"}</span>
              </button>
            </div>
          </div>
        )}
      </AnimatedModal>

      {/* Supplier Purchase History Modal (GET /suppliers/:id) */}
      <AnimatedModal
        open={Boolean(inspectedSupplier) || inspectLoading}
        onClose={() => setInspectedSupplier(null)}
        title={inspectedSupplier?.name || "Supplier History"}
        subtitle={
          inspectedSupplier
            ? `${inspectedSupplier.phone} · Recent Purchase Orders`
            : "Loading purchase history..."
        }
        icon={<Building2 className="h-4 w-4" />}
      >
        {inspectLoading ? (
          <p className="py-6 text-center text-sm text-zinc-400">
            Loading supplier history...
          </p>
        ) : inspectedSupplier ? (
          <div className="space-y-4 text-xs">
            {/* Supplier Contact Summary */}
            <div className="rounded-2xl bg-[#F8F9FA] p-3.5 space-y-1.5">
              <p className="flex items-center gap-1.5 text-zinc-700 font-medium">
                <Phone className="h-3.5 w-3.5 text-[#0D7A47]" />
                <span>{inspectedSupplier.phone}</span>
              </p>
              {inspectedSupplier.email && (
                <p className="flex items-center gap-1.5 text-zinc-600">
                  <Mail className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{inspectedSupplier.email}</span>
                </p>
              )}
              {inspectedSupplier.address && (
                <p className="flex items-center gap-1.5 text-zinc-500">
                  <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                  <span>{inspectedSupplier.address}</span>
                </p>
              )}
            </div>

            {/* Recent Purchases */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-zinc-700">
                  Recent Purchases ({inspectedSupplier.purchases?.length ?? 0})
                </p>
                <Link
                  href={`/purchases?supplierId=${inspectedSupplier.id}`}
                  onClick={() => setInspectedSupplier(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D7A47] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  <span>Record Purchase</span>
                </Link>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto thin-scrollbar">
                {!inspectedSupplier.purchases ||
                inspectedSupplier.purchases.length === 0 ? (
                  <p className="py-6 text-center text-zinc-400">
                    No purchase orders recorded with this supplier yet.
                  </p>
                ) : (
                  inspectedSupplier.purchases.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 truncate">
                          {p.invoiceNumber || `Order #${p.id.slice(0, 8)}`}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(p.purchaseDate).toLocaleDateString()}
                          </span>
                          {(p._count?.items !== undefined || p.items) && (
                            <span>
                              {(p._count?.items ?? p.items?.length ?? 0)}{" "}
                              {(p._count?.items ?? p.items?.length ?? 0) === 1
                                ? "unit"
                                : "units"}
                            </span>
                          )}
                          <Link
                            href={`/purchases?supplierId=${inspectedSupplier.id}`}
                            onClick={() => setInspectedSupplier(null)}
                            className="font-mono text-[#0D7A47] hover:underline truncate"
                          >
                            ID: {p.id.slice(0, 8)}…
                          </Link>
                        </div>
                      </div>
                      <span className="font-semibold text-zinc-900 tabular-nums shrink-0">
                        ৳
                        {Number(p.totalAmount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}
      </AnimatedModal>

      {/* Search Toolbar */}
      <div className="gsap-bento-card bento-card p-3 sm:p-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#F5F6F8] px-3 py-1.5 sm:px-3.5 sm:py-2 border border-zinc-200/60 min-w-0 flex-1 sm:max-w-xs">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search supplier or phone..."
            className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0"
          />
        </div>
        <span className="shrink-0 text-[11.5px] font-medium text-zinc-400 tabular-nums">
          {meta.total > 0 ? meta.total : suppliers.length}{" "}
          {(meta.total > 0 ? meta.total : suppliers.length) === 1
            ? "supplier"
            : "suppliers"}
        </span>
      </div>

      {/* Suppliers Directory Grid */}
      {loading && suppliers.length === 0 ? (
        <CardGridSkeleton count={6} />
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {suppliers.length === 0 ? (
          <div className="gsap-bento-card bento-card p-8 col-span-full text-center text-sm text-zinc-400">
            No suppliers match your search. Click &apos;Add Supplier&apos; above to create one.
          </div>
        ) : (
          suppliers.map((sup) => (
            <div
              key={sup.id}
              className="gsap-bento-card bento-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7F4ED] text-[#0D7A47]">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-[15px] font-semibold text-zinc-900 truncate">
                      {sup.name}
                    </h3>
                    <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Phone className="h-3 w-3 shrink-0" />
                      <span className="truncate">{sup.phone}</span>
                    </p>
                    {sup.email && (
                      <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{sup.email}</span>
                      </p>
                    )}
                    {sup.address && (
                      <p className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{sup.address}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(sup)}
                    aria-label={`Edit ${sup.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(sup)}
                    aria-label={`Delete ${sup.name}`}
                    className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => void handleInspect(sup.id)}
                  className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:text-[#0D7A47] cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>History</span>
                </button>
                <Link
                  href={`/purchases?supplierId=${sup.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11.5px] font-semibold text-[#0D7A47] hover:bg-[#d7eee2] transition-colors"
                >
                  <ArrowDownLeft className="h-3.5 w-3.5" />
                  <span>+ Purchase</span>
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
      )}

      {!loading && meta.total > 0 && (
        <div className="bento-card px-4 sm:px-6 pb-4">
          <PaginationControls
            meta={meta}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setPageSize(nextLimit);
              setPage(1);
            }}
            itemLabel="suppliers"
          />
        </div>
      )}
    </AppShell>
  );
}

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
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  NormalizedPaginationMeta,
  PaginationControls,
  resolvePaginatedList,
} from "@/components/ui/PaginationControls";
import { CardGridSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  buildSupplierSummaryWhatsAppText,
  openWhatsAppShare,
} from "@/lib/whatsapp";
import {
  ApiError,
  buildQueryCacheKey,
  getActionErrorMessage,
  getQueryCache,
  invalidateQueryCache,
  setQueryCache,
} from "@/lib/api";
import {
  PaymentMethod,
  PurchaseOrder,
  purchaseService,
  Supplier,
  SupplierPayment,
  supplierPaymentService,
  supplierService,
} from "@/services/backend";

const SUPPLIER_PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "BANK",
  "BKASH",
  "NAGAD",
];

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
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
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
    | (Supplier & {
        purchases?: PurchaseOrder[];
        payments?: SupplierPayment[];
        supplierPayments?: SupplierPayment[];
      })
    | null
  >(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Pay Supplier Due Modal
  const [paySupplier, setPaySupplier] = useState<Supplier | null>(null);
  const [payPurchases, setPayPurchases] = useState<PurchaseOrder[]>([]);
  const [payPurchasesLoading, setPayPurchasesLoading] = useState(false);
  const [payPurchaseId, setPayPurchaseId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("CASH");
  const [payNotes, setPayNotes] = useState("");
  const [paying, setPaying] = useState(false);
  const payLockRef = useRef(false);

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
        setPage(1);
        setQuery("");
        invalidateQueryCache("suppliers:");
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

  const openPayDueModal = async (sup: Supplier, preselectPurchaseId?: string) => {
    setPaySupplier(sup);
    setPayPurchaseId("");
    setPayAmount("");
    setPayMethod("CASH");
    setPayNotes("");
    setPayPurchases([]);
    setPayPurchasesLoading(true);
    try {
      const res = await purchaseService.getAll({
        supplierId: sup.id,
        dueOnly: true,
        limit: 100,
      });
      const dueList = (Array.isArray(res.data) ? res.data : []).filter(
        (p) => Number(p.dueAmount ?? Number(p.totalAmount) - Number(p.paidAmount || 0)) > 0
      );
      setPayPurchases(dueList);
      if (preselectPurchaseId) {
        const chosen = dueList.find((p) => p.id === preselectPurchaseId) || dueList[0];
        if (chosen) {
          setPayPurchaseId(chosen.id);
          const rem = Number(
            chosen.dueAmount ?? Number(chosen.totalAmount) - Number(chosen.paidAmount || 0)
          );
          setPayAmount(String(rem));
        }
      } else if (dueList.length > 0) {
        const total = dueList.reduce(
          (sum, p) =>
            sum +
            Number(
              p.dueAmount ??
                Math.max(0, Number(p.totalAmount) - Number(p.paidAmount || 0))
            ),
          0
        );
        setPayPurchaseId("__ALL_FIFO__");
        setPayAmount(String(total));
      }
    } catch (err) {
      toast.error(
        getActionErrorMessage(err, "Failed to load due purchase orders.")
      );
    } finally {
      setPayPurchasesLoading(false);
    }
  };

  const isBulkPayFifo = payPurchaseId === "__ALL_FIFO__";
  const combinedPayDue = useMemo(
    () =>
      payPurchases.reduce(
        (sum, p) =>
          sum +
          Number(
            p.dueAmount ??
              Math.max(0, Number(p.totalAmount) - Number(p.paidAmount || 0))
          ),
        0
      ),
    [payPurchases]
  );

  const selectedPayPurchase = payPurchases.find((p) => p.id === payPurchaseId);
  const maxPayDue = isBulkPayFifo
    ? combinedPayDue
    : selectedPayPurchase
      ? Number(
          selectedPayPurchase.dueAmount ??
            Number(selectedPayPurchase.totalAmount) -
              Number(selectedPayPurchase.paidAmount || 0)
        )
      : undefined;

  const handlePayDueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payPurchaseId || payLockRef.current || paying) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid payment amount.");
      return;
    }
    if (maxPayDue !== undefined && amt > maxPayDue) {
      toast.error(`Amount cannot exceed remaining due (৳${maxPayDue.toFixed(2)}).`);
      return;
    }
    payLockRef.current = true;
    setPaying(true);
    try {
      if (isBulkPayFifo && paySupplier) {
        await supplierPaymentService.createBulk({
          supplierId: paySupplier.id,
          amount: amt,
          paymentMethod: payMethod,
          notes: payNotes.trim() || undefined,
        });
      } else {
        await supplierPaymentService.create({
          purchaseId: payPurchaseId,
          amount: amt,
          paymentMethod: payMethod,
          notes: payNotes.trim() || undefined,
        });
      }
      toast.success(
        `Recorded payment of ৳${amt.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`
      );
      const supId = paySupplier?.id;
      setPaySupplier(null);
      invalidateQueryCache("suppliers:");
      invalidateQueryCache("supplier-payments:");
      invalidateQueryCache("purchases:");
      invalidateQueryCache("dashboard:");
      if (inspectedSupplier && supId === inspectedSupplier.id) {
        void handleInspect(supId);
      }
      void loadData(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record payment."));
    } finally {
      payLockRef.current = false;
      setPaying(false);
    }
  };

  const getSupplierSummary = useCallback(
    (sup: Supplier) => {
      const supPurchases = purchases.filter((p) => p.supplierId === sup.id);
      const computedPurchased = supPurchases.reduce(
        (sum, p) => sum + Number(p.totalAmount || 0),
        0
      );
      const computedPaid = supPurchases.reduce(
        (sum, p) => sum + Number(p.paidAmount || 0),
        0
      );
      const computedDue = supPurchases.reduce(
        (sum, p) =>
          sum +
          Number(
            p.dueAmount ??
              Math.max(0, Number(p.totalAmount || 0) - Number(p.paidAmount || 0))
          ),
        0
      );
      const totalPurchased =
        supPurchases.length > 0 ? computedPurchased : 0;
      const totalPaid =
        sup.totalPaid !== undefined ? Number(sup.totalPaid) : computedPaid;
      const totalDue =
        sup.totalDue !== undefined ? Number(sup.totalDue) : computedDue;
      return {
        totalPurchased:
          sup.totalPaid !== undefined || sup.totalDue !== undefined
            ? Math.max(computedPurchased, totalPaid + totalDue)
            : totalPurchased,
        totalPaid,
        totalDue,
      };
    },
    [purchases]
  );

  const stats = useMemo(() => {
    const totalSpend = purchases.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0
    );
    const totalDue = purchases.reduce(
      (sum, p) =>
        sum +
        Number(
          p.dueAmount ??
            Math.max(0, Number(p.totalAmount || 0) - Number(p.paidAmount || 0))
        ),
      0
    );
    return {
      totalSuppliers: meta.total > 0 ? meta.total : suppliers.length,
      totalOrders: totalOrders > 0 ? totalOrders : purchases.length,
      totalSpend,
      totalDue,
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
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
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
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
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
        <div className="gsap-bento-card bento-card p-3.5 sm:p-5">
          <p className="text-[11px] sm:text-[11.5px] font-medium text-zinc-400">
            Total Supplier Due
          </p>
          <div className="mt-1 sm:mt-1.5 text-[20px] sm:text-[26px] font-bold text-amber-600">
            <AnimatedNumber
              value={stats.totalDue}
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

      {/* Pay Supplier Due Modal */}
      <AnimatedModal
        open={Boolean(paySupplier)}
        onClose={() => setPaySupplier(null)}
        title="Pay Supplier Due"
        subtitle={
          paySupplier
            ? `${paySupplier.name} (${paySupplier.phone})`
            : undefined
        }
        icon={<Wallet className="h-4 w-4" />}
        maxWidthClass="max-w-md"
      >
        {payPurchasesLoading ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            Loading unpaid purchase orders...
          </p>
        ) : payPurchases.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-400">
            This supplier has no pending due purchase orders.
          </p>
        ) : (
          <form onSubmit={handlePayDueSubmit} className="space-y-4">
            <div className="rounded-xl bg-amber-50/80 border border-amber-200/80 px-3 py-2 text-xs flex items-center justify-between">
              <span className="text-amber-800 font-medium">
                {payPurchases.length} unpaid{" "}
                {payPurchases.length === 1 ? "bill" : "bills"}
              </span>
              <span className="font-bold text-amber-700 tabular-nums">
                Total Due: ৳
                {combinedPayDue.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-zinc-600 mb-1">
                Invoice / Allocation Mode
              </span>
              <select
                required
                value={payPurchaseId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPayPurchaseId(id);
                  if (id === "__ALL_FIFO__") {
                    setPayAmount(String(combinedPayDue));
                  } else {
                    const found = payPurchases.find((p) => p.id === id);
                    if (found) {
                      const rem = Number(
                        found.dueAmount ??
                          Number(found.totalAmount) -
                            Number(found.paidAmount || 0)
                      );
                      setPayAmount(String(rem));
                    }
                  }
                }}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              >
                <option value="__ALL_FIFO__">
                  All Unpaid Bills (Total Due — Auto FIFO)
                </option>
                {payPurchases.map((p) => {
                  const rem = Number(
                    p.dueAmount ??
                      Number(p.totalAmount) - Number(p.paidAmount || 0)
                  );
                  return (
                    <option key={p.id} value={p.id}>
                      {p.invoiceNumber || `Order #${p.id.slice(0, 8)}`} — Due ৳
                      {rem.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                      })}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-zinc-600 mb-1">
                  Amount (৳)
                  {maxPayDue !== undefined
                    ? ` (Max ৳${maxPayDue.toFixed(2)})`
                    : ""}
                </span>
                <input
                  type="number"
                  required
                  min={0.01}
                  max={maxPayDue}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-[#0D7A47] focus:bg-white"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-zinc-600 mb-1">
                  Payment Method
                </span>
                <select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(e.target.value as PaymentMethod)
                  }
                  className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
                >
                  {SUPPLIER_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {maxPayDue !== undefined && Number(payAmount) > 0 && (
              <div className="rounded-xl bg-[#F4FBF7] border border-emerald-200/70 px-3 py-2 text-xs text-[#0D7A47] font-medium tabular-nums">
                Paying ৳
                {Number(payAmount).toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}{" "}
                → {isBulkPayFifo ? "Remaining Total Due" : "Remaining Order Due"}:
                ৳
                {Math.max(0, maxPayDue - Number(payAmount)).toLocaleString(
                  "en-US",
                  { minimumFractionDigits: 2 }
                )}
              </div>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-zinc-600 mb-1">
                Notes (optional)
              </span>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Transaction reference"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setPaySupplier(null)}
                className="rounded-full px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={paying}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                {paying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{paying ? "Recording..." : "Record Payment"}</span>
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* Supplier Purchase & Payment History Modal (GET /suppliers/:id) */}
      <AnimatedModal
        open={Boolean(inspectedSupplier) || inspectLoading}
        onClose={() => setInspectedSupplier(null)}
        title={inspectedSupplier?.name || "Supplier History"}
        subtitle={
          inspectedSupplier
            ? `${inspectedSupplier.phone} · Purchases & Payment Ledger`
            : "Loading purchase history..."
        }
        icon={<Building2 className="h-4 w-4" />}
        maxWidthClass="max-w-xl"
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

            {(() => {
              const summary = getSupplierSummary(inspectedSupplier);
              const historyPayments =
                inspectedSupplier.supplierPayments ??
                inspectedSupplier.payments ??
                [];
              return (
                <>
                  <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                    <div className="rounded-xl bg-[#F8F9FA] p-3">
                      <p className="text-[10.5px] text-zinc-400">
                        Total Purchased
                      </p>
                      <p className="font-bold text-zinc-900 text-sm mt-0.5">
                        ৳
                        {summary.totalPurchased.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#E7F4ED]/60 p-3">
                      <p className="text-[10.5px] text-zinc-500">Total Paid</p>
                      <p className="font-bold text-[#0D7A47] text-sm mt-0.5">
                        ৳
                        {summary.totalPaid.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-[10.5px] text-amber-700">Total Due</p>
                      <p className="font-bold text-amber-600 text-sm mt-0.5">
                        ৳
                        {summary.totalDue.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    </div>
                  </div>

                  {summary.totalDue > 0 && (
                    <button
                      type="button"
                      onClick={() => void openPayDueModal(inspectedSupplier)}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#096138] cursor-pointer"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Pay Supplier Due</span>
                    </button>
                  )}

                  {/* Recent Purchases */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-zinc-700">
                        Recent Purchases (
                        {inspectedSupplier.purchases?.length ?? 0})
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
                    <div className="space-y-2 max-h-48 overflow-y-auto thin-scrollbar">
                      {!inspectedSupplier.purchases ||
                      inspectedSupplier.purchases.length === 0 ? (
                        <p className="py-5 text-center text-zinc-400">
                          No purchase orders recorded with this supplier yet.
                        </p>
                      ) : (
                        inspectedSupplier.purchases.map((p) => {
                          const total = Number(p.totalAmount || 0);
                          const paid = Number(p.paidAmount || 0);
                          const due = Number(
                            p.dueAmount ?? Math.max(0, total - paid)
                          );
                          const status =
                            p.status ||
                            (total > 0 && paid >= total
                              ? "PAID"
                              : paid > 0
                                ? "PARTIAL"
                                : "UNPAID");
                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F9FA] px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="font-semibold text-zinc-900 truncate">
                                    {p.invoiceNumber ||
                                      `Order #${p.id.slice(0, 8)}`}
                                  </p>
                                  <PurchaseStatusBadge status={status} />
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    {new Date(
                                      p.purchaseDate
                                    ).toLocaleDateString()}
                                  </span>
                                  <span>
                                    Paid ৳{paid.toFixed(2)} · Due ৳
                                    {due.toFixed(2)}
                                  </span>
                                </div>
                              </div>
                              <div className="text-right shrink-0 space-y-1">
                                <span className="block font-semibold text-zinc-900 tabular-nums">
                                  ৳
                                  {total.toLocaleString("en-US", {
                                    minimumFractionDigits: 2,
                                  })}
                                </span>
                                {due > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void openPayDueModal(
                                        inspectedSupplier,
                                        p.id
                                      )
                                    }
                                    className="rounded-full bg-[#E7F4ED] px-2 py-0.5 text-[10px] font-semibold text-[#0D7A47] hover:bg-[#d5ecdf] cursor-pointer"
                                  >
                                    Pay Due
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Supplier Payment History */}
                  <div className="space-y-2 pt-2 border-t border-zinc-100">
                    <p className="font-semibold text-zinc-700">
                      Payment History ({historyPayments.length})
                    </p>
                    {historyPayments.length === 0 ? (
                      <p className="py-4 text-center text-zinc-400">
                        No supplier payments recorded yet.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto thin-scrollbar">
                        {historyPayments.map((pay) => (
                          <div
                            key={pay.id}
                            className="flex items-center justify-between rounded-xl bg-[#F7F8FA] px-3 py-2"
                          >
                            <div>
                              <span className="font-semibold text-zinc-800">
                                {pay.paymentMethod}
                              </span>
                              <span className="ml-2 text-zinc-400">
                                {new Date(pay.paymentDate).toLocaleDateString()}
                              </span>
                              {pay.purchase?.invoiceNumber && (
                                <span className="ml-2 text-zinc-500">
                                  {pay.purchase.invoiceNumber}
                                </span>
                              )}
                            </div>
                            <span className="font-semibold text-[#0D7A47] tabular-nums">
                              ৳
                              {Number(pay.amount).toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        ) : null}
      </AnimatedModal>

      {/* Search Toolbar */}
      <div className="gsap-bento-card bento-card p-3 sm:p-4 flex items-center justify-between gap-2">
        <SearchInput
          value={query}
          onChange={(val) => {
            setQuery(val);
            setPage(1);
          }}
          searching={query.trim() !== debouncedQuery}
          placeholder="Search supplier or phone..."
          className="min-w-0 flex-1 sm:max-w-xs py-1.5 sm:py-2"
        />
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
          suppliers.map((sup) => {
            const summary = getSupplierSummary(sup);
            return (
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

                {/* Supplier Financial Summary */}
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F7F8FA] p-2.5 text-center tabular-nums">
                  <div>
                    <p className="text-[10px] text-zinc-400">Purchased</p>
                    <p className="text-[11.5px] font-semibold text-zinc-900 mt-0.5 truncate">
                      ৳{summary.totalPurchased.toLocaleString("en-US")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-400">Paid</p>
                    <p className="text-[11.5px] font-semibold text-[#0D7A47] mt-0.5 truncate">
                      ৳{summary.totalPaid.toLocaleString("en-US")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-zinc-400">Due</p>
                    <p
                      className={`text-[11.5px] font-semibold mt-0.5 truncate ${
                        summary.totalDue > 0
                          ? "text-amber-600"
                          : "text-zinc-400"
                      }`}
                    >
                      ৳{summary.totalDue.toLocaleString("en-US")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleInspect(sup.id)}
                    className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:text-[#0D7A47] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>History</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const billCount =
                          sup._count?.purchases ??
                          purchases.filter((p) => p.supplierId === sup.id)
                            .length;
                        openWhatsAppShare(
                          sup.phone,
                          buildSupplierSummaryWhatsAppText({
                            name: sup.name,
                            phone: sup.phone,
                            totalBills: billCount,
                            totalPurchased: summary.totalPurchased,
                            totalPaid: summary.totalPaid,
                            totalDue: summary.totalDue,
                          })
                        );
                      }}
                      title="Share Total Summary on WhatsApp"
                      aria-label={`Share ${sup.name} summary on WhatsApp`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-700 transition-colors cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                    {summary.totalDue > 0 && (
                      <button
                        type="button"
                        onClick={() => void openPayDueModal(sup)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0D7A47] px-3 py-1 text-[11.5px] font-semibold text-white hover:bg-[#096138] transition-colors cursor-pointer"
                      >
                        <Wallet className="h-3 w-3" />
                        <span>Pay Due</span>
                      </button>
                    )}
                    <Link
                      href={`/purchases?supplierId=${sup.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-3 py-1 text-[11.5px] font-semibold text-[#0D7A47] hover:bg-[#d7eee2] transition-colors"
                    >
                      <ArrowDownLeft className="h-3.5 w-3.5" />
                      <span>+ Purchase</span>
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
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

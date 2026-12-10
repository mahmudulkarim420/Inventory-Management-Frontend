"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Wallet,
  X,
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
import { ListRowsSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import {
  ApiError,
  buildQueryCacheKey,
  getActionErrorMessage,
  getQueryCache,
  setQueryCache,
} from "@/lib/api";
import { ExpenseRecord, expenseService } from "@/services/backend";

const DEFAULT_CATEGORIES = [
  "RENT",
  "UTILITY",
  "SALARY",
  "TRANSPORT",
  "MISC",
] as const;

function mergeCategories(
  prev: string[],
  records: ExpenseRecord[]
): string[] {
  const set = new Set<string>([...DEFAULT_CATEGORIES, ...prev]);
  for (const exp of records) {
    if (exp.category) {
      const norm = exp.category.trim().toUpperCase();
      if (norm) set.add(norm);
    }
  }
  return Array.from(set);
}

interface ExpensesCacheEntry {
  expenses: ExpenseRecord[];
  meta: NormalizedPaginationMeta;
  knownCategories: string[];
}

export default function ExpensesPage() {
  const toast = useToast();

  const initialCache = getQueryCache<ExpensesCacheEntry>(
    buildQueryCacheKey("expenses", { page: 1, limit: 10 })
  );

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(
    () => initialCache?.expenses ?? []
  );
  const [meta, setMeta] = useState<NormalizedPaginationMeta>(
    () => initialCache?.meta ?? { page: 1, limit: 10, total: 0, totalPages: 1 }
  );
  const [knownCategories, setKnownCategories] = useState<string[]>(
    () => initialCache?.knownCategories ?? [...DEFAULT_CATEGORIES]
  );
  const [loading, setLoading] = useState(() => !initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Filters synced with backend query params (?category=&startDate=&endDate=&search=&page=&limit=)
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [filterDate, setFilterDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("RENT");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteLockRef = useRef(false);

  const activeFilters = useMemo(() => {
    const startIso = filterDate
      ? new Date(`${filterDate}T00:00:00.000Z`).toISOString()
      : undefined;
    const endIso = filterDate
      ? new Date(`${filterDate}T23:59:59.999Z`).toISOString()
      : undefined;
    return {
      category: categoryFilter !== "ALL" ? categoryFilter : undefined,
      startDate: startIso,
      endDate: endIso,
      search: debouncedSearch || undefined,
      page,
      limit: pageSize,
    };
  }, [categoryFilter, filterDate, debouncedSearch, page, pageSize]);

  const cacheKey = useMemo(
    () => buildQueryCacheKey("expenses", activeFilters),
    [activeFilters]
  );

  const fetchExpenses = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await expenseService.getAll(activeFilters);
        const list = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(list, res.meta, page, pageSize);
        const mergedCats = mergeCategories(knownCategories, list);
        setError(null);
        setExpenses(resolved.items);
        setMeta(resolved.meta);
        setKnownCategories(mergedCats);
        setQueryCache<ExpensesCacheEntry>(cacheKey, {
          expenses: resolved.items,
          meta: resolved.meta,
          knownCategories: mergedCats,
        });
      } catch (err) {
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg: getActionErrorMessage(err, "Failed to load expenses."),
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeFilters, page, pageSize, knownCategories, cacheKey]
  );

  useEffect(() => {
    let active = true;
    const cached = getQueryCache<ExpensesCacheEntry>(cacheKey);
    if (cached) {
      queueMicrotask(() => {
        if (!active) return;
        setExpenses(cached.expenses);
        setMeta(cached.meta);
        setKnownCategories(cached.knownCategories);
        setLoading(false);
      });
    }
    expenseService
      .getAll(activeFilters)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        const resolved = resolvePaginatedList(list, res.meta, page, pageSize);
        setError(null);
        setExpenses(resolved.items);
        setMeta(resolved.meta);
        setKnownCategories((prev) => {
          const merged = mergeCategories(prev, list);
          setQueryCache<ExpensesCacheEntry>(cacheKey, {
            expenses: resolved.items,
            meta: resolved.meta,
            knownCategories: merged,
          });
          return merged;
        });
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg: getActionErrorMessage(err, "Failed to load expenses."),
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeFilters, page, pageSize, cacheKey]);

  const openCreateModal = () => {
    setTitle("");
    setCategory(categoryFilter !== "ALL" ? categoryFilter : "RENT");
    setAmount("");
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setNotes("");
    setShowForm(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error("Amount must be greater than 0.");
      return;
    }
    const cleanCategory = category.trim().toUpperCase();
    if (cleanCategory.length < 2) {
      toast.error("Category must be at least 2 characters.");
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await expenseService.create({
        title: title.trim(),
        category: cleanCategory,
        amount: numericAmount,
        expenseDate: expenseDate
          ? new Date(`${expenseDate}T12:00:00.000Z`).toISOString()
          : undefined,
        notes: notes.trim() || undefined,
      });
      setExpenses((prev) => [res.data, ...prev]);
      setMeta((prev) => ({ ...prev, total: prev.total + 1 }));
      setTitle("");
      setAmount("");
      setNotes("");
      setShowForm(false);
      setKnownCategories((prev) => mergeCategories(prev, [res.data]));
      toast.success(`Recorded expense "${res.data.title}".`);
      void fetchExpenses(true);
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to record expense."));
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteLockRef.current || deleting) return;
    const target = deleteTarget;
    const previousExpenses = expenses;
    const previousMeta = meta;

    deleteLockRef.current = true;
    setDeleting(true);
    setExpenses((prev) => prev.filter((x) => x.id !== target.id));
    setMeta((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    setDeleteTarget(null);

    try {
      await expenseService.remove(target.id);
      toast.success(`Deleted expense "${target.title}".`);
      void fetchExpenses(true);
    } catch (err) {
      setExpenses(previousExpenses);
      setMeta(previousMeta);
      toast.error(getActionErrorMessage(err, "Failed to delete expense."));
    } finally {
      deleteLockRef.current = false;
      setDeleting(false);
    }
  };

  const visibleExpenses = expenses;

  const categoryOptions = useMemo(
    () => ["ALL", ...knownCategories],
    [knownCategories]
  );

  const totalAmount = visibleExpenses.reduce(
    (sum, x) => sum + Number(x.amount),
    0
  );

  const topCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const exp of visibleExpenses) {
      const key = exp.category.toUpperCase();
      totals.set(key, (totals.get(key) ?? 0) + Number(exp.amount));
    }
    let bestName = "—";
    let bestValue = 0;
    for (const [name, value] of totals.entries()) {
      if (value > bestValue) {
        bestName = name;
        bestValue = value;
      }
    }
    return { name: bestName, value: bestValue };
  }, [visibleExpenses]);

  const hasActiveFilters =
    categoryFilter !== "ALL" ||
    filterDate !== "" ||
    searchQuery.trim() !== "";

  const clearFilters = () => {
    setCategoryFilter("ALL");
    setFilterDate("");
    setSearchQuery("");
    setPage(1);
  };

  const expenseFormFields = (
    <>
      <div>
        <label className="block text-xs font-medium text-zinc-600 mb-1">
          Title
        </label>
        <input
          type="text"
          required
          minLength={2}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Shop Rent / Electricity Bill / Courier"
          className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">
            Category
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={category}
            onChange={(e) => setCategory(e.target.value.toUpperCase())}
            placeholder="RENT / UTILITY / TRANSPORT"
            className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm uppercase outline-none focus:border-[#0D7A47] focus:bg-white"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {DEFAULT_CATEGORIES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setCategory(preset)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  category.trim().toUpperCase() === preset
                    ? "bg-[#0D7A47] text-white"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">
            Amount (৳)
          </label>
          <input
            type="number"
            required
            min={0.01}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="500.00"
            className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">
            Expense Date
          </label>
          <input
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">
            Notes (optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Receipt or vendor note"
            className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
          />
        </div>
      </div>
    </>
  );

  return (
    <AppShell
      title="Expenses"
      titleMuted="Ledger"
      subtitle="Track shop operating costs, utility bills, rent, and overhead expenses"
      inlineActionsOnMobile
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void fetchExpenses()}
            disabled={refreshing}
            aria-label="Refresh expenses"
            title="Refresh expenses"
            className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200/80 bg-white text-zinc-600 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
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
            <span>Add Expense</span>
          </button>
        </div>
      }
    >
      <>
        {error && (
            <BackendNotice
              message={error.msg}
              isAuthError={error.auth}
              onRetry={() => void fetchExpenses()}
            />
          )}

          {/* Live KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-5">
            <div className="col-span-2 sm:col-span-1 gsap-bento-card rounded-[20px] sm:rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-4 sm:p-5 text-white">
              <p className="text-[11.5px] sm:text-xs font-medium text-emerald-100/85">
                Total Operating Expenses
              </p>
              <div className="mt-1.5 sm:mt-2 text-[24px] sm:text-[30px] font-bold">
                <AnimatedNumber value={totalAmount} decimals={2} prefix="৳" />
              </div>
            </div>
            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                  Expense Entries
                </p>
                <div className="mt-1.5 sm:mt-2 text-[22px] sm:text-[30px] font-bold text-zinc-900">
                  <AnimatedNumber
                    value={meta.total > 0 ? meta.total : visibleExpenses.length}
                  />
                </div>
              </div>
              <span className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-[#E7F4ED] text-[#0D7A47]">
                <Wallet className="h-4 w-4 sm:h-6 sm:w-6" />
              </span>
            </div>
            <div className="gsap-bento-card bento-card p-3.5 sm:p-5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-medium text-zinc-400">
                  Top Category
                </p>
                <p className="mt-1.5 sm:mt-2 text-[16px] sm:text-[22px] font-bold text-zinc-900 truncate">
                  {topCategory.name}
                </p>
                {topCategory.value > 0 && (
                  <p className="text-[11px] sm:text-xs text-zinc-400 tabular-nums truncate">
                    ৳
                    {topCategory.value.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                )}
              </div>
              <span className="flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-zinc-100 text-zinc-600">
                <Tag className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
            </div>
          </div>

          {/* Add Expense Modal */}
          <AnimatedModal
            open={showForm}
            onClose={() => setShowForm(false)}
            title="Add Operating Expense"
            subtitle="Record rent, utility, salary, transport, or custom costs"
            icon={<Wallet className="h-4 w-4" />}
          >
            <form onSubmit={handleCreate} className="space-y-3.5">
              {expenseFormFields}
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
                  <span>{submitting ? "Saving..." : "Save Expense"}</span>
                </button>
              </div>
            </form>
          </AnimatedModal>

          {/* Delete Confirmation Modal */}
          <AnimatedModal
            open={Boolean(deleteTarget)}
            onClose={() => setDeleteTarget(null)}
            title="Delete Expense"
            subtitle="Confirm expense entry removal"
            icon={<AlertTriangle className="h-4 w-4 text-red-600" />}
            maxWidthClass="max-w-md"
          >
            {deleteTarget && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-zinc-600">
                  Are you sure you want to delete{" "}
                  <strong className="font-semibold text-zinc-900">
                    {deleteTarget.title}
                  </strong>{" "}
                  (৳
                  {Number(deleteTarget.amount).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                  )? This action cannot be undone.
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
                    <span>{deleting ? "Deleting..." : "Delete Expense"}</span>
                  </button>
                </div>
              </div>
            )}
          </AnimatedModal>

          {/* Filters & Ledger */}
          <div className="gsap-bento-card bento-card p-4 sm:p-6 space-y-4">
            <div className="space-y-2">
              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                {/* Desktop Category Pills (sm+) */}
                <div className="hidden sm:flex flex-wrap items-center gap-1.5">
                  {categoryOptions.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(cat);
                        setPage(1);
                      }}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        categoryFilter === cat
                          ? "bg-[#0D7A47] text-white"
                          : "bg-[#F4F5F6] text-zinc-600 hover:bg-zinc-200"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Search + Compact Mobile Icon Controls (< sm) & Desktop Date Control */}
                <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#F5F6F8] px-3 py-1.5 border border-zinc-200/70 min-w-0 flex-1 sm:flex-initial sm:w-52">
                    <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search..."
                      aria-label="Filter expense title or notes"
                      className="flex-1 bg-transparent text-xs text-zinc-800 outline-none min-w-0"
                    />
                  </div>

                  {/* Mobile Icon-Only Filters (< sm) */}
                  <div className="flex sm:hidden shrink-0 items-center gap-1.5">
                    <div className="relative">
                      <div
                        aria-hidden="true"
                        className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                          categoryFilter !== "ALL"
                            ? "bg-[#E7F4ED] border-[#0D7A47]/30 text-[#0D7A47]"
                            : "bg-[#F5F6F8] border-zinc-200/80 text-zinc-600"
                        }`}
                      >
                        <Tag className="h-3.5 w-3.5" />
                      </div>
                      {categoryFilter !== "ALL" && (
                        <span className="pointer-events-none absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0D7A47] ring-2 ring-white" />
                      )}
                      <select
                        value={categoryFilter}
                        onChange={(e) => {
                          setCategoryFilter(e.target.value);
                          setPage(1);
                        }}
                        aria-label="Filter by category"
                        title="Filter by category"
                        className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat === "ALL" ? "All Categories" : cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="relative">
                      <div
                        aria-hidden="true"
                        className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                          filterDate
                            ? "bg-[#E7F4ED] border-[#0D7A47]/30 text-[#0D7A47]"
                            : "bg-[#F5F6F8] border-zinc-200/80 text-zinc-600"
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" />
                      </div>
                      {filterDate && (
                        <span className="pointer-events-none absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#0D7A47] ring-2 ring-white" />
                      )}
                      <input
                        type="date"
                        value={filterDate}
                        onChange={(e) => {
                          setFilterDate(e.target.value);
                          setPage(1);
                        }}
                        aria-label="Filter by date"
                        title="Filter by date"
                        className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Desktop Date Filter (sm+) */}
                  <div className="hidden sm:flex shrink-0 items-center gap-1.5">
                    <input
                      type="date"
                      aria-label="Filter by date"
                      value={filterDate}
                      onChange={(e) => {
                        setFilterDate(e.target.value);
                        setPage(1);
                      }}
                      className="rounded-full border border-zinc-200 bg-[#FAFBFB] px-3 py-1.5 text-xs text-zinc-700 outline-none focus:border-[#0D7A47]"
                    />
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {(categoryFilter !== "ALL" || filterDate) && (
                <div className="flex sm:hidden flex-wrap items-center gap-1.5">
                  {categoryFilter !== "ALL" && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter("ALL");
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-medium text-[#0D7A47] cursor-pointer"
                    >
                      <span>{categoryFilter}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  {filterDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterDate("");
                        setPage(1);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E7F4ED] px-2.5 py-0.5 text-[11px] font-medium text-[#0D7A47] cursor-pointer"
                    >
                      <span>{filterDate}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              {loading && visibleExpenses.length === 0 ? (
                <ListRowsSkeleton count={5} />
              ) : visibleExpenses.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-400">
                  {hasActiveFilters
                    ? "No expenses match the selected filters."
                    : "No expenses recorded yet."}
                </p>
              ) : (
                visibleExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#F8F9FA] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[14px] font-semibold text-zinc-900 truncate">
                          {exp.title}
                        </p>
                        <span className="rounded-full bg-[#E7F4ED] px-2 py-0.5 text-[10px] font-semibold text-[#0D7A47]">
                          {exp.category}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400 truncate">
                        {new Date(exp.expenseDate).toLocaleDateString()}
                        {exp.createdBy?.name
                          ? ` · By ${exp.createdBy.name}`
                          : ""}
                        {exp.notes ? ` · ${exp.notes}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[14px] font-semibold text-zinc-900 tabular-nums">
                        ৳
                        {Number(exp.amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(exp)}
                        aria-label={`Delete ${exp.title}`}
                        className="rounded-full p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {!loading && meta.total > 0 && (
              <PaginationControls
                meta={meta}
                onPageChange={setPage}
                onLimitChange={(nextLimit) => {
                  setPageSize(nextLimit);
                  setPage(1);
                }}
                itemLabel="expenses"
              />
            )}
          </div>
      </>
    </AppShell>
  );
}

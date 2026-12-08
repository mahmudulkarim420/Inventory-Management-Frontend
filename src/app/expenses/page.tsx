"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/components/auth/AuthGuard";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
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

export default function ExpensesPage() {
  const toast = useToast();
  const { isOwner, loading: authLoading } = useAuth();

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [knownCategories, setKnownCategories] = useState<string[]>([
    ...DEFAULT_CATEGORIES,
  ]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  // Filters synced with backend query params (?category=&startDate=&endDate=)
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Create form state (shared by OWNER modal & STAFF dedicated entry card)
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("RENT");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [lastRecorded, setLastRecorded] = useState<ExpenseRecord | null>(null);

  // Delete confirmation modal (OWNER only)
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeFilters = useMemo(() => {
    const startIso = startDate
      ? new Date(`${startDate}T00:00:00.000Z`).toISOString()
      : undefined;
    const endIso = endDate
      ? new Date(`${endDate}T23:59:59.999Z`).toISOString()
      : undefined;
    return {
      category: categoryFilter !== "ALL" ? categoryFilter : undefined,
      startDate: startIso,
      endDate: endIso,
    };
  }, [categoryFilter, startDate, endDate]);

  const fetchExpenses = useCallback(
    async (silent = false) => {
      if (!isOwner) return;
      if (!silent) setRefreshing(true);
      try {
        const res = await expenseService.getAll(activeFilters);
        const list = Array.isArray(res.data) ? res.data : [];
        setError(null);
        setExpenses(list);
        setKnownCategories((prev) => mergeCategories(prev, list));
      } catch (err) {
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg: err instanceof Error ? err.message : "Failed to load expenses.",
          auth: isAuth,
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeFilters, isOwner]
  );

  useEffect(() => {
    if (authLoading || !isOwner) return;
    let active = true;
    expenseService
      .getAll(activeFilters)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setError(null);
        setExpenses(list);
        setKnownCategories((prev) => mergeCategories(prev, list));
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg: err instanceof Error ? err.message : "Failed to load expenses.",
          auth: isAuth,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeFilters, authLoading, isOwner]);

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
      setLastRecorded(res.data);
      setTitle("");
      setAmount("");
      setNotes("");
      setShowForm(false);
      setKnownCategories((prev) => mergeCategories(prev, [res.data]));
      toast.success(`Recorded expense "${res.data.title}".`);
      if (isOwner) {
        await fetchExpenses(true);
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to record expense."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await expenseService.remove(deleteTarget.id);
      setExpenses((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      toast.success(`Deleted expense "${deleteTarget.title}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Delete requires OWNER role."
      );
    } finally {
      setDeleting(false);
    }
  };

  const visibleExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return expenses;
    return expenses.filter(
      (exp) =>
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        (exp.notes ? exp.notes.toLowerCase().includes(q) : false)
    );
  }, [expenses, searchQuery]);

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
    startDate !== "" ||
    endDate !== "" ||
    searchQuery.trim() !== "";

  const clearFilters = () => {
    setCategoryFilter("ALL");
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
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
      actions={
        isOwner ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchExpenses()}
              disabled={refreshing}
              aria-label="Refresh expenses"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-2 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Expense</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {isOwner ? (
        <>
          {error && (
            <BackendNotice
              message={error.msg}
              isAuthError={error.auth}
              onRetry={() => void fetchExpenses()}
            />
          )}

          {/* Live KPI Strip (OWNER) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="gsap-bento-card rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-5 text-white">
              <p className="text-xs font-medium text-emerald-100/85">
                Total Operating Expenses
              </p>
              <div className="mt-2 text-[30px] font-bold">
                <AnimatedNumber value={totalAmount} decimals={2} prefix="৳" />
              </div>
            </div>
            <div className="gsap-bento-card bento-card p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-zinc-400">
                  Expense Entries
                </p>
                <div className="mt-2 text-[30px] font-bold text-zinc-900">
                  <AnimatedNumber value={visibleExpenses.length} />
                </div>
              </div>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F4ED] text-[#0D7A47]">
                <Wallet className="h-6 w-6" />
              </span>
            </div>
            <div className="gsap-bento-card bento-card p-5 flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-400">
                  Top Category
                </p>
                <p className="mt-2 text-[22px] font-bold text-zinc-900 truncate">
                  {topCategory.name}
                </p>
                {topCategory.value > 0 && (
                  <p className="text-xs text-zinc-400 tabular-nums">
                    ৳
                    {topCategory.value.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                )}
              </div>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-600">
                <Tag className="h-5 w-5" />
              </span>
            </div>
          </div>

          {/* Add Expense Modal (OWNER) */}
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
                  className="rounded-full bg-[#0D7A47] px-5 py-2 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </AnimatedModal>

          {/* Delete Confirmation Modal (OWNER) */}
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
                    className="rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                  >
                    {deleting ? "Deleting..." : "Delete Expense"}
                  </button>
                </div>
              </div>
            )}
          </AnimatedModal>

          {/* Filters & Ledger */}
          <div className="gsap-bento-card bento-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {categoryOptions.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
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

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px] sm:w-52 sm:flex-none">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter title or notes..."
                    className="w-full rounded-full border border-zinc-200 bg-[#FAFBFB] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#0D7A47] focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-zinc-200 bg-[#FAFBFB] px-3 py-1 text-xs text-zinc-600">
                  <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                  <input
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="bg-transparent outline-none text-xs"
                  />
                  <span className="text-zinc-300">–</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="bg-transparent outline-none text-xs"
                  />
                </div>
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

            <div className="space-y-2.5">
              {visibleExpenses.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-400">
                  {loading
                    ? "Loading expenses..."
                    : hasActiveFilters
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
          </div>
        </>
      ) : (
        /* Focused Expense Entry Card for STAFF (no GET/DELETE calls, avoids 403) */
        <div className="gsap-bento-card bento-card p-5 sm:p-6 max-w-2xl space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-zinc-100">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E7F4ED] text-[#0D7A47]">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-zinc-900">
                Record Shop Expense
              </h2>
              <p className="text-xs text-zinc-500">
                Log daily operating expenses such as transport, utilities, or
                supplies
              </p>
            </div>
          </div>

          {lastRecorded && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#EFF8F3] border border-emerald-200/80 px-4 py-3 text-xs text-[#0D7A47]">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Recorded &ldquo;{lastRecorded.title}&rdquo; (
                  {lastRecorded.category}) — ৳
                  {Number(lastRecorded.amount).toFixed(2)}
                </span>
              </span>
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            {expenseFormFields}
            <div className="flex items-center justify-end pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#096138] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>{submitting ? "Recording..." : "Record Expense"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

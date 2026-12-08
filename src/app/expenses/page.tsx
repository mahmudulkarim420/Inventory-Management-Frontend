"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AnimatedModal } from "@/components/ui/AnimatedModal";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError } from "@/lib/api";
import { ExpenseRecord, expenseService } from "@/services/backend";

export default function ExpensesPage() {
  const toast = useToast();
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("RENT");
  const [amount, setAmount] = useState("250");
  const [notes, setNotes] = useState("");

  const fetchExpenses = () => {
    setLoading(true);
    expenseService
      .getAll()
      .then((res) => {
        setError(null);
        setExpenses(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg: err instanceof Error ? err.message : "Failed to load expenses.",
          auth: isAuth,
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    let active = true;
    expenseService
      .getAll()
      .then((res) => {
        if (!active) return;
        setError(null);
        setExpenses(Array.isArray(res.data) ? res.data : []);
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
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await expenseService.create({
        title,
        category,
        amount: Number(amount),
        notes: notes || undefined,
      });
      setExpenses((prev) => [res.data, ...prev]);
      setTitle("");
      setNotes("");
      setShowForm(false);
      toast.success(`Recorded expense "${res.data.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record expense.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await expenseService.remove(id);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      toast.success("Expense deleted successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete requires OWNER role.");
    }
  };

  const totalAmount = expenses.reduce((sum, x) => sum + Number(x.amount), 0);

  return (
    <AppShell
      title="Expenses"
      titleMuted="Ledger"
      subtitle="Operating costs & overhead (/api/v1/expenses)"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D7A47] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#096138] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Add Expense</span>
        </button>
      }
    >
      {error && (
        <BackendNotice
          message={error.msg}
          isAuthError={error.auth}
          onRetry={fetchExpenses}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="gsap-bento-card rounded-[24px] bg-gradient-to-br from-[#0A7843] to-[#086336] p-5 text-white">
          <p className="text-xs font-medium text-emerald-100/85">
            Total Operating Expenses
          </p>
          <div className="mt-2 text-[30px] font-bold">
            <AnimatedNumber value={totalAmount} decimals={2} prefix="$" />
          </div>
        </div>
        <div className="gsap-bento-card bento-card p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">Expense Entries</p>
            <div className="mt-2 text-[30px] font-bold text-zinc-900">
              <AnimatedNumber value={expenses.length} />
            </div>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F4ED] text-[#0D7A47]">
            <Wallet className="h-6 w-6" />
          </span>
        </div>
      </div>

      <AnimatedModal
        open={showForm}
        onClose={() => setShowForm(false)}
        title="Add Operating Expense"
        subtitle="Record rent, utility, salary, or miscellaneous costs"
        icon={<Wallet className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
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
              placeholder="Warehouse Rent"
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
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="RENT / UTILITY / SALARY"
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">
                Amount
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="w-full rounded-xl border border-zinc-200 bg-[#FAFBFB] px-3.5 py-2.5 text-sm outline-none focus:border-[#0D7A47] focus:bg-white"
            />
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
              Save Expense
            </button>
          </div>
        </form>
      </AnimatedModal>

      <div className="gsap-bento-card bento-card p-5 sm:p-6">
        <div className="space-y-2.5">
          {expenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-400">
              {loading ? "Loading expenses..." : "No expenses recorded yet."}
            </p>
          ) : (
            expenses.map((exp) => (
              <div
                key={exp.id}
                className="flex items-center justify-between rounded-xl bg-[#F8F9FA] px-4 py-3"
              >
                <div>
                  <p className="text-[14px] font-semibold text-zinc-900">
                    {exp.title}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {exp.category} · {new Date(exp.expenseDate).toLocaleDateString()}
                    {exp.notes ? ` · ${exp.notes}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[14px] font-semibold text-zinc-900 tabular-nums">
                    ${Number(exp.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDelete(exp.id)}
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
    </AppShell>
  );
}

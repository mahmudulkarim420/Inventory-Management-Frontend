"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  CashMemoSheet,
  MemoSubmitPayload,
} from "@/components/memo/CashMemoSheet";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError, getActionErrorMessage, invalidateQueryCache } from "@/lib/api";
import {
  Product,
  productService,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export default function NewPurchasePage() {
  const router = useRouter();
  const toast = useToast();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      supplierService.getAll({ limit: 200 }),
      productService.getAll({ limit: 200 }),
    ])
      .then(([supRes, prodRes]) => {
        if (!active) return;
        setSuppliers(Array.isArray(supRes.data) ? supRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        const isAuth =
          err instanceof ApiError && (err.status === 401 || err.status === 403);
        setError({
          msg:
            err instanceof Error
              ? err.message
              : "Failed to load suppliers and products.",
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

  const resolveSupplierId = async (
    party: MemoSubmitPayload["party"]
  ): Promise<string> => {
    if (party.matchedId) return party.matchedId;

    const phoneDigits = normalizeDigits(party.phone);
    if (phoneDigits) {
      const byPhone = suppliers.find(
        (s) => normalizeDigits(s.phone) === phoneDigits
      );
      if (byPhone) return byPhone.id;
    }

    const nameLower = party.name.toLowerCase();
    const byName = suppliers.find((s) => s.name.toLowerCase() === nameLower);
    if (byName && !phoneDigits) return byName.id;

    const created = await supplierService.create({
      name: party.name,
      phone: party.phone || "N/A",
      address: party.address || undefined,
    });
    return created.data.id;
  };

  const handleSubmit = async (payload: MemoSubmitPayload): Promise<boolean> => {
    if (submitLockRef.current || submitting) return false;
    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const supplierId = await resolveSupplierId(payload.party);
      const res = await purchaseService.create({
        supplierId,
        invoiceNumber: payload.invoiceNumber || undefined,
        purchaseDate: payload.date
          ? new Date(`${payload.date}T12:00:00.000Z`).toISOString()
          : undefined,
        paidAmount: payload.paidAmount,
        paymentMethod: payload.paymentMethod,
        items: payload.items.map((item) => ({
          productId: item.product.id,
          purchasePrice: item.rate,
          quantity: item.quantity,
        })),
      });

      invalidateQueryCache("purchases:");
      invalidateQueryCache("inventory:");
      invalidateQueryCache("suppliers:");
      invalidateQueryCache("dashboard:");

      toast.success(
        `Saved purchase memo with ${payload.items.length} ${
          payload.items.length === 1 ? "item" : "items"
        }.`
      );
      router.push(`/purchases?created=${encodeURIComponent(res.data.id)}`);
      return true;
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save purchase memo."));
      return false;
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="New Purchase Memo"
      subtitle="AKE Enterprise · 2-Column Cash Memo Ledger"
    >
      {error && <BackendNotice message={error.msg} isAuthError={error.auth} />}

      <CashMemoSheet
        mode="purchase"
        backHref="/purchases"
        backLabel="Back to Purchases"
        products={products}
        parties={suppliers}
        loading={loading}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </AppShell>
  );
}

"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  CashMemoSheet,
  MemoInitialValues,
  MemoRowDraft,
  MemoSubmitPayload,
} from "@/components/memo/CashMemoSheet";
import { BackendNotice } from "@/components/ui/BackendNotice";
import { useToast } from "@/components/ui/ToastProvider";
import { ApiError, getActionErrorMessage, invalidateQueryCache } from "@/lib/api";
import {
  Product,
  productService,
  PurchaseOrder,
  purchaseService,
  Supplier,
  supplierService,
} from "@/services/backend";

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function NewPurchaseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("editId") ?? "";
  const toast = useToast();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [existingPurchase, setExistingPurchase] =
    useState<PurchaseOrder | null>(null);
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
      editId ? purchaseService.getById(editId) : Promise.resolve(null),
    ])
      .then(([supRes, prodRes, editRes]) => {
        if (!active) return;
        setSuppliers(Array.isArray(supRes.data) ? supRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
        setExistingPurchase(editRes?.data ?? null);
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
  }, [editId]);

  const initialValues = useMemo<MemoInitialValues | null>(() => {
    if (loading || !editId || !existingPurchase) return null;
    const rows: Record<string, MemoRowDraft> = {};
    let loadedSubtotal = 0;
    const zeroQtyItems: Array<{ pid: string; rateNum: number }> = [];

    for (const item of existingPurchase.items || []) {
      const shape = item as unknown as {
        productId?: string;
        product?: { id?: string };
        purchasePrice?: number | string;
        unitPrice?: number | string;
        unitCost?: number | string;
        rate?: number | string;
        cost?: number | string;
        quantity?: number | string;
        qty?: number | string;
        purchasedQuantity?: number | string;
        initialQuantity?: number | string;
      };
      const pid = shape.productId ?? shape.product?.id;
      if (!pid) continue;
      const itemQty = Number(
        shape.quantity ??
          shape.qty ??
          shape.purchasedQuantity ??
          shape.initialQuantity ??
          0
      );
      const rateNum = Number(
        shape.purchasePrice ??
          shape.unitPrice ??
          shape.unitCost ??
          shape.rate ??
          shape.cost ??
          0
      );
      const prevQty = Number(rows[pid]?.qty || 0);
      const nextQty = Number((prevQty + itemQty).toFixed(3));
      if (itemQty === 0 && rateNum > 0) {
        zeroQtyItems.push({ pid, rateNum });
      }
      loadedSubtotal += itemQty * rateNum;
      rows[pid] = {
        qty: nextQty > 0 ? String(nextQty) : "",
        rate: rateNum > 0 ? String(rateNum) : "",
      };
    }

    // If a single purchased batch was already sold out (InventoryItem.quantity === 0),
    // recover its purchased qty from the server totalAmount when unambiguous.
    const serverTotal = Number(existingPurchase.totalAmount ?? 0);
    const missingAmount = serverTotal - loadedSubtotal;
    if (zeroQtyItems.length === 1 && missingAmount > 0.01) {
      const { pid, rateNum } = zeroQtyItems[0];
      const derivedQty = Number((missingAmount / rateNum).toFixed(3));
      if (derivedQty > 0) {
        const prevQty = Number(rows[pid]?.qty || 0);
        rows[pid] = {
          qty: String(Number((prevQty + derivedQty).toFixed(3))),
          rate: String(rateNum),
        };
      }
    }

    const rawDate =
      existingPurchase.purchaseDate ??
      (existingPurchase as unknown as { createdAt?: string }).createdAt;

    return {
      invoiceNumber: existingPurchase.invoiceNumber || "",
      date: rawDate ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      party: {
        matchedId: existingPurchase.supplierId,
        name: existingPurchase.supplier?.name || "",
        phone: existingPurchase.supplier?.phone || "",
        address: existingPurchase.supplier?.address || "",
      },
      rows,
      paidAmount: String(Number(existingPurchase.paidAmount ?? 0)),
      paymentMethod:
        existingPurchase.payments?.[0]?.paymentMethod || "CASH",
    };
  }, [loading, editId, existingPurchase]);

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
      const items = payload.items.map((item) => ({
        productId: item.product.id,
        purchasePrice: item.rate,
        quantity: item.quantity,
      }));
      const purchaseDate = payload.date
        ? new Date(`${payload.date}T12:00:00.000Z`).toISOString()
        : undefined;

      const res = editId
        ? await purchaseService.update(editId, {
            supplierId,
            invoiceNumber: payload.invoiceNumber || undefined,
            purchaseDate,
            paidAmount: payload.paidAmount,
            paymentMethod: payload.paymentMethod,
            items,
          })
        : await purchaseService.create({
            supplierId,
            invoiceNumber: payload.invoiceNumber || undefined,
            purchaseDate,
            paidAmount: payload.paidAmount,
            paymentMethod: payload.paymentMethod,
            items,
          });

      invalidateQueryCache("purchases:");
      invalidateQueryCache("products:");
      invalidateQueryCache("inventory:");
      invalidateQueryCache("suppliers:");
      invalidateQueryCache("supplier-payments:");
      invalidateQueryCache("reports:");
      invalidateQueryCache("dashboard:");

      toast.success(
        editId
          ? `Updated purchase memo with ${payload.items.length} ${
              payload.items.length === 1 ? "item" : "items"
            }.`
          : `Saved purchase memo with ${payload.items.length} ${
              payload.items.length === 1 ? "item" : "items"
            }.`
      );
      router.refresh();
      router.push(
        `/purchases?created=${encodeURIComponent(res.data?.id || editId)}`
      );
      return true;
    } catch (err) {
      toast.error(
        getActionErrorMessage(
          err,
          editId ? "Failed to update purchase memo." : "Failed to save purchase memo."
        )
      );
      return false;
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title={editId ? "Edit Purchase Memo" : "New Purchase Memo"}
      subtitle="AKE Enterprise · 2-Column Cash Memo Ledger"
    >
      {error && <BackendNotice message={error.msg} isAuthError={error.auth} />}

      <CashMemoSheet
        key={editId ? `edit-${editId}-${Boolean(initialValues)}` : "new-purchase"}
        mode="purchase"
        backHref="/purchases"
        backLabel="Back to Purchases"
        products={products}
        parties={suppliers}
        loading={loading}
        submitting={submitting}
        isEditMode={Boolean(editId)}
        initialValues={initialValues}
        onSubmit={handleSubmit}
      />
    </AppShell>
  );
}

export default function NewPurchasePage() {
  return (
    <Suspense fallback={null}>
      <NewPurchaseContent />
    </Suspense>
  );
}

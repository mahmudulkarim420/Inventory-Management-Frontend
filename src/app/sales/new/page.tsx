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
  Customer,
  customerService,
  inventoryService,
  InventoryUnit,
  Product,
  productService,
  SaleInvoice,
  saleService,
} from "@/services/backend";

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function NewSaleContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("editId") ?? "";
  const toast = useToast();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [availableUnits, setAvailableUnits] = useState<InventoryUnit[]>([]);
  const [existingSale, setExistingSale] = useState<SaleInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [error, setError] = useState<{ msg: string; auth: boolean } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      customerService.getAll({ limit: 200 }),
      productService.getAll({ limit: 200 }),
      inventoryService.getAll({ status: "AVAILABLE", limit: 200 }),
      editId ? saleService.getById(editId) : Promise.resolve(null),
    ])
      .then(([custRes, prodRes, invRes, editRes]) => {
        if (!active) return;
        setCustomers(Array.isArray(custRes.data) ? custRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
        setAvailableUnits(Array.isArray(invRes.data) ? invRes.data : []);
        setExistingSale(editRes?.data ?? null);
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
              : "Failed to load customers, products, and stock.",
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

  const oldSoldByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    if (!editId || !existingSale?.items) return map;
    for (const item of existingSale.items) {
      const shape = item as unknown as {
        productId?: string;
        product?: { id?: string };
      };
      const pid =
        shape.productId ??
        shape.product?.id ??
        item.inventoryItem?.productId ??
        item.inventoryItem?.product?.id;
      if (!pid) continue;
      map[pid] = Number(((map[pid] ?? 0) + Number(item.quantity ?? 0)).toFixed(3));
    }
    return map;
  }, [editId, existingSale]);

  const initialValues = useMemo<MemoInitialValues | null>(() => {
    if (loading || !editId || !existingSale) return null;
    const rows: Record<string, MemoRowDraft> = {};
    for (const item of existingSale.items || []) {
      const shape = item as unknown as {
        productId?: string;
        product?: { id?: string };
        salePrice?: number | string;
        unitPrice?: number | string;
        price?: number | string;
        quantity?: number | string;
      };
      const pid =
        shape.productId ??
        shape.product?.id ??
        item.inventoryItem?.productId ??
        item.inventoryItem?.product?.id;
      if (!pid) continue;
      const prevQty = Number(rows[pid]?.qty || 0);
      const nextQty = Number((prevQty + Number(shape.quantity ?? 0)).toFixed(3));
      const rateNum = Number(
        shape.salePrice ?? shape.unitPrice ?? shape.price ?? 0
      );
      rows[pid] = {
        qty: String(nextQty),
        rate: String(rateNum),
      };
    }

    const rawDate =
      existingSale.saleDate ??
      (existingSale as unknown as { createdAt?: string }).createdAt;

    return {
      invoiceNumber: existingSale.invoiceNumber || "",
      date: rawDate ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
      party: {
        matchedId: existingSale.customerId,
        name: existingSale.customer?.name || "",
        phone: existingSale.customer?.phone || "",
        address: existingSale.customer?.address || "",
      },
      rows,
      paidAmount: String(Number(existingSale.paidAmount ?? 0)),
      paymentMethod: existingSale.payments?.[0]?.paymentMethod || "CASH",
    };
  }, [loading, editId, existingSale]);

  const { stockByProductId, avgCostByProductId } = useMemo(() => {
    const stockMap: Record<string, number> = {};
    const costMap: Record<string, number> = {};

    for (const unit of availableUnits) {
      if (costMap[unit.productId] === undefined) {
        const unitCost = Number(
          unit.avgCost ?? unit.averageCost ?? unit.purchasePrice ?? 0
        );
        if (unitCost > 0) costMap[unit.productId] = unitCost;
      }
    }

    for (const product of products) {
      const baseStock = Math.max(
        0,
        Number(product.availableQuantity ?? product.stock?.totalAvailable ?? 0)
      );
      const restored = oldSoldByProductId[product.id] ?? 0;
      stockMap[product.id] = Number((baseStock + restored).toFixed(3));

      const prodCost = Number(
        product.avgCost ??
          product.averageCost ??
          product.stock?.avgCost ??
          product.stock?.averageCost ??
          0
      );
      if (prodCost > 0) {
        costMap[product.id] = prodCost;
      }
    }

    return { stockByProductId: stockMap, avgCostByProductId: costMap };
  }, [availableUnits, products, oldSoldByProductId]);

  const resolveCustomerId = async (
    party: MemoSubmitPayload["party"]
  ): Promise<string> => {
    if (party.matchedId) return party.matchedId;

    const phoneDigits = normalizeDigits(party.phone);
    if (phoneDigits) {
      const byPhone = customers.find(
        (c) => normalizeDigits(c.phone) === phoneDigits
      );
      if (byPhone) return byPhone.id;
    }

    const nameLower = party.name.toLowerCase();
    const byName = customers.find((c) => c.name.toLowerCase() === nameLower);
    if (byName && !phoneDigits) return byName.id;

    const created = await customerService.create({
      name: party.name,
      phone: party.phone || "N/A",
      address: party.address || undefined,
    });
    return created.data.id;
  };

  const handleSubmit = async (payload: MemoSubmitPayload): Promise<boolean> => {
    if (submitLockRef.current || submitting) return false;

    // Build old sold quantities by inventoryItemId when editing so they can be re-allocated
    const oldSoldByUnitId = new Map<
      string,
      { productId: string; quantity: number }
    >();
    if (editId && existingSale?.items) {
      for (const oldItem of existingSale.items) {
        const pid =
          oldItem.inventoryItem?.productId || oldItem.inventoryItem?.product?.id;
        if (!pid) continue;
        const prev = oldSoldByUnitId.get(oldItem.inventoryItemId);
        oldSoldByUnitId.set(oldItem.inventoryItemId, {
          productId: pid,
          quantity: (prev?.quantity ?? 0) + Number(oldItem.quantity ?? 0),
        });
      }
    }

    const saleItems: Array<{
      inventoryItemId: string;
      salePrice: number;
      quantity: number;
    }> = [];

    for (const item of payload.items) {
      let remaining = item.quantity;
      const poolMap = new Map<string, number>();

      for (const u of availableUnits) {
        if (u.productId === item.product.id && Number(u.quantity ?? 0) > 0) {
          poolMap.set(u.id, (poolMap.get(u.id) ?? 0) + Number(u.quantity ?? 0));
        }
      }
      for (const [unitId, oldInfo] of oldSoldByUnitId.entries()) {
        if (oldInfo.productId === item.product.id && oldInfo.quantity > 0) {
          poolMap.set(unitId, (poolMap.get(unitId) ?? 0) + oldInfo.quantity);
        }
      }

      const poolTotal = Array.from(poolMap.values()).reduce((s, q) => s + q, 0);
      if (poolTotal + 0.0001 < remaining) {
        try {
          const prodInvRes = await inventoryService.getAll({
            productId: item.product.id,
            status: "AVAILABLE",
            limit: 200,
          });
          if (Array.isArray(prodInvRes.data)) {
            poolMap.clear();
            for (const u of prodInvRes.data) {
              if (Number(u.quantity ?? 0) > 0) {
                poolMap.set(u.id, Number(u.quantity ?? 0));
              }
            }
            for (const [unitId, oldInfo] of oldSoldByUnitId.entries()) {
              if (oldInfo.productId === item.product.id && oldInfo.quantity > 0) {
                poolMap.set(unitId, (poolMap.get(unitId) ?? 0) + oldInfo.quantity);
              }
            }
          }
        } catch {
          // Fall back to cached pool
        }
      }

      for (const [unitId, avail] of poolMap.entries()) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, avail);
        if (take > 0) {
          saleItems.push({
            inventoryItemId: unitId,
            salePrice: item.rate,
            quantity: Number(take.toFixed(3)),
          });
          remaining = Number((remaining - take).toFixed(6));
        }
      }
      if (remaining > 0.0001) {
        toast.error(
          `Insufficient available stock for "${item.product.name}".`
        );
        return false;
      }
    }

    submitLockRef.current = true;
    setSubmitting(true);

    try {
      const customerId = await resolveCustomerId(payload.party);
      const saleDate = payload.date
        ? new Date(`${payload.date}T12:00:00.000Z`).toISOString()
        : undefined;
      const notes = payload.invoiceNumber
        ? `Memo Ref: ${payload.invoiceNumber}`
        : undefined;

      const res = editId
        ? await saleService.update(editId, {
            customerId,
            paidAmount: payload.paidAmount,
            paymentMethod: payload.paymentMethod,
            saleDate,
            notes,
            items: saleItems,
          })
        : await saleService.create({
            customerId,
            discount: 0,
            paidAmount: payload.paidAmount,
            paymentMethod: payload.paymentMethod,
            saleDate,
            notes,
            items: saleItems,
          });

      invalidateQueryCache("sales:");
      invalidateQueryCache("products:");
      invalidateQueryCache("inventory:");
      invalidateQueryCache("customers:");
      invalidateQueryCache("payments:");
      invalidateQueryCache("reports:");
      invalidateQueryCache("dashboard:");

      try {
        const [freshProd, freshInv] = await Promise.all([
          productService.getAll({ limit: 200 }),
          inventoryService.getAll({ status: "AVAILABLE", limit: 200 }),
        ]);
        if (Array.isArray(freshProd.data)) {
          setProducts(freshProd.data);
        }
        if (Array.isArray(freshInv.data)) {
          setAvailableUnits(freshInv.data);
        }
      } catch {
        // Non-blocking stock refresh
      }

      toast.success(
        editId
          ? `Updated sale memo ${res.data?.invoiceNumber || ""} with ${payload.items.length} ${
              payload.items.length === 1 ? "item" : "items"
            }.`
          : `Saved sale memo ${res.data.invoiceNumber} with ${payload.items.length} ${
              payload.items.length === 1 ? "item" : "items"
            }.`
      );
      router.refresh();
      router.push(
        `/sales?created=${encodeURIComponent(res.data?.id || editId)}`
      );
      return true;
    } catch (err) {
      toast.error(
        getActionErrorMessage(
          err,
          editId ? "Failed to update sale memo." : "Failed to save sale memo."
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
      title={editId ? "Edit Sale Memo" : "New Sale Memo"}
      subtitle="AKE Enterprise · 2-Column Cash Memo Ledger"
    >
      {error && <BackendNotice message={error.msg} isAuthError={error.auth} />}

      <CashMemoSheet
        key={editId ? `edit-${editId}-${Boolean(initialValues)}` : "new-sale"}
        mode="sale"
        backHref="/sales"
        backLabel="Back to Sales"
        products={products}
        parties={customers}
        stockByProductId={stockByProductId}
        avgCostByProductId={avgCostByProductId}
        loading={loading}
        submitting={submitting}
        isEditMode={Boolean(editId)}
        initialValues={initialValues}
        onSubmit={handleSubmit}
      />
    </AppShell>
  );
}

export default function NewSalePage() {
  return (
    <Suspense fallback={null}>
      <NewSaleContent />
    </Suspense>
  );
}

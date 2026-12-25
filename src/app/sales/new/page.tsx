"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Customer,
  customerService,
  inventoryService,
  InventoryUnit,
  Product,
  productService,
  saleService,
} from "@/services/backend";

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export default function NewSalePage() {
  const router = useRouter();
  const toast = useToast();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [availableUnits, setAvailableUnits] = useState<InventoryUnit[]>([]);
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
    ])
      .then(([custRes, prodRes, invRes]) => {
        if (!active) return;
        setCustomers(Array.isArray(custRes.data) ? custRes.data : []);
        setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
        setAvailableUnits(Array.isArray(invRes.data) ? invRes.data : []);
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
  }, []);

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
      stockMap[product.id] = Math.max(
        0,
        Number(product.availableQuantity ?? product.stock?.totalAvailable ?? 0)
      );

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
  }, [availableUnits, products]);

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

    const saleItems: Array<{
      inventoryItemId: string;
      salePrice: number;
      quantity: number;
    }> = [];

    for (const item of payload.items) {
      let remaining = item.quantity;
      let matchingUnits = availableUnits.filter(
        (u) => u.productId === item.product.id && Number(u.quantity ?? 0) > 0
      );
      const cachedTotal = matchingUnits.reduce(
        (sum, u) => sum + Number(u.quantity ?? 0),
        0
      );
      if (cachedTotal + 0.0001 < remaining) {
        try {
          const prodInvRes = await inventoryService.getAll({
            productId: item.product.id,
            status: "AVAILABLE",
            limit: 200,
          });
          if (Array.isArray(prodInvRes.data)) {
            matchingUnits = prodInvRes.data.filter(
              (u) => Number(u.quantity ?? 0) > 0
            );
          }
        } catch {
          // Fall back to cached units if per-product fetch fails
        }
      }
      for (const u of matchingUnits) {
        if (remaining <= 0) break;
        const avail = Number(u.quantity ?? 0);
        const take = Math.min(remaining, avail);
        if (take > 0) {
          saleItems.push({
            inventoryItemId: u.id,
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
      const res = await saleService.create({
        customerId,
        discount: 0,
        paidAmount: payload.paidAmount,
        paymentMethod: payload.paymentMethod,
        saleDate: payload.date
          ? new Date(`${payload.date}T12:00:00.000Z`).toISOString()
          : undefined,
        notes: payload.invoiceNumber
          ? `Memo Ref: ${payload.invoiceNumber}`
          : undefined,
        items: saleItems,
      });

      invalidateQueryCache("sales:");
      invalidateQueryCache("inventory:");
      invalidateQueryCache("customers:");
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
        `Saved sale memo ${res.data.invoiceNumber} with ${payload.items.length} ${
          payload.items.length === 1 ? "item" : "items"
        }.`
      );
      router.push(`/sales?created=${encodeURIComponent(res.data.id)}`);
      return true;
    } catch (err) {
      toast.error(getActionErrorMessage(err, "Failed to save sale memo."));
      return false;
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="New Sale Memo"
      subtitle="AKE Enterprise · 2-Column Cash Memo Ledger"
    >
      {error && <BackendNotice message={error.msg} isAuthError={error.auth} />}

      <CashMemoSheet
        mode="sale"
        backHref="/sales"
        backLabel="Back to Sales"
        products={products}
        parties={customers}
        stockByProductId={stockByProductId}
        avgCostByProductId={avgCostByProductId}
        loading={loading}
        submitting={submitting}
        onSubmit={handleSubmit}
      />
    </AppShell>
  );
}

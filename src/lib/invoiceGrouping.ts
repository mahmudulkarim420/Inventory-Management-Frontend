import { InventoryUnit, SaleInvoiceItem } from "@/services/backend";

export interface GroupedSaleLine {
  key: string;
  productName: string;
  unitLabel: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  totalCost: number;
  unitCost: number;
  estMargin: number;
}

export function groupSaleItems(items: SaleInvoiceItem[] = []): GroupedSaleLine[] {
  const groups = new Map<string, GroupedSaleLine>();
  for (const item of items) {
    const unit = item.inventoryItem;
    const productName = unit?.product?.name || "Inventory Item";
    const productKey = unit?.productId || unit?.product?.id || productName;
    const unitLabel = item.unit || unit?.unit || unit?.product?.unit || "PCS";
    const qty = Number(item.quantity ?? 1);
    const unitPrice = Number(item.salePrice || 0);
    const lineTotal = unitPrice * qty;
    const itemUnitCost = Number(item.unitCost ?? unit?.purchasePrice ?? 0);
    const lineCost = itemUnitCost * qty;
    const key = `${productKey}::${unitLabel}::${unitPrice.toFixed(4)}`;

    const existing = groups.get(key);
    if (existing) {
      existing.quantity = Number((existing.quantity + qty).toFixed(3));
      existing.lineTotal = Number((existing.lineTotal + lineTotal).toFixed(2));
      existing.totalCost = Number((existing.totalCost + lineCost).toFixed(2));
      existing.unitCost =
        existing.quantity > 0 ? existing.totalCost / existing.quantity : 0;
      existing.estMargin = existing.lineTotal - existing.totalCost;
    } else {
      groups.set(key, {
        key,
        productName,
        unitLabel,
        quantity: Number(qty.toFixed(3)),
        unitPrice,
        lineTotal: Number(lineTotal.toFixed(2)),
        totalCost: Number(lineCost.toFixed(2)),
        unitCost: itemUnitCost,
        estMargin: lineTotal - lineCost,
      });
    }
  }
  return Array.from(groups.values());
}

export interface GroupedPurchaseLine {
  key: string;
  productName: string;
  unitLabel: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export function groupPurchaseItems(
  items: InventoryUnit[] = []
): GroupedPurchaseLine[] {
  const groups = new Map<string, GroupedPurchaseLine>();
  for (const unit of items) {
    const productName = unit.product?.name || "Inventory Item";
    const productKey = unit.productId || unit.product?.id || productName;
    const unitLabel = unit.unit || unit.product?.unit || "PCS";
    const qty = Number(unit.quantity ?? 0);
    const unitCost = Number(unit.purchasePrice || 0);
    const lineTotal = unitCost * qty;
    const key = `${productKey}::${unitLabel}::${unitCost.toFixed(4)}`;

    const existing = groups.get(key);
    if (existing) {
      existing.quantity = Number((existing.quantity + qty).toFixed(3));
      existing.lineTotal = Number((existing.lineTotal + lineTotal).toFixed(2));
    } else {
      groups.set(key, {
        key,
        productName,
        unitLabel,
        quantity: Number(qty.toFixed(3)),
        unitCost,
        lineTotal: Number(lineTotal.toFixed(2)),
      });
    }
  }
  return Array.from(groups.values());
}

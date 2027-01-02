import {
  PurchaseOrder,
  PurchasePaymentStatus,
  SaleInvoice,
} from "@/services/backend";

function formatBdt(value: number | string | undefined | null): string {
  const num = Number(value || 0);
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function normalizePhoneForWhatsApp(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("01") && digits.length === 11) {
    return `88${digits}`;
  }
  if (digits.startsWith("880") && digits.length >= 13) {
    return digits;
  }
  return "";
}

function resolveSaleStatus(
  paid: number,
  due: number
): PurchasePaymentStatus {
  if (due <= 0) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

function resolvePurchaseStatus(
  purchase: PurchaseOrder,
  total: number,
  paid: number
): PurchasePaymentStatus {
  if (purchase.status) return purchase.status;
  if (total > 0 && paid >= total) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

type WhatsAppItemShape = {
  productId?: string | null;
  productName?: string | null;
  name?: string | null;
  unit?: string | null;
  quantity?: number | string | null;
  qty?: number | string | null;
  purchasePrice?: number | string | null;
  salePrice?: number | string | null;
  unitPrice?: number | string | null;
  unitCost?: number | string | null;
  cost?: number | string | null;
  price?: number | string | null;
  lineTotal?: number | string | null;
  total?: number | string | null;
  subtotal?: number | string | null;
  product?: { id?: string | null; name?: string | null; unit?: string | null } | null;
  inventoryItem?: {
    productId?: string | null;
    unit?: string | null;
    purchasePrice?: number | string | null;
    unitCost?: number | string | null;
    product?: { id?: string | null; name?: string | null; unit?: string | null } | null;
  } | null;
};

function resolveItemProductName(item: WhatsAppItemShape): string {
  return (
    item.inventoryItem?.product?.name ||
    item.product?.name ||
    item.productName ||
    item.name ||
    "Item"
  );
}

function resolveItemUnit(item: WhatsAppItemShape): string {
  return (
    item.unit ||
    item.inventoryItem?.product?.unit ||
    item.product?.unit ||
    item.inventoryItem?.unit ||
    "PCS"
  );
}

interface GroupedWhatsAppLine {
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

function appendGroupedLine(
  groups: Map<string, GroupedWhatsAppLine>,
  shape: WhatsAppItemShape,
  quantity: number,
  unitPrice: number,
  lineTotal: number
): void {
  const productName = resolveItemProductName(shape);
  const productKey =
    shape.productId ||
    shape.product?.id ||
    shape.inventoryItem?.productId ||
    shape.inventoryItem?.product?.id ||
    productName;
  const unit = resolveItemUnit(shape);
  const key = `${productKey}::${unit}::${unitPrice.toFixed(4)}`;

  const existing = groups.get(key);
  if (existing) {
    existing.quantity = Number((existing.quantity + quantity).toFixed(3));
    existing.lineTotal = Number((existing.lineTotal + lineTotal).toFixed(2));
  } else {
    groups.set(key, {
      productName,
      unit,
      quantity: Number(quantity.toFixed(3)),
      unitPrice,
      lineTotal: Number(lineTotal.toFixed(2)),
    });
  }
}

export function buildSaleInvoiceWhatsAppText(sale: SaleInvoice): string {
  const total = Number(sale.totalAmount || 0);
  const paid = Number(sale.paidAmount || 0);
  const due = Number(sale.dueAmount ?? Math.max(0, total - paid));
  const status = resolveSaleStatus(paid, due);
  const dateStr = new Date(sale.saleDate).toLocaleDateString();

  const lines: string[] = [
    "*AKE Enterprise*",
    `*Sales Invoice:* ${sale.invoiceNumber}`,
    `*Date:* ${dateStr}`,
    `*Customer:* ${sale.customer?.name || "Walk-in Customer"}`,
  ];

  if (sale.items && sale.items.length > 0) {
    lines.push("", "*Items:*");
    const groups = new Map<string, GroupedWhatsAppLine>();
    for (const item of sale.items) {
      const shape = item as unknown as WhatsAppItemShape;
      const qty = Number(shape.quantity ?? shape.qty ?? 1);
      const rawUnitPrice = Number(
        shape.salePrice ?? shape.unitPrice ?? shape.price ?? 0
      );
      const lineTotal = Number(
        shape.lineTotal ?? shape.total ?? shape.subtotal ?? rawUnitPrice * qty
      );
      const unitPrice =
        rawUnitPrice > 0 || qty <= 0 ? rawUnitPrice : lineTotal / qty;
      appendGroupedLine(groups, shape, qty, unitPrice, lineTotal);
    }
    for (const entry of groups.values()) {
      lines.push(
        `• ${entry.productName} — ${entry.quantity} ${entry.unit} × ৳${formatBdt(entry.unitPrice)} = ৳${formatBdt(entry.lineTotal)}`
      );
    }
  }

  lines.push(
    "",
    `*Total:* ৳${formatBdt(total)}`,
    `*Paid:* ৳${formatBdt(paid)}`,
    `*Due:* ৳${formatBdt(due)}`,
    `*Status:* ${status}`,
    "",
    "Thank you for doing business with us!"
  );

  return lines.join("\n");
}

export function buildPurchaseInvoiceWhatsAppText(
  purchase: PurchaseOrder
): string {
  const total = Number(purchase.totalAmount || 0);
  const paid = Number(purchase.paidAmount || 0);
  const due = Number(purchase.dueAmount ?? Math.max(0, total - paid));
  const status = resolvePurchaseStatus(purchase, total, paid);
  const dateStr = new Date(purchase.purchaseDate).toLocaleDateString();
  const ref = purchase.invoiceNumber?.trim() || "Internal / No Ref";

  const lines: string[] = [
    "*AKE Enterprise*",
    `*Purchase Order:* ${ref}`,
    `*Date:* ${dateStr}`,
    `*Supplier:* ${purchase.supplier?.name || "Supplier"}`,
  ];

  const rawItems =
    purchase.items && purchase.items.length > 0
      ? purchase.items
      : ((purchase as unknown as { inventoryItems?: unknown[] }).inventoryItems ??
          []);

  if (rawItems.length > 0) {
    lines.push("", "*Items:*");
    const groups = new Map<string, GroupedWhatsAppLine>();
    for (const item of rawItems) {
      const shape = item as unknown as WhatsAppItemShape;
      const qty = Number(shape.quantity ?? shape.qty ?? 0);
      const rawUnitPrice = Number(
        shape.purchasePrice ??
          shape.unitPrice ??
          shape.unitCost ??
          shape.cost ??
          shape.inventoryItem?.purchasePrice ??
          shape.inventoryItem?.unitCost ??
          0
      );
      let lineTotal = Number(
        shape.lineTotal ?? shape.total ?? shape.subtotal ?? rawUnitPrice * qty
      );
      let unitPrice =
        rawUnitPrice > 0 || qty <= 0 ? rawUnitPrice : lineTotal / qty;

      if (rawItems.length === 1 && unitPrice === 0 && total > 0 && qty > 0) {
        unitPrice = total / qty;
        lineTotal = total;
      }

      appendGroupedLine(groups, shape, qty, unitPrice, lineTotal);
    }
    for (const entry of groups.values()) {
      lines.push(
        `• ${entry.productName} — ${entry.quantity} ${entry.unit} × ৳${formatBdt(entry.unitPrice)} = ৳${formatBdt(entry.lineTotal)}`
      );
    }
  }

  lines.push(
    "",
    `*Total:* ৳${formatBdt(total)}`,
    `*Paid:* ৳${formatBdt(paid)}`,
    `*Due:* ৳${formatBdt(due)}`,
    `*Status:* ${status}`,
    "",
    "Thank you for doing business with us!"
  );

  return lines.join("\n");
}

export interface PartyAccountSummary {
  name: string;
  phone?: string | null;
  totalBills?: number;
  totalPurchased?: number;
  totalPaid?: number;
  totalDue?: number;
}

function buildPartySummaryWhatsAppText(
  roleLabel: "Supplier" | "Customer",
  party: PartyAccountSummary
): string {
  const totalAmount = Number(party.totalPurchased || 0);
  const totalDue = Number(party.totalDue || 0);
  const totalPaid =
    party.totalPaid !== undefined
      ? Number(party.totalPaid)
      : Math.max(0, totalAmount - totalDue);
  const totalBills = Number(party.totalBills ?? 0);

  return [
    "*AKE Enterprise*",
    `*Account Summary (${roleLabel})*`,
    `*Name:* ${party.name || roleLabel}`,
    `*Phone:* ${party.phone || "N/A"}`,
    "",
    `*Total Bills:* ${totalBills}`,
    `*Total Amount:* ৳${formatBdt(totalAmount)}`,
    `*Total Paid:* ৳${formatBdt(totalPaid)}`,
    `*Total Due:* ৳${formatBdt(totalDue)}`,
    "",
    "Thank you for doing business with us!",
  ].join("\n");
}

export function buildSupplierSummaryWhatsAppText(
  supplier: PartyAccountSummary
): string {
  return buildPartySummaryWhatsAppText("Supplier", supplier);
}

export function buildCustomerSummaryWhatsAppText(
  customer: PartyAccountSummary
): string {
  return buildPartySummaryWhatsAppText("Customer", customer);
}

export function openWhatsAppShare(
  phone: string | undefined | null,
  message: string
): void {
  const normalized = normalizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  const url = normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

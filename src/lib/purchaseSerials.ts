import { ProductCondition } from "@/services/backend";

export interface DraftPurchaseItem {
  productId: string;
  serialNumber: string;
  condition: ProductCondition;
  purchasePrice: string;
  warrantyDays: string;
  isSerialized: boolean;
  quantity: string;
}

export const EMPTY_PURCHASE_ITEM: DraftPurchaseItem = {
  productId: "",
  serialNumber: "",
  condition: "NEW",
  purchasePrice: "120",
  warrantyDays: "365",
  isSerialized: true,
  quantity: "1",
};

const SERIAL_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generate a unique SN-YYYYMMDD-XXXX or BATCH-YYYYMMDD-XXXX code not in `used`.
 */
export function createUniqueSerial(used: Set<string>, prefix = "SN"): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const datePart = `${y}${m}${d}`;

  for (let attempt = 0; attempt < 100; attempt++) {
    let suffix = "";
    for (let i = 0; i < 4; i++) {
      suffix += SERIAL_CHARS[Math.floor(Math.random() * SERIAL_CHARS.length)];
    }
    const candidate = `${prefix}-${datePart}-${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${prefix}-${datePart}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

/**
 * Parse newline/comma-separated serial numbers and deduplicate against already-added rows.
 * Preserves all valid unique entries (supports 500+ units without artificial caps).
 */
export function parseBulkSerialLines(
  rawText: string,
  existingDrafts: DraftPurchaseItem[]
): string[] {
  const seen = new Set<string>();
  const existing = new Set(
    existingDrafts
      .map((item) => item.serialNumber.trim().toLowerCase())
      .filter(Boolean)
  );
  const valid: string[] = [];

  for (const raw of rawText.split(/[\r\n,]+/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key) || existing.has(key)) continue;
    seen.add(key);
    valid.push(trimmed);
  }

  return valid;
}

/**
 * Compute total physical units represented across serialized & bulk-quantity draft rows.
 */
export function getDraftPurchaseUnitCount(items: DraftPurchaseItem[]): number {
  return items.reduce((sum, item) => {
    if (item.isSerialized) return sum + 1;
    const qty = Math.floor(Number(item.quantity));
    return sum + (Number.isFinite(qty) && qty > 0 ? qty : 1);
  }, 0);
}

/**
 * Compute total cost across all draft purchase rows (Unit Cost × Quantity).
 */
export function getDraftPurchaseTotal(items: DraftPurchaseItem[]): number {
  return items.reduce((sum, item) => {
    const price = Number(item.purchasePrice) || 0;
    const qty = item.isSerialized
      ? 1
      : Math.max(1, Math.floor(Number(item.quantity) || 1));
    return sum + price * qty;
  }, 0);
}

/**
 * Validate draft purchase items (both Serialized and Bulk Quantity modes)
 * and detect missing fields or intra-batch duplicate serial/SKU codes.
 */
export function validateDraftPurchaseItems(items: DraftPurchaseItem[]): {
  valid: boolean;
  error?: string;
  cleaned: Array<{
    productId: string;
    serialNumber: string;
    condition: ProductCondition;
    purchasePrice: number;
    warrantyDays?: number;
    isSerialized: boolean;
    quantity: number;
  }>;
} {
  if (items.length === 0) {
    return {
      valid: false,
      error: "Add at least one unit before saving.",
      cleaned: [],
    };
  }

  const usedCodes = new Set<string>();
  for (const item of items) {
    const code = item.serialNumber.trim().toLowerCase();
    if (code) {
      // Reserve explicit codes first so auto-generated batch SKUs cannot collide
      if (!usedCodes.has(code)) usedCodes.add(code);
    }
  }

  const seen = new Set<string>();
  const cleaned: Array<{
    productId: string;
    serialNumber: string;
    condition: ProductCondition;
    purchasePrice: number;
    warrantyDays?: number;
    isSerialized: boolean;
    quantity: number;
  }> = [];

  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    const rowNum = i + 1;
    const price = Number(row.purchasePrice);

    if (!row.productId) {
      return {
        valid: false,
        error: `Select a product on row #${rowNum}.`,
        cleaned: [],
      };
    }

    if (row.isSerialized) {
      const sn = row.serialNumber.trim();
      if (!sn) {
        return {
          valid: false,
          error: `Enter a serial number on row #${rowNum}.`,
          cleaned: [],
        };
      }
      if (!Number.isFinite(price) || price <= 0) {
        return {
          valid: false,
          error: `Enter a valid purchase price (> 0) for "${sn}".`,
          cleaned: [],
        };
      }
      const key = sn.toLowerCase();
      if (seen.has(key)) {
        return {
          valid: false,
          error: `Duplicate serial number in batch: "${sn}".`,
          cleaned: [],
        };
      }
      seen.add(key);

      cleaned.push({
        productId: row.productId,
        serialNumber: sn,
        condition: row.condition,
        purchasePrice: price,
        warrantyDays: row.warrantyDays ? Number(row.warrantyDays) : undefined,
        isSerialized: true,
        quantity: 1,
      });
    } else {
      const qty = Number(row.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        return {
          valid: false,
          error: `Quantity must be a whole number of at least 1 on row #${rowNum}.`,
          cleaned: [],
        };
      }
      if (!Number.isFinite(price) || price <= 0) {
        return {
          valid: false,
          error: `Enter a valid unit purchase price (> 0) on row #${rowNum}.`,
          cleaned: [],
        };
      }
      let batchCode = row.serialNumber.trim();
      if (!batchCode) {
        batchCode = createUniqueSerial(usedCodes, "BATCH");
        usedCodes.add(batchCode.toLowerCase());
      } else {
        const key = batchCode.toLowerCase();
        if (seen.has(key)) {
          return {
            valid: false,
            error: `Duplicate Batch/SKU code in batch: "${batchCode}".`,
            cleaned: [],
          };
        }
      }
      seen.add(batchCode.toLowerCase());

      cleaned.push({
        productId: row.productId,
        serialNumber: batchCode,
        condition: row.condition,
        purchasePrice: price,
        warrantyDays: row.warrantyDays ? Number(row.warrantyDays) : undefined,
        isSerialized: false,
        quantity: qty,
      });
    }
  }

  return { valid: true, cleaned };
}

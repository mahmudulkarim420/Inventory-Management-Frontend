import { ProductCondition } from "@/services/backend";

export interface DraftPurchaseItem {
  productId: string;
  serialNumber: string;
  condition: ProductCondition;
  purchasePrice: string;
  warrantyDays: string;
}

export const EMPTY_PURCHASE_ITEM: DraftPurchaseItem = {
  productId: "",
  serialNumber: "",
  condition: "NEW",
  purchasePrice: "120",
  warrantyDays: "365",
};

const SERIAL_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Generate a unique SN-YYYYMMDD-XXXX serial number not present in `used`.
 */
export function createUniqueSerial(used: Set<string>): string {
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
    const candidate = `SN-${datePart}-${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `SN-${datePart}-${Date.now().toString(36).slice(-5).toUpperCase()}`;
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
 * Validate draft purchase items and detect missing fields or intra-batch duplicate serials.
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
  }>;
} {
  if (items.length === 0) {
    return {
      valid: false,
      error: "Add at least one serialized unit before saving.",
      cleaned: [],
    };
  }

  const seen = new Set<string>();
  const cleaned: Array<{
    productId: string;
    serialNumber: string;
    condition: ProductCondition;
    purchasePrice: number;
    warrantyDays?: number;
  }> = [];

  for (let i = 0; i < items.length; i++) {
    const row = items[i];
    const rowNum = i + 1;
    const sn = row.serialNumber.trim();
    const price = Number(row.purchasePrice);

    if (!row.productId) {
      return {
        valid: false,
        error: `Select a product on row #${rowNum}.`,
        cleaned: [],
      };
    }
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
    });
  }

  return { valid: true, cleaned };
}

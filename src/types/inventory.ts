export type NavTabId =
  | "dashboard"
  | "inventory"
  | "products"
  | "purchases"
  | "sales"
  | "payments"
  | "orders"
  | "suppliers"
  | "customers"
  | "expenses"
  | "analytics"
  | "settings";

export type SideSectionId =
  | "overview"
  | "inventory"
  | "products"
  | "analytics"
  | "purchases"
  | "sales"
  | "payments"
  | "suppliers"
  | "customers"
  | "expenses"
  | "settings"
  | "login";

export type DateRangePresetId = "jun-aug" | "apr-jun" | "last-30" | "q2-2025";

export type MovementGranularity = "Monthly" | "Annually";

export type StockFlowDirection = "inbound" | "outbound";

export type StockMovementStatus = "In Stock" | "Restocked" | "Low Stock";

export interface MonthlyBarDatum {
  label: string;
  units: number;
  maxScale: number;
  deltaPercent: string;
  highlighted?: boolean;
}

export interface StockFlowPoint {
  label: string;
  value: number;
}

export interface SupplierProfile {
  id: string;
  name: string;
  category: string;
  leadTime: string;
  initials: string;
  bgGradient: string;
  accentColor: string;
}

export interface InventoryHistoryItem {
  id: string;
  sku: string;
  name: string;
  category: "electronics" | "peripherals" | "displays" | "audio" | "storage";
  deltaPercent: string;
  date: string;
  time: string;
  status: StockMovementStatus;
  quantity: number;
  valueUsd: number;
  warehouse: string;
}

export interface DashboardSnapshot {
  id: DateRangePresetId;
  label: string;
  totalStockValuation: number;
  skuCountLabel: string;
  capacityPercent: number;
  weeklyRestockUnits: number;
  weeklyRestockDelta: string;
  pendingRestockValue: number;
  pendingRestockDelta: string;
  monthlyMovement: MonthlyBarDatum[];
  annualMovement: MonthlyBarDatum[];
  inboundBalance: number;
  outboundBalance: number;
  inboundSeries: StockFlowPoint[];
  outboundSeries: StockFlowPoint[];
}

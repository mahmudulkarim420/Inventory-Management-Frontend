import {
  apiFetch,
  ApiResponse,
  getCachedSessionUser,
  getStoredUserProfile,
  setAccessToken,
  setCachedSessionUser,
  setStoredUserProfile,
} from "@/lib/api";

export type UserRole = "OWNER";
export type ProductCondition = "NEW" | "USED";
export type ItemStatus = "AVAILABLE" | "SOLD" | "DAMAGED";
export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "BANK" | "CARD";
export type PurchasePaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
export type UnitType = "PCS" | "KG";

export interface AuthUser {
  id: string;
  sessionId?: string;
  name?: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit?: UnitType;
  description?: string | null;
  availableQuantity?: number | string | null;
  avgCost?: number | string | null;
  averageCost?: number | string | null;
  createdAt: string;
  stock?: {
    totalAvailable: number;
    avgCost?: number | string | null;
    averageCost?: number | string | null;
    totalValue?: number | string | null;
    new?: number;
    used?: number;
  };
}

export interface InventoryUnit {
  id: string;
  quantity: number;
  unit?: UnitType;
  condition?: ProductCondition;
  status: ItemStatus;
  purchasePrice: number | string;
  avgCost?: number | string | null;
  averageCost?: number | string | null;
  productId: string;
  product?: Pick<
    Product,
    "id" | "name" | "category" | "unit" | "avgCost"
  >;
  purchase?: {
    id: string;
    invoiceNumber?: string | null;
    purchaseDate?: string;
    supplier?: { id: string; name: string };
  } | null;
  saleItem?: {
    sale?: {
      id: string;
      invoiceNumber: string;
      saleDate: string;
      customer?: { id: string; name: string; phone: string };
    };
  } | null;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  createdAt: string;
  totalPurchased?: number;
  totalPaid?: number;
  totalDue?: number;
  _count?: { purchases?: number; supplierPayments?: number };
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  createdAt: string;
  totalPurchased?: number;
  totalDue?: number;
  _count?: { sales?: number };
}

export type InventoryItem = InventoryUnit;

export interface PurchaseOrder {
  id: string;
  invoiceNumber?: string | null;
  supplierId: string;
  supplier?: Pick<Supplier, "id" | "name"> & {
    phone?: string | null;
    address?: string | null;
  };
  createdBy?: { id: string; name?: string; role?: UserRole } | null;
  _count?: { items?: number; payments?: number };
  totalAmount: number | string;
  paidAmount: number | string;
  dueAmount: number | string;
  status: PurchasePaymentStatus;
  purchaseDate: string;
  notes?: string | null;
  items?: InventoryUnit[];
  payments?: SupplierPayment[];
}

export type Purchase = PurchaseOrder;

export interface SaleInvoiceItem {
  id: string;
  inventoryItemId: string;
  quantity?: number;
  unit?: UnitType;
  unitCost: number | string;
  salePrice: number | string;
  inventoryItem?: InventoryUnit;
}

export type SaleItem = SaleInvoiceItem;

export interface SaleInvoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customer?: Pick<Customer, "id" | "name"> & {
    phone?: string | null;
    address?: string | null;
  };
  createdBy?: { id: string; name?: string; role?: UserRole } | null;
  _count?: { items?: number };
  items?: SaleInvoiceItem[];
  payments?: PaymentRecord[];
  subTotal: number | string;
  discount: number | string;
  totalAmount: number | string;
  paidAmount: number | string;
  dueAmount: number | string;
  saleDate: string;
  notes?: string | null;
}

export interface PaymentRecord {
  id: string;
  customerId?: string;
  customer?: Pick<Customer, "id" | "name"> & { phone?: string | null };
  saleId: string;
  sale?: Pick<SaleInvoice, "id" | "invoiceNumber"> & {
    totalAmount?: number | string;
    dueAmount?: number | string;
  };
  amount: number | string;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  notes?: string | null;
}

export interface SupplierPayment {
  id: string;
  supplierId?: string;
  supplier?: Pick<Supplier, "id" | "name"> & { phone?: string | null };
  purchaseId: string;
  purchase?: Pick<PurchaseOrder, "id" | "invoiceNumber"> & {
    totalAmount?: number | string;
    paidAmount?: number | string;
    dueAmount?: number | string;
    status?: PurchasePaymentStatus;
  };
  amount: number | string;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  notes?: string | null;
}

export type SupplierPaymentRecord = SupplierPayment;

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number | string;
  expenseDate: string;
  notes?: string | null;
  createdBy?: {
    id: string;
    name: string;
    role?: string;
  };
}

export interface DashboardReportSummary {
  sales: {
    totalInvoices: number;
    totalRevenue: number;
    totalCollected: number;
    totalCustomerDue: number;
  };
  purchases: {
    totalPurchases: number;
    totalPurchaseCost: number;
    totalPaidToSuppliers?: number;
    totalSupplierDue?: number;
  };
  stock: {
    totalAvailableUnits: number;
    newUnits: number;
    usedUnits: number;
    totalStockValuation: number;
    newStockValuation: number;
    usedStockValuation: number;
  };
  expenses: {
    totalExpenseEntries: number;
    totalExpenses: number;
  };
}

export interface ProfitLossReport {
  period: { startDate: string; endDate: string };
  summary: {
    invoiceCount: number;
    totalGrossSales: number;
    totalDiscount: number;
    netSales: number;
    costOfGoodsSold: number;
    grossProfit: number;
    totalExpenses: number;
    netProfit: number;
  };
}

let inFlightMePromise: Promise<ApiResponse<AuthUser>> | null = null;
let lastMeResult: { data: ApiResponse<AuthUser>; ts: number } | null = null;

export const authService = {
  async login(payload: { email: string; password: string }) {
    inFlightMePromise = null;
    lastMeResult = null;
    const res = await apiFetch<{ accessToken: string; user: AuthUser }>(
      "/auth/login",
      { method: "POST", body: JSON.stringify(payload) }
    );
    if (res.data?.accessToken) {
      setAccessToken(res.data.accessToken);
    }
    if (res.data?.user) {
      setCachedSessionUser(res.data.user);
      setStoredUserProfile(res.data.user);
    }
    return res;
  },
  register(payload: {
    name: string;
    email: string;
    password: string;
    role?: UserRole;
  }) {
    return apiFetch<AuthUser>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  async getMe(force = false) {
    if (!force && lastMeResult) {
      return lastMeResult.data;
    }
    if (!force && inFlightMePromise) {
      return inFlightMePromise;
    }
    inFlightMePromise = apiFetch<AuthUser>("/auth/me")
      .then((res) => {
        const cached =
          getCachedSessionUser<AuthUser>() || getStoredUserProfile();
        if (
          res.data &&
          !res.data.name &&
          cached?.id === res.data.id &&
          cached.name
        ) {
          res.data.name = cached.name;
        }
        if (res.data) {
          setCachedSessionUser(res.data);
          setStoredUserProfile(res.data);
        }
        lastMeResult = { data: res, ts: Date.now() };
        return res;
      })
      .finally(() => {
        inFlightMePromise = null;
      });
    return inFlightMePromise;
  },
  async logout() {
    inFlightMePromise = null;
    lastMeResult = null;
    try {
      return await apiFetch<null>("/auth/logout", { method: "POST" });
    } finally {
      setAccessToken(null);
      setCachedSessionUser(null);
      setStoredUserProfile(null);
    }
  },
  async logoutAll() {
    inFlightMePromise = null;
    lastMeResult = null;
    try {
      return await apiFetch<null>("/auth/logout-all", { method: "POST" });
    } finally {
      setAccessToken(null);
      setCachedSessionUser(null);
      setStoredUserProfile(null);
    }
  },
  getSessions() {
    return apiFetch<
      Array<{
        id: string;
        userAgent?: string;
        ipAddress?: string;
        createdAt: string;
        expiresAt?: string;
      }>
    >("/auth/sessions");
  },
  revokeSession(sessionId: string) {
    return apiFetch<null>(`/auth/sessions/${sessionId}`, { method: "DELETE" });
  },
};

function appendPagination(
  params: URLSearchParams,
  filters?: { page?: number; limit?: number }
) {
  if (filters?.page) params.set("page", String(filters.page));
  if (filters?.limit) params.set("limit", String(filters.limit));
}

export const productService = {
  getAll(
    filters?:
      | { search?: string; category?: string; page?: number; limit?: number }
      | string
  ) {
    if (typeof filters === "string") {
      return apiFetch<Product[]>(`/products${filters}`);
    }
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    if (filters?.category) params.set("category", filters.category);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<Product[]>(`/products${qs}`);
  },
  getById(id: string) {
    return apiFetch<Product & { inventoryItems?: InventoryUnit[] }>(
      `/products/${id}`
    );
  },
  create(payload: {
    name: string;
    category: string;
    unit?: UnitType;
    description?: string;
  }) {
    return apiFetch<Product>("/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(
    id: string,
    payload: {
      name?: string;
      category?: string;
      unit?: UnitType;
      description?: string;
    }
  ) {
    return apiFetch<Product>(`/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  remove(id: string) {
    return apiFetch<null>(`/products/${id}`, { method: "DELETE" });
  },
};

export const inventoryService = {
  getAll(
    filters?:
      | {
          productId?: string;
          condition?: ProductCondition;
          status?: ItemStatus;
          search?: string;
          page?: number;
          limit?: number;
        }
      | string
  ) {
    if (typeof filters === "string") {
      return apiFetch<InventoryUnit[]>(`/inventory${filters}`);
    }
    const params = new URLSearchParams();
    if (filters?.productId) params.set("productId", filters.productId);
    if (filters?.condition) params.set("condition", filters.condition);
    if (filters?.status) params.set("status", filters.status);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<InventoryUnit[]>(`/inventory${qs}`);
  },
  getById(id: string) {
    return apiFetch<InventoryUnit>(`/inventory/${encodeURIComponent(id)}`);
  },
  updateStatus(id: string, status: "AVAILABLE" | "DAMAGED") {
    return apiFetch<InventoryUnit>(`/inventory/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },
};

export const supplierService = {
  getAll(
    filters?: { search?: string; page?: number; limit?: number } | string
  ) {
    if (typeof filters === "string") {
      return apiFetch<Supplier[]>(`/suppliers?search=${encodeURIComponent(filters)}`);
    }
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<Supplier[]>(`/suppliers${qs}`);
  },
  getById(id: string) {
    return apiFetch<
      Supplier & {
        purchases?: PurchaseOrder[];
        payments?: SupplierPayment[];
        supplierPayments?: SupplierPayment[];
      }
    >(`/suppliers/${id}`);
  },
  create(payload: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
  }) {
    return apiFetch<Supplier>("/suppliers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
    }
  ) {
    return apiFetch<Supplier>(`/suppliers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  remove(id: string) {
    return apiFetch<null>(`/suppliers/${id}`, { method: "DELETE" });
  },
};

export const customerService = {
  getAll(
    filters?:
      | { search?: string; hasDueOnly?: boolean; page?: number; limit?: number }
      | string
  ) {
    if (typeof filters === "string") {
      return apiFetch<Customer[]>(`/customers?search=${encodeURIComponent(filters)}`);
    }
    const params = new URLSearchParams();
    if (filters?.search) params.set("search", filters.search);
    if (filters?.hasDueOnly) params.set("hasDueOnly", "true");
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<Customer[]>(`/customers${qs}`);
  },
  getById(id: string) {
    return apiFetch<
      Customer & {
        sales?: SaleInvoice[];
        payments?: PaymentRecord[];
        totalDue?: number;
      }
    >(`/customers/${id}`);
  },
  create(payload: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
  }) {
    return apiFetch<Customer>("/customers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(
    id: string,
    payload: {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
    }
  ) {
    return apiFetch<Customer>(`/customers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  remove(id: string) {
    return apiFetch<null>(`/customers/${id}`, { method: "DELETE" });
  },
};

export const purchaseService = {
  getAll(filters?: {
    supplierId?: string;
    dueOnly?: boolean;
    status?: PurchasePaymentStatus;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.supplierId) params.set("supplierId", filters.supplierId);
    if (filters?.dueOnly) params.set("dueOnly", "true");
    if (filters?.status) params.set("status", filters.status);
    if (filters?.startDate) params.set("startDate", filters.startDate);
    if (filters?.endDate) params.set("endDate", filters.endDate);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<PurchaseOrder[]>(`/purchases${qs}`);
  },
  getById(id: string) {
    return apiFetch<PurchaseOrder>(`/purchases/${id}`);
  },
  create(payload: {
    supplierId: string;
    invoiceNumber?: string;
    purchaseDate?: string;
    notes?: string;
    paidAmount?: number;
    paymentMethod?: PaymentMethod;
    items: Array<{
      productId: string;
      purchasePrice: number;
      quantity: number;
    }>;
  }) {
    return apiFetch<PurchaseOrder>("/purchases", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const saleService = {
  getAll(filters?: {
    customerId?: string;
    dueOnly?: boolean;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.customerId) params.set("customerId", filters.customerId);
    if (filters?.dueOnly) params.set("dueOnly", "true");
    if (filters?.startDate) params.set("startDate", filters.startDate);
    if (filters?.endDate) params.set("endDate", filters.endDate);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<SaleInvoice[]>(`/sales${qs}`);
  },
  getById(id: string) {
    return apiFetch<SaleInvoice>(`/sales/${id}`);
  },
  create(payload: {
    customerId: string;
    discount?: number;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    saleDate?: string;
    notes?: string;
    items: Array<{
      inventoryItemId: string;
      salePrice: number;
      quantity: number;
    }>;
  }) {
    return apiFetch<SaleInvoice>("/sales", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const paymentService = {
  getAll(filters?: {
    customerId?: string;
    saleId?: string;
    paymentMethod?: PaymentMethod;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.customerId) params.set("customerId", filters.customerId);
    if (filters?.saleId) params.set("saleId", filters.saleId);
    if (filters?.paymentMethod) params.set("paymentMethod", filters.paymentMethod);
    if (filters?.startDate) params.set("startDate", filters.startDate);
    if (filters?.endDate) params.set("endDate", filters.endDate);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<PaymentRecord[]>(`/payments${qs}`);
  },
  create(payload: {
    saleId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    notes?: string;
  }) {
    return apiFetch<{ payment: PaymentRecord; updatedInvoice: SaleInvoice }>(
      "/payments",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },
  createBulk(payload: {
    customerId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    notes?: string;
  }) {
    return apiFetch<{
      payments?: PaymentRecord[];
      allocatedCount?: number;
      remainingTotalDue?: number;
    }>("/payments/bulk", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const supplierPaymentService = {
  getAll(filters?: {
    supplierId?: string;
    purchaseId?: string;
    paymentMethod?: PaymentMethod;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.supplierId) params.set("supplierId", filters.supplierId);
    if (filters?.purchaseId) params.set("purchaseId", filters.purchaseId);
    if (filters?.paymentMethod) params.set("paymentMethod", filters.paymentMethod);
    if (filters?.startDate) params.set("startDate", filters.startDate);
    if (filters?.endDate) params.set("endDate", filters.endDate);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<SupplierPayment[]>(`/supplier-payments${qs}`);
  },
  create(payload: {
    purchaseId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    notes?: string;
  }) {
    return apiFetch<{
      payment: SupplierPayment;
      updatedPurchase?: PurchaseOrder;
    }>("/supplier-payments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  createBulk(payload: {
    supplierId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate?: string;
    notes?: string;
  }) {
    return apiFetch<{
      payments?: SupplierPayment[];
      allocatedCount?: number;
      remainingTotalDue?: number;
    }>("/supplier-payments/bulk", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const expenseService = {
  getAll(filters?: {
    category?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const params = new URLSearchParams();
    if (filters?.category) params.set("category", filters.category);
    if (filters?.startDate) params.set("startDate", filters.startDate);
    if (filters?.endDate) params.set("endDate", filters.endDate);
    if (filters?.search) params.set("search", filters.search);
    appendPagination(params, filters);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<ExpenseRecord[]>(`/expenses${qs}`);
  },
  create(payload: {
    title: string;
    category: string;
    amount: number;
    expenseDate?: string;
    notes?: string;
  }) {
    return apiFetch<ExpenseRecord>("/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  remove(id: string) {
    return apiFetch<null>(`/expenses/${id}`, { method: "DELETE" });
  },
};

export const reportService = {
  getDashboard() {
    return apiFetch<DashboardReportSummary>("/reports/dashboard");
  },
  getProfitLoss(startDate?: string, endDate?: string) {
    const params = new URLSearchParams();
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return apiFetch<ProfitLossReport>(`/reports/profit-loss${qs}`);
  },
};

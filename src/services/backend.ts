import {
  apiFetch,
  ApiResponse,
  getStoredUserProfile,
  setAccessToken,
  setStoredUserProfile,
} from "@/lib/api";

export type UserRole = "OWNER" | "STAFF";
export type ProductCondition = "NEW" | "USED";
export type ItemStatus = "AVAILABLE" | "SOLD" | "DAMAGED";
export type PaymentMethod = "CASH" | "BKASH" | "NAGAD" | "BANK" | "CARD";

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
  brand?: string | null;
  model?: string | null;
  description?: string | null;
  createdAt: string;
}

export interface InventoryUnit {
  id: string;
  serialNumber: string;
  condition: ProductCondition;
  status: ItemStatus;
  purchasePrice: number | string;
  warrantyDays?: number | null;
  productId: string;
  product?: Product;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  invoiceNumber?: string | null;
  supplierId: string;
  supplier?: Supplier;
  totalAmount: number | string;
  purchaseDate: string;
  notes?: string | null;
  items?: InventoryUnit[];
}

export interface SaleInvoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customer?: Customer;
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
  saleId: string;
  sale?: SaleInvoice;
  amount: number | string;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  notes?: string | null;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number | string;
  expenseDate: string;
  notes?: string | null;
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
  async getMe() {
    if (lastMeResult && Date.now() - lastMeResult.ts < 5000) {
      return lastMeResult.data;
    }
    if (inFlightMePromise) {
      return inFlightMePromise;
    }
    inFlightMePromise = apiFetch<AuthUser>("/auth/me")
      .then((res) => {
        const cached = getStoredUserProfile();
        if (
          res.data &&
          !res.data.name &&
          cached?.id === res.data.id &&
          cached.name
        ) {
          res.data.name = cached.name;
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

export const productService = {
  getAll(query = "") {
    return apiFetch<Product[]>(`/products${query}`);
  },
  create(payload: {
    name: string;
    category: string;
    brand?: string;
    model?: string;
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
      brand?: string;
      model?: string;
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
  getAll(query = "") {
    return apiFetch<InventoryUnit[]>(`/inventory${query}`);
  },
  getBySerial(serialNumber: string) {
    return apiFetch<InventoryUnit>(
      `/inventory/serial/${encodeURIComponent(serialNumber)}`
    );
  },
  updateStatus(id: string, status: ItemStatus) {
    return apiFetch<InventoryUnit>(`/inventory/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },
};

export const supplierService = {
  getAll() {
    return apiFetch<Supplier[]>("/suppliers");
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
  remove(id: string) {
    return apiFetch<null>(`/suppliers/${id}`, { method: "DELETE" });
  },
};

export const customerService = {
  getAll() {
    return apiFetch<Customer[]>("/customers");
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
  remove(id: string) {
    return apiFetch<null>(`/customers/${id}`, { method: "DELETE" });
  },
};

export const purchaseService = {
  getAll() {
    return apiFetch<PurchaseOrder[]>("/purchases");
  },
  create(payload: {
    supplierId: string;
    invoiceNumber?: string;
    notes?: string;
    items: Array<{
      productId: string;
      serialNumber: string;
      condition: ProductCondition;
      purchasePrice: number;
      warrantyDays?: number;
    }>;
  }) {
    return apiFetch<PurchaseOrder>("/purchases", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const saleService = {
  getAll() {
    return apiFetch<SaleInvoice[]>("/sales");
  },
  create(payload: {
    customerId: string;
    discount: number;
    paidAmount: number;
    paymentMethod: PaymentMethod;
    notes?: string;
    items: Array<{ serialNumber: string; salePrice: number }>;
  }) {
    return apiFetch<SaleInvoice>("/sales", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const paymentService = {
  getAll() {
    return apiFetch<PaymentRecord[]>("/payments");
  },
  create(payload: {
    saleId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    notes?: string;
  }) {
    return apiFetch<PaymentRecord>("/payments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const expenseService = {
  getAll() {
    return apiFetch<ExpenseRecord[]>("/expenses");
  },
  create(payload: {
    title: string;
    category: string;
    amount: number;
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

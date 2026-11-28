/**
 * MyPoSS API — typed wrappers for every backend endpoint.
 *
 * All money is in paise. All UUIDs are strings.
 */
import { apiFetch, apiDownloadBlob } from './client';
import { saveBlobAsFile } from '../utils/saveFile';
import type {
  MenuItem,
  MenuVariant,
  Combo,
  Category,
  TaxRate,
  FloorSection,
  Table,
  Staff,
  Order,
  KOT,
  Bill,
  Shift,
  DayClose,
  AuditLog,
  PaymentMethod,
} from '../types';

// ─── Re-exported for convenience ───────────────────────────────────────────
export { ApiError } from './client';

// ─── Auth ───────────────────────────────────────────────────────────────────

export interface LoginResponse {
  token: string;
  expires_at: string;
  user: { id: string; full_name: string; email: string | null; mobile_e164: string | null };
  organization: { id: string; name: string; status: string; trial_ends_at: string | null };
  outlets: { id: string; name: string; role: string }[];
}

export interface DeviceLoginResponse {
  token: string;
  expires_at: string;
  user: { id: string; full_name: string; role: string };
  outlet: { id: string; name: string | null };
  permissions: string[];
}

export interface SessionResponse {
  user: { id: string; full_name: string; role: string };
  outlet: { id: string; name: string };
  permissions: string[];
  expires_at: string;
}

export const auth = {
  login: (identifier: string, password: string) =>
    apiFetch<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier, password },
      unauthenticated: true,
    }),

  deviceLogin: (deviceToken: string, staffId: string, outletId: string, pin: string) =>
    apiFetch<DeviceLoginResponse>('/api/v1/auth/device-login', {
      method: 'POST',
      body: { device_token: deviceToken, staff_id: staffId, outlet_id: outletId, pin },
      unauthenticated: true,
    }),

  setMyPin: (currentPassword: string, pin: string) =>
    apiFetch<{ ok: boolean }>('/api/v1/auth/me/pin', {
      method: 'POST',
      body: { current_password: currentPassword, pin },
    }),

  pinOverride: (managerStaffId: string, managerPin: string, action: string, context: Record<string, unknown>) =>
    apiFetch<{ approved: boolean; approval_id: string; approved_by: { staff_id: string; staff_name: string; role: string } }>(
      '/api/v1/auth/pin-override',
      {
        method: 'POST',
        body: {
          manager_staff_id: managerStaffId,
          manager_pin: managerPin,
          action,
          context,
        },
      },
    ),

  session: () => apiFetch<SessionResponse>('/api/v1/auth/session'),

  logout: () => apiFetch<void>('/api/v1/auth/logout', { method: 'POST' }),
};

// ─── Cache-data (bootstrap) ─────────────────────────────────────────────────

export interface CacheData {
  outlet: {
    id: string;
    name: string;
    address_line: string | null;
    city: string | null;
    state_code: string | null;
    gstin: string | null;
    fssai_number: string | null;
    timezone: string;
    receipt_footer: string | null;
  };
  menu_items: (MenuItem & { category_name?: string; tax_rate_name?: string })[];
  categories: Category[];
  tax_rates: TaxRate[];
  combos?: Combo[];
  tables: (Omit<Table, 'section_name'> & { section_name?: string })[];
  floor_sections: { id: string; name: string; sort_order: number }[];
  staff: Staff[];
  settings: {
    tax_mode: string;
    service_charge_default_percent: number;
    discount_limit_percent: number;
    discount_limit_paise: number;
    pin_min_length: number;
    pin_max_length: number;
    dine_in_enabled: boolean;
  };
}

export const settings = {
  cacheData: (outletId: string) =>
    apiFetch<CacheData>(`/api/v1/outlets/${outletId}/cache-data`),

  getSettings: (outletId: string) =>
    apiFetch<{
      outlet: Record<string, unknown>;
      tax_settings: { tax_mode: string; default_tax_rate_id: string | null };
      receipt_template: { header: string | null; footer: string | null; logo_url: string | null };
      service_charge: { default_percent: number; is_enabled: boolean };
      discount_limits: { max_percent: number; max_flat_paise: number };
      pin_policy: { min_length: number; max_length: number; session_timeout_hours: number };
    }>(`/api/v1/outlets/${outletId}/settings`),

  updateSettings: (outletId: string, body: Record<string, unknown>) =>
    apiFetch(`/api/v1/outlets/${outletId}/settings`, { method: 'PUT', body }),

  triggerBackup: (outletId: string) =>
    apiFetch<{ backup_id: string; status: string; message: string }>(
      `/api/v1/outlets/${outletId}/backup`,
      { method: 'POST' },
    ),

  exportData: (outletId: string, format: 'json' | 'csv' = 'json') =>
    apiFetch(`/api/v1/outlets/${outletId}/export?format=${format}`),
};

// ─── Menu ───────────────────────────────────────────────────────────────────

interface Paginated<T> {
  total: number;
  page: number;
  limit: number;
  items: T[];
}

export const menu = {
  listItems: (params?: { category_id?: string; is_available?: boolean; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.category_id) qs.set('category_id', params.category_id);
    if (params?.is_available !== undefined) qs.set('is_available', String(params.is_available));
    if (params?.page) qs.set('page', String(params.page));
    qs.set('limit', String(params?.limit ?? 200));
    return apiFetch<Paginated<MenuItem>>(`/api/v1/menu-items?${qs}`);
  },

  createItem: (body: {
    name: string;
    short_code: string | null;
    category_id: string;
    tax_rate_id: string;
    base_price_paise: number;
    food_type: string;
    is_favorite?: boolean;
    variants?: { name: string; price_delta_paise: number }[];
  }) => apiFetch<MenuItem>('/api/v1/menu-items', { method: 'POST', body }),

  updateItem: (id: string, body: Partial<MenuItem>) =>
    apiFetch<MenuItem>(`/api/v1/menu-items/${id}`, { method: 'PUT', body }),

  deleteItem: (id: string) => apiFetch<void>(`/api/v1/menu-items/${id}`, { method: 'DELETE' }),

  addVariant: (itemId: string, body: { name: string; price_delta_paise: number }) =>
    apiFetch<MenuVariant>(`/api/v1/menu-items/${itemId}/variants`, { method: 'POST', body }),

  updateVariant: (itemId: string, variantId: string, body: { name?: string; price_delta_paise?: number; is_active?: boolean }) =>
    apiFetch<MenuVariant>(`/api/v1/menu-items/${itemId}/variants/${variantId}`, { method: 'PUT', body }),

  toggleAvailability: (id: string, isAvailable: boolean) =>
    apiFetch<{ id: string; is_available: boolean }>(
      `/api/v1/menu-items/${id}/toggle-availability`,
      { method: 'POST', body: { is_available: isAvailable } },
    ),

  listCategories: () => apiFetch<Paginated<Category>>('/api/v1/categories?limit=200'),

  listTaxRates: () => apiFetch<Paginated<TaxRate>>('/api/v1/tax-rates?limit=50'),
};

// ─── Combos ─────────────────────────────────────────────────────────────────

export interface ComboInput {
  name: string;
  sort_order?: number;
  is_active?: boolean;
  items: { menu_item_id: string; variant_id: string | null; quantity: number }[];
}

export const combos = {
  list: (includeInactive = false) =>
    apiFetch<{ data: Combo[] }>(`/api/v1/combos?include_inactive=${includeInactive}`),

  create: (body: ComboInput) => apiFetch<Combo>('/api/v1/combos', { method: 'POST', body }),

  update: (id: string, body: Partial<ComboInput>) =>
    apiFetch<Combo>(`/api/v1/combos/${id}`, { method: 'PUT', body }),

  remove: (id: string) => apiFetch<void>(`/api/v1/combos/${id}`, { method: 'DELETE' }),
};

// ─── Inventory ──────────────────────────────────────────────────────────────

export interface InventoryUnitConversion {
  unit_name: string;
  to_base_factor: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  category: string;
  base_unit: string;
  reorder_level: number;
  stock_on_hand?: number;
  opening_counted?: boolean;
  low_stock?: boolean;
  is_active: boolean;
  conversions?: InventoryUnitConversion[];
}

export interface InventoryRecipeLine {
  inventory_item_id: string;
  inventory_item_name?: string;
  base_unit?: string;
  quantity: number;
}

export interface InventoryRecipe {
  menu_item_id: string;
  menu_item_name: string;
  variant_id: string | null;
  variant_name: string | null;
  inventory_item_id: string;
  inventory_item_name: string;
  base_unit: string;
  quantity: number;
}

export interface InventorySop {
  id: string;
  name: string;
  description: string | null;
  station: string;
  menu_item_id: string | null;
  menu_item_name?: string | null;
  is_active: boolean;
  steps: { id?: string; step_order: number; instruction: string }[];
}

export interface InventoryImportPreview {
  valid: boolean;
  row_count: number;
  errors: { row: number; name: string; errors: string[] }[];
  items: { row: number; name: string; sku: string | null; category: string; base_unit: string; reorder_level: number; purchase_unit: string | null; purchase_to_base: number | null }[];
}

export const inventory = {
  listItems: (includeInactive = false) =>
    apiFetch<{ items: InventoryItem[]; total: number }>(`/api/v1/inventory/items?include_inactive=${includeInactive}`),
  createItem: (body: {
    name: string; sku?: string | null; category: string; base_unit: string;
    reorder_level: number; conversions?: InventoryUnitConversion[];
  }) => apiFetch<InventoryItem>('/api/v1/inventory/items', { method: 'POST', body }),
  updateItem: (id: string, body: Partial<InventoryItem> & { conversions?: InventoryUnitConversion[] }) =>
    apiFetch<InventoryItem>(`/api/v1/inventory/items/${id}`, { method: 'PUT', body }),
  previewImport: (csv_text: string) =>
    apiFetch<InventoryImportPreview>('/api/v1/inventory/items/import/preview', { method: 'POST', body: { csv_text } }),
  importItems: (csv_text: string) =>
    apiFetch<{ imported: number }>('/api/v1/inventory/items/import', { method: 'POST', body: { csv_text } }),
  recordOpeningCount: (body: { inventory_item_id: string; counted_quantity: number; note?: string }) =>
    apiFetch<{ id: string; inventory_item_id: string; counted_quantity: number }>('/api/v1/inventory/opening-counts', { method: 'POST', body }),
  listMovements: (limit = 100) =>
    apiFetch<{ items: { id: string; inventory_item_name: string; base_unit: string; movement_type: string; quantity_delta: number; reason: string | null; created_at: string }[] }>(`/api/v1/inventory/movements?limit=${limit}`),
  listRecipes: () => apiFetch<{ items: InventoryRecipe[] }>('/api/v1/inventory/recipes'),
  replaceRecipe: (menuItemId: string, body: { variant_id: string | null; lines: InventoryRecipeLine[] }) =>
    apiFetch<{ menu_item_id: string; variant_id: string | null; lines: number }>(`/api/v1/inventory/recipes/${menuItemId}`, { method: 'PUT', body }),
  listSops: () => apiFetch<{ items: InventorySop[] }>('/api/v1/inventory/sops'),
  createSop: (body: { name: string; description?: string; station: string; menu_item_id?: string | null; steps: string[] }) =>
    apiFetch<InventorySop>('/api/v1/inventory/sops', { method: 'POST', body }),
  listSopRuns: () => apiFetch<{ items: { id: string; sop_id: string; sop_name: string; business_date: string; started_at: string; completed_at: string | null; total_steps: number; done_steps: number }[] }>('/api/v1/inventory/sop-runs'),
  getSopRun: (runId: string) => apiFetch<{ id: string; sop_id: string; sop_name: string; business_date: string; completed_at: string | null; steps: { step_id: string; step_order: number; instruction: string; is_done: boolean; note: string | null }[] }>(`/api/v1/inventory/sop-runs/${runId}`),
  startSopRun: (sop_id: string) =>
    apiFetch<{ id: string; sop_id: string; sop_name: string; steps: { step_id: string; step_order: number; instruction: string; is_done: boolean; note: string | null }[] }>('/api/v1/inventory/sop-runs', { method: 'POST', body: { sop_id } }),
  updateSopStep: (runId: string, stepId: string, body: { is_done: boolean; note?: string }) =>
    apiFetch<{ run_id: string; step_id: string; is_done: boolean; remaining_steps: number }>(`/api/v1/inventory/sop-runs/${runId}/steps/${stepId}`, { method: 'PUT', body }),
  getSettings: () => apiFetch<{ kot_deductions_enabled: boolean; updated_at: string }>('/api/v1/inventory/settings'),
  updateSettings: (kot_deductions_enabled: boolean) =>
    apiFetch<{ kot_deductions_enabled: boolean; updated_at: string }>('/api/v1/inventory/settings', { method: 'PUT', body: { kot_deductions_enabled } }),
};

// ─── Floor ──────────────────────────────────────────────────────────────────

export interface FloorSectionsResponse {
  total: number;
  page: number;
  limit: number;
  items: FloorSection[];
}

export const floor = {
  listSections: () => apiFetch<FloorSectionsResponse>('/api/v1/floor-sections?limit=50'),

  listTables: (params?: { status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    qs.set('limit', '200');
    return apiFetch<Paginated<Table>>(`/api/v1/tables?${qs}`);
  },

  updateTableStatus: (tableId: string, status: string) =>
    apiFetch<Table>(`/api/v1/tables/${tableId}/status`, {
      method: 'PATCH',
      body: { status },
    }),
};

// ─── Orders ──────────────────────────────────────────────────────────────────

export const orders = {
  create: (body: {
    order_type: 'dine_in' | 'takeaway' | 'delivery';
    table_id?: string | null;
    waiter_id?: string | null;
    customer_id?: string | null;
    customer_name?: string | null;
    phone_number?: string | null;
  }) => apiFetch<Order>('/api/v1/orders', { method: 'POST', body }),

  get: (id: string) => apiFetch<Order>(`/api/v1/orders/${id}`),

  list: (params?: { status?: string; table_id?: string; date?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.table_id) qs.set('table_id', params.table_id);
    if (params?.date) qs.set('date', params.date);
    if (params?.page) qs.set('page', String(params.page));
    qs.set('limit', String(params?.limit ?? 50));
    return apiFetch<Paginated<Order>>(`/api/v1/orders?${qs}`);
  },

  addItems: (
    orderId: string,
    items: { menu_item_id: string; variant_id?: string | null; quantity: number; notes?: string | null; combo_id?: string | null }[],
  ) =>
    apiFetch<{ order_id: string; items: Order['items'] }>(
      `/api/v1/orders/${orderId}/items`,
      { method: 'POST', body: { items } },
    ),

  sendKot: (orderId: string, station?: string) =>
    apiFetch<KOT>(`/api/v1/orders/${orderId}/send-kot`, {
      method: 'POST',
      body: station ? { station } : {},
    }),

  cancel: (orderId: string, reason?: string) =>
    apiFetch<{ id: string; status: string; table_id: string | null }>(`/api/v1/orders/${orderId}/cancel`, {
      method: 'POST',
      body: { reason: reason ?? null },
    }),

  updateItemQuantity: (orderId: string, itemId: string, quantity: number) =>
    apiFetch(`/api/v1/orders/${orderId}/items/${itemId}`, {
      method: 'PATCH',
      body: { quantity },
    }),

  cancelItem: (orderId: string, itemId: string, reason: string, managerApprovalId?: string, inventoryDisposition?: 'waste' | 'restock') =>
    apiFetch(`/api/v1/orders/${orderId}/items/${itemId}/cancel`, {
      method: 'POST',
      body: { reason, manager_approval_id: managerApprovalId, inventory_disposition: inventoryDisposition },
    }),

  setCustomerName: (orderId: string, customer_name: string | null) =>
    apiFetch(`/api/v1/orders/${orderId}/customer`, { method: 'PATCH', body: { customer_name } }),

  /** Name and phone together. An empty phone clears it. */
  setCustomer: (orderId: string, customer_name: string | null, phone_number: string) =>
    apiFetch<{ id: string; customer_name: string | null; phone_number: string }>(
      `/api/v1/orders/${orderId}/customer`,
      { method: 'PATCH', body: { customer_name, phone_number } },
    ),

  setFulfillment: (orderId: string, status: 'in_progress' | 'ready' | 'delivered') =>
    apiFetch(`/api/v1/orders/${orderId}/fulfillment`, { method: 'PATCH', body: { status } }),

  moveTable: (orderId: string, newTableId: string) =>
    apiFetch(`/api/v1/orders/${orderId}/move-table`, {
      method: 'POST',
      body: { new_table_id: newTableId },
    }),

  updateItemStatus: (itemId: string, status: string) =>
    apiFetch(`/api/v1/order-items/${itemId}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  listKots: (params?: { status?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    qs.set('limit', String(params?.limit ?? 50));
    return apiFetch<Paginated<KOT>>(`/api/v1/kots?${qs}`);
  },
};

// ─── Billing ─────────────────────────────────────────────────────────────────

export const billing = {
  create: (body: {
    order_id: string;
    service_charge_percent?: number;
    tip_paise?: number;
    customer_id?: string | null;
    customer_gstin?: string | null;
    customer_state_code?: string | null;
  }) => apiFetch<Bill>('/api/v1/bills', { method: 'POST', body }),

  get: (id: string) => apiFetch<Bill>(`/api/v1/bills/${id}`),

  getByOrderId: (orderId: string) =>
    apiFetch<{ total: number; items: Bill[] }>(`/api/v1/bills?order_id=${orderId}&limit=1`).then(
      (r) => (r.items.length > 0 ? r.items[0] : null),
    ),

  list: (params?: { status?: string; order_id?: string; date?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.order_id) qs.set('order_id', params.order_id);
    if (params?.date) qs.set('date', params.date);
    qs.set('limit', String(params?.limit ?? 50));
    return apiFetch<Paginated<Bill>>(`/api/v1/bills?${qs}`);
  },

  edit: (billId: string, body: { items: { order_item_id: string; quantity: number }[]; reason: string; manager_approval_id: string }) =>
    apiFetch<{ id: string; status: string; total_paise: number; paid_paise: number }>(`/api/v1/bills/${billId}`, {
      method: 'PATCH',
      body,
    }),

  applyDiscount: (
    billId: string,
    body: {
      type: 'percent' | 'flat';
      value?: number;
      value_paise?: number;
      manager_approval_id?: string;
    },
  ) => apiFetch<Bill>(`/api/v1/bills/${billId}/discount`, { method: 'POST', body }),

  addPayment: (
    billId: string,
    method: PaymentMethod,
    amount_paise: number,
    reference?: string,
  ) =>
    apiFetch<Bill>(`/api/v1/bills/${billId}/payments`, {
      method: 'POST',
      body: { method, amount_paise, reference },
    }),

  /** Change the mode of a recorded payment (amount stays the same). Owner/manager only. */
  editPaymentMode: (billId: string, paymentId: string, method: PaymentMethod, reference?: string | null) =>
    apiFetch<{ id: string; method: PaymentMethod; reference: string | null; changed: boolean }>(
      `/api/v1/bills/${billId}/payments/${paymentId}`,
      { method: 'PATCH', body: { method, reference: reference ?? null } },
    ),

  void: (billId: string, reason: string, managerApprovalId?: string) =>
    apiFetch<Bill>(`/api/v1/bills/${billId}/void`, {
      method: 'POST',
      body: { reason, manager_approval_id: managerApprovalId },
    }),

  print: (billId: string) => apiFetch(`/api/v1/bills/${billId}/print`, { method: 'POST' }),

  share: (billId: string) => apiFetch(`/api/v1/bills/${billId}/share`, { method: 'POST' }),

  /** Creates a 30-minute public invoice link. `phone` overrides the order's number. */
  createInvoiceLink: (billId: string, phone?: string) =>
    apiFetch<{ phone: string | null; url: string; message: string; expires_at: string }>(
      `/api/v1/bills/${billId}/invoice-link`,
      { method: 'POST', body: { phone: phone || undefined } },
    ),
};

// ─── Public invoice (customer link, no login) ───────────────────────────────

export interface PublicInvoice {
  expires_at: string;
  invoice_number: number;
  financial_year: string;
  invoice_date: string;
  is_void: boolean;
  outlet: {
    name: string;
    address_line: string | null;
    city: string | null;
    gstin: string | null;
    fssai_number: string | null;
    receipt_footer: string | null;
  };
  customer_name: string | null;
  order_type: string | null;
  bill: {
    subtotal_paise: number;
    discount_paise: number;
    service_charge_paise: number;
    cgst_paise: number;
    sgst_paise: number;
    igst_paise: number;
    round_off_paise: number;
    total_paise: number;
    paid_at: string | null;
  };
  items: { name: string; quantity: string; unit_price_paise: number; taxable_paise: number }[];
  payments: { method: string; label: string; amount_paise: number }[];
}

export const publicInvoice = {
  get: (token: string) =>
    apiFetch<PublicInvoice>(`/api/v1/public/invoice/${encodeURIComponent(token)}`, { unauthenticated: true }),
};

// ─── Shift ───────────────────────────────────────────────────────────────────

export const shift = {
  current: () => apiFetch<Shift>('/api/v1/shifts/current'),

  open: (body: { business_date: string; opening_cash_paise: number }) =>
    apiFetch<Shift>('/api/v1/shifts', { method: 'POST', body }),

  close: (shiftId: string, countedCashPaise: number) =>
    apiFetch<Shift>(`/api/v1/shifts/${shiftId}/close`, {
      method: 'PATCH',
      body: { counted_cash_paise: countedCashPaise },
    }),

  dayClose: (body: { business_date: string; counted_cash_paise: number; difference_reason?: string }) =>
    apiFetch<DayClose>('/api/v1/day-closes', { method: 'POST', body }),

  getDayClose: (id: string) => apiFetch<DayClose>(`/api/v1/day-closes/${id}`),
};

// ─── Reports ─────────────────────────────────────────────────────────────────

/** Wallet, room-charge and platform ("Other") payments, largest first. */
export interface OtherPayment {
  label: string;
  amount_paise: number;
}

export interface TodaySummary {
  date: string;
  total_sales_paise: number;
  bill_count: number;
  average_bill_paise: number;
  void_count: number;
  discount_total_paise: number;
  tax_total_paise: number;
  payment_breakdown: { cash_paise: number; upi_paise: number; card_paise: number; other?: OtherPayment[] };
  last_updated?: string;
}

export interface TopItem {
  id: string;
  name: string;
  quantity: string;
  revenue_paise: number;
}

export interface StaffSales {
  staff_id: string;
  staff_name: string;
  bill_count: number;
  total_sales_paise: number;
  average_bill_paise: number;
  void_count: number;
  discount_total_paise: number;
}

export interface SalesTrendPoint {
  hour?: number;
  date?: string;
  label: string;
  full_label?: string;
  bill_count: number;
  sales_paise: number;
  cash_paise?: number;
  upi_paise?: number;
  card_paise?: number;
  other?: OtherPayment[];
}

export interface SalesTrendResponse {
  type: 'hourly' | 'daily';
  from: string;
  to: string;
  points: SalesTrendPoint[];
  /** Present for single-day (hourly) responses, where points carry no payment split. */
  payment_breakdown?: { cash_paise: number; upi_paise: number; card_paise: number; other?: OtherPayment[] };
}

export interface CategorySalesItem {
  category_id: string;
  name: string;
  quantity: number;
  revenue_paise: number;
  percentage: number;
}

export interface CategorySalesResponse {
  from: string;
  to: string;
  total_revenue_paise: number;
  categories: CategorySalesItem[];
}

export const reports = {
  todaySummary: () => apiFetch<TodaySummary>('/api/v1/reports/today-summary'),

  topItems: (params?: { from?: string; to?: string; metric?: 'revenue' | 'qty' }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.metric) qs.set('metric', params.metric);
    return apiFetch<{ from: string; to: string; metric: string; items: TopItem[] }>(
      `/api/v1/reports/top-items?${qs}`,
    );
  },

  salesByStaff: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    return apiFetch<{ from: string; to: string; staff: StaffSales[] }>(
      `/api/v1/reports/sales-by-staff?${qs}`,
    );
  },

  salesTrend: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    return apiFetch<SalesTrendResponse>(`/api/v1/reports/sales-trend?${qs}`);
  },

  categorySales: (params?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    return apiFetch<CategorySalesResponse>(`/api/v1/reports/category-sales?${qs}`);
  },

  exportUrl: (format: 'csv' | 'xlsx', from?: string, to?: string) => {
    const qs = new URLSearchParams({ format });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    return `/api/v1/reports/export?${qs}`;
  },

  downloadExport: async (params: {
    format: 'csv' | 'xlsx';
    type?: 'transactions' | 'summary';
    from?: string;
    to?: string;
  }) => {
    const qs = new URLSearchParams({ format: params.format });
    if (params.type) qs.set('type', params.type);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);

    const blob = await apiDownloadBlob(`/api/v1/reports/export?${qs}`);
    const typeLabel = params.type || 'transactions';
    const rangeLabel = params.from && params.to ? `${params.from}_to_${params.to}` : (params.from || 'all_time');
    await saveBlobAsFile(blob, `${typeLabel}_${rangeLabel}.${params.format}`);
  },
};

// ─── Audit ───────────────────────────────────────────────────────────────────

export const audit = {
  list: (params?: { action?: string; staff_id?: string; from?: string; to?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.staff_id) qs.set('staff_id', params.staff_id);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.page) qs.set('page', String(params.page));
    qs.set('limit', String(params?.limit ?? 50));
    return apiFetch<{ total: number; page: number; limit: number; items: AuditLog[] }>(
      `/api/v1/audit-logs?${qs}`,
    );
  },
};

// ─── Admin (super admin) ──────────────────────────────────────────────────────

export interface AdminPlan {
  id: string;
  name: string;
  display_name: string;
  max_outlets: number;
  max_staff: number;
  max_devices: number;
  price_paise: number;
  billing_cycle: string;
  features: Record<string, unknown>;
  is_active: boolean;
  sort_order: number;
}

export interface AdminSubscription {
  id: string;
  plan_id: string;
  plan_name: string;
  plan_display_name: string;
  status: string;
  started_at: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancelled_at: string | null;
  max_outlets: number;
  max_staff: number;
  max_devices: number;
  price_paise: number;
  billing_cycle: string;
}

export interface AdminInvoice {
  id: string;
  amount_paise: number;
  status: string;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AdminLoginResponse {
  token: string;
  expires_at: string;
  admin: { id: string; email: string; full_name: string };
}

export interface AdminOrg {
  id: string;
  name: string;
  slug: string;
  status: string;
  trial_ends_at: string | null;
  outlet_count: number;
  created_at: string;
}

export interface AdminOrgDetail extends AdminOrg {
  default_timezone: string;
  outlets: {
    id: string;
    name: string;
    address_line: string | null;
    city: string | null;
    state_code: string | null;
    gstin: string | null;
    fssai_number: string | null;
    timezone: string;
    is_active: boolean;
  }[];
  staff: {
    user_id: string;
    full_name: string;
    email: string | null;
    mobile_e164: string | null;
    role: string;
    is_active: boolean;
    outlet_id: string;
    outlet_name: string;
  }[];
}

export interface ScopedTokenResponse {
  token: string;
  expires_at: string;
  organization: { id: string; name: string };
  outlet: { id: string; name: string };
  role: string;
}

export const admin = {
  login: (email: string, password: string) =>
    apiFetch<AdminLoginResponse>('/api/v1/admin/login', {
      method: 'POST',
      body: { email, password },
      unauthenticated: true,
    }),

  listOrganizations: () =>
    apiFetch<{ total: number; items: AdminOrg[] }>('/api/v1/admin/organizations'),

  getOrganization: (orgId: string) =>
    apiFetch<AdminOrgDetail>(`/api/v1/admin/organizations/${orgId}`),

  createOrganization: (body: {
    name: string;
    slug?: string;
    owner_name: string;
    owner_email: string;
    owner_mobile?: string;
    owner_password: string;
    outlet_name: string;
    address_line?: string;
    city?: string;
    state_code?: string;
    pincode?: string;
    gstin?: string;
    fssai_number?: string;
    timezone?: string;
    receipt_footer?: string;
  }) =>
    apiFetch<{ id: string; name: string; slug: string; status: string; outlet: { id: string; name: string }; owner: { id: string; email: string; full_name: string } }>(
      '/api/v1/admin/organizations',
      { method: 'POST', body },
    ),

  updateOrgStatus: (orgId: string, status: string) =>
    apiFetch<{ id: string; status: string }>(
      `/api/v1/admin/organizations/${orgId}/status`,
      { method: 'PATCH', body: { status } },
    ),

  deleteOrg: (orgId: string, body: { confirm: boolean; reason?: string }) =>
    apiFetch<{ id: string; deleted: boolean; message: string }>(
      `/api/v1/admin/organizations/${orgId}`,
      { method: 'DELETE', body },
    ),

  getScopedToken: (orgId: string) =>
    apiFetch<ScopedTokenResponse>(
      `/api/v1/admin/organizations/${orgId}/token`,
      { method: 'POST' },
    ),

  createOutlet: (orgId: string, body: {
    name: string;
    address_line?: string;
    city?: string;
    state_code?: string;
    pincode?: string;
    gstin?: string;
    fssai_number?: string;
    timezone?: string;
    receipt_footer?: string;
  }) =>
    apiFetch<{ id: string; name: string }>(
      `/api/v1/admin/organizations/${orgId}/outlets`,
      { method: 'POST', body },
    ),

  createStaff: (orgId: string, outletId: string, body: {
    full_name: string;
    role: string;
    email?: string;
    mobile_e164?: string;
    pin?: string;
  }) =>
    apiFetch<{ user_id: string; full_name: string; role: string }>(
      `/api/v1/admin/organizations/${orgId}/outlets/${outletId}/staff`,
      { method: 'POST', body },
    ),

  // ── Dashboard & analytics ──────────────────────────────────────────────
  dashboard: () =>
    apiFetch<{
      total_orgs: number;
      active_orgs: number;
      trial_orgs: number;
      suspended_orgs: number;
      total_revenue_paise: number;
      expiring_trials: number;
    }>('/api/v1/admin/dashboard'),

  orgAnalytics: (orgId: string) =>
    apiFetch<{
      orders_today: number;
      bills_today: number;
      active_staff: number;
      active_devices: number;
      last_login_at: string | null;
      total_outlets: number;
      total_staff: number;
      mtd_revenue_paise: number;
    }>(`/api/v1/admin/organizations/${orgId}/analytics`),

  // ── Org editing ────────────────────────────────────────────────────────
  updateOrganization: (orgId: string, body: {
    name?: string;
    slug?: string;
    status?: string;
    default_timezone?: string;
  }) =>
    apiFetch<{ id: string; name: string; slug: string; status: string; default_timezone: string }>(
      `/api/v1/admin/organizations/${orgId}`,
      { method: 'PUT', body },
    ),

  // ── Outlet editing ─────────────────────────────────────────────────────
  updateOutlet: (orgId: string, outletId: string, body: {
    name?: string;
    address_line?: string;
    city?: string;
    state_code?: string;
    gstin?: string;
    fssai_number?: string;
    timezone?: string;
    receipt_footer?: string;
    is_active?: boolean;
  }) =>
    apiFetch<{ id: string; name: string; address_line: string | null; city: string | null; state_code: string | null; gstin: string | null; fssai_number: string | null; is_active: boolean }>(
      `/api/v1/admin/organizations/${orgId}/outlets/${outletId}`,
      { method: 'PUT', body },
    ),

  // ── Staff editing ──────────────────────────────────────────────────────
  updateStaff: (orgId: string, outletId: string, userId: string, body: {
    full_name?: string;
    role?: string;
    is_active?: boolean;
    pin?: string;
  }) =>
    apiFetch<{ user_id: string; updated: boolean }>(
      `/api/v1/admin/organizations/${orgId}/outlets/${outletId}/staff/${userId}`,
      { method: 'PUT', body },
    ),

  deleteOutlet: (orgId: string, outletId: string) =>
    apiFetch<{ outlet_id: string; deleted: boolean }>(
      `/api/v1/admin/organizations/${orgId}/outlets/${outletId}`,
      { method: 'DELETE' },
    ),

  deleteStaff: (orgId: string, userId: string) =>
    apiFetch<{ user_id: string; deleted: boolean }>(
      `/api/v1/admin/organizations/${orgId}/staff/${userId}`,
      { method: 'DELETE' },
    ),

  // ── Subscription plans ─────────────────────────────────────────────────
  listPlans: (includeInactive = false) =>
    apiFetch<{ items: AdminPlan[] }>(`/api/v1/admin/plans?include_inactive=${includeInactive}`),

  createPlan: (body: {
    name: string;
    display_name: string;
    max_outlets: number;
    max_staff: number;
    max_devices: number;
    price_paise: number;
    billing_cycle: 'monthly' | 'yearly' | 'one_time';
    features: Record<string, unknown>;
    is_active: boolean;
    sort_order: number;
  }) =>
    apiFetch<AdminPlan>('/api/v1/admin/plans', { method: 'POST', body }),

  updatePlan: (planId: string, body: Partial<{
    display_name: string;
    max_outlets: number;
    max_staff: number;
    max_devices: number;
    price_paise: number;
    billing_cycle: 'monthly' | 'yearly' | 'one_time';
    features: Record<string, unknown>;
    is_active: boolean;
    sort_order: number;
  }>) =>
    apiFetch<AdminPlan>(`/api/v1/admin/plans/${planId}`, { method: 'PUT', body }),

  getSubscription: (orgId: string) =>
    apiFetch<{ subscription: AdminSubscription | null; invoices: AdminInvoice[] }>(
      `/api/v1/admin/organizations/${orgId}/subscription`,
    ),

  assignPlan: (orgId: string, body: { plan_id: string; extend_trial_days?: number }) =>
    apiFetch<{ subscription_id: string; status: string; plan: string }>(
      `/api/v1/admin/organizations/${orgId}/subscription`,
      { method: 'POST', body },
    ),

  markInvoicePaid: (orgId: string, invoiceId: string) =>
    apiFetch<{ invoice_id: string; status: string; paid_at: string; already_paid: boolean }>(
      `/api/v1/admin/organizations/${orgId}/invoices/${invoiceId}/mark-paid`,
      { method: 'POST' },
    ),

  updateSubscription: (orgId: string, body: { status?: string; extend_trial_days?: number }) =>
    apiFetch<{ subscription_id: string; status: string; trial_ends_at: string | null }>(
      `/api/v1/admin/organizations/${orgId}/subscription`,
      { method: 'PATCH', body },
    ),
};

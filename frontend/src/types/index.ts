// ============================================================
// MyPoSS — Type Definitions
// All money values are in paise (integer). 1 INR = 100 paise.
// ============================================================

export type Role = 'owner' | 'manager' | 'cashier' | 'waiter' | 'kitchen';

export type FoodType = 'veg' | 'non_veg' | 'egg' | 'na';

export type TableStatus = 'free' | 'occupied' | 'reserved' | 'needs_cleaning';

export type OrderType = 'dine_in' | 'takeaway' | 'delivery';

export type FulfillmentStatus = 'in_progress' | 'ready' | 'delivered';
export type OrderStatus = 'open' | 'sent' | 'billed' | 'cancelled';

export type OrderItemStatus =
  | 'draft'
  | 'sent'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'cancelled'
  | 'voided';

export type BillStatus = 'open' | 'held' | 'paid' | 'voided' | 'cancelled';

/** 'gateway' is used for "Other" (online platforms such as Swiggy/Zomato); the platform name is stored in the payment reference. */
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'gateway';

export type PaymentStatus = 'captured' | 'failed' | 'refunded';

export interface TaxRate {
  id: string;
  name: string;
  rate_bp: number;
  cgst_bp: number;
  sgst_bp: number;
  igst_bp: number;
}

export interface Category {
  id: string;
  name: string;
  sort_order: number;
  sac_code: string | null;
  is_active: boolean;
}

export interface MenuVariant {
  id: string;
  name: string;
  price_delta_paise: number;
  is_active: boolean;
}

export interface MenuItem {
  id: string;
  name: string;
  short_code: string | null;
  category_id: string;
  category_name: string;
  tax_rate_id: string;
  tax_rate_name: string;
  tax_rate_bp: number;
  base_price_paise: number;
  food_type: FoodType;
  is_available: boolean;
  /** Favourite items are listed first on the New Order screen. */
  is_favorite?: boolean;
  variants: MenuVariant[];
}

export interface FloorSection {
  id: string;
  name: string;
  sort_order: number;
  tables: Table[];
}

export interface Table {
  id: string;
  name: string;
  seats: number;
  status: TableStatus;
  section_id: string;
  section_name: string;
  current_order_id: string | null;
}

export interface Staff {
  id: string;
  full_name: string;
  role: Role;
  is_active: boolean;
}

export interface OrderItem {
  id: string;
  menu_item_id: string;
  menu_item_name: string;
  variant_id: string | null;
  variant_name: string | null;
  unit_price_paise: number;
  tax_rate_bp: number;
  quantity: string;
  notes: string | null;
  status: OrderItemStatus;
  kot_id: string | null;
  combo_id?: string | null;
  combo_name?: string | null;
  created_at: string;
}

export interface ComboItem {
  menu_item_id: string;
  variant_id: string | null;
  quantity: number;
}

export interface Combo {
  id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
  items: ComboItem[];
}

export interface KOT {
  id: string;
  order_id: string;
  table_name: string | null;
  order_type: OrderType;
  items: KOTItem[];
  created_at: string;
  printed_at: string | null;
  minutes_since_created: number;
}

export interface KOTItem {
  order_item_id: string;
  menu_item_name: string;
  variant_name: string | null;
  quantity: string;
  notes: string | null;
  status: OrderItemStatus;
}

export interface Order {
  id: string;
  order_type: OrderType;
  table_id: string | null;
  table_name: string | null;
  waiter_id: string | null;
  waiter_name: string | null;
  customer_name: string | null;
  phone_number: string | null;
  status: OrderStatus;
  fulfillment_status?: FulfillmentStatus;
  items: OrderItem[];
  /** Present when the order comes from the list endpoint (no items array). */
  item_count?: number;
  /** Items total before GST; present on list responses. */
  subtotal_paise?: number;
  /** Running number of the order within its day; present on list responses. */
  day_number?: number;
  /** What was ordered (name and quantity, cancelled items left out); present on list responses. */
  items_preview?: { name: string; quantity: string }[];
  kots: KOTSummary[];
  created_at: string;
  updated_at: string;
}

export interface KOTSummary {
  id: string;
  items: string[];
  created_at: string;
  printed_at: string | null;
}

export interface BillItem {
  id: string;
  order_item_id: string;
  name_snapshot: string;
  quantity: string;
  hsn_or_sac: string | null;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
}

export interface Payment {
  id: string;
  method: PaymentMethod;
  amount_paise: number;
  reference: string | null;
  status: PaymentStatus;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: number;
  financial_year: string;
  invoice_date: string;
  is_void: boolean;
  print_count: number;
}

export interface Bill {
  id: string;
  order_id: string;
  status: BillStatus;
  subtotal_paise: number;
  discount_paise: number;
  discount_type: 'percent' | 'flat' | null;
  discount_value: number | null;
  service_charge_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  round_off_paise: number;
  total_paise: number;
  paid_paise: number;
  tip_paise: number;
  items: BillItem[];
  payments: Payment[];
  invoice: Invoice | null;
  customer_id: string | null;
  created_at: string;
  /** Only on bills from the list endpoint (not the full bill): */
  paid_at?: string | null;
  invoice_number?: number | null;
  pay_summary?: { method: PaymentMethod; reference: string | null }[];
}

export interface Shift {
  id: string;
  status: 'open' | 'closed';
  opening_cash_paise: number;
  business_date: string;
  opened_by_name: string;
  opened_at: string;
  closed_at: string | null;
  cash_payments_paise: number;
  expected_cash_paise: number;
  counted_cash_paise: number | null;
}

export interface DayClose {
  id: string;
  business_date: string;
  expected_cash_paise: number;
  counted_cash_paise: number;
  difference_paise: number;
  difference_reason: string | null;
  summary: DayCloseSummary;
  closed_by_name: string;
  closed_at: string;
}

export interface DayCloseSummary {
  total_sales_paise: number;
  bill_count: number;
  void_count: number;
  discount_total_paise: number;
  tax_total_paise: number;
  payment_breakdown: {
    cash_paise: number;
    upi_paise: number;
    card_paise: number;
  };
}

export interface AuditLog {
  id: string;
  actor_type: 'user' | 'system';
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  reason: string | null;
  created_at: string;
}

// Helper: paise to rupees display string
export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Helper: paise to rupees (no symbol)
export function formatAmount(paise: number): string {
  const rupees = paise / 100;
  return rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

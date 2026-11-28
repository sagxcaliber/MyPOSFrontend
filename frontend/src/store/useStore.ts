/**
 * MyPoSS — global Zustand store.
 *
 * Bootstrap flow:
 *   1. App load: check localStorage for a saved JWT.
 *   2. If present, call GET /auth/session to validate it. On success, call
 *      GET /outlets/{outlet_id}/cache-data to hydrate menu, tables, staff, etc.
 *   3. After that, the app is fully live. All mutations call the real API.
 *
 * The store owns the cart (purely client-side) and minimal UI state.
 * Everything else is authoritative in the backend.
 */
import { create } from 'zustand';
import type {
  Staff,
  Role,
  MenuItem,
  Category,
  TaxRate,
  Table,
  TableStatus,
  Order,
  OrderItem,
  KOT,
  Bill,
  OrderType,
  MenuVariant,
  Shift,
  FloorSection,
  PaymentMethod,
  Combo,
} from '../types';
import { auth as authApi, settings as settingsApi, orders as ordersApi, billing as billingApi, floor as floorApi, menu as menuApi, combos as combosApi, shift as shiftApi, admin as adminApi, type CacheData } from '../api/index';
import { clearToken, saveAuth, getSavedAuth, decodeJwtPayload, isTokenExpired, ApiError } from '../api/client';
import { toLocalISODate } from '../utils/date';
import { isNativeApp } from '../utils/native';

// ─── Cart ─────────────────────────────────────────────────────────────────────

export interface CartItem {
  uid: string; // client-side unique id
  menu_item_id: string;
  menu_item_name: string;
  variant_id: string | null;
  variant_name: string | null;
  unit_price_paise: number;
  tax_rate_bp: number;
  quantity: number;
  notes: string;
  /** Set when the line came from a combo; shown as a grey tag. */
  combo_id?: string | null;
  combo_name?: string | null;
  /** Already-ordered line that cannot be changed from the edit screen (sent to the kitchen, no editable bill). */
  locked?: boolean;
}

// ─── App state ────────────────────────────────────────────────────────────────

interface AppState {
  // ---- Auth ----
  isAuthenticated: boolean;
  currentStaff: Staff | null;
  role: Role | null;
  outletId: string | null;
  orgId: string | null;
  permissions: string[];

  // ---- Super admin ----
  isAdmin: boolean;
  adminToken: string | null;
  adminName: string | null;
  enteredOrgId: string | null;

  // ---- Bootstrap / loading ----
  isBootstrapping: boolean;
  bootstrapError: string | null;

  // ---- Static data (from cache-data) ----
  outlet: CacheData['outlet'] | null;
  menuItems: MenuItem[];
  categories: Category[];
  taxRates: TaxRate[];
  combos: Combo[];
  tables: Table[];
  floorSections: FloorSection[];
  staff: Staff[];
  outletSettings: CacheData['settings'] | null;

  // ---- Live data ----
  orders: Order[];
  kots: KOT[];
  bills: Bill[];
  shift: Shift | null;

  // ---- Cart ----
  cart: CartItem[];
  currentOrderType: OrderType;
  currentTableId: string | null;
  currentCustomerName: string | null;
  currentPhoneNumber: string | null;
  editOrderId: string | null;
  /** Where to go after saving an order edit (e.g. back to the bill it was opened from). */
  editReturnTo: string | null;
  /** Open, unpaid bill of the order being edited. When set, the order's existing items can be changed too. */
  editBillId: string | null;
  /** Quantity of each editable existing order item when the edit started (order item id -> qty). */
  editOriginalQty: Record<string, number>;

  // ---- Feature flags ----
  dineIn: boolean;

  // ---- Actions — bootstrap ----
  bootstrap: () => Promise<void>;
  loadCacheData: (outletId: string) => Promise<void>;

  // ---- Actions — Auth ----
  loginWithPin: (staffId: string, pin: string) => Promise<void>;
  loginWithPassword: (identifier: string, password: string) => Promise<void>;
  loginAsAdmin: (email: string, password: string) => Promise<void>;
  enterOrg: (orgId: string) => Promise<void>;
  exitOrg: () => void;
  logout: () => void;
  setDineIn: (value: boolean) => void;
  toggleDineIn: () => Promise<void>;

  // ---- Actions — Cart ----
  addToCart: (item: MenuItem, variant: MenuVariant | null) => void;
  /** Adds every item of a combo as its own cart line, tagged with the combo name. Returns names of skipped (unavailable) items. */
  addComboToCart: (combo: Combo) => string[];
  /** Reloads combos from the server (after create/edit/delete). */
  refreshCombos: () => Promise<void>;
  updateCartQuantity: (uid: string, quantity: number) => void;
  updateCartNotes: (uid: string, notes: string) => void;
  removeFromCart: (uid: string) => void;
  clearCart: () => void;
  setOrderType: (type: OrderType) => void;
  setTableId: (id: string | null) => void;
  setCustomerData: (name: string | null, phone: string | null) => void;

  // ---- Actions — Orders (API-backed) ----
  createOrderFromCart: () => Promise<Order | null>;
  loadOrderForEdit: (orderId: string, returnTo?: string) => Promise<void>;
  cancelOrderItem: (orderId: string, orderItemId: string, reason: string) => Promise<void>;
  /** Deletes an open order (cancels it, voids an unpaid bill, frees the table). */
  deleteOrder: (orderId: string) => Promise<void>;
  sendKot: (orderId: string) => Promise<KOT | null>;
  updateOrderItemStatus: (orderItemId: string, status: OrderItem['status']) => Promise<void>;
  setOrderFulfillment: (orderId: string, status: 'in_progress' | 'ready' | 'delivered') => Promise<void>;
  getOrder: (orderId: string) => Order | undefined;

  // ---- Actions — Tables ----
  updateTableStatus: (tableId: string, status: TableStatus) => Promise<void>;
  moveOrderToTable: (orderId: string, newTableId: string) => Promise<void>;
  refreshTables: () => Promise<void>;

  // ---- Actions — Menu ----
  toggleMenuItemAvailability: (itemId: string) => Promise<void>;
  /**
   * Saves an item's size variations. `sizes` are the Small/Medium/Large rows (full prices); pass null to remove
   * all variations. Other variations are kept at the same full price. Variations are stored relative to
   * `basePaise`, which is also saved as the item's base price.
   */
  /**
   * Save the full variant list of an item. Each entry has its full price; saved variants keep their id.
   * Variants left out are deactivated. `variants: null` turns variants off and sets a single price.
   */
  updateMenuItemVariants: (
    itemId: string,
    opts: { basePaise: number; variants: { id?: string; name: string; paise: number }[] | null },
  ) => Promise<void>;
  /** Reloads the menu items from the server so every screen shows the latest data. */
  refreshMenuItems: () => Promise<void>;
  /** Removes an item from the menu (soft delete on the server; past orders and bills are unaffected). */
  deleteMenuItem: (itemId: string) => Promise<void>;
  addMenuItem: (item: {
    name: string;
    short_code: string | null;
    category_id: string;
    base_price_paise: number;
    tax_rate_id: string;
    tax_rate_bp: number;
    food_type: 'veg' | 'non_veg' | 'egg' | 'na';
    is_favorite?: boolean;
    variants?: { name: string; price_delta_paise: number }[];
  }) => Promise<void>;
  updateMenuItem: (itemId: string, updates: {
    name?: string;
    category_id?: string;
    tax_rate_id?: string;
    base_price_paise?: number;
    food_type?: 'veg' | 'non_veg' | 'egg' | 'na';
    is_favorite?: boolean;
  }) => Promise<void>;

  // ---- Actions — Billing ----
  getBillForOrder: (orderId: string) => Bill | undefined;
  /** Loads the saved bill of an order from the server into the store (no-op if the order has no bill yet). */
  refreshBillForOrder: (orderId: string) => Promise<void>;
  createBill: (orderId: string) => Promise<Bill | null>;
  editBill: (billId: string, updates: { order_item_id: string; quantity: number }[], reason: string, managerApprovalId: string) => Promise<void>;
  applyDiscount: (billId: string, type: 'percent' | 'flat', value: number, managerApprovalId?: string) => Promise<void>;
  addPayment: (billId: string, method: PaymentMethod, amountPaise: number, reference?: string) => Promise<void>;
  /** Changes a recorded payment's mode (e.g. UPI → Cash) and reloads the bill. */
  editPaymentMode: (billId: string, paymentId: string, method: PaymentMethod, reference?: string | null) => Promise<void>;
  voidBill: (billId: string, reason: string, managerApprovalId?: string) => Promise<void>;

  // ---- Actions — Shift ----
  refreshShift: () => Promise<void>;
  openShift: (openingCashPaise: number) => Promise<void>;
  closeShift: (countedCashPaise: number) => Promise<void>;

  // ---- Actions — Live data ----
  refreshOrders: () => Promise<void>;
  refreshKots: () => Promise<void>;
  refreshBills: () => Promise<void>;

  // ---- SSE event handlers ----
  handleSseEvent: (event: string, data: unknown) => void;
}

let cartUidCounter = 0;

/** The running bootstrap, so a second call (e.g. React StrictMode re-running the effect) reuses it. */
let bootstrapInFlight: Promise<void> | null = null;

/** A network failure or server error, as opposed to the server rejecting the session. */
const isConnectionProblem = (err: unknown) => !(err instanceof ApiError) || err.status >= 500;

/** Session check that rides out a short network blip or a server restart (3 tries over ~3 seconds). */
async function sessionWithRetry() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await authApi.session();
    } catch (err) {
      if (attempt >= 3 || !isConnectionProblem(err)) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

/** Replace a bill by id, or prepend it if it is new. */
function upsertBill(bills: Bill[], bill: Bill): Bill[] {
  const idx = bills.findIndex((b) => b.id === bill.id);
  if (idx === -1) return [bill, ...bills];
  const next = bills.slice();
  next[idx] = bill;
  return next;
}

export const useStore = create<AppState>((set, get) => ({
  // ---- Initial state ----
  isAuthenticated: false,
  currentStaff: null,
  role: null,
  outletId: null,
  orgId: null,
  permissions: [],

  adminName: null,
  enteredOrgId: null,

  // If a token exists in localStorage, we start in bootstrapping mode so
  // ProtectedRoute shows the loading spinner instead of redirecting to /login
  // before bootstrap() has a chance to validate the session.
  isBootstrapping: !!getSavedAuth().token,
  bootstrapError: null,

  // Restore admin state from localStorage on page load
  isAdmin: !!localStorage.getItem('myposs_admin_token'),
  adminToken: localStorage.getItem('myposs_admin_token'),

  outlet: null,
  menuItems: [],
  categories: [],
  taxRates: [],
  combos: [],
  tables: [],
  floorSections: [],
  staff: [],
  outletSettings: null,

  orders: [],
  kots: [],
  bills: [],
  shift: null,

  cart: [],
  currentOrderType: 'dine_in',
  currentTableId: null,
  currentCustomerName: null,
  currentPhoneNumber: null,
  editOrderId: null,
  editReturnTo: null,
  editBillId: null,
  editOriginalQty: {},

  dineIn: true,

  // ─────────────────────────────────────────────────────────────────────────
  // Bootstrap — called on app load to restore session
  // ─────────────────────────────────────────────────────────────────────────

  bootstrap: () => {
    if (bootstrapInFlight) return bootstrapInFlight;
    bootstrapInFlight = (async () => {
      const { token, outletId } = getSavedAuth();
      const adminToken = localStorage.getItem('myposs_admin_token');

      // ── Admin mode ──────────────────────────────────────────────────────
      if (adminToken) {
        // Admin is inside an org (scoped token + outletId present)
        if (token && outletId && token !== adminToken) {
          set({ isAdmin: true, adminToken, isBootstrapping: true, bootstrapError: null });
          try {
            const session = await authApi.session();
            set({
              isAuthenticated: true,
              outletId,
              orgId: getSavedAuth().orgId,
              permissions: session.permissions,
              currentStaff: {
                id: session.user.id,
                full_name: session.user.full_name,
                role: session.user.role as Role,
                is_active: true,
              },
              role: session.user.role as Role,
            });
            await get().loadCacheData(outletId);
          } catch {
            // Scoped session expired — back to admin dashboard
            localStorage.removeItem('myposs_token');
            localStorage.removeItem('myposs_outlet_id');
            localStorage.removeItem('myposs_org_id');
            set({ isAdmin: true, adminToken, isBootstrapping: false, isAuthenticated: false });
          } finally {
            set({ isBootstrapping: false });
          }
          return;
        }

        // Admin is in the admin dashboard (not inside any org)
        localStorage.setItem('myposs_token', adminToken);
        set({ isAdmin: true, adminToken, isBootstrapping: false });
        return;
      }

      // ── Regular user flow (no admin token) ───────────────────────────────
      if (!token || !outletId) {
        set({ isBootstrapping: false });
        return;
      }

      // If the token is already expired client-side, skip the network call and
      // go straight to the login screen — prevents a guaranteed 401 on boot.
      if (isTokenExpired(token)) {
        clearToken();
        set({ isBootstrapping: false, bootstrapError: 'Session expired. Please log in again.' });
        return;
      }

      set({ isBootstrapping: true, bootstrapError: null });
      try {
        const session = await sessionWithRetry();
        set({
          isAuthenticated: true,
          outletId,
          permissions: session.permissions,
          currentStaff: {
            id: session.user.id,
            full_name: session.user.full_name,
            role: session.user.role as Role,
            is_active: true,
          },
          role: session.user.role as Role,
        });
        await get().loadCacheData(outletId);
      } catch (err) {
        // Server unreachable or restarting: keep the saved login so the next refresh restores it.
        if (isConnectionProblem(err)) {
          set({ isAuthenticated: false, bootstrapError: "Couldn't reach the server. Check the connection and refresh." });
          return;
        }
        clearToken();
        // If it's a 403 (trial expired / suspended), show the specific message
        if (err instanceof ApiError && err.status === 403) {
          set({ isAuthenticated: false, bootstrapError: err.detail });
        } else {
          set({ isAuthenticated: false, bootstrapError: 'Session expired. Please log in again.' });
        }
      } finally {
        set({ isBootstrapping: false });
      }
    })().finally(() => {
      bootstrapInFlight = null;
    });
    return bootstrapInFlight;
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Load all static + live data from the backend
  // ─────────────────────────────────────────────────────────────────────────

  loadCacheData: async (outletId: string) => {
    const [cacheData, liveOrders, liveKots, liveBills] = await Promise.allSettled([
      settingsApi.cacheData(outletId),
      ordersApi.list({ limit: 100 }),
      ordersApi.listKots({ limit: 50 }),
      billingApi.list({ limit: 100 }),
    ]);

    if (cacheData.status === 'fulfilled') {
      const d = cacheData.value;

      // Enrich tables with section_name from floor_sections map
      const sectionMap = Object.fromEntries(d.floor_sections.map((s) => [s.id, s.name]));
      const enrichedTables: Table[] = d.tables.map((t) => ({
        ...t,
        section_name: t.section_name ?? sectionMap[t.section_id] ?? 'Main',
        current_order_id: (t as Table & { current_order_id?: string | null }).current_order_id ?? null,
      }));

      // Enrich menu items with category/tax names if missing
      const catMap = Object.fromEntries(d.categories.map((c) => [c.id, c.name]));
      const taxMap = Object.fromEntries(d.tax_rates.map((t) => [t.id, `GST ${t.rate_bp / 100}%`]));
      const enrichedMenu: MenuItem[] = d.menu_items.map((m) => ({
        ...m,
        category_name: m.category_name ?? catMap[m.category_id] ?? '',
        tax_rate_name: m.tax_rate_name ?? taxMap[m.tax_rate_id] ?? '',
      }));

      // Build FloorSection objects with embedded tables
      const floorSections: FloorSection[] = d.floor_sections.map((s) => ({
        id: s.id,
        name: s.name,
        sort_order: s.sort_order,
        tables: enrichedTables.filter((t) => t.section_id === s.id),
      }));

      set({
        outlet: d.outlet,
        menuItems: enrichedMenu,
        categories: d.categories,
        taxRates: d.tax_rates,
        combos: d.combos ?? [],
        tables: enrichedTables,
        floorSections,
        staff: d.staff,
        outletSettings: d.settings,
        dineIn: d.settings.dine_in_enabled ?? true,
      });
    }

    if (liveOrders.status === 'fulfilled') {
      // The list endpoint returns lightweight orders; full items are fetched per-order on demand.
      // We store what we have; individual screens fetch detail as needed.
      set({ orders: liveOrders.value.items as Order[] });
    }

    if (liveKots.status === 'fulfilled') {
      set({ kots: liveKots.value.items });
    }

    if (liveBills.status === 'fulfilled') {
      set({ bills: liveBills.value.items });
    }

    // Shift
    try {
      const shiftData = await shiftApi.current();
      set({ shift: shiftData });
    } catch {
      // No open shift — that's ok
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Auth
  // ─────────────────────────────────────────────────────────────────────────

  loginWithPin: async (staffId: string, pin: string) => {
    // The device-login endpoint requires a registered device_token.
    // For development without a registered device, fall back to web login approach
    // by calling device-login with a dev device token from env, or handle appropriately.
    // We read the device token from env if available.
    const deviceToken = (import.meta.env.VITE_DEVICE_TOKEN as string | undefined) ?? 'dev-device-token';

    // We need outlet_id; if already stored use it, otherwise it must come from initial setup.
    // During development, outlet_id may come from a previous session or the login screen.
    const { outletId: savedOutletId } = getSavedAuth();
    const outletId = savedOutletId ?? (import.meta.env.VITE_OUTLET_ID as string | undefined);

    if (!outletId) {
      throw new Error('No outlet configured. Please set VITE_OUTLET_ID or log in via web credentials first.');
    }

    const res = await authApi.deviceLogin(deviceToken, staffId, outletId, pin);
    const payload = decodeJwtPayload(res.token);
    const extractedOrgId = String(payload.org_id ?? '');
    const extractedOutletId = String(payload.outlet_id ?? outletId);

    saveAuth(res.token, extractedOutletId, extractedOrgId);

    set({
      isAuthenticated: true,
      outletId: extractedOutletId,
      orgId: extractedOrgId,
      currentStaff: {
        id: res.user.id,
        full_name: res.user.full_name,
        role: res.user.role as Role,
        is_active: true,
      },
      role: res.user.role as Role,
      permissions: res.permissions,
    });

    await get().loadCacheData(extractedOutletId);
  },

  loginWithPassword: async (identifier: string, password: string) => {
    const res = await authApi.login(identifier, password);
    const firstOutlet = res.outlets[0];
    if (!firstOutlet) throw new Error('No outlet assigned to this account');
    // The mobile app is owner-only for now.
    if (isNativeApp && firstOutlet.role !== 'owner') {
      throw new Error('The mobile app is for owner accounts only. Please use the owner login.');
    }

    const payload = decodeJwtPayload(res.token);
    const extractedOrgId = String(payload.org_id ?? res.organization.id);

    saveAuth(res.token, firstOutlet.id, extractedOrgId);

    set({
      isAuthenticated: true,
      outletId: firstOutlet.id,
      orgId: extractedOrgId,
      currentStaff: {
        id: res.user.id,
        full_name: res.user.full_name,
        role: firstOutlet.role as Role,
        is_active: true,
      },
      role: firstOutlet.role as Role,
      permissions: [],
    });

    await get().loadCacheData(firstOutlet.id);
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Super admin
  // ─────────────────────────────────────────────────────────────────────────

  loginAsAdmin: async (email: string, password: string) => {
    const res = await adminApi.login(email, password);
    // Save admin token in both keys — myposs_admin_token for restoration
    // after exiting an org, myposs_token so apiFetch sends it in the
    // Authorization header on every request.
    localStorage.setItem('myposs_admin_token', res.token);
    localStorage.setItem('myposs_token', res.token);
    set({
      isAdmin: true,
      adminToken: res.token,
      adminName: res.admin.full_name,
      isAuthenticated: false, // Admin is not "logged in" to any org yet
      enteredOrgId: null,
    });
  },

  enterOrg: async (orgId: string) => {
    const { adminToken } = get();
    if (!adminToken) throw new Error('No admin token');

    // Temporarily set the admin token so the scoped-token endpoint can authenticate
    localStorage.setItem('myposs_token', adminToken);

    const res = await adminApi.getScopedToken(orgId);

    // Now save the scoped token as the active session
    saveAuth(res.token, res.outlet.id, res.organization.id);

    set({
      isAuthenticated: true,
      isAdmin: true,
      enteredOrgId: orgId,
      outletId: res.outlet.id,
      orgId: res.organization.id,
      role: 'owner',
      permissions: [],
      currentStaff: {
        id: 'admin',
        full_name: get().adminName ?? 'Super Admin',
        role: 'owner',
        is_active: true,
      },
    });

    // Load the org's data
    await get().loadCacheData(res.outlet.id);
  },

  exitOrg: () => {
    const { adminToken } = get();
    if (adminToken) {
      localStorage.setItem('myposs_token', adminToken);
    }
    set({
      isAuthenticated: false,
      enteredOrgId: null,
      currentStaff: null,
      role: null,
      outletId: null,
      orgId: null,
      permissions: [],
      outlet: null,
      menuItems: [],
      categories: [],
      taxRates: [],
      tables: [],
      floorSections: [],
      staff: [],
      outletSettings: null,
      orders: [],
      kots: [],
      bills: [],
      shift: null,
      cart: [],
    });
  },

  logout: () => {
    clearToken();
    localStorage.removeItem('myposs_admin_token');
    set({
      isAuthenticated: false,
      currentStaff: null,
      role: null,
      outletId: null,
      orgId: null,
      permissions: [],
      isAdmin: false,
      adminToken: null,
      adminName: null,
      enteredOrgId: null,
      outlet: null,
      menuItems: [],
      categories: [],
      taxRates: [],
      tables: [],
      floorSections: [],
      staff: [],
      outletSettings: null,
      orders: [],
      kots: [],
      bills: [],
      shift: null,
      cart: [],
      currentTableId: null,
      editOrderId: null,
    });
  },

  setDineIn: (value) => set({ dineIn: value }),

  toggleDineIn: async () => {
    const newValue = !get().dineIn;
    // Optimistic update
    set({ dineIn: newValue });
    // Persist to backend
    const { outletId } = get();
    if (outletId) {
      try {
        await settingsApi.updateSettings(outletId, { dine_in_enabled: newValue });
      } catch {
        // Rollback on failure
        set({ dineIn: !newValue });
      }
    }
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Cart (fully client-side — no API calls)
  // ─────────────────────────────────────────────────────────────────────────

  addToCart: (item, variant) => {
    const unitPrice = item.base_price_paise + (variant?.price_delta_paise ?? 0);
    const existingIdx = get().cart.findIndex(
      (c) =>
        c.menu_item_id === item.id &&
        c.variant_id === (variant?.id ?? null) &&
        !c.combo_id &&
        c.notes === '' &&
        // Locked (already sent) lines are left alone.
        !c.locked,
    );
    if (existingIdx >= 0) {
      const newCart = [...get().cart];
      newCart[existingIdx] = { ...newCart[existingIdx], quantity: newCart[existingIdx].quantity + 1 };
      set({ cart: newCart });
    } else {
      cartUidCounter += 1;
      set({
        cart: [
          ...get().cart,
          {
            uid: `cart_${cartUidCounter}`,
            menu_item_id: item.id,
            menu_item_name: item.name,
            variant_id: variant?.id ?? null,
            variant_name: variant?.name ?? null,
            unit_price_paise: unitPrice,
            tax_rate_bp: item.tax_rate_bp,
            quantity: 1,
            notes: '',
          },
        ],
      });
    }
  },

  addComboToCart: (combo) => {
    const { menuItems } = get();
    const skipped: string[] = [];
    let cart = [...get().cart];

    for (const ci of combo.items) {
      const item = menuItems.find((m) => m.id === ci.menu_item_id);
      if (!item || !item.is_available) {
        skipped.push(item?.name ?? 'Unknown item');
        continue;
      }
      const variant = ci.variant_id ? item.variants.find((v) => v.id === ci.variant_id) ?? null : null;
      // Same combo selected again: bump the existing combo line instead of duplicating it.
      const idx = cart.findIndex(
        (c) =>
          c.combo_id === combo.id &&
          c.menu_item_id === item.id &&
          c.variant_id === (variant?.id ?? null) &&
          c.notes === '',
      );
      if (idx >= 0) {
        cart[idx] = { ...cart[idx], quantity: cart[idx].quantity + ci.quantity };
      } else {
        cartUidCounter += 1;
        cart = [
          ...cart,
          {
            uid: `cart_${cartUidCounter}`,
            menu_item_id: item.id,
            menu_item_name: item.name,
            variant_id: variant?.id ?? null,
            variant_name: variant?.name ?? null,
            unit_price_paise: item.base_price_paise + (variant?.price_delta_paise ?? 0),
            tax_rate_bp: item.tax_rate_bp,
            quantity: ci.quantity,
            notes: '',
            combo_id: combo.id,
            combo_name: combo.name,
          },
        ];
      }
    }
    set({ cart });
    return skipped;
  },

  refreshCombos: async () => {
    const res = await combosApi.list();
    set({ combos: res.data });
  },

  updateCartQuantity: (uid, quantity) => {
    if (quantity <= 0) {
      get().removeFromCart(uid);
      return;
    }
    set({ cart: get().cart.map((c) => (c.uid === uid ? { ...c, quantity } : c)) });
  },

  updateCartNotes: (uid, notes) => {
    set({ cart: get().cart.map((c) => (c.uid === uid ? { ...c, notes } : c)) });
  },

  removeFromCart: (uid) => {
    set({ cart: get().cart.filter((c) => c.uid !== uid) });
  },

  clearCart: () => {
    set({ cart: [], currentTableId: null, currentCustomerName: null, currentPhoneNumber: null, editOrderId: null, editReturnTo: null, editBillId: null, editOriginalQty: {} });
  },

  setOrderType: (type) => set({ currentOrderType: type }),

  setTableId: (id) => set({ currentTableId: id }),

  setCustomerData: (name, phone) => set({ currentCustomerName: name, currentPhoneNumber: phone }),

  // ─────────────────────────────────────────────────────────────────────────
  // Orders
  // ─────────────────────────────────────────────────────────────────────────

  createOrderFromCart: async () => {
    const { cart, currentOrderType, currentTableId, currentStaff, currentCustomerName, currentPhoneNumber, editOrderId } = get();
    if (cart.length === 0) return null;

    if (editOrderId) {
      // Customer name/phone changed while editing: save that first, so a rejected phone number
      // stops the save before any items change.
      const original = get().orders.find((o) => o.id === editOrderId);
      const name = currentCustomerName?.trim() || null;
      const phone = currentPhoneNumber?.trim() ?? '';
      if (!original || name !== (original.customer_name?.trim() || null) || phone !== (original.phone_number?.trim() ?? '')) {
        await ordersApi.setCustomer(editOrderId, name, phone);
      }

      // Adding items to an existing order. Items loaded from the order itself (uid "edit_...") are
      // already saved, so only the newly added cart items are sent.
      const newItems = cart.filter((c) => !c.uid.startsWith('edit_'));
      if (newItems.length > 0) {
        await ordersApi.addItems(
          editOrderId,
          newItems.map((c) => ({
            menu_item_id: c.menu_item_id,
            variant_id: c.variant_id,
            quantity: c.quantity,
            notes: c.notes || null,
            combo_id: c.combo_id ?? null,
          })),
        );
      }

      // Changes to existing items (quantity changed, or removed = 0) go through the bill edit, which
      // also recalculates the bill. Only possible while the order has an open, unpaid bill.
      const { editBillId, editOriginalQty } = get();
      if (editBillId) {
        const changes: { order_item_id: string; quantity: number }[] = [];
        for (const [orderItemId, originalQty] of Object.entries(editOriginalQty)) {
          const line = cart.find((c) => c.uid === `edit_${orderItemId}`);
          const qty = line ? line.quantity : 0;
          if (qty !== originalQty) changes.push({ order_item_id: orderItemId, quantity: qty });
        }
        if (changes.length > 0) {
          await billingApi.edit(editBillId, {
            items: changes,
            reason: 'Order edited from the New Order screen',
            manager_approval_id: '',
          });
        }
      }

      // No editable bill: items not yet sent to the kitchen (draft) can still be changed or removed.
      if (!editBillId) {
        for (const [orderItemId, originalQty] of Object.entries(editOriginalQty)) {
          const line = cart.find((c) => c.uid === `edit_${orderItemId}`);
          const qty = line ? line.quantity : 0;
          if (qty === originalQty) continue;
          if (qty === 0) {
            await ordersApi.cancelItem(editOrderId, orderItemId, 'Removed while editing the order');
          } else {
            await ordersApi.updateItemQuantity(editOrderId, orderItemId, qty);
          }
        }
      }

      // Re-fetch the full order to get updated items
      const updatedOrder = await ordersApi.get(editOrderId);
      // The backend keeps an open, unpaid bill in step with the order; reload it into the store.
      const existingBill = get().bills.find((b) => b.order_id === editOrderId);
      const billIdToReload = editBillId ?? existingBill?.id;
      let bills = get().bills;
      if (billIdToReload) {
        try {
          bills = upsertBill(bills, await billingApi.get(billIdToReload));
        } catch {
          // Billing re-fetches the bill when it opens, so a failure here is not fatal.
        }
      }
      set({
        orders: get().orders.map((o) => (o.id === editOrderId ? updatedOrder : o)),
        bills,
        cart: [],
        editOrderId: null,
        editBillId: null,
        editOriginalQty: {},
      });
      return updatedOrder;
    }

    // Create new order header
    const newOrder = await ordersApi.create({
      order_type: currentOrderType,
      table_id: currentTableId,
      waiter_id: currentStaff?.id ?? null,
      customer_name: currentCustomerName?.trim() || undefined,
      phone_number: currentPhoneNumber?.trim() || undefined,
    });

    // Add all cart items
    await ordersApi.addItems(
      newOrder.id,
      cart.map((c) => ({
        menu_item_id: c.menu_item_id,
        variant_id: c.variant_id,
        quantity: c.quantity,
        notes: c.notes || null,
        combo_id: c.combo_id ?? null,
      })),
    );

    // Fetch the full order with items
    const fullOrder = await ordersApi.get(newOrder.id);

    // Update table status optimistically in local state
    if (currentTableId) {
      set({
        tables: get().tables.map((t) =>
          t.id === currentTableId
            ? { ...t, status: 'occupied' as TableStatus, current_order_id: fullOrder.id }
            : t,
        ),
      });
    }

    set({ orders: [fullOrder, ...get().orders], cart: [], editOrderId: null, currentTableId: null });
    return fullOrder;
  },

  loadOrderForEdit: async (orderId: string, returnTo?: string) => {
    // Reset cart before loading order items to avoid stale items from previous session
    set({ cart: [] });
    // Fetch the full order from the server to get current items
    const order = await ordersApi.get(orderId);
    const liveItems = order.items.filter((i) => i.status !== 'cancelled' && i.status !== 'voided');
    const cartItems: CartItem[] = liveItems.map((i) => ({
        uid: `edit_${i.id}`,
        menu_item_id: i.menu_item_id,
        menu_item_name: i.menu_item_name,
        variant_id: i.variant_id,
        variant_name: i.variant_name,
        unit_price_paise: i.unit_price_paise,
        tax_rate_bp: i.tax_rate_bp,
        quantity: parseFloat(i.quantity),
        notes: i.notes ?? '',
        combo_id: i.combo_id ?? null,
        combo_name: i.combo_name ?? null,
        locked: true,
      }));

    // If the order has an open, unpaid bill, its existing items can be changed as well; the bill is updated on save.
    let billInfo: { id: string; status: string; paid_paise: number } | null = null;
    const knownBill = get().bills.find((b) => b.order_id === orderId);
    if (knownBill) {
      billInfo = { id: knownBill.id, status: knownBill.status, paid_paise: knownBill.paid_paise };
    } else {
      try {
        const found = (await billingApi.list({ order_id: orderId, limit: 1 })).items[0];
        if (found) billInfo = { id: found.id, status: found.status, paid_paise: found.paid_paise };
      } catch {
        // No bill info: existing items stay read-only.
      }
    }
    const editBillId = billInfo && billInfo.status === 'open' && billInfo.paid_paise === 0 ? billInfo.id : null;
    // Without a bill, items not yet sent to the kitchen (draft) can be changed or removed.
    // With an editable bill, every item can be (the bill edit handles it). Otherwise the lines stay locked.
    const editOriginalQty: Record<string, number> = {};
    cartItems.forEach((c, idx) => {
      const id = c.uid.slice('edit_'.length);
      const editable = editBillId ? true : !billInfo && liveItems[idx].status === 'draft';
      c.locked = !editable;
      if (editable) editOriginalQty[id] = c.quantity;
    });

    set({
      cart: cartItems,
      editBillId,
      editOriginalQty,
      editOrderId: orderId,
      editReturnTo: returnTo ?? null,
      currentOrderType: order.order_type,
      currentTableId: order.table_id,
      currentCustomerName: order.customer_name ?? null,
      currentPhoneNumber: order.phone_number ?? null,
    });
  },

  deleteOrder: async (orderId: string) => {
    const res = await ordersApi.cancel(orderId);
    set({
      orders: get().orders.filter((o) => o.id !== orderId),
      bills: get().bills.map((b) => (b.order_id === orderId ? { ...b, status: 'cancelled' as const } : b)),
      tables: res.table_id
        ? get().tables.map((t) => (t.id === res.table_id ? { ...t, status: 'free' as TableStatus, current_order_id: null } : t))
        : get().tables,
    });
    // If this order was open in the order screen (Edit mode), drop the cart and edit state so the
    // screen goes back to a clean New Order.
    if (get().editOrderId === orderId) get().clearCart();
  },

  cancelOrderItem: async (orderId: string, orderItemId: string, reason: string) => {
    await ordersApi.cancelItem(orderId, orderItemId, reason);
    // Re-fetch the order
    const updated = await ordersApi.get(orderId);
    set({ orders: get().orders.map((o) => (o.id === orderId ? updated : o)) });
  },

  sendKot: async (orderId: string) => {
    const kot = await ordersApi.sendKot(orderId);
    // Re-fetch the order to get updated item statuses
    const updated = await ordersApi.get(orderId);
    set({
      orders: get().orders.map((o) => (o.id === orderId ? updated : o)),
      kots: [kot, ...get().kots],
    });
    return kot;
  },

  setOrderFulfillment: async (orderId, status) => {
    await ordersApi.setFulfillment(orderId, status);
    set({ orders: get().orders.map((o) => (o.id === orderId ? { ...o, fulfillment_status: status } : o)) });
  },

  updateOrderItemStatus: async (orderItemId: string, status: OrderItem['status']) => {
    await ordersApi.updateItemStatus(orderItemId, status);
    // Update optimistically in kots
    set({
      kots: get().kots.map((k) => ({
        ...k,
        items: k.items.map((i) => (i.order_item_id === orderItemId ? { ...i, status } : i)),
      })),
    });
  },

  getOrder: (orderId) => get().orders.find((o) => o.id === orderId),

  // ─────────────────────────────────────────────────────────────────────────
  // Tables
  // ─────────────────────────────────────────────────────────────────────────

  updateTableStatus: async (tableId: string, status: TableStatus) => {
    // Only allow non-occupied transitions from the frontend
    if (status === 'occupied') return;
    await floorApi.updateTableStatus(tableId, status);
    set({
      tables: get().tables.map((t) =>
        t.id === tableId
          ? { ...t, status, current_order_id: status === 'free' ? null : t.current_order_id }
          : t,
      ),
    });
  },

  moveOrderToTable: async (orderId: string, newTableId: string) => {
    const { orders, tables } = get();
    const order = orders.find((o) => o.id === orderId);
    if (!order || !order.table_id) return;

    await ordersApi.moveTable(orderId, newTableId);
    const newTable = tables.find((t) => t.id === newTableId);
    const oldTableId = order.table_id;

    set({
      orders: get().orders.map((o) =>
        o.id === orderId
          ? { ...o, table_id: newTableId, table_name: newTable?.name ?? null }
          : o,
      ),
      tables: get().tables.map((t) => {
        if (t.id === oldTableId) return { ...t, status: 'needs_cleaning' as TableStatus, current_order_id: null };
        if (t.id === newTableId) return { ...t, status: 'occupied' as TableStatus, current_order_id: orderId };
        return t;
      }),
    });
  },

  refreshTables: async () => {
    const { outletId } = get();
    if (!outletId) return;
    const res = await floorApi.listTables();
    const sectionMap = Object.fromEntries(get().floorSections.map((s) => [s.id, s.name]));
    const enrichedTables: Table[] = res.items.map((t) => ({
      ...t,
      section_name: (t as Table & { section_name?: string }).section_name ?? sectionMap[t.section_id] ?? 'Main',
    }));
    set({ tables: enrichedTables });
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Menu
  // ─────────────────────────────────────────────────────────────────────────

  toggleMenuItemAvailability: async (itemId: string) => {
    const item = get().menuItems.find((m) => m.id === itemId);
    if (!item) return;
    const newAvailability = !item.is_available;
    // Optimistic update
    set({
      menuItems: get().menuItems.map((m) =>
        m.id === itemId ? { ...m, is_available: newAvailability } : m,
      ),
    });
    try {
      await menuApi.toggleAvailability(itemId, newAvailability);
    } catch {
      // Rollback on failure
      set({
        menuItems: get().menuItems.map((m) =>
          m.id === itemId ? { ...m, is_available: !newAvailability } : m,
        ),
      });
    }
  },

  addMenuItem: async (item) => {
    const { categories, taxRates } = get();
    const created = await menuApi.createItem({
      name: item.name,
      short_code: item.short_code,
      category_id: item.category_id,
      tax_rate_id: item.tax_rate_id,
      base_price_paise: item.base_price_paise,
      food_type: item.food_type,
      is_favorite: item.is_favorite ?? false,
      variants: item.variants,
    });

    // Enrich with category/tax names for local display
    const category = categories.find((c) => c.id === item.category_id);
    const taxRate = taxRates.find((t) => t.id === item.tax_rate_id);
    const enriched: MenuItem = {
      ...created,
      category_name: category?.name ?? '',
      tax_rate_name: taxRate?.name ?? `GST ${item.tax_rate_bp / 100}%`,
    };

    set({ menuItems: [...get().menuItems, enriched] });
  },

  refreshMenuItems: async () => {
    const res = await menuApi.listItems({ limit: 500 });
    set({ menuItems: res.items });
  },

  deleteMenuItem: async (itemId) => {
    await menuApi.deleteItem(itemId);
    set({
      menuItems: get().menuItems.filter((m) => m.id !== itemId),
      cart: get().cart.filter((c) => c.menu_item_id !== itemId),
    });
  },

  updateMenuItemVariants: async (itemId, { basePaise, variants }) => {
    const item = get().menuItems.find((m) => m.id === itemId);
    if (!item) return;
    const existing = item.variants ?? [];
    let next: MenuVariant[] = [];

    if (variants === null) {
      // Turn variants off: deactivate every variant.
      await Promise.all(existing.map((v) => menuApi.updateVariant(itemId, v.id, { is_active: false })));
    } else {
      const keep = new Set(variants.filter((v) => v.id).map((v) => v.id as string));
      const jobs: Promise<MenuVariant | null>[] = variants.map((v) => {
        const delta = v.paise - basePaise;
        const current = v.id ? existing.find((x) => x.id === v.id) : undefined;
        if (!current) return menuApi.addVariant(itemId, { name: v.name, price_delta_paise: delta });
        if (current.name === v.name && current.price_delta_paise === delta) return Promise.resolve(current);
        return menuApi.updateVariant(itemId, current.id, { name: v.name, price_delta_paise: delta, is_active: true });
      });
      for (const v of existing.filter((x) => !keep.has(x.id))) {
        jobs.push(menuApi.updateVariant(itemId, v.id, { is_active: false }).then(() => null));
      }
      next = (await Promise.all(jobs)).filter((v): v is MenuVariant => !!v);
    }

    if (basePaise !== item.base_price_paise) await menuApi.updateItem(itemId, { base_price_paise: basePaise });

    set({
      menuItems: get().menuItems.map((m) =>
        m.id === itemId ? { ...m, base_price_paise: basePaise, variants: next } : m,
      ),
    });
  },

  updateMenuItem: async (itemId: string, updates: {
    name?: string;
    category_id?: string;
    tax_rate_id?: string;
    base_price_paise?: number;
    food_type?: 'veg' | 'non_veg' | 'egg' | 'na';
    is_favorite?: boolean;
  }) => {
    await menuApi.updateItem(itemId, updates);
    set({
      menuItems: get().menuItems.map((m) =>
        m.id === itemId
          ? {
              ...m,
              name: updates.name ?? m.name,
              category_id: updates.category_id ?? m.category_id,
              tax_rate_id: updates.tax_rate_id ?? m.tax_rate_id,
              base_price_paise: updates.base_price_paise ?? m.base_price_paise,
              food_type: updates.food_type ?? m.food_type,
              is_favorite: updates.is_favorite ?? m.is_favorite,
            }
          : m
      ),
    });
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Billing
  // ─────────────────────────────────────────────────────────────────────────

  getBillForOrder: (orderId) => get().bills.find((b) => b.order_id === orderId),

  refreshBillForOrder: async (orderId: string) => {
    const found = (await billingApi.list({ order_id: orderId, limit: 1 })).items[0];
    if (!found) return;
    const fullBill = await billingApi.get(found.id);
    set({ bills: upsertBill(get().bills, fullBill) });
  },

  createBill: async (orderId: string) => {
    const existing = get().bills.find((b) => b.order_id === orderId);
    if (existing) {
      // Bootstrap/list endpoints return lightweight bills without items.
      // Hydrate the full bill (items, payments, invoice) before returning it.
      if (existing.items) return existing;
      const fullBill = await billingApi.get(existing.id);
      set({ bills: upsertBill(get().bills, fullBill) });
      return fullBill;
    }

    try {
      const bill = await billingApi.create({ order_id: orderId });
      set({
        bills: upsertBill(get().bills, bill),
        orders: get().orders.map((o) =>
          o.id === orderId ? { ...o, status: 'billed' as const } : o,
        ),
      });
      return bill;
    } catch (err) {
      // Order already has a bill from a previous session — fetch it
      if (err instanceof ApiError && (err.status === 400 || err.status === 409) && String(err.detail).includes('already has a bill')) {
        const listRes = await billingApi.list({ order_id: orderId, limit: 1 });
        const found = listRes.items[0];
        if (found) {
          const fullBill = await billingApi.get(found.id);
          set({ bills: [fullBill, ...get().bills.filter((b) => b.order_id !== orderId)] });
          return fullBill;
        }
      }
      throw err;
    }
  },

  editBill: async (billId: string, updates: { order_item_id: string; quantity: number }[], reason: string, managerApprovalId: string) => {
    await billingApi.edit(billId, {
      items: updates,
      reason,
      manager_approval_id: managerApprovalId,
    });
    const bill = await billingApi.get(billId);
    set({ bills: upsertBill(get().bills, bill) });
  },

  applyDiscount: async (billId: string, type: 'percent' | 'flat', value: number, managerApprovalId?: string) => {
    const body =
      type === 'percent'
        ? { type: 'percent' as const, value, manager_approval_id: managerApprovalId }
        : { type: 'flat' as const, value_paise: value, manager_approval_id: managerApprovalId };
    await billingApi.applyDiscount(billId, body);
    // Mutation responses omit items/payments; refetch the full bill so the
    // screen keeps rendering instead of falling back to an empty state.
    const bill = await billingApi.get(billId);
    set({ bills: upsertBill(get().bills, bill) });
  },

  editPaymentMode: async (billId: string, paymentId: string, method: PaymentMethod, reference?: string | null) => {
    await billingApi.editPaymentMode(billId, paymentId, method, reference);
    const bill = await billingApi.get(billId);
    set({ bills: upsertBill(get().bills, bill) });
  },

  addPayment: async (billId: string, method: PaymentMethod, amountPaise: number, reference?: string) => {
    await billingApi.addPayment(billId, method, amountPaise, reference);
    const bill = await billingApi.get(billId);
    set({
      bills: upsertBill(get().bills, bill),
      orders: get().orders.map((o) =>
        o.id === bill.order_id ? { ...o, status: bill.status === 'paid' ? 'billed' as const : o.status } : o,
      ),
    });

    // If bill is now paid, free the table
    if (bill.status === 'paid') {
      const order = get().orders.find((o) => o.id === bill.order_id);
      if (order?.table_id) {
        // The backend sets the table to needs_cleaning; reflect that locally
        set({
          tables: get().tables.map((t) =>
            t.id === order.table_id
              ? { ...t, status: 'needs_cleaning' as TableStatus, current_order_id: null }
              : t,
          ),
        });
      }
    }
  },

  voidBill: async (billId: string, reason: string, managerApprovalId?: string) => {
    await billingApi.void(billId, reason, managerApprovalId);
    const bill = await billingApi.get(billId);
    set({ bills: upsertBill(get().bills, bill) });
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Shift
  // ─────────────────────────────────────────────────────────────────────────

  refreshShift: async () => {
    try {
      const shiftData = await shiftApi.current();
      set({ shift: shiftData });
    } catch {
      set({ shift: null });
    }
  },

  openShift: async (openingCashPaise: number) => {
    const today = toLocalISODate();
    const shiftData = await shiftApi.open({ business_date: today, opening_cash_paise: openingCashPaise });
    set({ shift: shiftData });
  },

  closeShift: async (countedCashPaise: number) => {
    const { shift } = get();
    if (!shift) return;
    const updated = await shiftApi.close(shift.id, countedCashPaise);
    set({ shift: updated });
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Live data refresh
  // ─────────────────────────────────────────────────────────────────────────

  refreshOrders: async () => {
    const res = await ordersApi.list({ limit: 100 });
    set({ orders: res.items as Order[] });
  },

  refreshKots: async () => {
    const res = await ordersApi.listKots({ limit: 50 });
    set({ kots: res.items });
  },

  refreshBills: async () => {
    const res = await billingApi.list({ limit: 100 });
    set({ bills: res.items });
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SSE event handler — called by the SSE hook when an event arrives
  // ─────────────────────────────────────────────────────────────────────────

  handleSseEvent: (event: string, data: unknown) => {
    const d = data as Record<string, unknown>;

    if (event === 'table.status_changed') {
      const { table_id, status } = d;
      set({
        tables: get().tables.map((t) =>
          t.id === table_id
            ? {
                ...t,
                status: status as TableStatus,
                current_order_id: 'order_id' in d ? (d.order_id ? String(d.order_id) : null) : t.current_order_id,
              }
            : t,
        ),
      });
    }

    if (event === 'menu.availability_changed') {
      const { item_id, is_available } = d;
      set({
        menuItems: get().menuItems.map((m) =>
          m.id === item_id ? { ...m, is_available: Boolean(is_available) } : m,
        ),
      });
    }

    if (event === 'kot.created') {
      // Refresh KOTs from server to get the full object
      get().refreshKots();
    }

    if (event === 'order_item.status_changed') {
      const { order_item_id, status } = d;
      set({
        kots: get().kots.map((k) => ({
          ...k,
          items: k.items.map((i) =>
            i.order_item_id === order_item_id ? { ...i, status: status as OrderItem['status'] } : i,
          ),
        })),
      });
    }
  },
}));

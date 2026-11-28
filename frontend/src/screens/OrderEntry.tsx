import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Minus, Trash2, Send, ShoppingBag, Leaf, Drumstick, Search, X, Share2, Printer, Wallet, Banknote, Smartphone, CreditCard, Globe, CheckCircle2, PauseCircle, Star, ArrowLeft } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Button, Badge, Modal, Dropdown } from '../components/ui';
import { CartBottomSheet, CustomerFields } from '../components/CartBottomSheet';
import { SendInvoiceSms } from '../components/SendInvoiceSms';
import { computeCartTotals, type CartDiscount } from '../utils/cartTotals';
import { SplitPaymentFields, SplitToggle, initialSplit, splitError, splitParts, type SplitState } from '../components/SplitPayment';
import { ApiError } from '../api/client';
import { menuPriceLabel } from '../utils/menuPrice';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { buildReceipt, receiptToText, printReceiptText, shareReceiptImage } from '../utils/receipt';
import { formatINR, type Combo, type MenuItem, type MenuVariant, type PaymentMethod } from '../types';
import clsx from 'clsx';

// Bill totals are whole rupees, so the payment step shows them without paise.
const formatWhole = (paise: number) => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;

// Online platforms offered under the "Other" payment mode.
const ONLINE_PLATFORMS = ['Swiggy', 'Zomato', 'Magicpin', 'EatSure', 'ONDC', 'Dineout', 'Other platform'];

// Print Bill is hidden for now; set to true to bring the button back.
const SHOW_PRINT_BILL = false;

// Pseudo category tab that lists combos instead of menu items.
const COMBOS_TAB = '__combos__';

export function OrderEntry() {
  const {
    menuItems,
    combos,
    addComboToCart,
    categories,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    currentOrderType,
    setOrderType,
    currentTableId,
    tables,
    setTableId,
    createOrderFromCart,
    editOrderId,
    dineIn,
    outlet,
    outletSettings,
  } = useStore();
  const navigate = useNavigate();

  // Force takeaway when dine-in is disabled
  useEffect(() => {
    if (!dineIn && currentOrderType === 'dine_in') {
      setOrderType('takeaway');
      setTableId(null);
    }
  }, [dineIn, currentOrderType, setOrderType, setTableId]);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [comboNotice, setComboNotice] = useState<string | null>(null);
  const activeCombos = useMemo(() => combos.filter((c) => c.is_active && c.items.length > 0), [combos]);
  const showCombos = !searchQuery.trim() && activeCategory === COMBOS_TAB;
  const [variantModal, setVariantModal] = useState<MenuItem | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<MenuVariant | null>(null);

  // Inline payment state
  const [payModal, setPayModal] = useState(false);
  // No method is pre-selected: the user must pick one before confirming.
  const [payMethod, setPayMethod] = useState<PaymentMethod | null>(null);
  const [payRef, setPayRef] = useState('');
  const [payPlatform, setPayPlatform] = useState('');
  const [split, setSplit] = useState<SplitState>(initialSplit);
  const [paySuccess, setPaySuccess] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  // Takeaway only: totals shown in the payment popup before any order exists.
  const [previewBill, setPreviewBill] = useState<{ total_paise: number; cgst_paise: number; sgst_paise: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Mobile cart bottom sheet
  const [cartOpen, setCartOpen] = useState(false);
  const [discount, setDiscount] = useState<CartDiscount>(null);
  const [payError, setPayError] = useState<string | null>(null);
  // Customer data
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  // Parking an order (saved open, paid later) needs a customer phone number.
  const [parkError, setParkError] = useState<string | null>(null);
  const [parkedMsg, setParkedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Editing an order: start the customer fields from the order's saved name and phone.
  useEffect(() => {
    if (!editOrderId) return;
    const { currentCustomerName, currentPhoneNumber } = useStore.getState();
    setCustomerName(currentCustomerName);
    setPhoneNumber(currentPhoneNumber);
  }, [editOrderId]);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const hasGstin = !!outlet?.gstin;
  const totals = useMemo(() => computeCartTotals(cart, hasGstin, discount), [cart, hasGstin, discount]);

  // Discounts above the outlet's configured limit need manager approval, so they are not offered here.
  const isDiscountAllowed = (d: CartDiscount) => {
    if (!d) return true;
    const limit = d.type === 'percent' ? outletSettings?.discount_limit_percent : outletSettings?.discount_limit_paise;
    const value = d.type === 'percent' ? d.value : d.value_paise;
    return !limit || limit <= 0 || value <= limit;
  };

  // Only offer category tabs that have at least one item shown on this page.
  const visibleCategories = useMemo(() => {
    const ids = new Set(menuItems.filter((m) => m.is_available).map((m) => m.category_id));
    return categories.filter((c) => c.is_active !== false && ids.has(c.id));
  }, [menuItems, categories]);

  // If the selected category disappears (e.g. items became unavailable), fall back to All.
  useEffect(() => {
    if (activeCategory !== 'all' && activeCategory !== COMBOS_TAB && !visibleCategories.some((c) => c.id === activeCategory)) {
      setActiveCategory('all');
    }
  }, [visibleCategories, activeCategory]);

  const isSearching = searchQuery.trim().length > 0;
  // The category name on a card only adds information when more than one category is on screen.
  const showCategoryName = isSearching || activeCategory === 'all';
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const available = menuItems.filter((m) => m.is_available);
    // Search is global: it ignores the selected category tab.
    const matched = q
      ? available.filter((m) =>
          [m.name, m.short_code, m.category_name].some((f) => (f ?? '').toLowerCase().includes(q)),
        )
      : activeCategory === 'all' || activeCategory === COMBOS_TAB
        ? available
        : available.filter((m) => m.category_id === activeCategory);
    // Favourites first, then alphabetical.
    return [...matched].sort((a, b) => Number(!!b.is_favorite) - Number(!!a.is_favorite) || a.name.localeCompare(b.name));
  }, [menuItems, activeCategory, searchQuery]);

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  // Total quantity in the cart for each menu item (summed across variants),
  // so each menu card can show how many of that item are already selected.
  const cartCountByItemId = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of cart) m[c.menu_item_id] = (m[c.menu_item_id] || 0) + c.quantity;
    return m;
  }, [cart]);
  const selectedTable = tables.find((t) => t.id === currentTableId);

  const handleItemClick = (item: MenuItem) => {
    if (!item.is_available) return;
    if (item.variants.length > 0) {
      setVariantModal(item);
      setSelectedVariant(item.variants.find((v) => v.price_delta_paise === 0) ?? item.variants[0]);
    } else {
      addToCart(item, null);
    }
  };

  // Removes one unit of a menu item from the card (the most recently added line for that item).
  // Locked lines (already sent to the kitchen) are left alone.
  const handleItemDecrease = (menuItemId: string) => {
    const lines = useStore.getState().cart.filter(
      (c) => c.menu_item_id === menuItemId && !c.locked,
    );
    const line = lines[lines.length - 1];
    if (line) updateCartQuantity(line.uid, line.quantity - 1);
  };

  const handleComboClick = (combo: Combo) => {
    const skipped = addComboToCart(combo);
    setComboNotice(skipped.length ? `Not added (unavailable): ${skipped.join(', ')}` : null);
  };

  const handleAddWithVariant = () => {
    if (variantModal && selectedVariant) {
      addToCart(variantModal, selectedVariant);
      setVariantModal(null);
      setSelectedVariant(null);
    }
  };

  const handleSendToKitchen = async () => {
    setSubmitting(true);
    try {
      const { editOrderId, cart: currentCart } = useStore.getState();
      const hasNewItems = currentCart.some((c) => !c.uid.startsWith('edit_'));
      useStore.getState().setCustomerData(customerName, phoneNumber);
      const order = await createOrderFromCart();
      if (order) {
        // A new order always goes to the kitchen. When adding to an existing order, only dine-in
        // orders with newly added items do (a parked takeaway order is not sent).
        if (!editOrderId || (order.order_type === 'dine_in' && hasNewItems)) {
          await useStore.getState().sendKot(order.id);
        }
        clearCart();
        navigate('/open-orders');
      }
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.detail : 'Could not save the order. Please try again.');
      setTimeout(() => setSaveError(null), 6000);
    } finally {
      setSubmitting(false);
    }
  };

  // Applies the discount picked in the cart to the bill through the existing backend endpoint.
  // A failure is shown in the payment popup; the bill stays valid and can still be paid in full.
  const applyChosenDiscount = async (orderId: string) => {
    const bill = useStore.getState().getBillForOrder(orderId);
    if (!discount || !bill || bill.discount_paise > 0) return;
    try {
      await useStore.getState().applyDiscount(
        bill.id,
        // A custom discount is already held as a discount amount in paise, so the backend gets it as flat.
        discount.type === 'percent' ? 'percent' : 'flat',
        discount.type === 'percent' ? discount.value : discount.value_paise,
      );
    } catch (err) {
      setPayError(`Discount not applied: ${err instanceof ApiError ? err.detail : 'please try again.'}`);
    }
  };

  // Park: save the order as open without taking payment, so it can be paid later from Billing.
  // The customer's name is required so the order can be found again; the phone number is optional.
  const handlePark = async () => {
    if (!customerName?.trim()) {
      setParkError('Enter the customer name to park this order');
      return;
    }
    setParkError(null);
    setSubmitting(true);
    try {
      useStore.getState().setCustomerData(customerName, phoneNumber);
      const order = await createOrderFromCart();
      if (!order) return;
      // A parked order gets its bill right away, with status 'open' and nothing paid.
      try {
        await useStore.getState().createBill(order.id);
      } catch {
        // The order is saved; Billing creates the bill when the order is opened there.
      }
      // Don't apply discount when parking - let user apply it later during billing
      clearCart();
      setDiscount(null);
      setCustomerName(null);
      setPhoneNumber(null);
      setCartOpen(false);
      setParkedMsg(null);
      navigate('/open-orders');
    } catch (err) {
      setParkError(err instanceof ApiError ? err.detail : 'Could not park the order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTakePayment = async () => {
    setPayMethod(null);
    setPayRef('');
    setPayPlatform('');
    setSplit(initialSplit);

    setPayError(null);

    // Takeaway and delivery: nothing is saved until the payment is confirmed, so
    // these orders are never left open. Just show the totals and wait.
    if (currentOrderType !== 'dine_in' && !editOrderId) {
      setPendingOrderId(null);
      setPreviewBill({ total_paise: totals.total, cgst_paise: totals.cgst, sgst_paise: totals.sgst });
      setPayModal(true);
      return;
    }

    setSubmitting(true);
    try {
      // Editing an order: newly added dine-in items still go to the kitchen before the order is settled.
      const { editOrderId: editingId, cart: currentCart } = useStore.getState();
      const hasNewItems = currentCart.some((c) => !c.uid.startsWith('edit_'));
      useStore.getState().setCustomerData(customerName, phoneNumber);
      const order = await createOrderFromCart();
      if (order) {
        if (editingId && order.order_type === 'dine_in' && hasNewItems) {
          await useStore.getState().sendKot(order.id);
        }
        // Create bill directly
        await useStore.getState().createBill(order.id);
        setPendingOrderId(order.id);
        await applyChosenDiscount(order.id);
        setPayModal(true);
      }
    } catch (err) {
      setSaveError(err instanceof ApiError ? err.detail : 'Could not save the order. Please try again.');
      setTimeout(() => setSaveError(null), 6000);
    } finally {
      setSubmitting(false);
    }
  };

  // Close the payment popup after payment (or after a dine-in order was saved
  // unpaid; its bill stays in Billing and the cart is already empty).
  const handleClosePayModal = () => {
    setPayModal(false);
    setPaySuccess(false);
    setSplit(initialSplit);
    setPendingOrderId(null);
    setPreviewBill(null);
    setPayError(null);
    setDiscount(null);
    clearCart();
    setCustomerName(null);
    setPhoneNumber(null);
    setCartOpen(false); // the cart is empty now; leave the mobile cart
  };

  // Takeaway only: back out before anything was saved. The cart is kept.
  const handleCancelTakeawayPayment = () => {
    setPayModal(false);
    setPreviewBill(null);
  };

  // Saved order (dine-in / edit): back out of the payment step to add more
  // items. The order is reloaded into the cart for editing, so the cashier can
  // add items and press Pay Now again; the open bill stays in step with the order.
  const handleAddMoreItems = async () => {
    const orderId = pendingOrderId;
    setPayModal(false);
    setPaySuccess(false);
    setSplit(initialSplit);
    setPendingOrderId(null);
    setPreviewBill(null);
    setPayError(null);
    setDiscount(null);
    setPayMethod(null);
    setPayRef('');
    setPayPlatform('');
    if (orderId) {
      setSubmitting(true);
      try {
        await useStore.getState().loadOrderForEdit(orderId);
        setCartOpen(true);
      } catch {
        setSaveError('Could not reopen the order. It is still saved and can be settled from Billing.');
        setTimeout(() => setSaveError(null), 6000);
      } finally {
        setSubmitting(false);
      }
    }
  };

  // Amount still due in the payment step: the saved bill's balance, or the takeaway preview total.
  const payDuePaise = () => {
    const saved = pendingOrderId ? useStore.getState().getBillForOrder(pendingOrderId) : undefined;
    if (saved) return Math.max(0, saved.total_paise - saved.paid_paise);
    return previewBill?.total_paise ?? 0;
  };

  const handleConfirmPayment = async () => {
    if (!payMethod && !split.enabled) return;
    // Check the split before anything is saved (takeaway orders are only created on payment).
    if (split.enabled && splitError(split, payDuePaise())) return;
    setSubmitting(true);
    setPayError(null);
    let recorded = 0;
    try {
      let orderId = pendingOrderId;
      if (!orderId) {
        // Takeaway: create the order and bill only now that payment is being made.
        if (!previewBill) return;
        useStore.getState().setCustomerData(customerName, phoneNumber);
        const order = await createOrderFromCart();
        if (!order) return;
        orderId = order.id;
        await useStore.getState().createBill(order.id);
        setPendingOrderId(order.id);
        await applyChosenDiscount(order.id);
      }
      const bill = useStore.getState().getBillForOrder(orderId);
      if (!bill) return;
      // Pay what is still due: the full total, or the rest after an earlier part payment.
      const due = Math.max(0, bill.total_paise - bill.paid_paise);
      if (split.enabled) {
        if (splitError(split, due)) {
          setPayError(splitError(split, due));
          return;
        }
        for (const part of splitParts(split, due)) {
          await useStore.getState().addPayment(bill.id, part.method, part.amountPaise);
          recorded += part.amountPaise;
        }
      } else {
        if (!payMethod) return;
        // "Other" is logged as a gateway payment; the platform (and optional order ID) goes in the reference.
        const reference =
          payMethod === 'gateway' ? [payPlatform, payRef.trim()].filter(Boolean).join(' · ') : payRef || undefined;
        await useStore.getState().addPayment(bill.id, payMethod, due, reference);
      }
      setPaySuccess(true);
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Payment could not be recorded.';
      // The order is saved; any part already paid stays on the bill and the form now asks only for the rest.
      setPayError(recorded > 0 ? `${formatINR(recorded)} recorded. ${msg} Take the remaining amount.` : msg);
      if (recorded > 0) setSplit(initialSplit);
    } finally {
      setSubmitting(false);
    }
  };

  // Payment step content, shared by the desktop popup and the mobile cart sheet.
  const renderPayment = () => {
    const savedBill = pendingOrderId ? useStore.getState().getBillForOrder(pendingOrderId) : undefined;
    const bill = savedBill ?? previewBill;
    if (!bill) return null;
    const dueNow = payDuePaise();
    if (paySuccess && savedBill) {
      const r = buildReceipt(savedBill, useStore.getState().orders.find((o) => o.id === pendingOrderId), outlet);
      const tax = r.taxLabel ? ` (${r.taxLabel})` : '';
      return (
        <div className="space-y-4">
          <div className="flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mb-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <p className="text-xs text-slate-400">Bill #{r.billNo} · {r.orderType} · {r.date}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-sm space-y-2 max-h-72 overflow-y-auto">
            <div className="text-center">
              <p className="font-bold text-slate-800">{r.outletName}</p>
              {r.address && <p className="text-xs text-slate-500">{r.address}</p>}
              {r.gstin && <p className="text-xs text-slate-500">GSTIN: {r.gstin}</p>}
              {r.fssai && <p className="text-xs text-slate-500">FSSAI: {r.fssai}</p>}
              {r.customerName && <p className="text-xs text-slate-500">Customer: {r.customerName}</p>}
            </div>
            <div className="border-t border-dashed border-slate-200" />
            {r.items.map((i, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-slate-700">{i.qty} × {i.name}</p>
                  <p className="text-xs text-slate-400">{formatINR(i.unit)} ea</p>
                </div>
                <span className="text-slate-700">{formatINR(i.total)}</span>
              </div>
            ))}
            <div className="border-t border-dashed border-slate-200" />
            <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="text-slate-700">{formatINR(r.subtotal)}</span></div>
            {r.discount > 0 && <div className="flex justify-between"><span className="text-slate-500">Discount</span><span className="text-slate-700">-{formatINR(r.discount)}</span></div>}
            {r.cgst > 0 && <div className="flex justify-between"><span className="text-slate-500">CGST{tax}</span><span className="text-slate-700">{formatINR(r.cgst)}</span></div>}
            {r.sgst > 0 && <div className="flex justify-between"><span className="text-slate-500">SGST{tax}</span><span className="text-slate-700">{formatINR(r.sgst)}</span></div>}
            {r.roundOff !== 0 && <div className="flex justify-between"><span className="text-slate-500">Adjustment</span><span className="text-slate-700">{formatINR(r.roundOff)}</span></div>}
            <div className="flex justify-between pt-2 border-t border-slate-200 font-bold text-slate-800">
              <span>Grand Total{r.method && ` (${r.method})`}</span>
              <span>{formatINR(r.total)}</span>
            </div>
          </div>
          <div className={clsx('grid gap-2', SHOW_PRINT_BILL ? 'grid-cols-2' : 'grid-cols-1')}>
            <Button
              variant="outline"
              disabled={sharing}
              onClick={async () => {
                setSharing(true);
                try {
                  await shareReceiptImage(r);
                } finally {
                  setSharing(false);
                }
              }}
            >
              <Share2 className="w-4 h-4" /> {sharing ? 'Preparing…' : 'Share Bill'}
            </Button>
            {SHOW_PRINT_BILL && (
              <Button variant="outline" onClick={() => printReceiptText(receiptToText(r))}>
                <Printer className="w-4 h-4" /> Print Bill
              </Button>
            )}
          </div>
          {savedBill.invoice && (
            <SendInvoiceSms
              billId={savedBill.id}
              defaultPhone={useStore.getState().orders.find((o) => o.id === pendingOrderId)?.phone_number || phoneNumber}
            />
          )}
          <Button onClick={handleClosePayModal} className="w-full" size="lg">
            <Plus className="w-4 h-4" /> New Bill
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        {/* Bill summary */}
        <div className="bg-slate-50 rounded-xl p-4 space-y-1.5">
          <div className="flex justify-between text-sm">
            <span className="text-slate-500">Total</span>
            <span className="font-bold text-slate-800">{formatWhole(bill.total_paise)}</span>
          </div>
          {!!outlet?.gstin && bill.cgst_paise > 0 && (
            <div className="flex justify-between text-xs pl-2">
              <span className="text-slate-400">CGST</span>
              <span className="text-slate-500">{formatINR(bill.cgst_paise)}</span>
            </div>
          )}
          {!!outlet?.gstin && bill.sgst_paise > 0 && (
            <div className="flex justify-between text-xs pl-2">
              <span className="text-slate-400">SGST</span>
              <span className="text-slate-500">{formatINR(bill.sgst_paise)}</span>
            </div>
          )}
          {!!savedBill && savedBill.paid_paise > 0 && (
            <>
              <div className="flex justify-between text-xs pl-2">
                <span className="text-slate-400">Already paid</span>
                <span className="text-emerald-600">-{formatINR(savedBill.paid_paise)}</span>
              </div>
              <div className="flex justify-between text-sm pt-1.5 border-t border-slate-200">
                <span className="text-slate-500">Balance due</span>
                <span className="font-bold text-slate-800">{formatINR(dueNow)}</span>
              </div>
            </>
          )}
        </div>

        {split.enabled ? (
          <SplitPaymentFields duePaise={dueNow} value={split} onChange={setSplit} />
        ) : (
        <>
        {/* Payment method */}
        <div className="grid grid-cols-4 gap-2">
          <button
            onClick={() => setPayMethod('cash')}
            className={clsx(
              'flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-all',
              payMethod === 'cash' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500',
            )}
          >
            <Banknote className="w-5 h-5" />
            <span className="text-xs font-medium">Cash</span>
          </button>
          <button
            onClick={() => setPayMethod('upi')}
            className={clsx(
              'flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-all',
              payMethod === 'upi' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500',
            )}
          >
            <Smartphone className="w-5 h-5" />
            <span className="text-xs font-medium">UPI</span>
          </button>
          <button
            onClick={() => setPayMethod('card')}
            className={clsx(
              'flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-all',
              payMethod === 'card' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500',
            )}
          >
            <CreditCard className="w-5 h-5" />
            <span className="text-xs font-medium">Card</span>
          </button>
          <button
            onClick={() => setPayMethod('gateway')}
            className={clsx(
              'flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-all',
              payMethod === 'gateway' ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500',
            )}
          >
            <Globe className="w-5 h-5" />
            <span className="text-xs font-medium">Other</span>
          </button>
        </div>

        {/* Online platform for "Other" */}
        {payMethod === 'gateway' && (
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Platform</label>
              <Dropdown
                value={payPlatform}
                onChange={setPayPlatform}
                placeholder="Select platform"
                options={ONLINE_PLATFORMS.map((name) => ({ value: name, label: name }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Order ID (optional)</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Platform order ID"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>
        )}

        {/* Amount */}
        <div>
          <label className="text-sm font-medium text-slate-600 mb-1.5 block">Amount (₹)</label>
          <div className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-lg font-semibold text-slate-800">
            {formatWhole(dueNow)}
          </div>
        </div>

        {/* Reference for UPI/Card */}
        {(payMethod === 'upi' || payMethod === 'card') && (
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Reference (optional)</label>
            <input
              type="text"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="UPI ref / card slip no."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
            />
          </div>
        )}
        </>
        )}

        <SplitToggle enabled={split.enabled} onToggle={() => setSplit({ ...initialSplit, enabled: !split.enabled })} />

        {payError && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{payError}</p>}
        <Button
          onClick={handleConfirmPayment}
          className="w-full"
          size="lg"
          disabled={submitting || (split.enabled ? !!splitError(split, dueNow) : !payMethod || (payMethod === 'gateway' && !payPlatform))}
        >
          <CheckCircle2 className="w-4 h-4" /> {submitting ? 'Processing…' : 'Confirm Payment'}
        </Button>
        {!savedBill ? (
          <button
            onClick={handleCancelTakeawayPayment}
            disabled={submitting}
            className="w-full text-sm text-slate-500 hover:text-slate-700 font-medium"
          >
            Back to cart
          </button>
        ) : (
          <button
            onClick={handleAddMoreItems}
            disabled={submitting}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-slate-200 text-sm font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeft className="w-4 h-4" /> Add More Items
          </button>
        )}
      </div>
    );
  };

  const isEditingOrder = !!editOrderId;

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left: Menu */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3 py-2 md:px-4 md:py-3 border-b border-slate-100 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 mb-2">
            <div className="flex items-center gap-2 md:gap-3">
              <h1 className="text-base md:text-lg font-semibold text-slate-800">{isEditingOrder ? 'Edit Order' : 'New Order'}</h1>
              {isEditingOrder && <Badge color="amber">Editing</Badge>}
              {isEditingOrder && (
                <button
                  onClick={() => {
                    const back = useStore.getState().editReturnTo;
                    clearCart();
                    if (back) navigate(back);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700 underline"
                >
                  Cancel edit
                </button>
              )}
            </div>

            {/* Order type + table selection */}
            <div className="flex items-center gap-2 md:gap-3 flex-wrap">
              {dineIn && (
              <div className="flex bg-slate-100 rounded-lg p-0.5">
                <button
                  onClick={() => setOrderType('dine_in')}
                  className={clsx(
                    'px-2.5 py-1 rounded-md text-xs md:text-sm font-medium transition-all',
                    currentOrderType === 'dine_in' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500',
                  )}
                >
                  Dine In
                </button>
                <button
                  onClick={() => { setOrderType('takeaway'); setTableId(null); }}
                  className={clsx(
                    'px-2.5 py-1 rounded-md text-xs md:text-sm font-medium transition-all',
                    currentOrderType === 'takeaway' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500',
                  )}
                >
                  Takeaway
                </button>
              </div>
              )}
              {dineIn && currentOrderType === 'dine_in' && (
                <div className="w-40 md:w-52">
                  <Dropdown
                    value={currentTableId ?? ''}
                    onChange={(id) => setTableId(id || null)}
                    placeholder="Select table"
                    options={[
                      ...tables.filter((t) => t.status === 'free').map((t) => ({ value: t.id, label: `${t.name} (${t.seats} seats)` })),
                      ...(selectedTable && selectedTable.status !== 'free' ? [{ value: selectedTable.id, label: `${selectedTable.name} (current)` }] : []),
                    ]}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Global search */}
          <div className="relative mb-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setSearchQuery(''); }}
              placeholder="Search items…"
              className="w-full pl-9 pr-9 py-1.5 rounded-xl border border-transparent text-sm text-slate-700 bg-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-brand-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category tabs */}
          <div className="flex gap-1 overflow-x-auto pb-0.5 -mx-1 px-1">
            <CategoryTab active={!isSearching && activeCategory === 'all'} onClick={() => { setSearchQuery(''); setActiveCategory('all'); }} label="All" />
            {activeCombos.length > 0 && (
              <CategoryTab active={!isSearching && activeCategory === COMBOS_TAB} onClick={() => { setSearchQuery(''); setActiveCategory(COMBOS_TAB); }} label="Combos" />
            )}            {visibleCategories.map((cat) => (
              <CategoryTab
                key={cat.id}
                active={!isSearching && activeCategory === cat.id}
                onClick={() => { setSearchQuery(''); setActiveCategory(cat.id); }}
                label={cat.name}
              />
            ))}
          </div>
        </div>

        {/* Menu grid: compact cards so more items fit on screen */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2 md:p-3 bg-slate-50/60">
          {showCombos && (
            <>
              {comboNotice && (
                <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{comboNotice}</p>
              )}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
                {activeCombos.map((combo) => (
                  <button
                    key={combo.id}
                    onClick={() => handleComboClick(combo)}
                    className="text-left rounded-xl border border-slate-200 bg-white px-3 py-3 shadow-sm hover:border-brand-300 hover:shadow-md"
                  >
                    <span className="inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium leading-none text-slate-600">Combo</span>
                    <h3 className="mt-1.5 font-semibold text-slate-800 text-sm leading-snug line-clamp-2">{combo.name}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">{combo.items.length} items</p>
                  </button>
                ))}
              </div>
            </>
          )}
          {!showCombos && filteredItems.length === 0 && (
            <p className="text-center text-slate-400 text-sm py-12">
              {isSearching ? `No items match "${searchQuery.trim()}"` : 'No items available'}
            </p>
          )}
          <div className={clsx('grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-1.5 md:gap-2', showCombos && 'hidden')}>
            {filteredItems.map((item) => {
              const inCart = cartCountByItemId[item.id] || 0;
              return (
              <div key={item.id} className="relative min-w-0">
              <button
                onClick={() => handleItemClick(item)}
                disabled={!item.is_available}
                className={clsx(
                  // Every card has the same fixed height so the grid stays even
                  showCategoryName ? 'h-[5.75rem]' : 'h-[4.75rem]',
                  'relative w-full min-w-0 text-left rounded-xl border px-3 py-2.5 transition-all flex flex-col justify-between',
                  !item.is_available
                    ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                    : cartCountByItemId[item.id] > 0
                      ? 'bg-brand-50/40 border-brand-200 cursor-pointer'
                      : 'bg-white border-slate-100 hover:border-brand-300 cursor-pointer',
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-start gap-1.5">
                    {item.food_type === 'veg' ? (
                      <span className="mt-0.5 w-3.5 h-3.5 border-[1.5px] border-emerald-500 rounded-sm flex items-center justify-center flex-shrink-0">
                        <Leaf className="w-2 h-2 text-emerald-500" />
                      </span>
                    ) : item.food_type === 'non_veg' ? (
                      <span className="mt-0.5 w-3.5 h-3.5 border-[1.5px] border-red-500 rounded-sm flex items-center justify-center flex-shrink-0">
                        <Drumstick className="w-2 h-2 text-red-500" />
                      </span>
                    ) : (
                      <span className="w-3.5 flex-shrink-0" />
                    )}
                    <h3 className="font-semibold text-slate-800 text-[13px] leading-snug line-clamp-2 min-w-0">{item.name}</h3>
                    {item.is_favorite && <Star className="mt-0.5 ml-auto w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favourite" />}
                  </div>
                  {showCategoryName && <p className="text-[11px] text-slate-400 truncate mt-0.5 pl-5">{item.category_name}</p>}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-bold text-slate-900 text-[13px] whitespace-nowrap">{menuPriceLabel(item)}</span>
                  {!item.is_available ? (
                    <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-red-600">Unavailable</span>
                  ) : item.variants.length > 0 && inCart === 0 ? (
                    <span className="whitespace-nowrap rounded-full bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-purple-700">
                      {item.variants.length} sizes
                    </span>
                  ) : null}
                </div>
              </button>
              {inCart > 0 && (
                // Soft, quiet pill on the price row: tap − to remove one, the card itself adds one.
                <button
                  onClick={() => handleItemDecrease(item.id)}
                  aria-label={inCart === 1 ? `Remove ${item.name}` : `Remove one ${item.name}`}
                  className="absolute bottom-2 right-2 z-10 flex h-6 items-center gap-1 rounded-full bg-brand-100/70 pl-1 pr-2.5 text-brand-700 transition-colors hover:bg-brand-100 active:bg-brand-200/70 after:absolute after:-inset-1.5 after:content-['']"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/80">
                    <Minus className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                  <span className="text-xs font-semibold tabular-nums">{inCart}</span>
                </button>
              )}
              </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Cart (desktop) */}
      <div className="hidden md:flex w-96 bg-white border-l border-slate-200 flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-brand-600" />
            <h2 className="font-semibold text-slate-800">{isEditingOrder ? 'Edit Items' : 'Order Cart'}</h2>
            {cartItemCount > 0 && <Badge color="brand">{cartItemCount}</Badge>}
          </div>
          {cart.length > 0 && (
            <button onClick={clearCart} className="text-xs text-red-500 hover:text-red-600 font-medium">
              Clear all
            </button>
          )}
        </div>

        {/* Cart items */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <ShoppingBag className="w-12 h-12 text-slate-300 mb-3" />
              <p className="text-slate-400 font-medium">{isEditingOrder ? 'No extra items yet' : 'Cart is empty'}</p>
              <p className="text-sm text-slate-400 mt-1">Tap menu items to add more</p>
            </div>
          ) : (
            <div className="space-y-2">
              {cart.map((item) => (
                <div key={item.uid} className="bg-slate-50 rounded-xl p-2.5">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">
                        {item.menu_item_name}
                        {item.variant_name && <span className="text-slate-400"> ({item.variant_name})</span>}
                      </p>
                      <p className="text-[11px] text-slate-400">{formatINR(item.unit_price_paise)} each</p>
                      {item.combo_name && (
                        <span className="mt-0.5 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium leading-none text-slate-600">
                          {item.combo_name}
                        </span>
                      )}
                    </div>
                    {item.locked ? (
                      <span className="text-[11px] font-medium text-slate-500 bg-slate-200 rounded px-1.5 py-0.5 shrink-0">Ordered</span>
                    ) : (
                      <button
                        onClick={() => removeFromCart(item.uid)}
                        aria-label={`Remove ${item.menu_item_name}`}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {item.notes && (
                    <p className="text-[11px] text-amber-600 bg-amber-50 rounded-lg px-2 py-1 mb-2 truncate">📝 {item.notes}</p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    {item.locked ? (
                      <span className="text-sm text-slate-600 px-1">Qty {item.quantity}</span>
                    ) : (
                    <div className="flex items-center gap-1.5 bg-white rounded-lg border border-slate-200 p-1">
                      <button
                        onClick={() => updateCartQuantity(item.uid, item.quantity - 1)}
                        className="w-8 h-8 flex items-center justify-center rounded-md hover:bg-slate-100 active:scale-95"
                      >
                        {item.quantity === 1 ? <Trash2 className="w-4 h-4 text-red-500" /> : <Minus className="w-4 h-4 text-slate-500" />}
                      </button>
                      <span className="w-7 text-center text-sm font-semibold text-slate-700">{item.quantity}</span>
                      <button
                        onClick={() => updateCartQuantity(item.uid, item.quantity + 1)}
                        className="w-8 h-8 flex items-center justify-center rounded-md bg-brand-600 text-white hover:bg-brand-700 active:scale-95"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    )}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="text-right">
                        <span className="block text-[11px] text-slate-400">{formatINR(item.unit_price_paise)} × {item.quantity}</span>
                        <span className="font-semibold text-slate-700 text-sm">{formatINR(item.unit_price_paise * item.quantity)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (() => {
          // Tax-EXCLUSIVE: GST is added on top of the subtotal (shared estimate, see utils/cartTotals)
          const cartSubtotal = totals.subtotal;
          const cartCgst = totals.cgst;
          const cartSgst = totals.sgst;
          const cartTotal = totals.total;
          const disabled = currentOrderType === 'dine_in' && !currentTableId;

          return (
          <div className="px-5 py-4 border-t border-slate-100 space-y-3">
            {/* Tax breakdown */}
            <div className="bg-slate-50 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-medium text-slate-700">{formatINR(cartSubtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex items-center justify-between text-xs pl-2">
                  <span className="text-slate-400">Discount</span>
                  <span className="text-emerald-600">-{formatINR(totals.discount)}</span>
                </div>
              )}
              {hasGstin && cartCgst > 0 && (
                <div className="flex items-center justify-between text-xs pl-2">
                  <span className="text-slate-400">CGST</span>
                  <span className="text-slate-500">{formatINR(cartCgst)}</span>
                </div>
              )}
              {hasGstin && cartSgst > 0 && (
                <div className="flex items-center justify-between text-xs pl-2">
                  <span className="text-slate-400">SGST</span>
                  <span className="text-slate-500">{formatINR(cartSgst)}</span>
                </div>
              )}
              {totals.roundOff < 0 && (
                <div className="flex items-center justify-between text-xs pl-2">
                  <span className="text-slate-400">Adjustment</span>
                  <span className="text-slate-500">-{formatINR(-totals.roundOff)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm pt-1.5 border-t border-slate-200">
                <span className="font-bold text-slate-800">Total</span>
                <span className="font-bold text-lg text-slate-800">{formatWhole(cartTotal)}</span>
              </div>
            </div>
            {disabled && (
              <p className="text-xs text-red-500 text-center">Please select a table</p>
            )}
            <CustomerFields
              name={customerName}
              phone={phoneNumber}
              onChange={(name, phone) => { setCustomerName(name); setPhoneNumber(phone); setParkError(null); }}
              error={parkError}
            />
            <div className="flex gap-2">
              {isEditingOrder ? (
                <>
                  <Button
                    onClick={handleSendToKitchen}
                    disabled={disabled || submitting}
                    size="lg"
                    variant="outline"
                    className="flex-1"
                  >
                    <CheckCircle2 className="w-4 h-4" /> {submitting ? 'Saving…' : 'Save Changes'}
                  </Button>
                  <Button
                    onClick={handleTakePayment}
                    disabled={disabled || submitting}
                    size="lg"
                    className="flex-1"
                  >
                    <Wallet className="w-4 h-4" /> {submitting ? 'Processing…' : 'Take Payment'}
                  </Button>
                </>
              ) : (
                <>
                  {currentOrderType === 'dine_in' && dineIn && (
                    <Button
                      onClick={handleSendToKitchen}
                      disabled={disabled || submitting}
                      size="lg"
                      variant="outline"
                      className="flex-1"
                    >
                      <Send className="w-4 h-4" /> {submitting ? 'Sending…' : 'Send to Kitchen'}
                    </Button>
                  )}
                  <Button
                    onClick={handlePark}
                    disabled={disabled || submitting}
                    size="lg"
                    variant="outline"
                    className="flex-1"
                  >
                    <PauseCircle className="w-4 h-4" /> Park
                  </Button>
                  <Button
                    onClick={handleTakePayment}
                    disabled={disabled || submitting}
                    size="lg"
                    className="flex-1"
                  >
                    <Wallet className="w-4 h-4" /> {submitting ? 'Processing…' : 'Take Payment'}
                  </Button>
                </>
              )}
            </div>
          </div>
          );
        })()}
      </div>

      {/* Mobile cart button */}
      {cart.length > 0 && !cartOpen && (
        <button
          onClick={() => setCartOpen(true)}
          style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          className="md:hidden fixed left-4 right-4 z-20 flex items-center justify-between px-4 py-3 rounded-2xl bg-brand-600 text-white shadow-lg"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5" />
            <span className="font-medium">{cartItemCount} items</span>
          </span>
          <span className="font-bold">{formatWhole(totals.total)}</span>
        </button>
      )}

      {saveError && (
        <div role="alert" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-xl bg-red-600 text-white text-sm px-4 py-3 shadow-lg">
          {saveError}
        </div>
      )}

      {parkedMsg && (
        <div role="status" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-xl bg-slate-900 text-white text-sm px-4 py-3 shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{parkedMsg}</span>
        </div>
      )}

      {/* Mobile cart: draggable bottom sheet */}
      <CartBottomSheet
        open={(cartOpen && cart.length > 0) || (isMobile && payModal)}
        payment={isMobile && payModal ? { title: paySuccess ? 'Bill Settled' : 'Take Payment', content: renderPayment(), locked: !paySuccess, onClose: handleClosePayModal } : null}
        onClose={() => setCartOpen(false)}
        totals={totals}
        hasGstin={hasGstin}
        discount={discount}
        onDiscountChange={setDiscount}
        isDiscountAllowed={isDiscountAllowed}
        orderType={currentOrderType}
        onOrderTypeChange={(t) => { setOrderType(t); if (t !== 'dine_in') setTableId(null); }}
        dineInEnabled={dineIn}
        tableId={currentTableId}
        onTableChange={setTableId}
        customerName={customerName}
        phoneNumber={phoneNumber}
        onCustomerDataChange={(name, phone) => { setCustomerName(name); setPhoneNumber(phone); setParkError(null); }}
        parkError={parkError}
        onPark={handlePark}
        isEditingOrder={isEditingOrder}
        submitting={submitting}
        onSettle={handleTakePayment}
        onSendToKitchen={() => { handleSendToKitchen(); setCartOpen(false); }}
      />

      {/* Variant selection modal */}
      <Modal
        open={!!variantModal}
        onClose={() => setVariantModal(null)}
        title={variantModal?.name ?? ''}
        size="sm"
      >
        {variantModal && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">Select a variant:</p>
            {variantModal.variants.map((v) => (
              <button
                key={v.id}
                onClick={() => setSelectedVariant(v)}
                className={clsx(
                  'w-full flex items-center justify-between p-3 rounded-xl border-2 transition-all',
                  selectedVariant?.id === v.id
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-slate-200 hover:border-slate-300',
                )}
              >
                <span className="font-medium text-slate-700">{v.name}</span>
                <span className="text-slate-600">{formatINR(variantModal.base_price_paise + v.price_delta_paise)}</span>
              </button>
            ))}
            <Button onClick={handleAddWithVariant} className="w-full">
              <Plus className="w-4 h-4" /> Add to Cart
            </Button>
          </div>
        )}
      </Modal>

      {/* Payment step: a popup on desktop; on mobile it is shown inside the cart sheet */}
      {!isMobile && (
        <Modal open={payModal} onClose={handleClosePayModal} title={paySuccess ? 'Bill Settled' : 'Take Payment'} size="sm" hideClose={!paySuccess}>
          {renderPayment()}
        </Modal>
      )}
    </div>
  );
}

function CategoryTab({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'px-3 py-1 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all',
        active ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-100',
      )}
    >
      {label}
    </button>
  );
}

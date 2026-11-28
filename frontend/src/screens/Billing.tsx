import { useState, useEffect, useRef, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Receipt, Percent, CreditCard, Wallet, Smartphone, Banknote,
  Share2, Ban, CheckCircle2, ArrowLeft, FileText, Tag,
  Users, ShoppingBag, ChevronRight, RefreshCw, ChevronDown, Copy, Check, Globe, Pencil, Trash2, MessageSquare,
} from 'lucide-react';
import { useStore } from '../store/useStore';
import { auth, orders as orders_api, billing as billing_api } from '../api/index';
import { ApiError } from '../api/client';
import { Card, Badge, Button, Modal, Dropdown } from '../components/ui';
import { BillHeader, BillItemList, BillItemRow, BillTotals } from '../components/BillParts';
import { SplitPaymentFields, SplitToggle, initialSplit, splitError, splitParts, type SplitState } from '../components/SplitPayment';
import { formatINR, type Bill, type PaymentMethod, type Order } from '../types';
import clsx from 'clsx';
import { useToday } from '../hooks/useToday';
import { OrderItemsPeek } from '../components/OrderItemsPeek';
import { smsHref } from '../components/SendInvoiceSms';
import { buildReceipt, shareReceiptImage, paymentLabel, displayCustomerName } from '../utils/receipt';

// Online platforms offered under the "Other" payment mode.
const ONLINE_PLATFORMS = ['Swiggy', 'Zomato', 'Magicpin', 'EatSure', 'ONDC', 'Dineout', 'Other platform'];

// "11:31 pm" for today, "15 Nov, 11:31 pm" for other days.
function formatWhen(iso: string, withDate = true): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  if (!withDate) return time;
  const isToday = d.toDateString() === new Date().toDateString();
  return isToday ? time : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`;
}


// Quantities come back as strings like "1.00"; show "1" instead of "1.00".
function formatQty(q: string): string {
  const n = Number(q);
  return Number.isFinite(n) ? String(n) : q;
}

// ─── Order List (pick an order to bill) ────────────────────────────────────

function OrderList({ onSelect }: { onSelect: (id: string) => void }) {
  const navigate = useNavigate();
  const [openError, setOpenError] = useState<string | null>(null);
  const role = useStore((state) => state.role);
  const canDelete = role === 'owner' || role === 'manager' || role === 'cashier';
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await useStore.getState().deleteOrder(deleteTarget.id);
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setOpenError(e instanceof ApiError ? e.detail : 'Could not delete the order.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  // Follows today (and rolls over at midnight) until the user picks a date.
  const today = useToday();
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const selectedDate = pickedDate ?? today;
  const bills = useStore((state) => state.bills);
  const [dayBills, setDayBills] = useState<Bill[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  // Orders and bills for the chosen day (the store only holds the most recent bills, so history needs its own fetch).
  useEffect(() => {
    setLoading(true);
    Promise.all([
      orders_api.list({ limit: 200, date: selectedDate }).then((res) => res.items as Order[]).catch(() => [] as Order[]),
      billing_api.list({ limit: 200, date: selectedDate }).then((res) => res.items).catch(() => [] as Bill[]),
    ])
      .then(([o, b]) => { setOrders(o); setDayBills(b); })
      .finally(() => setLoading(false));
  }, [selectedDate, reloadKey]);

  const billMap = new Map([...bills, ...dayBills].map((bill) => [bill.order_id, bill]));
  const billableOrders = orders.filter((o) => o.status !== 'cancelled');
  const filteredOrders = billableOrders.filter((order) => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;

    const bill = billMap.get(order.id);
    const itemNames = (order.items ?? []).map((item) => item.menu_item_name).join(' ');
    const orderDisplayDate = new Date(order.created_at).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).toLowerCase();
    const orderTime = new Date(order.created_at).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).toLowerCase();
    const humanStatus = bill?.status === 'paid' ? 'paid' : bill?.status === 'voided' ? 'voided' : 'open';
    const searchableText = [
      String(order.id),
      order.table_name ?? 'takeaway',
      order.order_type,
      order.waiter_name ?? '',
      order.customer_name ?? '',
      order.phone_number ?? '',
      itemNames,
      humanStatus,
      orderDisplayDate,
      orderTime,
    ].join(' ').toLowerCase();

    return searchableText.includes(query);
  });

  const statusBg: Record<string, string> = {
    open: 'bg-blue-50 text-blue-600',
    sent: 'bg-amber-50 text-amber-600',
    billed: 'bg-purple-50 text-purple-600',
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 md:px-6 py-5 border-b border-slate-100 bg-white sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-800">Billing</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {loading ? 'Loading...' : `${filteredOrders.length} order${filteredOrders.length !== 1 ? 's' : ''}`}
            </p>
          </div>
          <button onClick={() => setReloadKey((k) => k + 1)}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors" title="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="px-4 md:px-6 py-3 border-b border-slate-100 bg-white sticky top-[74px] z-10 flex gap-2">
        <input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by customer, table, status, item, date or time"
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setPickedDate(e.target.value && e.target.value !== today ? e.target.value : null)}
          className="w-36 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>

      <div className="p-4 md:p-6 max-w-3xl mx-auto">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
              <Receipt className="w-10 h-10 text-slate-300" />
            </div>
            <p className="text-lg font-semibold text-slate-600">No orders to bill</p>
            <p className="text-sm text-slate-400 mt-1">All caught up! Take a new order to start billing.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {openError && <p className="text-sm text-red-500">{openError}</p>}
            {filteredOrders.map((order) => {
              const itemCount = order.item_count ?? order.items?.length ?? 0;
              const hasItems = order.items && order.items.length > 0;
              const bill = billMap.get(order.id);
              // The bill total (with GST and discount) when there is one, else the items total before GST.
              const orderTotal = bill && bill.status !== 'voided'
                ? bill.total_paise
                : hasItems
                  ? order.items.reduce((s, i) => s + i.unit_price_paise * parseFloat(i.quantity), 0)
                  : order.subtotal_paise ?? 0;
              const isPaid = bill?.status === 'paid';
              const isVoided = bill?.status === 'voided';
              const billStatus = isVoided ? 'Voided' : isPaid ? 'Paid' : 'Open';
              const timeAgo = Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000);

              return (
                <div
                  key={order.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) e.currentTarget.click(); }}
                  onClick={async () => {
                    if (isPaid || isVoided) { onSelect(order.id); return; }
                    // Open order: reopen it in the order screen instead of the bill.
                    try {
                      await useStore.getState().loadOrderForEdit(order.id, '/billing');
                      navigate('/orders');
                    } catch (e) {
                      setOpenError(e instanceof Error ? e.message : 'Could not open the order.');
                    }
                  }}
                  className="w-full cursor-pointer text-left bg-white rounded-xl border border-slate-200 hover:border-brand-300 hover:shadow-md transition-all px-3 py-2.5 group"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex flex-shrink-0 flex-col items-center gap-1">
                      <div className={clsx('w-10 h-10 rounded-lg flex items-center justify-center',
                        order.order_type === 'dine_in' ? 'bg-brand-50' : 'bg-emerald-50'
                      )}>
                        {order.order_type === 'dine_in'
                          ? <Users className={clsx('w-5 h-5', isPaid ? 'text-emerald-600' : 'text-brand-600')} />
                          : <ShoppingBag className="w-5 h-5 text-emerald-600" />}
                      </div>
                      {canDelete && !isPaid && !isVoided && (
                        <button
                          type="button"
                          aria-label="Delete order"
                          title="Delete order"
                          onClick={(e) => { e.stopPropagation(); setDeleteTarget(order); }}
                          className="flex min-h-10 min-w-10 items-center justify-center rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-sm text-slate-800 truncate">
                          {displayCustomerName(order.customer_name)}
                        </span>
                        <span className={clsx('shrink-0 text-[10px] leading-none px-1.5 py-1 rounded-full font-medium',
                          isPaid ? 'bg-emerald-50 text-emerald-600' : (order.status === 'cancelled' ? 'bg-rose-50 text-rose-600' : (statusBg[order.status] ?? 'bg-slate-100 text-slate-500'))
                        )}>
                          {billStatus}
                        </span>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium leading-none text-slate-600">
                          {!isPaid && !isVoided && order.day_number ? `Temp #${order.day_number}` : `#${String(order.id).slice(-6)}`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {order.table_name ? `Table ${order.table_name}` : order.order_type === 'delivery' ? 'Delivery' : 'Takeaway'}
                        {order.phone_number && ` · ${order.phone_number}`}
                        {` · ${itemCount} item${itemCount !== 1 ? 's' : ''}`}
                        {order.waiter_name && ` · ${order.waiter_name}`}
                        {` · ${timeAgo}m ago`}
                      </p>
                      <OrderItemsPeek order={order} className="mt-1" />
                    </div>

                    <div className="flex flex-col items-end justify-between shrink-0">
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-brand-400 transition-colors" />
                      {orderTotal > 0 && (
                        <p className="text-sm font-bold text-slate-800 leading-none">{formatINR(orderTotal)}</p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={!!deleteTarget} onClose={() => !deleting && setDeleteTarget(null)} title="Delete order?" size="sm">
        <div className="space-y-4">
          {deleteTarget && (
            <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3">
              <p className="text-sm font-semibold text-slate-800 truncate">
                {displayCustomerName(deleteTarget.customer_name)}
              </p>
              <p className="text-xs text-slate-500">
                {deleteTarget.table_name ? `Table ${deleteTarget.table_name}` : deleteTarget.order_type === 'delivery' ? 'Delivery' : 'Takeaway'}
                {' · '}#{String(deleteTarget.id).slice(-6)}
              </p>
            </div>
          )}
          <p className="text-sm text-slate-600">
            Deleting this order is permanent and cannot be undone. Do you want to continue?
          </p>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Keep order</Button>
            <Button variant="danger" onClick={confirmDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Yes, delete'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ─── Bill Detail ────────────────────────────────────────────────────────────

export function Billing() {
  const { createBill, getBillForOrder, editBill, applyDiscount, addPayment, voidBill, outlet, currentStaff, role } = useStore();
  const hasGstin = !!outlet?.gstin;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const orderIdParam = searchParams.get('order');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(orderIdParam);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [discountModal, setDiscountModal] = useState(false);
  // 'custom' = the user types the final amount; it is converted to a flat discount before sending.
  const [discountType, setDiscountType] = useState<'percent' | 'flat' | 'custom'>('percent');
  const [discountValue, setDiscountValue] = useState('');
  const [paymentModal, setPaymentModal] = useState(false);
  // No method is pre-selected: the user must pick one before confirming.
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [payPlatform, setPayPlatform] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [split, setSplit] = useState<SplitState>(initialSplit);
  const [editModal, setEditModal] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [itemEdits, setItemEdits] = useState<Record<string, string>>({});
  const [voidModal, setVoidModal] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [invoiceModal, setInvoiceModal] = useState(false);
  // "Send invoice on SMS": customer number, in-flight flag, and the result of the last send.
  const [smsModal, setSmsModal] = useState(false);
  const [smsPhone, setSmsPhone] = useState('');
  const [smsSending, setSmsSending] = useState(false);
  const [smsError, setSmsError] = useState<string | null>(null);
  const [smsSent, setSmsSent] = useState<{ phone: string | null; url: string; message: string } | null>(null);
  const [smsCopied, setSmsCopied] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);
  const [billError, setBillError] = useState<string | null>(null);
  const [uiError, setUiError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [nameModal, setNameModal] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  // Change payment mode (owner/manager): the payment being edited and the new mode.
  const [modeEdit, setModeEdit] = useState<{ paymentId: string; method: PaymentMethod; platform: string; ref: string } | null>(null);
  const [savingMode, setSavingMode] = useState(false);
  const canEditPaymentMode = role === 'owner' || role === 'manager';

  useEffect(() => {
    if (!uiError) return;
    const timer = window.setTimeout(() => setUiError(null), 1500);
    return () => window.clearTimeout(timer);
  }, [uiError]);

  useEffect(() => {
    setBillError(null);
    if (!selectedOrderId) { setSelectedOrder(null); return; }
    orders_api.get(selectedOrderId)
      .then(setSelectedOrder)
      .catch(() => {
        setSelectedOrder(null);
        setBillError('Could not load this order.');
      });
  }, [selectedOrderId]);

  // Bill is looked up from store; ensure it has items (list endpoint returns lightweight bills)
  let bill: Bill | undefined;
  if (selectedOrderId) {
    const storeBill = getBillForOrder(selectedOrderId);
    // Only use the store bill if it has items loaded
    bill = storeBill?.items ? storeBill : undefined;
  }
  const [creatingBill, setCreatingBill] = useState(false);
  const creatingBillRef = useRef(false);

  useEffect(() => {
    // If an order is selected but has no bill yet, create one — but only once per order
    if (selectedOrderId && selectedOrder && !bill && !creatingBillRef.current) {
      creatingBillRef.current = true;
      setCreatingBill(true);
      createBill(selectedOrderId)
        .catch((e) => setBillError(e instanceof Error ? e.message : 'Could not create a bill for this order.'))
        .finally(() => {
          creatingBillRef.current = false;
          setCreatingBill(false);
        });
    }
  }, [selectedOrderId, selectedOrder, bill, createBill]);

  const balanceDue = bill ? Math.max(0, bill.total_paise - bill.paid_paise) : 0;

  const isManagerRole = (role?: string | null) => ['manager', 'owner'].includes(String(role ?? '').toLowerCase());

  const requestManagerApproval = async (action: 'bill.edit' | 'bill.void' | 'discount.apply', context: Record<string, unknown>) => {
    if (!currentStaff) return undefined;
    if (isManagerRole(currentStaff.role)) return undefined;

    const managerStaffId = window.prompt('Manager staff ID');
    if (!managerStaffId || !managerStaffId.trim()) return undefined;

    const managerPin = window.prompt('Manager PIN');
    if (!managerPin || !managerPin.trim()) return undefined;

    try {
      const res = await auth.pinOverride(managerStaffId.trim(), managerPin.trim(), action, context);
      if (!res?.approved) {
        setUiError('Manager approval failed.');
        return undefined;
      }
      return res.approval_id;
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Manager approval failed.';
      setUiError(msg);
      return undefined;
    }
  };

  function FloatingAlert({
    tone,
    children,
  }: {
    tone: 'success' | 'error';
    children: ReactNode;
  }) {
    const palette = tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : 'border-red-200 bg-red-50 text-red-700';

    return (
      <div className="fixed inset-x-3 top-3 z-[60] flex justify-center pointer-events-none">
        <div className={clsx(
          'pointer-events-auto flex max-w-[min(640px,calc(100vw-1.5rem))] items-start gap-2 rounded-xl border px-4 py-3 shadow-lg backdrop-blur-sm',
          palette,
        )}>
          {tone === 'success' ? <CheckCircle2 className="w-5 h-5 mt-0.5" /> : <Ban className="w-5 h-5 mt-0.5" />}
          <div className="text-sm font-medium">{children}</div>
        </div>
      </div>
    );
  }

  const handleApplyDiscount = async () => {
    if (!bill || !discountValue) return;
    setUiError(null);
    try {
      let discountTypeToApply: 'percent' | 'flat' = discountType === 'percent' ? 'percent' : 'flat';
      let discountValueToApply: number | string = discountValue;

      if (discountType === 'custom') {
        // For custom amount, calculate the discount as a flat amount
        const finalAmount = parseFloat(discountValue) * 100;
        // Ensure final amount doesn't exceed bill total
        const safeFinalAmount = Math.min(finalAmount, bill.total_paise);
        const discountPaise = Math.max(0, bill.total_paise - safeFinalAmount);
        discountTypeToApply = 'flat';
        discountValueToApply = Math.round(discountPaise / 100); // Store in rupees
      }

      const value = discountTypeToApply === 'percent' ? parseFloat(discountValueToApply as string) : parseInt(discountValueToApply as string) * 100;
      const approvalId = await requestManagerApproval('discount.apply', {
        bill_id: bill.id,
        type: discountTypeToApply,
        value,
      });
      if (!approvalId && currentStaff && ['cashier', 'waiter'].includes(currentStaff.role)) {
        return;
      }
      await applyDiscount(bill.id, discountTypeToApply, value, approvalId);
      setDiscountModal(false);
      setDiscountValue('');
      setDiscountType('percent');
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Discount could not be applied.';
      setUiError(msg);
    }
  };

  const handleVoidBill = async () => {
    if (!bill || !voidReason.trim()) return;
    setUiError(null);
    try {
      const approvalId = await requestManagerApproval('bill.void', {
        bill_id: bill.id,
        reason: voidReason,
      });
      if (!approvalId && currentStaff && ['cashier', 'waiter'].includes(currentStaff.role)) {
        return;
      }
      await voidBill(bill.id, voidReason, approvalId);
      setVoidModal(false);
      setVoidReason('');
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Bill could not be voided.';
      setUiError(msg);
    }
  };

  const handleAddPayment = async () => {
    if (!bill || paying) return;
    setUiError(null);
    setPaying(true);
    // Pay what is still due (a bill may already be part-paid), not the full total.
    const due = Math.max(0, bill.total_paise - bill.paid_paise);
    let recorded = 0;
    try {
      if (split.enabled) {
        if (splitError(split, due)) return;
        for (const part of splitParts(split, due)) {
          await addPayment(bill.id, part.method, part.amountPaise);
          recorded += part.amountPaise;
        }
      } else {
        if (!paymentMethod) return;
        const reference =
          paymentMethod === 'gateway' ? [payPlatform, paymentRef.trim()].filter(Boolean).join(' · ') : paymentRef || undefined;
        await addPayment(bill.id, paymentMethod, due, reference);
      }
      setPaymentModal(false);
      setPaymentRef('');
      setSplit(initialSplit);
      setPaySuccess(true);
      setTimeout(() => setPaySuccess(false), 1500);
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Payment could not be recorded.';
      // If the first part of a split went through, say so; the rest stays due on the bill.
      setUiError(recorded > 0 ? `${formatINR(recorded)} recorded. ${msg} Take the remaining amount again.` : msg);
      if (recorded > 0) { setPaymentModal(false); setSplit(initialSplit); }
    } finally {
      setPaying(false);
    }
  };

  const openSmsModal = () => {
    setSmsPhone(selectedOrder?.phone_number ?? '');
    setSmsError(null);
    setSmsSent(null);
    setSmsCopied(false);
    setSmsModal(true);
  };

  const handleSendSms = async () => {
    if (!bill) return;
    setSmsSending(true);
    setSmsError(null);
    try {
      const res = await billing_api.createInvoiceLink(bill.id, smsPhone.trim() || undefined);
      setSmsSent({ phone: res.phone, url: res.url, message: res.message });
      // Open this phone's SMS app with the number and message filled in. The button below
      // does the same, for browsers that block opening it after the request finishes.
      window.location.href = smsHref(res.phone, res.message);
    } catch (err) {
      setSmsError(err instanceof ApiError ? err.detail : 'Could not send the SMS. Please try again.');
    } finally {
      setSmsSending(false);
    }
  };

  const startModeEdit = (p: { id: string; method: PaymentMethod; reference: string | null }) => {
    const ref = p.reference ?? '';
    if (p.method === 'gateway') {
      const [platform, ...rest] = ref.split(' · ');
      setModeEdit({ paymentId: p.id, method: p.method, platform: platform ?? '', ref: rest.join(' · ') });
    } else {
      setModeEdit({ paymentId: p.id, method: p.method, platform: '', ref });
    }
  };

  const handleSaveMode = async () => {
    if (!bill || !modeEdit) return;
    if (modeEdit.method === 'gateway' && !modeEdit.platform) return;
    setSavingMode(true);
    try {
      const reference = modeEdit.method === 'gateway'
        ? [modeEdit.platform, modeEdit.ref.trim()].filter(Boolean).join(' · ')
        : modeEdit.method === 'cash' ? null : modeEdit.ref.trim() || null;
      await useStore.getState().editPaymentMode(bill.id, modeEdit.paymentId, modeEdit.method, reference);
      setModeEdit(null);
    } catch (err) {
      setUiError(err instanceof ApiError ? err.detail : 'Payment mode could not be changed.');
    } finally {
      setSavingMode(false);
    }
  };

  // Order list view
  if (!selectedOrderId) return <OrderList onSelect={setSelectedOrderId} />;

  // Loading: order or bill not ready yet
  if (!selectedOrder || creatingBill || !bill) {
    if (!creatingBill && billError) {
      return (
        <div className="h-full flex flex-col items-center justify-center gap-4 px-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-50 flex items-center justify-center">
            <Ban className="w-7 h-7 text-red-500" />
          </div>
          <div>
            <p className="font-semibold text-slate-700">Couldn't load the bill</p>
            <p className="text-sm text-slate-400 mt-1">{billError}</p>
          </div>
          <Button variant="outline" onClick={() => setSelectedOrderId(null)}>
            <ArrowLeft className="w-4 h-4" /> Back to orders
          </Button>
        </div>
      );
    }
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isPaid = bill.status === 'paid';
  const isVoided = bill.status === 'voided';

  // ── Bill detail layout ────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-100 px-3 py-3 sm:px-4 flex flex-wrap items-center gap-2 sm:gap-3">
        <button onClick={() => setSelectedOrderId(null)} className="p-2 rounded-xl hover:bg-slate-100 shrink-0">
          <ArrowLeft className="w-5 h-5 text-slate-500" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base font-bold text-slate-800 truncate">
              {selectedOrder?.table_name ? `Table ${selectedOrder.table_name}` : 'Takeaway'}
            </h1>
            {isPaid && <Badge color="green" dot>Paid</Badge>}
            {!isPaid && !isVoided && <Badge color="blue" dot>Open</Badge>}
            {isVoided && <Badge color="red" dot>Voided</Badge>}
          </div>
          <p className="text-xs text-slate-400 truncate">{(bill.items ?? []).length} items · {selectedOrder?.waiter_name}</p>
        </div>
        {!isVoided && (
          <div className="flex items-center gap-2 shrink-0">
            {!isPaid && !isVoided && (
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await useStore.getState().loadOrderForEdit(selectedOrderId, `/billing?order=${encodeURIComponent(selectedOrderId)}`);
                    navigate('/orders');
                  } catch (e) {
                    setUiError(e instanceof Error ? e.message : 'Could not open the order for editing.');
                  }
                }}
                className="shrink-0 whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Order
              </Button>
            )}
            {!isPaid && !isVoided && (
              <Button size="sm" variant="outline" onClick={() => setDiscountModal(true)} className="shrink-0 whitespace-nowrap">
                <Tag className="w-3.5 h-3.5" /> Discount
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {paySuccess && (
          <FloatingAlert tone="success">
            {bill.status === 'paid' ? '🎉 Bill fully paid!' : 'Payment recorded'}
          </FloatingAlert>
        )}

        {uiError && (
          <FloatingAlert tone="error">
            {uiError}
          </FloatingAlert>
        )}

        <div className="p-2 sm:p-3 pb-28 lg:pb-3">
          <div className="space-y-2 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-3 lg:space-y-0">
            <div className="space-y-2">
              {isPaid && (() => {
                const lastPay = (bill.payments ?? [])[(bill.payments ?? []).length - 1];
                const paidAt = lastPay?.created_at ?? bill.created_at;
                const modes = Array.from(new Set((bill.payments ?? []).map((p) => paymentLabel(p.method, p.reference))));
                const rows: { label: string; value: string }[] = [
                  { label: 'Paid on', value: new Date(paidAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) },
                  { label: 'Invoice', value: bill.invoice ? `#${bill.invoice.invoice_number} · FY ${bill.invoice.financial_year}` : '-' },
                  { label: 'Payment mode', value: modes.join(', ') || '-' },
                  { label: 'Order placed', value: selectedOrder ? formatWhen(selectedOrder.created_at) : '-' },
                  { label: 'Order type', value: selectedOrder ? selectedOrder.order_type.replace('_', ' ') : '-' },
                  { label: 'Served by', value: selectedOrder?.waiter_name ?? '-' },
                ];
                return (
                  <Card className="overflow-hidden">
                    <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-100 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-xs font-semibold text-emerald-700">Payment Details</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 px-3 py-2">
                      {rows.map((r) => (
                        <div key={r.label} className="min-w-0">
                          <p className="text-[9px] uppercase tracking-wide text-slate-400 leading-tight">{r.label}</p>
                          <p className="text-xs font-medium text-slate-700 capitalize truncate">{r.value}</p>
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })()}
              {/* Same look as the "Current Bill" cart on New Order */}
              {(() => {
                const orderItems = new Map((selectedOrder?.items ?? []).map((i) => [i.id, i]));
                const items = bill.items ?? [];
                const qtyCount = items.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
                return (
                  <Card className="p-4 space-y-3">
                    <BillHeader
                      title={isPaid && bill.invoice ? `Bill #${bill.invoice.invoice_number}` : 'Current Bill'}
                      itemCount={qtyCount}
                      subtitle={selectedOrder ? [displayCustomerName(selectedOrder.customer_name), selectedOrder.order_type.replace('_', ' ')].join(' · ') : undefined}
                      actions={selectedOrder && bill.status !== 'voided' ? (
                        <button
                          type="button"
                          title="Edit customer name"
                          onClick={() => { setNameDraft(selectedOrder.customer_name ?? ''); setNameModal(true); }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-slate-50"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      ) : undefined}
                    />
                    <BillItemList>
                      {items.map((item) => {
                        const oi = orderItems.get(item.order_item_id);
                        const qty = Number(item.quantity) || 0;
                        return (
                          <BillItemRow
                            key={item.id}
                            name={oi?.menu_item_name ?? item.name_snapshot}
                            variantName={oi?.variant_name}
                            comboName={oi?.combo_name}
                            unitPaise={oi?.unit_price_paise ?? null}
                            notes={oi?.notes}
                            quantity={qty}
                            linePaise={oi ? oi.unit_price_paise * qty : item.taxable_paise}
                          />
                        );
                      })}
                    </BillItemList>
                    <BillTotals
                      showTax={hasGstin}
                      values={{
                        subtotal: bill.subtotal_paise,
                        discount: bill.discount_paise,
                        discountLabel: bill.discount_type === 'percent' && bill.discount_value != null ? `${bill.discount_value}%` : null,
                        cgst: bill.cgst_paise,
                        sgst: bill.sgst_paise,
                        igst: bill.igst_paise,
                        roundOff: bill.round_off_paise,
                        total: bill.total_paise,
                      }}
                    />
                  </Card>
                );
              })()}

              {!isVoided && (bill.payments ?? []).length > 0 && (
                <Card className="p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Payments</p>
                  <div className="rounded-xl border border-slate-100 divide-y divide-slate-100">
                    {(bill.payments ?? []).map((p) => (
                      <div key={p.id} className="flex items-center gap-2 px-2.5 py-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-800">{paymentLabel(p.method, p.reference)}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {formatWhen(p.created_at)}
                            {p.method !== 'gateway' && p.reference ? ` · ${p.reference}` : ''}
                            {p.method === 'gateway' && p.reference?.includes(' · ') ? ` · ${p.reference.split(' · ').slice(1).join(' · ')}` : ''}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-slate-700 shrink-0">{formatINR(p.amount_paise)}</span>
                        {canEditPaymentMode && (
                          <button
                            onClick={() => startModeEdit(p)}
                            aria-label="Change payment mode"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {isVoided && (
                <Card className="border-red-200 bg-red-50">
                  <div className="px-3 py-3 sm:px-4">
                    <p className="text-sm font-semibold text-red-700">Payment breakdown hidden</p>
                    <p className="text-xs text-red-600 mt-1">This bill was voided and is not counted as a payment transaction.</p>
                  </div>
                </Card>
              )}
            </div>

            <div className="hidden lg:flex lg:flex-col lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:overflow-hidden lg:shadow-sm">
              <div className={clsx('px-4 py-4 border-b border-slate-100', isPaid ? 'bg-emerald-50' : isVoided ? 'bg-red-50' : 'bg-slate-50')}>
                <p className="text-xs font-medium text-slate-500 mb-1">{isPaid ? 'Status' : 'Balance Due'}</p>
                {isPaid ? (
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span className="text-xl font-bold text-emerald-700">Paid in Full</span>
                  </div>
                ) : isVoided ? (
                  <span className="text-xl font-bold text-red-600">Voided</span>
                ) : (
                  <span className="text-3xl font-bold text-slate-800">{formatINR(balanceDue)}</span>
                )}
                {!isPaid && !isVoided && bill.paid_paise > 0 && (
                  <p className="text-xs text-slate-500 mt-1">{formatINR(bill.paid_paise)} paid so far</p>
                )}
              </div>

              <div className="p-4 space-y-3">
                {!isVoided && (
                  <>
                    {!isPaid && (
                      <>
                        <div>
                          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">Quick Pay</p>
                          <div className="grid grid-cols-4 gap-2">
                            <QuickPayBtn method="cash" label="Cash" icon={<Banknote className="w-4 h-4" />}
                              onClick={() => { setPaymentMethod('cash'); setPaymentModal(true); }} />
                            <QuickPayBtn method="upi" label="UPI" icon={<Smartphone className="w-4 h-4" />}
                              onClick={() => { setPaymentMethod('upi'); setPaymentModal(true); }} />
                            <QuickPayBtn method="card" label="Card" icon={<CreditCard className="w-4 h-4" />}
                              onClick={() => { setPaymentMethod('card'); setPaymentModal(true); }} />
                            <QuickPayBtn method="gateway" label="Other" icon={<Globe className="w-4 h-4" />}
                              onClick={() => { setPaymentMethod('gateway'); setPaymentModal(true); }} />
                          </div>
                        </div>
                        <Button className="w-full" size="lg" onClick={() => { setPaymentMethod(null); setPaymentModal(true); }}>
                          <Wallet className="w-4 h-4" /> Take Payment
                        </Button>
                      </>
                    )}

                    {!isPaid && (
                      <Button variant="outline" className="w-full" onClick={() => setDiscountModal(true)}>
                        <Tag className="w-4 h-4" /> Apply Discount
                      </Button>
                    )}
                  </>
                )}

                {isPaid && (
                  <>
                    <Button variant="outline" className="w-full" onClick={() => setInvoiceModal(true)}>
                      <FileText className="w-4 h-4" /> View Invoice
                    </Button>
                    <Button variant="outline" className="w-full" onClick={openSmsModal}>
                      <MessageSquare className="w-4 h-4" /> Send invoice on SMS
                    </Button>
                    <Button variant="outline" className="w-full">
                      <Share2 className="w-4 h-4" /> Share via WhatsApp
                    </Button>
                  </>
                )}

                {!isVoided && (
                  <div className="pt-2 border-t border-slate-100">
                    <button onClick={() => setVoidModal(true)} className="w-full flex items-center justify-center gap-2 py-2.5 text-sm text-red-500 hover:text-red-600 hover:bg-red-50 rounded-xl">
                      <Ban className="w-4 h-4" /> Cancel Bill
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="billing-action-bar lg:hidden fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-2 gap-2">
          {!isVoided && (
            <>
              {!isPaid && (
                <Button className="w-full" size="sm" onClick={() => { setPaymentMethod(null); setPaymentModal(true); }}>
                  <Wallet className="w-4 h-4" /> Pay
                </Button>
              )}
              {isPaid && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setInvoiceModal(true)}>
                    <FileText className="w-4 h-4" /> Invoice
                  </Button>
                  <Button variant="outline" size="sm" onClick={openSmsModal}>
                    <MessageSquare className="w-4 h-4" /> Send SMS
                  </Button>
                </>
              )}
              {!isPaid && (
                <Button variant="outline" size="sm" onClick={() => setDiscountModal(true)} className="col-span-2">
                  <Tag className="w-4 h-4" /> Discount
                </Button>
              )}
              <button onClick={() => setVoidModal(true)} className="col-span-2 flex items-center justify-center gap-2 py-2.5 text-sm text-red-500 hover:text-red-600 hover:bg-red-50 rounded-xl">
                <Ban className="w-4 h-4" /> Cancel Bill
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}

      {/* Edit customer name modal */}
      <Modal open={nameModal} onClose={() => setNameModal(false)} title="Customer name" size="sm">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!selectedOrder) return;
            try {
              const name = nameDraft.trim() || null;
              await orders_api.setCustomerName(selectedOrder.id, name);
              setSelectedOrder({ ...selectedOrder, customer_name: name });
              useStore.setState((st) => ({
                orders: st.orders.map((o) => (o.id === selectedOrder.id ? { ...o, customer_name: name } : o)),
              }));
              setNameModal(false);
            } catch (err) {
              setUiError(err instanceof Error ? err.message : 'Could not update the name');
            }
          }}
        >
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            maxLength={100}
            placeholder="Customer name"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-brand-400"
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" type="button" onClick={() => setNameModal(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>

      {/* Edit bill modal */}
      <Modal open={editModal} onClose={() => setEditModal(false)} title="Edit Bill" size="md">
        <div className="space-y-4">
          <div className="bg-slate-50 rounded-xl p-3 text-sm text-slate-600">
            Set item quantities. Use 0 to remove a line item.
          </div>
          <div className="space-y-3">
            {(bill.items ?? []).map((item) => {
              const current = itemEdits[item.order_item_id] ?? String(parseFloat(item.quantity || '0'));
              return (
                <div key={item.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-700 truncate">{item.name_snapshot}</p>
                    <p className="text-xs text-slate-400">Current: {formatQty(item.quantity)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="w-8 h-8 rounded-lg border border-slate-200 text-lg"
                      onClick={() => {
                        const next = Number(current || 0) - 1;
                        setItemEdits((s) => ({ ...s, [item.order_item_id]: String(Math.max(0, next)) }));
                      }}
                    >−</button>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={current}
                      onChange={(e) => setItemEdits((s) => ({ ...s, [item.order_item_id]: e.target.value }))}
                      className="w-20 border border-slate-200 rounded-lg px-2 py-2 text-center text-sm"
                    />
                    <button
                      type="button"
                      className="w-8 h-8 rounded-lg border border-slate-200 text-lg"
                      onClick={() => {
                        const next = Number(current || 0) + 1;
                        setItemEdits((s) => ({ ...s, [item.order_item_id]: String(next) }));
                      }}
                    >+</button>
                  </div>
                </div>
              );
            })}
          </div>
          <textarea value={editReason} onChange={(e) => setEditReason(e.target.value)}
            placeholder="Reason for edit..."
            className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:border-brand-500" rows={3} />
          <Button onClick={async () => {
            if (!bill || !editReason.trim()) return;
            setUiError(null);
            try {
              const updates = (bill.items ?? []).map((item) => ({
                order_item_id: item.order_item_id,
                quantity: Number(itemEdits[item.order_item_id] ?? parseFloat(item.quantity || '0')),
              }));
              const approvalId = await requestManagerApproval('bill.edit', {
                bill_id: bill.id,
                reason: editReason,
                items: updates,
              });
              if (!approvalId && currentStaff && ['cashier', 'waiter'].includes(currentStaff.role)) {
                return;
              }
              await editBill(bill.id, updates, editReason, approvalId ?? '');
              setEditModal(false);
              setEditReason('');
              setItemEdits({});
            } catch (err) {
              const msg = err instanceof ApiError ? err.detail : 'Bill could not be updated.';
              setUiError(msg);
            }
          }} className="w-full" disabled={!editReason.trim()}>
            <FileText className="w-4 h-4" /> Save Bill Changes
          </Button>
        </div>
      </Modal>

      {/* Discount modal */}
      <Modal open={discountModal} onClose={() => { setDiscountModal(false); setDiscountValue(''); setDiscountType('percent'); }} title="Apply Discount" size="sm">
        <div className="space-y-4">
          <div className="flex bg-slate-100 rounded-xl p-1">
            {(['percent', 'flat', 'custom'] as const).map((t) => (
              <button key={t} onClick={() => { setDiscountType(t); setDiscountValue(''); }}
                className={clsx('flex-1 py-2 rounded-lg text-sm font-medium transition-all',
                  discountType === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'
                )}>
                {t === 'percent' ? 'Percentage (%)' : t === 'flat' ? 'Flat Amount (₹)' : 'Custom Amount (₹)'}
              </button>
            ))}
          </div>
          
          {discountType === 'custom' ? (
            <div className="space-y-3">
              <input type="number" value={discountValue} onChange={(e) => {
                const value = e.target.value.trim();
                if (value === '') {
                  setDiscountValue('');
                } else {
                  let amount = parseFloat(value);
                  if (!isNaN(amount)) {
                    // Clamp to bill total
                    amount = Math.min(amount, Math.floor(bill.total_paise / 100));
                    amount = Math.max(0, amount);
                    setDiscountValue(String(amount));
                  }
                }
              }}
                placeholder={`Enter final amount (max ₹${Math.floor(bill.total_paise / 100)})`}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xl font-bold focus:outline-none focus:border-brand-500 text-center"
                autoFocus />
              {discountValue && bill && (() => {
                const finalAmount = parseFloat(discountValue) * 100;
                const safeFinalAmount = Math.min(finalAmount, bill.total_paise);
                const discountPaise = Math.max(0, bill.total_paise - safeFinalAmount);
                const discountPercent = bill.total_paise > 0 ? ((discountPaise / bill.total_paise) * 100).toFixed(2) : '0';
                return (
                  <div className="bg-emerald-50 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-500">Discount given</p>
                    <p className="text-lg font-bold text-emerald-600">
                      − {formatINR(discountPaise)} ({discountPercent}%)
                    </p>
                    <p className="text-xs text-slate-500 mt-1">Final amount: ₹{discountValue}</p>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div>
              <input type="number" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === 'percent' ? '10' : '50'}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 text-xl font-bold focus:outline-none focus:border-brand-500 text-center"
                autoFocus />
              {discountValue && bill && (
                <div className="bg-emerald-50 rounded-xl p-3 text-center">
                  <p className="text-xs text-slate-500">You save</p>
                  <p className="text-lg font-bold text-emerald-600">
                    − {formatINR(discountType === 'percent'
                      ? Math.round(bill.subtotal_paise * parseFloat(discountValue) / 100)
                      : parseInt(discountValue) * 100)}
                  </p>
                </div>
              )}
            </div>
          )}
          
          <Button onClick={handleApplyDiscount} className="w-full" disabled={!discountValue}>
            <Percent className="w-4 h-4" /> Apply Discount
          </Button>
        </div>
      </Modal>

      {/* Payment modal */}
      <Modal open={paymentModal} onClose={() => { setPaymentModal(false); setPayPlatform(''); setPaymentMethod(null); setSplit(initialSplit); }} title="Take Payment" size="sm">
        <div className="space-y-4">
          {/* Amount still due (the bill may already be part-paid) */}
          <div className="bg-slate-50 rounded-xl p-4 text-center">
            <p className="text-xs text-slate-500 mb-0.5">Amount to Pay</p>
            <p className="text-3xl font-bold text-slate-800">{formatINR(balanceDue)}</p>
            {bill.paid_paise > 0 && (
              <p className="text-xs text-slate-400 mt-1">{formatINR(bill.paid_paise)} of {formatINR(bill.total_paise)} already paid</p>
            )}
          </div>

          {split.enabled ? (
            <SplitPaymentFields duePaise={balanceDue} value={split} onChange={setSplit} />
          ) : (
          <>
          {/* Amount */}
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Amount (₹)</label>
            <input type="number" value={(balanceDue / 100).toFixed(2)} disabled
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-700 cursor-not-allowed"
              readOnly />
          </div>

          {/* Reference for UPI/Card */}
          {(paymentMethod === 'upi' || paymentMethod === 'card') && (
            <input type="text" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="Reference / slip number (optional)"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
          )}

          {/* Online platform for "Other" */}
          {paymentMethod === 'gateway' && (
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Platform</label>
                <Dropdown
                  value={payPlatform}
                  onChange={setPayPlatform}
                  placeholder="Select platform"
                  options={ONLINE_PLATFORMS.map((name) => ({ value: name, label: name }))}
                  disabled={false}
                />
              </div>
              <input
                type="text"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="Order ID (optional)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
              />
            </div>
          )}

          {/* Method selector */}
          <div className="grid grid-cols-4 gap-2">
            {(['cash', 'upi', 'card', 'gateway'] as const).map((m) => (
              <button key={m} onClick={() => setPaymentMethod(m)}
                className={clsx('flex flex-col items-center gap-1.5 py-2.5 rounded-xl border-2 transition-all',
                  paymentMethod === m ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500'
                )}>
                {m === 'cash' && <Banknote className="w-4 h-4" />}
                {m === 'upi' && <Smartphone className="w-4 h-4" />}
                {m === 'card' && <CreditCard className="w-4 h-4" />}
                {m === 'gateway' && <Globe className="w-4 h-4" />}
                <span className="text-xs font-medium">{m === 'gateway' ? 'Other' : m}</span>
              </button>
            ))}
          </div>
          </>
          )}

          <SplitToggle enabled={split.enabled} onToggle={() => setSplit({ ...initialSplit, enabled: !split.enabled })} />

          <Button
            onClick={handleAddPayment}
            className="w-full"
            size="lg"
            disabled={paying || (split.enabled ? !!splitError(split, balanceDue) : !paymentMethod || (paymentMethod === 'gateway' && !payPlatform))}
          >
            <CheckCircle2 className="w-4 h-4" /> {paying ? 'Recording…' : `Confirm ₹${(balanceDue / 100).toFixed(2)}`}
          </Button>
        </div>
      </Modal>

      {/* Change payment mode modal */}
      <Modal open={!!modeEdit} onClose={() => setModeEdit(null)} title="Change Payment Mode" size="sm">
        {modeEdit && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">
              The amount stays the same. Only the payment mode changes, and the change is recorded in the audit log.
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(['cash', 'upi', 'card', 'gateway'] as const).map((m) => (
                <button key={m} onClick={() => setModeEdit({ ...modeEdit, method: m })}
                  className={clsx('flex flex-col items-center gap-1.5 py-2.5 rounded-xl border-2 transition-all',
                    modeEdit.method === m ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500'
                  )}>
                  {m === 'cash' && <Banknote className="w-4 h-4" />}
                  {m === 'upi' && <Smartphone className="w-4 h-4" />}
                  {m === 'card' && <CreditCard className="w-4 h-4" />}
                  {m === 'gateway' && <Globe className="w-4 h-4" />}
                  <span className="text-xs font-medium">{m === 'gateway' ? 'Other' : m.toUpperCase()}</span>
                </button>
              ))}
            </div>
            {modeEdit.method === 'gateway' && (
              <Dropdown
                value={modeEdit.platform}
                onChange={(v) => setModeEdit({ ...modeEdit, platform: v })}
                placeholder="Select platform"
                options={ONLINE_PLATFORMS.map((name) => ({ value: name, label: name }))}
              />
            )}
            {modeEdit.method !== 'cash' && (
              <input
                type="text"
                value={modeEdit.ref}
                onChange={(e) => setModeEdit({ ...modeEdit, ref: e.target.value })}
                placeholder={modeEdit.method === 'gateway' ? 'Order ID (optional)' : 'Reference / slip number (optional)'}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
              />
            )}
            <Button onClick={handleSaveMode} className="w-full" size="lg"
              disabled={savingMode || (modeEdit.method === 'gateway' && !modeEdit.platform)}>
              <CheckCircle2 className="w-4 h-4" /> {savingMode ? 'Saving…' : 'Save Payment Mode'}
            </Button>
          </div>
        )}
      </Modal>

      {/* Void modal */}
      <Modal open={voidModal} onClose={() => setVoidModal(false)} title="Void Bill" size="sm">
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
            This will void the bill permanently. The invoice number will be kept as voided and cannot be reused.
          </div>
          <textarea value={voidReason} onChange={(e) => setVoidReason(e.target.value)}
            placeholder="Reason for void..."
            className="w-full px-4 py-3 rounded-xl border border-slate-300 text-sm resize-none focus:outline-none focus:border-red-400" rows={3} autoFocus />
          <Button variant="danger" className="w-full" disabled={!voidReason} onClick={handleVoidBill}>
            <Ban className="w-4 h-4" /> Confirm Void
          </Button>
        </div>
      </Modal>

      {/* Invoice modal */}
      <Modal open={invoiceModal} onClose={() => setInvoiceModal(false)} title="Invoice" size="sm">
        {bill.invoice && (
          <InvoiceView
            bill={bill}
            order={selectedOrder}
            outlet={outlet}
            onSendSms={() => { setInvoiceModal(false); openSmsModal(); }}
          />
        )}
      </Modal>

      {/* Send the invoice link to the customer by SMS (link works for 30 minutes) */}
      <Modal open={smsModal} onClose={() => setSmsModal(false)} title="Send invoice on SMS" size="sm">
        {smsSent ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Invoice link ready</p>
              <p className="text-sm text-slate-500 mt-1">
                Your SMS app opens with the message. Press send there. The link works for 30 minutes.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <a
                href={smsHref(smsSent.phone, smsSent.message)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
              >
                <MessageSquare className="w-4 h-4" /> Open SMS app
              </a>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(smsSent.message);
                    setSmsCopied(true);
                    setTimeout(() => setSmsCopied(false), 1500);
                  } catch { /* clipboard unavailable */ }
                }}
              >
                {smsCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {smsCopied ? 'Copied' : 'Copy message'}
              </Button>
              <Button variant="outline" onClick={() => setSmsModal(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => { e.preventDefault(); void handleSendSms(); }}
          >
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Customer mobile number</label>
              <input
                type="tel"
                inputMode="tel"
                autoFocus
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
                placeholder="98765 43210"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
              />
              <p className="mt-1.5 text-xs text-slate-400">
                Opens your phone's SMS app with a link to this invoice. The link stops working after 30 minutes.
              </p>
            </div>
            {smsError && <p className="text-sm text-red-600">{smsError}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => setSmsModal(false)} disabled={smsSending}>Cancel</Button>
              <Button type="submit" disabled={smsSending}>
                <MessageSquare className="w-4 h-4" /> {smsSending ? 'Preparing…' : 'Continue'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function QuickPayBtn({ method, label, icon, onClick }: { method: string; label: string; icon: React.ReactNode; onClick: () => void }) {
  const colors: Record<string, string> = {
    cash: 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100',
    upi: 'bg-blue-50 text-blue-600 hover:bg-blue-100',
    card: 'bg-purple-50 text-purple-600 hover:bg-purple-100',
  };
  return (
    <button onClick={onClick} className={clsx('flex flex-col items-center justify-center gap-1 py-2.5 sm:py-3 rounded-xl transition-all', colors[method])}>
      {icon}
      <span className="text-[10px] sm:text-xs font-medium">{label}</span>
    </button>
  );
}

// ─── Invoice view (paid bill details) ───────────────────────────────────────

type OutletForInvoice = Parameters<typeof buildReceipt>[2];

function InvoiceView({ bill, order, outlet, onSendSms }: { bill: Bill; order: Order | undefined; outlet: OutletForInvoice; onSendSms?: () => void }) {
  const r = buildReceipt(bill, order, outlet);
  const voided = bill.status === 'voided' || bill.invoice?.is_void;
  const [open, setOpen] = useState({ items: true, totals: false, payments: true });
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const toggle = (k: keyof typeof open) => setOpen((o) => ({ ...o, [k]: !o[k] }));

  const copyInvoiceNo = async () => {
    try {
      await navigator.clipboard.writeText(`Invoice #${bill.invoice?.invoice_number}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Status banner */}
      <div className={clsx('rounded-xl px-3 py-2.5 flex items-center gap-3', voided ? 'bg-red-50' : 'bg-emerald-50')}>
        <div className={clsx('w-9 h-9 rounded-full flex items-center justify-center shrink-0', voided ? 'bg-red-100' : 'bg-emerald-100')}>
          {voided ? <Ban className="w-5 h-5 text-red-600" /> : <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className={clsx('text-[11px] font-semibold uppercase tracking-wide', voided ? 'text-red-600' : 'text-emerald-600')}>
            {voided ? 'Voided' : 'Payment received'}
          </p>
          <button
            onClick={copyInvoiceNo}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-700"
            title="Copy invoice number"
          >
            Invoice #{bill.invoice?.invoice_number} · FY {bill.invoice?.financial_year}
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-400" />}
          </button>
        </div>
        <p className="text-lg font-bold text-slate-800 shrink-0">{formatINR(bill.total_paise)}</p>
      </div>

      {/* Business details (GSTIN / FSSAI are shown only when the outlet has them) */}
      <div className="text-center px-2">
        <p className="text-sm font-bold text-slate-800">{r.outletName}</p>
        {r.address && <p className="text-[11px] text-slate-500">{r.address}</p>}
        {(r.gstin || r.fssai) && (
          <p className="text-[11px] text-slate-500">
            {r.gstin && <>GSTIN: <span className="font-medium text-slate-600">{r.gstin}</span></>}
            {r.gstin && r.fssai && ' · '}
            {r.fssai && <>FSSAI: <span className="font-medium text-slate-600">{r.fssai}</span></>}
          </p>
        )}
        <p className="mt-1 text-[11px] text-slate-500">Customer: <span className="font-medium text-slate-700">{r.customerName}</span></p>
      </div>

      {/* Collapsible sections */}
      <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
        <InvoiceSection title={`Items (${r.items.length})`} open={open.items} onToggle={() => toggle('items')}>
          <div className="space-y-1">
            {r.items.map((i, idx) => (
              <div key={idx} className="flex justify-between gap-3 text-xs">
                <p className="text-slate-700 min-w-0 truncate">
                  {i.qty} × {i.name} <span className="text-slate-400">· {formatINR(i.unit)}</span>
                </p>
                <span className="font-medium text-slate-700 shrink-0">{formatINR(i.total)}</span>
              </div>
            ))}
          </div>
        </InvoiceSection>

        <InvoiceSection title="Bill summary" open={open.totals} onToggle={() => toggle('totals')}
          trailing={<span className="text-sm font-semibold text-slate-700">{formatINR(r.total)}</span>}>
          <div className="space-y-0.5 text-xs">
            <SummaryRow label="Subtotal" value={formatINR(r.subtotal)} />
            {r.discount > 0 && <SummaryRow label="Discount" value={`-${formatINR(r.discount)}`} tone="text-emerald-600" />}
            {r.cgst > 0 && <SummaryRow label={`CGST${r.taxLabel ? ` (${r.taxLabel})` : ''}`} value={formatINR(r.cgst)} />}
            {r.sgst > 0 && <SummaryRow label={`SGST${r.taxLabel ? ` (${r.taxLabel})` : ''}`} value={formatINR(r.sgst)} />}
            {r.roundOff !== 0 && <SummaryRow label="Adjustment" value={formatINR(r.roundOff)} />}
            <div className="flex justify-between pt-1 mt-1 border-t border-slate-200 font-bold text-slate-800">
              <span>Grand Total</span><span>{formatINR(r.total)}</span>
            </div>
          </div>
        </InvoiceSection>

        <InvoiceSection title={`Payments (${bill.payments.length})`} open={open.payments} onToggle={() => toggle('payments')}>
          <div className="space-y-1.5">
            {bill.payments.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  {p.method === 'cash' ? <Banknote className="w-4 h-4 text-slate-500" />
                    : p.method === 'upi' ? <Smartphone className="w-4 h-4 text-slate-500" />
                    : p.method === 'card' ? <CreditCard className="w-4 h-4 text-slate-500" />
                    : <Globe className="w-4 h-4 text-slate-500" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-700">{paymentLabel(p.method, p.reference)}</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {formatWhen(p.created_at)}
                    {p.reference && ` · ${p.method === 'gateway' ? p.reference.split(' · ').slice(1).join(' · ') : p.reference}`.replace(/ · $/, '')}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-700">{formatINR(p.amount_paise)}</span>
              </div>
            ))}
            {bill.paid_paise >= bill.total_paise && (
              <p className="text-[11px] text-emerald-600 font-medium">Paid in full</p>
            )}
          </div>
        </InvoiceSection>
      </div>

      {/* Actions: stay pinned to the bottom of the popup while the content scrolls */}
      <div className="sticky bottom-0 z-10 -mx-6 -mb-5 grid grid-cols-1 gap-2 border-t border-slate-100 bg-white px-6 pb-4 pt-2.5">
        <Button
          variant="outline"
          disabled={sharing}
          onClick={async () => {
            setSharing(true);
            try { await shareReceiptImage(r); } finally { setSharing(false); }
          }}
        >
          <Share2 className="w-4 h-4" /> {sharing ? 'Preparing…' : 'Share'}
        </Button>
        {onSendSms && !voided && (
          <Button variant="outline" onClick={onSendSms}>
            <MessageSquare className="w-4 h-4" /> Send invoice on SMS
          </Button>
        )}
      </div>
    </div>
  );
}

function InvoiceSection({ title, open, onToggle, trailing, children }: {
  title: string; open: boolean; onToggle: () => void; trailing?: ReactNode; children: ReactNode;
}) {
  return (
    <div>
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-2 px-3 py-1.5 bg-white hover:bg-slate-50 text-left">
        <span className="text-xs font-semibold text-slate-700">{title}</span>
        <span className="flex items-center gap-2">
          {!open && trailing}
          <ChevronDown className={clsx('w-4 h-4 text-slate-400 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && <div className="px-3 pb-2">{children}</div>}
    </div>
  );
}

function SummaryRow({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={clsx('text-slate-700', tone)}>{value}</span>
    </div>
  );
}

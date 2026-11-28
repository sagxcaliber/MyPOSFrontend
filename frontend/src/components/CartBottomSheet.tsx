import type { ReactNode } from 'react';
import { useState } from 'react';
import { Minus, Plus, Trash2, X, Wallet, Send, CheckCircle2, PauseCircle } from 'lucide-react';
import clsx from 'clsx';
import { BottomSheet } from './BottomSheet';
import { Button, Dropdown } from './ui';
import { useStore } from '../store/useStore';
import { BillHeader, BillItemList, BillItemRow, BillTotals } from './BillParts';
import type { OrderType } from '../types';
import type { CartDiscount, CartTotals } from '../utils/cartTotals';
import { formatINR } from '../types';
import { displayCustomerName } from '../utils/receipt';

const DISCOUNT_OPTIONS: { label: string; value: CartDiscount }[] = [
  { label: 'None', value: null },
  { label: '5%', value: { type: 'percent', value: 5 } },
  { label: '10%', value: { type: 'percent', value: 10 } },
  { label: '15%', value: { type: 'percent', value: 15 } },
  { label: 'Fixed ₹50 Off', value: { type: 'flat', value_paise: 5000 } },
];

const sameDiscount = (a: CartDiscount, b: CartDiscount) => JSON.stringify(a) === JSON.stringify(b);

interface CartBottomSheetProps {
  open: boolean;
  /** When set, the sheet shows this payment step in place of the cart (same screen, no popup). */
  payment?: { title: string; content: ReactNode; locked: boolean; onClose: () => void } | null;
  onClose: () => void;
  totals: CartTotals;
  hasGstin: boolean;
  discount: CartDiscount;
  onDiscountChange: (d: CartDiscount) => void;
  /** Return false to disable a discount option (e.g. above the configured limit). */
  isDiscountAllowed: (d: CartDiscount) => boolean;
  orderType: OrderType;
  onOrderTypeChange: (t: OrderType) => void;
  dineInEnabled: boolean;
  tableId: string | null;
  onTableChange: (id: string | null) => void;
  customerName: string | null;
  phoneNumber: string | null;
  onCustomerDataChange: (name: string | null, phone: string | null) => void;
  isEditingOrder: boolean;
  submitting: boolean;
  onSettle: () => void;
  onSendToKitchen: () => void;
  onPark: () => void;
  parkError: string | null;
}

/**
 * Mobile order cart as a draggable bottom sheet. It renders the existing store cart
 * (no second cart); totals, discount and checkout are handled by the parent.
 */
export function CartBottomSheet(p: CartBottomSheetProps) {
  const { cart, tables, updateCartQuantity, removeFromCart, clearCart } = useStore();
  const itemCount = cart.reduce((n, i) => n + i.quantity, 0);
  const selectedTable = tables.find((t) => t.id === p.tableId);
  const needsTable = p.orderType === 'dine_in' && !p.tableId;
  
  const [customInputValue, setCustomInputValue] = useState('');
  const [customInputError, setCustomInputError] = useState<string | null>(null);
  const billTotal = Math.floor(p.totals.total / 100);

  // Close the sheet if the cart ends up empty.
  const closeIfEmpty = () => {
    if (useStore.getState().cart.length === 0) p.onClose();
  };

  const orderTypes: { value: OrderType; label: string }[] = [
    { value: 'takeaway', label: 'Takeaway' },
    ...(p.dineInEnabled ? [{ value: 'dine_in' as const, label: 'Dine-In' }] : []),
    { value: 'delivery', label: 'Delivery' },
  ];

  // Clear custom discount when switching discount type
  const handleDiscountChange = (d: CartDiscount) => {
    // If switching to "None" (null) or another discount type while in custom mode,
    // clear the input by setting discount to the target value
    p.onDiscountChange(d);
  };

  return (
    <BottomSheet
      open={p.open}
      onClose={p.payment ? p.payment.onClose : p.onClose}
      locked={p.payment?.locked}
      className="md:hidden"
      header={({ collapsed, dismiss }) => p.payment ? (
        <div className="px-5 pb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">{p.payment.title}</h2>
          {!p.payment.locked && (
            <button onClick={dismiss} aria-label="Close" className="p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="px-5 pb-3">
          <BillHeader
            title="Current Bill"
            itemCount={itemCount}
            subtitle={displayCustomerName(p.customerName)}
            actions={
              <>
                <button
                  onClick={() => { clearCart(); p.onClose(); }}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium text-red-500 hover:bg-red-50"
                >
                  Clear
                </button>
                <button onClick={dismiss} aria-label="Close cart" className="p-2 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200">
                  <X className="w-4 h-4" />
                </button>
              </>
            }
          />

          {!collapsed && !p.isEditingOrder && (
            <div className="mt-3 flex bg-slate-100 rounded-xl p-1">
              {orderTypes.map((t) => (
                <button
                  key={t.value}
                  onClick={() => p.onOrderTypeChange(t.value)}
                  className={clsx(
                    'flex-1 py-2 rounded-lg text-sm font-medium transition-all',
                    p.orderType === t.value ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      body={({ collapsed }) =>
        p.payment ? (
          <div className="px-5 pb-5">{p.payment.content}</div>
        ) : collapsed ? (
          <p className="px-5 pb-2 text-sm text-slate-500 truncate">
            {cart.map((i) => `${i.quantity} × ${i.menu_item_name}`).join(', ')}
          </p>
        ) : (
          <div className="px-4 pb-3 space-y-3">
            {p.orderType === 'dine_in' && !p.isEditingOrder && (
              <Dropdown
                value={p.tableId ?? ''}
                onChange={(id) => p.onTableChange(id || null)}
                placeholder="Select table"
                options={[
                  ...tables.filter((t) => t.status === 'free').map((t) => ({ value: t.id, label: `${t.name} (${t.seats} seats)` })),
                  ...(selectedTable && selectedTable.status !== 'free' ? [{ value: selectedTable.id, label: `${selectedTable.name} (current)` }] : []),
                ]}
              />
            )}

            {/* Items: one compact row each */}
            <BillItemList>
              {cart.map((item) => {
                const locked = !!item.locked;
                return (
                  <BillItemRow
                    key={item.uid}
                    name={item.menu_item_name}
                    variantName={item.variant_name}
                    comboName={item.combo_name}
                    unitPaise={item.unit_price_paise}
                    notes={item.notes}
                    quantity={item.quantity}
                    linePaise={item.unit_price_paise * item.quantity}
                    controls={locked ? (
                      <span className="text-[11px] font-medium text-slate-500 bg-slate-100 rounded px-1.5 py-0.5 shrink-0">Ordered ×{item.quantity}</span>
                    ) : (
                      <div className="flex items-center gap-0.5 bg-slate-50 rounded-lg border border-slate-200 p-0.5 shrink-0">
                        <button
                          onClick={() => { updateCartQuantity(item.uid, item.quantity - 1); closeIfEmpty(); }}
                          aria-label="Decrease quantity"
                          className="p-1.5 rounded"
                        >
                          <Minus className="w-3.5 h-3.5 text-slate-500" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium">{item.quantity}</span>
                        <button
                          onClick={() => updateCartQuantity(item.uid, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 rounded"
                        >
                          <Plus className="w-3.5 h-3.5 text-slate-500" />
                        </button>
                      </div>
                    )}
                    trailing={locked ? undefined : (
                      <button
                        onClick={() => { removeFromCart(item.uid); closeIfEmpty(); }}
                        aria-label={`Remove ${item.menu_item_name}`}
                        className="p-1 text-slate-300 hover:text-red-500 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  />
                );
              })}
            </BillItemList>

            {/* Customer Data */}
            <CustomerFields
              name={p.customerName}
              phone={p.phoneNumber}
              onChange={p.onCustomerDataChange}
              error={p.parkError}
            />

            {/* Discount (applied to the bill when it is created, also when editing an order) */}
            {(
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Discount</p>
                <div className="flex flex-wrap gap-2">
                  {DISCOUNT_OPTIONS.map((o) => {
                    const allowed = p.isDiscountAllowed(o.value);
                    return (
                      <button
                        key={o.label}
                        disabled={!allowed}
                        title={allowed ? undefined : 'Above the discount limit; needs manager approval'}
                        onClick={() => handleDiscountChange(o.value)}
                        className={clsx(
                          'px-3 py-1.5 rounded-lg text-sm font-medium border transition-all',
                          sameDiscount(p.discount, o.value)
                            ? 'bg-brand-600 border-brand-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600',
                          !allowed && 'opacity-40 cursor-not-allowed',
                        )}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                  {/* Custom discount button */}
                  <button
                    onClick={() => handleDiscountChange({ type: 'custom', value_paise: 0 })}
                    className={clsx(
                      'px-3 py-1.5 rounded-lg text-sm font-medium border transition-all',
                      p.discount?.type === 'custom'
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600'
                    )}
                  >
                    Custom Amount
                  </button>
                </div>
                
                {/* Custom amount input */}
                {p.discount?.type === 'custom' && (
                  <div className="mt-2 space-y-2">
                    <input
                      type="number"
                      value={customInputValue}
                      placeholder={`Enter final amount (max ₹${billTotal})`}
                      max={billTotal}
                      min="0"
                      onChange={(e) => {
                        const value = e.target.value.trim();
                        setCustomInputValue(value);
                        
                        if (value === '') {
                          // Clear discount when input is empty
                          setCustomInputError(null);
                          p.onDiscountChange(null);
                        } else {
                          let amount = parseFloat(value);
                          if (!isNaN(amount)) {
                            const amountPaise = Math.round(amount * 100);
                            const maxAmountPaise = p.totals.total;
                            
                            // Validate: amount should not exceed bill total
                            if (amount > billTotal) {
                              setCustomInputError(`Amount cannot exceed bill total of ₹${billTotal}`);
                              // Don't apply invalid discount
                            } else {
                              setCustomInputError(null);
                              amount = Math.max(0, amount);
                              const safeAmountPaise = Math.min(amountPaise, maxAmountPaise);
                              const discountPaise = Math.max(0, maxAmountPaise - safeAmountPaise);
                              const discountPercent = maxAmountPaise > 0 ? ((discountPaise / maxAmountPaise) * 100).toFixed(2) : '0';
                              // Store temporary value without applying
                              p.onDiscountChange({ type: 'custom', value_paise: discountPaise, customFinalAmount: amount, discountPercent });
                            }
                          }
                        }
                      }}
                      className={`w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:border-brand-500 ${customInputError ? 'border-red-400 bg-red-50' : 'border-slate-300'}`}
                    />
                    {customInputError && (
                      <p className="text-xs text-red-500 text-center">{customInputError}</p>
                    )}
                    {!customInputError && p.discount.discountPercent && (
                      <div className="bg-emerald-50 rounded-lg p-2 text-center">
                        <p className="text-xs text-slate-500">Discount: -{formatINR(p.discount.value_paise)} ({p.discount.discountPercent}%)</p>
                        <p className="text-xs text-slate-600 mt-1">Final amount: ₹{billTotal - Math.floor(p.discount.value_paise / 100)}</p>
                      </div>
                    )}
                    <Button size="sm" className="w-full" disabled={!!customInputError} onClick={() => {
                      // Confirm and apply the discount
                      if (p.discount?.type === 'custom' && !customInputError) {
                        p.onDiscountChange({ type: 'flat', value_paise: p.discount.value_paise });
                      }
                    }}>
                      Apply Discount
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      }
      footer={({ collapsed }) => p.payment ? null : (
        <div className="px-4 pt-2.5 pb-3 space-y-2.5">
          {!collapsed && (
            <BillTotals
              showTax={p.hasGstin}
              values={{
                subtotal: p.totals.subtotal,
                discount: p.totals.discount,
                cgst: p.totals.cgst,
                sgst: p.totals.sgst,
                roundOff: p.totals.roundOff,
                total: p.totals.total,
              }}
            />
          )}
          {needsTable && <p className="text-xs text-red-500 text-center">Please select a table</p>}

          {p.isEditingOrder ? (
            <div className="flex gap-2">
              <Button onClick={p.onSendToKitchen} disabled={needsTable || p.submitting} size="lg" variant="outline" className="flex-1">
                <CheckCircle2 className="w-4 h-4" /> {p.submitting ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button onClick={p.onSettle} disabled={needsTable || p.submitting} size="lg" className="flex-[2]">
                <Wallet className="w-4 h-4" /> {p.submitting ? 'Processing…' : 'Take Payment'}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <Button onClick={p.onPark} disabled={needsTable || p.submitting} size="lg" variant="outline" className="flex-1">
                  <PauseCircle className="w-4 h-4" /> Park
                </Button>
                <Button onClick={p.onSettle} disabled={needsTable || p.submitting} size="lg" className="flex-[2]">
                  <Wallet className="w-4 h-4" />
                  {p.submitting ? 'Processing…' : 'Take Payment'}
                </Button>
              </div>
              {!collapsed && p.orderType === 'dine_in' && p.dineInEnabled && (
                <Button onClick={p.onSendToKitchen} disabled={needsTable || p.submitting} variant="outline" className="w-full">
                  <Send className="w-4 h-4" /> {p.submitting ? 'Sending…' : 'Send to Kitchen'}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    />
  );
}

/** Customer name + phone inputs, shared by the mobile cart sheet and the desktop cart panel. */
export function CustomerFields(p: {
  name: string | null;
  phone: string | null;
  onChange: (name: string | null, phone: string | null) => void;
  error?: string | null;
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Customer Details</p>
      <div className="space-y-2">
        <input
          type="text"
          value={p.name ?? ''}
          onChange={(e) => p.onChange(e.target.value || null, p.phone)}
          placeholder="Customer name (required to park)"
          className={clsx(
            'w-full px-3 py-2 rounded-xl border text-sm focus:outline-none focus:border-brand-500',
            p.error ? 'border-red-400' : 'border-slate-200',
          )}
        />
        {p.error && <p className="text-xs text-red-500">{p.error}</p>}
        <input
          type="tel"
          inputMode="tel"
          value={p.phone ?? ''}
          onChange={(e) => p.onChange(p.name, e.target.value || null)}
          placeholder="Phone number (optional)"
          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-brand-500"
        />
      </div>
    </div>
  );
}

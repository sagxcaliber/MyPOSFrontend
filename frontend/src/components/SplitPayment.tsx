/**
 * Split payment: pay one bill with two methods (e.g. part Cash, part UPI).
 * Used by the Take Payment step on New Order and the payment popup in Billing.
 * The backend already accepts several payments per bill; the bill is marked paid
 * once the payments add up to the total.
 */
import { Banknote, Smartphone, CreditCard } from 'lucide-react';
import clsx from 'clsx';
import { formatINR, type PaymentMethod } from '../types';

export type SplitMethod = 'cash' | 'upi' | 'card';

export interface SplitState {
  enabled: boolean;
  first: SplitMethod;
  second: SplitMethod;
  /** Rupees as typed by the user, for the first method. The second method gets the rest. */
  firstAmount: string;
}

export const initialSplit: SplitState = { enabled: false, first: 'cash', second: 'upi', firstAmount: '' };

const METHODS: { value: SplitMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'cash', label: 'Cash', icon: Banknote },
  { value: 'upi', label: 'UPI', icon: Smartphone },
  { value: 'card', label: 'Card', icon: CreditCard },
];

/** Paise for the first part, or null if the field is empty / not a number. */
function firstPaise(s: SplitState): number | null {
  const n = parseFloat(s.firstAmount);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** Validation message for the current split, or null when it can be paid. */
export function splitError(s: SplitState, duePaise: number): string | null {
  const a = firstPaise(s);
  if (a === null) return 'Enter the amount for the first method';
  if (a <= 0) return 'Amount must be more than ₹0';
  if (a >= duePaise) return `Amount must be less than ${formatINR(duePaise)}`;
  if (s.first === s.second) return 'Pick two different methods';
  return null;
}

/** The two payments to record, in order. Only call when splitError() is null. */
export function splitParts(s: SplitState, duePaise: number): { method: PaymentMethod; amountPaise: number }[] {
  const a = firstPaise(s) ?? 0;
  return [
    { method: s.first, amountPaise: a },
    { method: s.second, amountPaise: duePaise - a },
  ];
}

export function SplitPaymentFields({ duePaise, value, onChange }: {
  duePaise: number;
  value: SplitState;
  onChange: (s: SplitState) => void;
}) {
  const a = firstPaise(value);
  const rest = a !== null && a > 0 && a < duePaise ? duePaise - a : null;
  const error = value.firstAmount.trim() === '' ? null : splitError(value, duePaise);

  return (
    <div className="space-y-2.5">
      <SplitRow
        label="Pay with"
        method={value.first}
        onMethod={(m) => onChange({ ...value, first: m, second: m === value.second ? value.first : value.second })}
      >
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            value={value.firstAmount}
            onChange={(e) => onChange({ ...value, firstAmount: e.target.value })}
            placeholder="0"
            autoFocus
            className="w-full pl-7 pr-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:border-brand-500"
          />
        </div>
      </SplitRow>

      <SplitRow
        label="Rest with"
        method={value.second}
        onMethod={(m) => onChange({ ...value, second: m, first: m === value.first ? value.second : value.first })}
      >
        <div className="w-full px-3 py-2 rounded-lg bg-slate-50 text-sm font-semibold text-slate-600">
          {rest !== null ? formatINR(rest) : '—'}
        </div>
      </SplitRow>

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function SplitRow({ label, method, onMethod, children }: {
  label: string;
  method: SplitMethod;
  onMethod: (m: SplitMethod) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <div className="flex bg-slate-100 rounded-lg p-0.5">
          {METHODS.map(({ value, label: l, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => onMethod(value)}
              className={clsx(
                'flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-all',
                method === value ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500',
              )}
            >
              <Icon className="w-3.5 h-3.5" /> {l}
            </button>
          ))}
        </div>
      </div>
      {children}
    </div>
  );
}

/** Small text toggle shown under the method buttons. */
export function SplitToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-center text-sm font-medium text-brand-600 hover:text-brand-700"
    >
      {enabled ? 'Pay with one method instead' : 'Split payment (e.g. part Cash, part UPI)'}
    </button>
  );
}

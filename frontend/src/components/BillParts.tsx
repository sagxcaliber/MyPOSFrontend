/**
 * Building blocks of the "Current Bill" look (mobile cart sheet on New Order).
 * Shared with the Billing screen so a saved bill looks and reads the same as the cart.
 */
import type { ReactNode } from 'react';
import clsx from 'clsx';
import { formatINR } from '../types';

/** Title row: "Current Bill" style heading with an item count and optional actions on the right. */
export function BillHeader({ title, itemCount, subtitle, actions }: {
  title: string;
  itemCount: number;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-slate-800 leading-tight truncate">{title}</h2>
        <p className="text-xs text-slate-400 truncate">
          {itemCount} {itemCount === 1 ? 'item' : 'items'}
          {subtitle ? <> · {subtitle}</> : null}
        </p>
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </div>
  );
}

/** Bordered list that holds the item rows. */
export function BillItemList({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-slate-100 divide-y divide-slate-100">{children}</div>;
}

/**
 * One compact item row. `controls` replaces the read-only quantity badge
 * (the cart passes its +/− stepper); `trailing` is shown after the line total (e.g. a remove button).
 */
export function BillItemRow({ name, variantName, comboName, unitPaise, notes, quantity, linePaise, controls, trailing }: {
  name: string;
  variantName?: string | null;
  comboName?: string | null;
  unitPaise?: number | null;
  notes?: string | null;
  quantity: number;
  linePaise: number;
  controls?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-2">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-800 leading-tight line-clamp-2">
          {name}
          {variantName && <span className="text-slate-400 font-normal"> · {variantName}</span>}
          {comboName && (
            <span className="ml-1.5 align-middle inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium leading-none text-slate-600">
              {comboName}
            </span>
          )}
        </p>
        {(unitPaise != null || notes) && (
          <p className="text-[11px] text-slate-400 leading-tight mt-0.5">
            {unitPaise != null && formatINR(unitPaise)}
            {notes && <span className="text-amber-600"> · 📝 {notes}</span>}
          </p>
        )}
      </div>
      {controls ?? (
        <span className="text-xs font-medium text-slate-600 bg-slate-100 rounded-lg px-2 py-1 shrink-0 tabular-nums">×{quantity}</span>
      )}
      <span className="w-16 text-right text-sm font-semibold text-slate-700 shrink-0">{formatINR(linePaise)}</span>
      {trailing}
    </div>
  );
}

export interface BillTotalsValues {
  subtotal: number;
  discount: number;
  /** Shown next to "Discount", e.g. "10%". */
  discountLabel?: string | null;
  cgst: number;
  sgst: number;
  igst?: number;
  /** Zero or negative: paise dropped so the total is a whole rupee. */
  roundOff: number;
  total: number;
}

/** Subtotal / discount / GST / adjustment / Grand Total block. */
export function BillTotals({ values, showTax, totalLabel = 'Grand Total' }: {
  values: BillTotalsValues;
  showTax: boolean;
  totalLabel?: string;
}) {
  const v = values;
  return (
    <div className="space-y-1 text-sm">
      <TotalsRow label="Subtotal" value={formatINR(v.subtotal)} />
      {v.discount > 0 && (
        <TotalsRow
          label={v.discountLabel ? `Discount (${v.discountLabel})` : 'Discount'}
          value={`-${formatINR(v.discount)}`}
          className="text-emerald-600"
        />
      )}
      {showTax && v.cgst > 0 && <TotalsRow label="CGST" value={formatINR(v.cgst)} small />}
      {showTax && v.sgst > 0 && <TotalsRow label="SGST" value={formatINR(v.sgst)} small />}
      {showTax && (v.igst ?? 0) > 0 && <TotalsRow label="IGST" value={formatINR(v.igst ?? 0)} small />}
      {v.roundOff < 0 && <TotalsRow label="Adjustment" value={`-${formatINR(-v.roundOff)}`} small />}
      <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-800">
        <span>{totalLabel}</span>
        <span className="text-base">₹{Math.round(v.total / 100).toLocaleString('en-IN')}</span>
      </div>
    </div>
  );
}

function TotalsRow({ label, value, small, className }: { label: string; value: string; small?: boolean; className?: string }) {
  return (
    <div className={clsx('flex justify-between', small && 'text-xs pl-2', className)}>
      <span className={small ? 'text-slate-400' : 'text-slate-500'}>{label}</span>
      <span className={small ? 'text-slate-500' : 'text-slate-700 font-medium'}>{value}</span>
    </div>
  );
}

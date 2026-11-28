import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Ban, Clock, Receipt } from 'lucide-react';
import clsx from 'clsx';
import { publicInvoice, type PublicInvoice as InvoiceData } from '../api/index';
import { ApiError } from '../api/client';
import { formatINR } from '../types';
import { displayCustomerName } from '../utils/receipt';

function useCountdown(expiresAt: string | undefined) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setLeft(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [expiresAt]);
  return left;
}

function formatLeft(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6 text-center">{children}</div>;
}

/** Customer-facing invoice opened from the SMS link. No login; the link expires after a short time. */
export function PublicInvoice() {
  const { token = '' } = useParams();
  const [data, setData] = useState<InvoiceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const left = useCountdown(data?.expires_at);

  useEffect(() => {
    let cancelled = false;
    publicInvoice
      .get(token)
      .then((d) => { if (!cancelled) setData(d); })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof ApiError && e.status === 404
          ? 'This invoice link is invalid or has expired.'
          : 'Could not load the invoice. Please try again.');
      });
    return () => { cancelled = true; };
  }, [token]);

  if (error) {
    return (
      <Centered>
        <div className="space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
            <Clock className="w-7 h-7 text-slate-400" />
          </div>
          <p className="font-semibold text-slate-700">{error}</p>
          <p className="text-sm text-slate-400">Please ask the outlet to send the invoice again.</p>
        </div>
      </Centered>
    );
  }

  if (!data) {
    return (
      <Centered>
        <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
      </Centered>
    );
  }

  const expired = left === 0;
  if (expired) {
    return (
      <Centered>
        <div className="space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
            <Clock className="w-7 h-7 text-slate-400" />
          </div>
          <p className="font-semibold text-slate-700">This invoice link has expired.</p>
          <p className="text-sm text-slate-400">Please ask the outlet to send the invoice again.</p>
        </div>
      </Centered>
    );
  }

  const { outlet, bill } = data;
  const address = [outlet.address_line, outlet.city].filter(Boolean).join(', ');
  const outletName = outlet.name.split('—')[0].trim();
  const paidAt = bill.paid_at ? new Date(bill.paid_at) : null;
  const dateText = paidAt
    ? `${paidAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${paidAt
        .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase()}`
    : data.invoice_date;
  const taxRows = [
    { label: 'CGST', value: bill.cgst_paise },
    { label: 'SGST', value: bill.sgst_paise },
    { label: 'IGST', value: bill.igst_paise },
  ].filter((r) => r.value > 0);

  return (
    <div className="min-h-screen bg-slate-50 px-3 py-6">
      <div className="mx-auto max-w-md space-y-3">
        <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className={clsx('px-4 py-3 flex items-center gap-3', data.is_void ? 'bg-red-50' : 'bg-emerald-50')}>
            {data.is_void
              ? <Ban className="w-6 h-6 text-red-600 shrink-0" />
              : <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />}
            <div className="flex-1 min-w-0">
              <p className={clsx('text-xs font-semibold uppercase tracking-wide', data.is_void ? 'text-red-600' : 'text-emerald-600')}>
                {data.is_void ? 'Voided' : 'Payment received'}
              </p>
              <p className="text-xs text-slate-500">Invoice #{data.invoice_number} · FY {data.financial_year}</p>
            </div>
            <p className="text-xl font-bold text-slate-800 shrink-0">{formatINR(bill.total_paise)}</p>
          </div>

          <div className="px-4 py-4 space-y-4">
            <div className="text-center">
              <Receipt className="w-5 h-5 text-slate-300 mx-auto mb-1" />
              <p className="text-base font-bold text-slate-800">{outletName}</p>
              {address && <p className="text-xs text-slate-500">{address}</p>}
              {(outlet.gstin || outlet.fssai_number) && (
                <p className="text-xs text-slate-500">
                  {outlet.gstin && <>GSTIN: {outlet.gstin}</>}
                  {outlet.gstin && outlet.fssai_number && ' · '}
                  {outlet.fssai_number && <>FSSAI: {outlet.fssai_number}</>}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">
                {dateText} · {displayCustomerName(data.customer_name)}
              </p>
            </div>

            <div className="border-t border-dashed border-slate-200 pt-3 space-y-1.5">
              {data.items.map((i, idx) => {
                const qty = parseFloat(i.quantity);
                return (
                  <div key={`${i.name}-${idx}`} className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0 text-slate-700 break-words">
                      <span className="font-semibold tabular-nums">{qty}×</span> {i.name}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-800">{formatINR(Math.round(i.unit_price_paise * qty))}</span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-dashed border-slate-200 pt-3 space-y-1 text-sm">
              <Row label="Subtotal" value={formatINR(bill.subtotal_paise)} />
              {bill.discount_paise > 0 && <Row label="Discount" value={`-${formatINR(bill.discount_paise)}`} tone="text-emerald-600" />}
              {bill.service_charge_paise > 0 && <Row label="Service charge" value={formatINR(bill.service_charge_paise)} />}
              {taxRows.map((r) => <Row key={r.label} label={r.label} value={formatINR(r.value)} />)}
              {bill.round_off_paise !== 0 && (
                <Row label="Round off" value={`${bill.round_off_paise < 0 ? '-' : ''}${formatINR(Math.abs(bill.round_off_paise))}`} />
              )}
              <div className="flex justify-between pt-1.5 border-t border-slate-100 text-base font-bold text-slate-800">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(bill.total_paise)}</span>
              </div>
            </div>

            {data.payments.length > 0 && (
              <p className="text-xs text-slate-500 text-center">
                Paid via {data.payments.map((p) => p.label).join(' / ')}
              </p>
            )}
            {outlet.receipt_footer && <p className="text-xs text-slate-500 text-center">{outlet.receipt_footer}</p>}
          </div>
        </div>

        {left !== null && (
          <p className="text-center text-xs text-slate-400">
            This link expires in {formatLeft(left)}
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={clsx('tabular-nums text-slate-700', tone)}>{value}</span>
    </div>
  );
}

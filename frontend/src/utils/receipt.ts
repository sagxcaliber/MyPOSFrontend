import type { useStore } from '../store/useStore';
import { formatINR, type Bill, type Order, type PaymentMethod } from '../types';
import { Capacitor } from '@capacitor/core';
import { saveBlobAsFile } from './saveFile';

/** Label for a payment: the platform name for "Other" (gateway) payments, otherwise the method. */
export function paymentLabel(method: PaymentMethod | string, reference?: string | null): string {
  if (method === 'gateway') return reference?.split(' · ')[0] || 'Online';
  return method.toUpperCase();
}

/**
 * Customer name to show on a bill. The backend saves "cust 1" when no name was entered,
 * so that (and an empty name) is shown as "New Customer".
 */
export function displayCustomerName(name: string | null | undefined): string {
  const n = (name ?? '').trim();
  return n && n.toLowerCase() !== 'cust 1' ? n : 'New Customer';
}

// ── Settled-bill receipt ─────────────────────────────────────────────────────
type OutletInfo = ReturnType<typeof useStore.getState>['outlet'];

export interface ReceiptData {
  outletName: string;
  address: string;
  gstin: string | null;
  fssai: string | null;
  billNo: string;
  orderType: string;
  customerName: string | null;
  date: string;
  items: { qty: number; name: string; unit: number; total: number }[];
  subtotal: number;
  discount: number;
  taxLabel: string; // e.g. "2.5%" or "" when rates are mixed
  cgst: number;
  sgst: number;
  roundOff: number;
  total: number;
  method: string;
  footer: string;
}

export function buildReceipt(bill: Bill, order: Order | undefined, outlet: OutletInfo): ReceiptData {
  const hasGstin = !!outlet?.gstin;
  const orderItems = new Map((order?.items ?? []).map((i) => [i.id, i]));
  const rates = new Set<number>();
  const items = (bill.items ?? []).map((bi) => {
    const oi = orderItems.get(bi.order_item_id);
    const qty = parseFloat(bi.quantity);
    if (oi) rates.add(oi.tax_rate_bp);
    const name = oi ? `${oi.menu_item_name}${oi.variant_name ? ` (${oi.variant_name})` : ''}` : bi.name_snapshot;
    const unit = oi ? oi.unit_price_paise : Math.round(bi.taxable_paise / (qty || 1));
    return { qty, name, unit, total: oi ? oi.unit_price_paise * qty : bi.taxable_paise };
  });
  const methods = Array.from(new Set(bill.payments.map((p) => paymentLabel(p.method, p.reference))));
  const when = new Date(bill.payments[bill.payments.length - 1]?.created_at ?? bill.created_at);
  const date = `${when.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${when
    .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toLowerCase()}`;
  return {
    outletName: outlet?.name?.split('—')[0].trim() ?? 'Outlet',
    address: [outlet?.address_line, outlet?.city].filter(Boolean).join(', '),
    gstin: outlet?.gstin?.trim() || null,
    fssai: outlet?.fssai_number?.trim() || null,
    billNo: bill.invoice ? String(bill.invoice.invoice_number) : bill.id.slice(0, 6).toUpperCase(),
    orderType: (order?.order_type ?? '').replace('_', ' ').toUpperCase(),
    customerName: displayCustomerName(order?.customer_name),
    date,
    items,
    subtotal: bill.subtotal_paise,
    discount: bill.discount_paise,
    taxLabel: rates.size === 1 ? `${[...rates][0] / 200}%` : '',
    cgst: hasGstin ? bill.cgst_paise : 0,
    sgst: hasGstin ? bill.sgst_paise : 0,
    roundOff: bill.round_off_paise,
    total: bill.total_paise,
    method: methods.join('/'),
    footer: outlet?.receipt_footer ?? '',
  };
}

export function receiptToText(r: ReceiptData): string {
  const money = (n: number) => formatINR(n);
  const tax = r.taxLabel ? ` (${r.taxLabel})` : '';
  const lines = [
    r.outletName,
    r.address,
    r.gstin ? `GSTIN: ${r.gstin}` : '',
    r.fssai ? `FSSAI: ${r.fssai}` : '',
    `Bill #${r.billNo} · ${r.orderType} · ${r.date}`,
    r.customerName ? `Customer: ${r.customerName}` : '',
    '--------------------------------',
    ...r.items.map((i) => `${i.qty} × ${i.name}  @ ${money(i.unit)}  =  ${money(i.total)}`),
    '--------------------------------',
    `Subtotal: ${money(r.subtotal)}`,
    r.discount > 0 ? `Discount: -${money(r.discount)}` : '',
    r.cgst > 0 ? `CGST${tax}: ${money(r.cgst)}` : '',
    r.sgst > 0 ? `SGST${tax}: ${money(r.sgst)}` : '',
    r.roundOff !== 0 ? `Adjustment: ${money(r.roundOff)}` : '',
    `Grand Total${r.method ? ` (${r.method})` : ''}: ${money(r.total)}`,
    r.footer,
  ];
  return lines.filter(Boolean).join('\n');
}

export function printReceiptText(text: string) {
  const w = window.open('', '_blank', 'width=380,height=600');
  if (!w) return;
  const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  w.document.write(`<pre style="font:13px/1.5 monospace;white-space:pre-wrap;margin:12px">${safe}</pre>`);
  w.document.close();
  w.focus();
  w.print();
}

// Draws the receipt onto a canvas and returns it as a PNG (3x for sharp text on phones).
export async function buildReceiptImage(r: ReceiptData): Promise<Blob> {
  const W = 360;
  const M = 20;
  const SCALE = 3;
  const FONT = 'ui-monospace, Menlo, Consolas, monospace';
  const money = formatINR;
  const tax = r.taxLabel ? ` (${r.taxLabel})` : '';

  type Op =
    | { t: 'center'; text: string; size: number; bold?: boolean; color?: string }
    | { t: 'row'; left: string; right: string; bold?: boolean; sub?: string; size?: number }
    | { t: 'line' }
    | { t: 'gap' };
  const ops: Op[] = [{ t: 'center', text: r.outletName, size: 18, bold: true }];
  if (r.address) ops.push({ t: 'center', text: r.address, size: 12, color: '#64748b' });
  if (r.gstin) ops.push({ t: 'center', text: `GSTIN: ${r.gstin}`, size: 12, color: '#64748b' });
  if (r.fssai) ops.push({ t: 'center', text: `FSSAI: ${r.fssai}`, size: 12, color: '#64748b' });
  ops.push({ t: 'center', text: `Bill #${r.billNo} · ${r.orderType}`, size: 12 });
  ops.push({ t: 'center', text: r.date, size: 12, color: '#64748b' });
  if (r.customerName) ops.push({ t: 'center', text: `Customer: ${r.customerName}`, size: 12 });
  ops.push({ t: 'line' });
  for (const i of r.items) ops.push({ t: 'row', left: `${i.qty} × ${i.name}`, right: money(i.total), sub: `${money(i.unit)} ea` });
  ops.push({ t: 'line' });
  ops.push({ t: 'row', left: 'Subtotal', right: money(r.subtotal) });
  if (r.discount > 0) ops.push({ t: 'row', left: 'Discount', right: `-${money(r.discount)}` });
  if (r.cgst > 0) ops.push({ t: 'row', left: `CGST${tax}`, right: money(r.cgst) });
  if (r.sgst > 0) ops.push({ t: 'row', left: `SGST${tax}`, right: money(r.sgst) });
  if (r.roundOff !== 0) ops.push({ t: 'row', left: 'Adjustment', right: money(r.roundOff) });
  ops.push({ t: 'line' });
  ops.push({ t: 'row', left: `Grand Total${r.method ? ` (${r.method})` : ''}`, right: money(r.total), bold: true, size: 15 });
  if (r.footer) {
    ops.push({ t: 'gap' });
    ops.push({ t: 'center', text: r.footer, size: 12, color: '#64748b' });
  }

  const wrap = (ctx: CanvasRenderingContext2D, text: string, maxW: number) => {
    const out: string[] = [];
    let cur = '';
    for (const word of text.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(next).width > maxW) {
        out.push(cur);
        cur = word;
      } else {
        cur = next;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  // Pass 1 measures the height; pass 2 draws on a canvas of exactly that height.
  const run = (ctx: CanvasRenderingContext2D, draw: boolean) => {
    let y = M;
    for (const op of ops) {
      if (op.t === 'gap') {
        y += 8;
      } else if (op.t === 'line') {
        if (draw) {
          ctx.strokeStyle = '#cbd5e1';
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(M, y + 6);
          ctx.lineTo(W - M, y + 6);
          ctx.stroke();
        }
        y += 14;
      } else if (op.t === 'center') {
        ctx.font = `${op.bold ? 'bold ' : ''}${op.size}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = op.color ?? '#1e293b';
        for (const l of wrap(ctx, op.text, W - 2 * M)) {
          y += op.size + 4;
          if (draw) ctx.fillText(l, W / 2, y);
        }
        y += 2;
      } else {
        const size = op.size ?? 13;
        ctx.font = `${op.bold ? 'bold ' : ''}${size}px ${FONT}`;
        const rightW = ctx.measureText(op.right).width;
        const lines = wrap(ctx, op.left, W - 2 * M - rightW - 10);
        lines.forEach((l, idx) => {
          y += size + 5;
          if (draw) {
            ctx.fillStyle = '#1e293b';
            ctx.textAlign = 'left';
            ctx.fillText(l, M, y);
            if (idx === 0) {
              ctx.textAlign = 'right';
              ctx.fillText(op.right, W - M, y);
            }
          }
        });
        if (op.sub) {
          ctx.font = `11px ${FONT}`;
          y += 14;
          if (draw) {
            ctx.fillStyle = '#94a3b8';
            ctx.textAlign = 'left';
            ctx.fillText(op.sub, M, y);
          }
        }
      }
    }
    return y + M;
  };

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported');
  const height = Math.ceil(run(ctx, false));
  canvas.width = W * SCALE;
  canvas.height = height * SCALE;
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, height);
  run(ctx, true);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create image'))), 'image/png'),
  );
}

export async function shareReceiptImage(r: ReceiptData) {
  const blob = await buildReceiptImage(r);
  const file = new File([blob], `Bill-${r.billNo}.png`, { type: 'image/png' });
  if (!Capacitor.isNativePlatform() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Bill #${r.billNo}` });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') throw err; // AbortError: user dismissed the share sheet
    }
    return;
  }
  // No file sharing in the browser/webview: save or download the image instead.
  await saveBlobAsFile(blob, file.name);
}

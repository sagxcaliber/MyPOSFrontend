import { useState } from 'react';
import clsx from 'clsx';
import type { Order } from '../types';
import { orderItemLines } from '../utils/orderPreview';

/**
 * Items of an order as small chips. The first few show straight away; "+N more" expands to the full list
 * in place, so the order never has to be opened just to see what is in it.
 * Clicks here don't reach the card underneath (which would open the order).
 */
export function OrderItemsPeek({ order, visible = 3, className }: { order: Order; visible?: number; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const lines = orderItemLines(order);
  if (lines.length === 0) return null;

  const shown = expanded ? lines : lines.slice(0, visible);
  const hidden = lines.length - shown.length;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className={clsx('flex flex-wrap gap-1', className)}>
      {shown.map((l, i) => (
        <span
          key={`${l.name}-${i}`}
          className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
        >
          <span className="font-semibold text-slate-700">{l.quantity}×</span>
          <span className="truncate">{l.name}</span>
        </span>
      ))}
      {lines.length > visible && (
        <button
          type="button"
          onClick={(e) => { stop(e); setExpanded((v) => !v); }}
          onKeyDown={stop}
          aria-expanded={expanded}
          className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand-600 hover:bg-brand-50"
        >
          {expanded ? 'Show less' : `+${hidden} more`}
        </button>
      )}
    </div>
  );
}

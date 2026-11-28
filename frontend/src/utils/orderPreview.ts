import type { Order } from '../types';

const qty = (q: string) => {
  const n = Number(q);
  return Number.isFinite(n) ? String(n) : q;
};

/** What was ordered (cancelled items left out), from the loaded items or the list endpoint's preview. */
export function orderItemLines(order: Order): { name: string; quantity: string }[] {
  const lines = order.items?.length
    ? order.items
        .filter((i) => i.status !== 'cancelled' && i.status !== 'voided')
        .map((i) => ({ name: i.menu_item_name, quantity: i.quantity }))
    : order.items_preview ?? [];
  return lines.map((l) => ({ name: l.name, quantity: qty(l.quantity) }));
}

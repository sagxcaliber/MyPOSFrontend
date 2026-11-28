import type { CartItem } from '../store/useStore';

/** A discount chosen in the cart. It is applied to the bill by the backend once the bill exists. */
export type CartDiscount =
  | { type: 'percent'; value: number }
  | { type: 'flat'; value_paise: number }
  | { type: 'custom'; value_paise: number; customFinalAmount?: number; discountPercent?: string }
  | null;

export interface CartTotals {
  subtotal: number;
  discount: number;
  cgst: number;
  sgst: number;
  /** Paise dropped so the total is a whole rupee (zero or negative). */
  roundOff: number;
  total: number;
}

/**
 * Pre-bill estimate shown in the cart. Mirrors the backend's tax-exclusive bill
 * calculation (discount spread proportionally across items, GST on the discounted
 * amount). The real figures always come from the backend bill once it is created.
 */
export function computeCartTotals(cart: CartItem[], hasGstin: boolean, discount: CartDiscount): CartTotals {
  const subtotal = cart.reduce((s, i) => s + i.unit_price_paise * i.quantity, 0);
  let discountPaise = 0;
  if (discount?.type === 'percent') discountPaise = Math.round((subtotal * discount.value) / 100);
  if (discount?.type === 'flat') discountPaise = discount.value_paise;
  discountPaise = Math.min(Math.max(discountPaise, 0), subtotal);
  const afterDiscount = subtotal - discountPaise;

  let cgst = 0;
  let sgst = 0;
  if (hasGstin) {
    for (const item of cart) {
      const gross = item.unit_price_paise * item.quantity;
      const adjusted = subtotal ? Math.round((gross * afterDiscount) / subtotal) : gross;
      const tax = Math.round((adjusted * (item.tax_rate_bp || 0)) / 10000);
      cgst += Math.round(tax / 2);
      sgst += tax - Math.round(tax / 2);
    }
  }
  // Totals are charged in whole rupees: paise are dropped (rounded down), like the backend.
  const exact = afterDiscount + cgst + sgst;
  const total = Math.floor(exact / 100) * 100;
  return { subtotal, discount: discountPaise, cgst, sgst, roundOff: total - exact, total };
}

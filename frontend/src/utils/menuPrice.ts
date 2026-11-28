import { formatINR, type MenuItem } from '../types';

/** Price text for a menu item. Items with sizes show "From ₹X" (their cheapest size) instead of a single price. */
export function menuPriceLabel(item: Pick<MenuItem, 'base_price_paise' | 'variants'>): string {
  const sizes = (item.variants ?? []).filter((v) => v.is_active !== false);
  if (sizes.length === 0) return formatINR(item.base_price_paise);
  const lowest = Math.min(...sizes.map((v) => item.base_price_paise + v.price_delta_paise));
  return `From ${formatINR(lowest)}`;
}

/** Active sizes of a menu item with their full prices, cheapest first. */
export function menuVariantPrices(item: Pick<MenuItem, 'base_price_paise' | 'variants'>): { name: string; paise: number }[] {
  return (item.variants ?? [])
    .filter((v) => v.is_active !== false)
    .map((v) => ({ name: v.name, paise: item.base_price_paise + v.price_delta_paise }))
    .sort((a, b) => a.paise - b.paise);
}

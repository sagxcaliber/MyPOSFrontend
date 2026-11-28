import clsx from 'clsx';

export interface SizeRow {
  name: string;
  on: boolean;
  price: string;
}

export const DEFAULT_SIZES: SizeRow[] = [
  { name: 'Small', on: true, price: '' },
  { name: 'Medium', on: true, price: '' },
  { name: 'Large', on: true, price: '' },
];

/** Highest price allowed for a single size, in rupees. Catches typos such as an extra zero. */
export const MAX_SIZE_PRICE = 100000;

/**
 * Problems with the size prices, keyed by size name. Sizes are checked in order Small, Medium, Large:
 * a bigger size can never cost less than a smaller one, every price must be above zero and no more than
 * MAX_SIZE_PRICE. Only ticked sizes with a price entered are checked.
 */
export function sizeErrors(sizes: SizeRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  let previous: { name: string; price: number } | null = null;
  for (const z of sizes) {
    if (!z.on || z.price.trim() === '') continue;
    const price = parseFloat(z.price);
    if (!Number.isFinite(price) || price <= 0) {
      errors[z.name] = 'Enter a price above 0';
      continue;
    }
    if (price > MAX_SIZE_PRICE) {
      errors[z.name] = `Price cannot be more than ₹${MAX_SIZE_PRICE.toLocaleString('en-IN')}`;
      continue;
    }
    if (Math.round(price * 100) !== price * 100 && Math.abs(Math.round(price * 100) - price * 100) > 1e-6) {
      errors[z.name] = 'Use at most 2 decimal places';
      continue;
    }
    if (previous && price < previous.price) {
      errors[z.name] = `${z.name} cannot cost less than ${previous.name} (₹${previous.price})`;
      continue;
    }
    previous = { name: z.name, price };
  }
  return errors;
}

/** First size problem as a sentence, or null when the prices are fine. */
export function firstSizeError(sizes: SizeRow[]): string | null {
  const errors = sizeErrors(sizes);
  const first = sizes.find((z) => errors[z.name]);
  return first ? `${first.name}: ${errors[first.name]}` : null;
}

interface Props {
  enabled: boolean;
  onToggle: () => void;
  sizes: SizeRow[];
  onChange: (sizes: SizeRow[]) => void;
  /** Other variations on the item that this editor does not manage (shown as a note, left unchanged). */
  otherSizes?: string[];
}

/** Optional Small / Medium / Large variations with a price for each. Used by the add and edit item forms. */
export function SizeVariationsEditor({ enabled, onToggle, sizes, onChange, otherSizes = [] }: Props) {
  const update = (name: string, patch: Partial<SizeRow>) =>
    onChange(sizes.map((z) => (z.name === name ? { ...z, ...patch } : z)));
  const errors = enabled ? sizeErrors(sizes) : {};

  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-3">
      <button type="button" onClick={onToggle} className="w-full flex items-center justify-between gap-3 text-left" aria-pressed={enabled}>
        <span>
          <span className="block text-sm font-medium text-slate-700">
            Size variations <span className="text-slate-400 font-normal">(optional)</span>
          </span>
          <span className="block text-xs text-slate-400">Small, Medium and Large with their own prices (replaces the single price)</span>
        </span>
        <span className={clsx('w-10 h-6 rounded-full p-0.5 transition-colors shrink-0', enabled ? 'bg-brand-600' : 'bg-slate-300')}>
          <span className={clsx('block w-5 h-5 rounded-full bg-white shadow transition-transform', enabled && 'translate-x-4')} />
        </span>
      </button>

      {enabled && (
        <div className="space-y-2">
          {sizes.map((z) => (
            <div key={z.name}>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 w-24 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={z.on}
                  onChange={(e) => update(z.name, { on: e.target.checked })}
                  className="w-4 h-4 accent-brand-600"
                />
                <span className="text-sm font-medium text-slate-700">{z.name}</span>
              </label>
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                <input
                  type="number"
                  min="0"
                  disabled={!z.on}
                  value={z.price}
                  onChange={(e) => update(z.name, { price: e.target.value })}
                  placeholder="Price"
                  className={clsx(
                    'w-full pl-7 pr-3 py-2 rounded-xl border text-sm focus:outline-none disabled:bg-slate-50 disabled:text-slate-300',
                    errors[z.name] ? 'border-red-400 focus:border-red-500' : 'border-slate-300 focus:border-brand-500',
                  )}
                />
              </div>
            </div>
            {errors[z.name] && <p className="text-xs text-red-500 mt-1 ml-[6.75rem]">{errors[z.name]}</p>}
            </div>
          ))}
          {otherSizes.length > 0 && (
            <p className="text-xs text-slate-500">Other variations kept as they are: {otherSizes.join(', ')}</p>
          )}
          <p className="text-xs text-slate-400">Prices exclude GST. Each size has its own price, and a bigger size cannot cost less than a smaller one.</p>
        </div>
      )}
    </div>
  );
}

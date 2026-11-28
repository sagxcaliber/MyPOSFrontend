import { Plus, Trash2 } from 'lucide-react';
import clsx from 'clsx';
import { MAX_SIZE_PRICE } from './SizeVariationsEditor';

/** One variant row in the edit form. `id` is set for variants already saved on the item. */
export interface VariantRow {
  key: string;
  id?: string;
  name: string;
  price: string;
}

let rowSeq = 0;
export const newVariantRow = (name = '', price = ''): VariantRow => ({ key: `new-${++rowSeq}`, name, price });

/** Problems per row key: name required and unique, price above 0, at most MAX_SIZE_PRICE, 2 decimals. */
export function variantRowErrors(rows: VariantRow[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  for (const r of rows) {
    const name = r.name.trim();
    const price = parseFloat(r.price);
    if (!name) errors[r.key] = 'Enter a variant name';
    else if (seen.has(name.toLowerCase())) errors[r.key] = `"${name}" is listed twice`;
    else if (r.price.trim() === '' || !Number.isFinite(price) || price <= 0) errors[r.key] = 'Enter a price above 0';
    else if (price > MAX_SIZE_PRICE) errors[r.key] = `Price cannot be more than ₹${MAX_SIZE_PRICE.toLocaleString('en-IN')}`;
    else if (Math.abs(Math.round(price * 100) - price * 100) > 1e-6) errors[r.key] = 'Use at most 2 decimal places';
    if (name) seen.add(name.toLowerCase());
  }
  return errors;
}

/** First problem as a sentence, or null when every row is valid. */
export function firstVariantError(rows: VariantRow[]): string | null {
  const errors = variantRowErrors(rows);
  const bad = rows.find((r) => errors[r.key]);
  return bad ? `${bad.name.trim() || 'Variant'}: ${errors[bad.key]}` : null;
}

interface Props {
  enabled: boolean;
  onToggle: () => void;
  rows: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
}

/**
 * Any number of variants (sizes like Half / Full, or styles like Steam Half / Fried Full), each with a
 * name and its own full price. Used by the edit item form.
 */
export function VariantListEditor({ enabled, onToggle, rows, onChange }: Props) {
  const errors = enabled ? variantRowErrors(rows) : {};
  const update = (key: string, patch: Partial<VariantRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-3">
      <button type="button" onClick={onToggle} className="w-full flex items-center justify-between gap-3 text-left" aria-pressed={enabled}>
        <span>
          <span className="block text-sm font-medium text-slate-700">
            Variants <span className="text-slate-400 font-normal">(optional)</span>
          </span>
          <span className="block text-xs text-slate-400">Sizes or styles with their own prices (replaces the single price)</span>
        </span>
        <span className={clsx('w-10 h-6 rounded-full p-0.5 transition-colors shrink-0', enabled ? 'bg-brand-600' : 'bg-slate-300')}>
          <span className={clsx('block w-5 h-5 rounded-full bg-white shadow transition-transform', enabled && 'translate-x-4')} />
        </span>
      </button>

      {enabled && (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.key}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={r.name}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  placeholder="e.g. Half"
                  maxLength={60}
                  className={clsx(
                    'min-w-0 flex-[3] px-3 py-2 rounded-xl border text-sm focus:outline-none',
                    errors[r.key] && !r.name.trim() ? 'border-red-400' : 'border-slate-300 focus:border-brand-500',
                  )}
                />
                <div className="relative min-w-0 flex-[2]">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                  <input
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={r.price}
                    onChange={(e) => update(r.key, { price: e.target.value })}
                    placeholder="Price"
                    className={clsx(
                      'w-full pl-7 pr-2 py-2 rounded-xl border text-sm focus:outline-none',
                      errors[r.key] && r.name.trim() ? 'border-red-400' : 'border-slate-300 focus:border-brand-500',
                    )}
                  />
                </div>
                <button
                  type="button"
                  title="Remove variant"
                  onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                  className="shrink-0 p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {errors[r.key] && <p className="text-xs text-red-500 mt-1">{errors[r.key]}</p>}
            </div>
          ))}
          <button
            type="button"
            onClick={() => onChange([...rows, newVariantRow()])}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 py-2 text-sm font-medium text-brand-600 hover:bg-brand-50"
          >
            <Plus className="w-4 h-4" /> Add variant
          </button>
          <p className="text-xs text-slate-400">Prices exclude GST. Each variant has its own full price.</p>
        </div>
      )}
    </div>
  );
}

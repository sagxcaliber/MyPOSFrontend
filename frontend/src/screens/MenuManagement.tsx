import { useState, useEffect } from 'react';
import { Plus, Leaf, Drumstick, Pencil, Trash2, Star, Search, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Card, Button, Modal, Dropdown } from '../components/ui';
import { type MenuItem } from '../types';
import { menuPriceLabel, menuVariantPrices } from '../utils/menuPrice';
import { suggestShortCode } from '../utils/shortCode';
import { toTitleCase } from '../utils/text';
import { SizeVariationsEditor, DEFAULT_SIZES, firstSizeError, type SizeRow } from '../components/SizeVariationsEditor';
import { formatINR } from '../types';
import { ComboManager } from '../components/ComboManager';
import { VariantListEditor, firstVariantError, newVariantRow, type VariantRow } from '../components/VariantListEditor';
import clsx from 'clsx';

/** Combos are hidden from the menu screen for now. Set to true to bring the button back. */
const SHOW_COMBOS = false;

export function MenuManagement() {
  const { menuItems, categories, taxRates, toggleMenuItemAvailability, addMenuItem, updateMenuItem, updateMenuItemVariants, deleteMenuItem, refreshMenuItems } = useStore();
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editModal, setEditModal] = useState<MenuItem | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [comboModal, setComboModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteMenuItem(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the item.');
    } finally {
      setDeleting(false);
    }
  };

  // Edit form: price and size variations (the other fields are read from the form when saving)
  const [editName, setEditName] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editTax, setEditTax] = useState('');
  const [editSizesOn, setEditSizesOn] = useState(false);
  const [editVariants, setEditVariants] = useState<VariantRow[]>([]);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editFavorite, setEditFavorite] = useState(false);

  const openEdit = (item: MenuItem) => {
    const variants = item.variants ?? [];
    setEditName(item.name);
    setEditPrice(String(item.base_price_paise / 100));
    setEditCategory(item.category_id);
    setEditTax(item.tax_rate_id);
    setEditFavorite(!!item.is_favorite);
    setEditSizesOn(variants.length > 0);
    // Every saved variant with its full price, cheapest first. An item without variants starts
    // with Small / Medium / Large rows (empty) for when variants are switched on.
    setEditVariants(
      variants.length > 0
        ? [...variants]
            .sort((a, b) => a.price_delta_paise - b.price_delta_paise)
            .map((v) => ({ key: v.id, id: v.id, name: v.name, price: String((item.base_price_paise + v.price_delta_paise) / 100) }))
        : DEFAULT_SIZES.map((z) => newVariantRow(z.name)),
    );
    setEditError('');
    setEditModal(item);
  };

  // Add form state
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('');  // initialized from real taxRates on mount
  const [newFoodType, setNewFoodType] = useState<'veg' | 'non_veg'>('veg');
  const [newShortCode, setNewShortCode] = useState('');
  const [newFavorite, setNewFavorite] = useState(false);
  // The short code follows the name until the user types their own.
  const [shortCodeTouched, setShortCodeTouched] = useState(false);

  // Item names are always Title Case. The caret is restored so editing in the middle of the name still works.
  const titleCaseInput = (e: React.ChangeEvent<HTMLInputElement>, apply: (value: string) => void) => {
    const input = e.target;
    const caret = input.selectionStart;
    apply(toTitleCase(input.value));
    requestAnimationFrame(() => {
      if (caret !== null) input.setSelectionRange(caret, caret);
    });
  };
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    titleCaseInput(e, (name) => {
      setNewName(name);
      if (!shortCodeTouched) setNewShortCode(suggestShortCode(name, menuItems.map((m) => m.short_code)));
    });
  const handleShortCodeChange = (code: string) => {
    setNewShortCode(code.toUpperCase());
    setShortCodeTouched(code.trim() !== ''); // clearing the field hands control back to the name
  };
  const [submitting, setSubmitting] = useState(false);
  const [addError, setAddError] = useState('');
  // Optional size variations. Medium is the base price unless a price is typed for it.
  const [sizesOn, setSizesOn] = useState(false);
  const [sizes, setSizes] = useState<SizeRow[]>(DEFAULT_SIZES);

  // Default tax rate is 5% GST (falls back to the first rate if 5% does not exist) once the store loads
  useEffect(() => {
    if (taxRates.length > 0 && !newTaxRate) {
      const defaultRate = taxRates.find((t) => t.rate_bp === 500) ?? taxRates[0];
      setNewTaxRate(defaultRate.id);
    }
  }, [taxRates, newTaxRate]);

  const handleAddItem = async () => {
    setAddError('');
    if (!newName || !newCategory || (!sizesOn && !newPrice)) {
      setAddError(sizesOn ? 'Name and category are required.' : 'Name, price and category are required.');
      return;
    }

    // With sizes, the item has no single price: each size has its own. Sizes are saved as variants priced
    // relative to a base, which is Medium's price if it is selected, otherwise the cheapest selected size.
    let basePaise = Math.round(parseFloat(newPrice) * 100);
    const variants: { name: string; price_delta_paise: number }[] = [];
    if (sizesOn) {
      const sizeProblem = firstSizeError(sizes);
      if (sizeProblem) {
        setAddError(sizeProblem);
        return;
      }
      const picked: { name: string; paise: number }[] = [];
      for (const z of sizes.filter((x) => x.on)) {
        const price = parseFloat(z.price);
        if (!Number.isFinite(price) || price <= 0) {
          setAddError(`Enter a price for ${z.name}, or untick it.`);
          return;
        }
        picked.push({ name: z.name, paise: Math.round(price * 100) });
      }
      if (picked.length === 0) {
        setAddError('Select at least one size, or turn off size variations.');
        return;
      }
      basePaise = (picked.find((z) => z.name === 'Medium') ?? picked.reduce((a, b) => (b.paise < a.paise ? b : a))).paise;
      for (const z of picked) variants.push({ name: z.name, price_delta_paise: z.paise - basePaise });
    }

    setSubmitting(true);
    try {
      await addMenuItem({
      name: toTitleCase(newName.trim()),
      short_code: newShortCode || null,
      category_id: newCategory,
      base_price_paise: basePaise,
      tax_rate_id: newTaxRate,
      tax_rate_bp: taxRates.find((t) => t.id === newTaxRate)?.rate_bp ?? 500,
      food_type: newFoodType,
      is_favorite: newFavorite,
      variants,
    });
    setAddModal(false);
    setNewName(''); setNewPrice(''); setNewCategory(''); setNewShortCode(''); setShortCodeTouched(false);
    setSizesOn(false);
    setSizes(DEFAULT_SIZES);
    setNewFavorite(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Only offer category tabs that have at least one item; empty and inactive categories are hidden.
  const visibleCategories = categories.filter(
    (c) => c.is_active !== false && menuItems.some((m) => m.category_id === c.id),
  );
  // If the selected category has no items left (e.g. its last item was deleted), show everything.
  const selectedCategory = activeCategory === 'all' || visibleCategories.some((c) => c.id === activeCategory) ? activeCategory : 'all';

  // Search is global: while a search is typed it covers every item and ignores the selected category tab.
  const query = searchQuery.trim().toLowerCase();
  const filtered = query
    ? menuItems.filter((m) => {
        // Prices are searchable in rupees ("150" or "150.50", with or without the ₹), including each size's price.
        const prices = (menuVariantPrices(m).length > 0 ? menuVariantPrices(m).map((v) => v.paise) : [m.base_price_paise])
          .flatMap((paise) => [String(paise / 100), (paise / 100).toFixed(2)]);
        const q = query.replace(/^₹\s*/, '');
        return [m.name, m.short_code, m.category_name].some((f) => (f ?? '').toLowerCase().includes(query))
          || (q !== '' && prices.some((price) => price.includes(q)));
      })
    : selectedCategory === 'all' ? menuItems : menuItems.filter((m) => m.category_id === selectedCategory);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-800">Menu Management</h1>
          <p className="text-slate-500 mt-1">{menuItems.length} items · {categories.length} categories</p>
        </div>
        <div className="flex gap-2">
          {SHOW_COMBOS && (
            <Button variant="outline" onClick={() => setComboModal(true)}>
              Combos
            </Button>
          )}
          <Button onClick={() => setAddModal(true)}>
            <Plus className="w-4 h-4" /> Add Item
          </Button>
        </div>
      </div>

      {/* Global search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setSearchQuery(''); }}
          placeholder="Search by name, code, category or price…"
          className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-300 text-sm text-slate-700 bg-white focus:outline-none focus:border-brand-500"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Category filter */}
      <div className="flex gap-2 overflow-x-auto">
        <button
          onClick={() => setActiveCategory('all')}
          className={clsx(
            'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
            selectedCategory === 'all' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
          )}
        >
          All ({menuItems.length})
        </button>
        {visibleCategories.map((cat) => {
          const count = menuItems.filter((m) => m.category_id === cat.id).length;
          return (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={clsx(
                'px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all',
                selectedCategory === cat.id ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
              )}
            >
              {cat.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Items grid (mobile cards, desktop table) */}
      <div className="space-y-3">
        {query && filtered.length === 0 && (
          <p className="text-center text-slate-400 text-sm py-12">No items match "{searchQuery.trim()}"</p>
        )}
        {/* Mobile view - compact cards */}
        <div className="md:hidden">
          <div className="grid grid-cols-1 gap-2">
            {filtered.map((item) => (
              <Card key={item.id} className="p-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex-shrink-0">
                      {item.food_type === 'veg' ? (
                        <span className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
                          <Leaf className="w-4 h-4 text-emerald-600" />
                        </span>
                      ) : item.food_type === 'non_veg' ? (
                        <span className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
                          <Drumstick className="w-4 h-4 text-red-600" />
                        </span>
                      ) : null}
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 font-semibold text-sm text-slate-800 leading-tight">
                        <span
                          title={item.is_available ? 'Available' : 'Unavailable'}
                          aria-label={item.is_available ? 'Available' : 'Unavailable'}
                          className={clsx('w-2 h-2 rounded-full shrink-0', item.is_available ? 'bg-emerald-500' : 'bg-red-400')}
                        />
                        {item.name}
                        {item.is_favorite && <Star className="w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favourite" />}
                      </p>
                      <p className="text-[10px] text-slate-500">{item.category_name}</p>
                      {menuVariantPrices(item).length > 0 && (
                        <p className="text-[10px] text-purple-600 mt-0.5">
                          {menuVariantPrices(item).map((v) => `${v.name} ${formatINR(v.paise)}`).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-2">
                    <div className="text-right">
                      <p className="font-bold text-sm text-slate-700">{menuPriceLabel(item)}</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg bg-brand-50 text-brand-600 hover:bg-brand-100"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Desktop view - table */}
        <div className="hidden md:block">
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Item</th>
                    <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Category</th>
                    <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Tax</th>
                    <th className="text-left text-sm font-medium text-slate-500 py-3 px-4">Variations</th>
                    <th className="text-right text-sm font-medium text-slate-500 py-3 px-4">Price</th>
                    <th className="text-right text-sm font-medium text-slate-500 py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {item.food_type === 'veg' ? (
                            <span className="w-4 h-4 border-2 border-emerald-500 rounded-sm flex items-center justify-center flex-shrink-0">
                              <Leaf className="w-2.5 h-2.5 text-emerald-500" />
                            </span>
                          ) : item.food_type === 'non_veg' ? (
                            <span className="w-4 h-4 border-2 border-red-500 rounded-sm flex items-center justify-center flex-shrink-0">
                              <Drumstick className="w-2.5 h-2.5 text-red-500" />
                            </span>
                          ) : null}
                          <div>
                            <p className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                              <span
                              title={item.is_available ? 'Available' : 'Unavailable'}
                              aria-label={item.is_available ? 'Available' : 'Unavailable'}
                              className={clsx('w-2 h-2 rounded-full shrink-0', item.is_available ? 'bg-emerald-500' : 'bg-red-400')}
                        />
                              {item.name}
                              {item.is_favorite && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-label="Favourite" />}
                            </p>
                            {item.short_code && <p className="text-xs text-slate-400">Code: {item.short_code}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-600">{item.category_name}</td>
                      <td className="py-3 px-4 text-sm text-slate-600">{item.tax_rate_name}</td>
                      <td className="py-3 px-4">
                        {menuVariantPrices(item).length === 0 ? (
                          <span className="text-sm text-slate-300">-</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {menuVariantPrices(item).map((v) => (
                              <span key={v.name} className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                                {v.name} <span className="text-purple-500">{formatINR(v.paise)}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-slate-700 text-right">{menuPriceLabel(item)}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>

      {/* Combos */}
      <ComboManager open={comboModal} onClose={() => setComboModal(false)} />

      {/* Delete confirmation */}
      <Modal open={!!deleteTarget} onClose={() => !deleting && setDeleteTarget(null)} title="Delete item?" size="sm">
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">{deleteTarget.name}</span> will be removed from the menu and from
              any open cart. Past orders and bills that include it are not affected.
            </p>
            {deleteError && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{deleteError}</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
              <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
                <Trash2 className="w-4 h-4" /> {deleting ? 'Deleting…' : 'Delete'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit modal */}
      <Modal open={!!editModal} onClose={() => setEditModal(null)} title={editModal ? `Edit ${editModal.name}` : ''}>
        {editModal && (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => titleCaseInput(e, setEditName)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
              />
            </div>
            {!editSizesOn && (
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Price (₹)</label>
                <input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
                />
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Category</label>
              <Dropdown
                value={editCategory}
                onChange={setEditCategory}
                placeholder="Select category"
                options={categories.map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Tax Rate</label>
              <Dropdown
                value={editTax}
                onChange={setEditTax}
                placeholder="Select tax rate"
                options={taxRates.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            <VariantListEditor
              enabled={editSizesOn}
              onToggle={() => setEditSizesOn((v) => !v)}
              rows={editVariants}
              onChange={setEditVariants}
            />
            <label className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={editFavorite}
                onChange={(e) => setEditFavorite(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-brand-600"
              />
              <span className="flex-1">
                <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> Mark as favourite
                </span>
                <span className="block text-xs text-slate-400">Favourites are listed first on the New Order screen.</span>
              </span>
            </label>
            <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
              <span className="text-sm font-medium text-slate-600">Availability</span>
              <button
                onClick={() => { toggleMenuItemAvailability(editModal.id); setEditModal({ ...editModal, is_available: !editModal.is_available }); }}
                className={clsx(
                  'relative w-12 h-6 rounded-full transition-all',
                  editModal.is_available ? 'bg-emerald-500' : 'bg-slate-300',
                )}
              >
                <span className={clsx('absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all', editModal.is_available ? 'left-6' : 'left-0.5')} />
              </button>
            </div>
            {editError && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{editError}</p>}
            <Button className="w-full" disabled={editSaving} onClick={async () => {
              if (!editModal) return;
              setEditError('');
              const name = toTitleCase(editName.trim());
              if (!name) {
                setEditError('Name is required.');
                return;
              }
              const category_id = editCategory;
              const tax_rate_id = editTax;
              const hadVariants = (editModal.variants ?? []).length > 0;

              // Work out the new prices before saving anything.
              let variantsPlan: { id?: string; name: string; paise: number }[] | null = null;
              let basePaise = Math.round(parseFloat(editPrice) * 100);
              if (editSizesOn) {
                if (editVariants.length === 0) {
                  setEditError('Add at least one variant, or turn off variants.');
                  return;
                }
                const problem = firstVariantError(editVariants);
                if (problem) {
                  setEditError(problem);
                  return;
                }
                variantsPlan = editVariants.map((r) => ({ id: r.id, name: r.name.trim(), paise: Math.round(parseFloat(r.price) * 100) }));
                // The base price is Medium's when there is one, otherwise the cheapest variant.
                basePaise = (variantsPlan.find((v) => v.name.toLowerCase() === 'medium')
                  ?? variantsPlan.reduce((a, b) => (b.paise < a.paise ? b : a))).paise;
              } else if (!Number.isFinite(basePaise) || basePaise <= 0) {
                setEditError('Enter a valid price.');
                return;
              }

              setEditSaving(true);
              try {
                if (editSizesOn || hadVariants) {
                  await updateMenuItem(editModal.id, { name, category_id, tax_rate_id, is_favorite: editFavorite });
                  await updateMenuItemVariants(editModal.id, { basePaise, variants: variantsPlan });
                } else {
                  await updateMenuItem(editModal.id, { name, base_price_paise: basePaise, category_id, tax_rate_id, is_favorite: editFavorite });
                }
                // Reload from the server so category/tax names, sizes and prices all show the latest values.
                await refreshMenuItems().catch(() => undefined);
                setEditModal(null);
              } catch (err: unknown) {
                setEditError(err instanceof Error ? err.message : 'Failed to update menu item');
              } finally {
                setEditSaving(false);
              }
            }}>
              {editSaving ? 'Saving…' : 'Save Changes'}
            </Button>
            <button
              type="button"
              disabled={editSaving}
              onClick={() => { setDeleteError(''); setDeleteTarget(editModal); setEditModal(null); }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" /> Delete Item
            </button>
          </div>
        )}
      </Modal>

      {/* Add item modal */}
      <Modal open={addModal} onClose={() => setAddModal(false)} title="Add Menu Item">
        <div className="space-y-4">
          {addError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
              {addError}
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Item Name</label>
            <input type="text" value={newName} onChange={handleNameChange} placeholder="e.g., Paneer Butter Masala" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" autoFocus />
          </div>
          <div className={clsx('grid gap-4', sizesOn ? 'grid-cols-1' : 'grid-cols-2')}>
            {!sizesOn && (
              <div>
                <label className="text-sm font-medium text-slate-600 mb-1.5 block">Price (₹, excl. GST)</label>
                <input type="number" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="250" className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Short Code</label>
              <input type="text" value={newShortCode} onChange={(e) => handleShortCodeChange(e.target.value)} placeholder="PBM" maxLength={8} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Category</label>
              <Dropdown
                value={newCategory}
                onChange={setNewCategory}
                placeholder="Select category"
                options={categories.filter((c) => c.is_active !== false).map((c) => ({ value: c.id, label: c.name }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-slate-600 mb-1.5 block">Tax Rate <span className="text-slate-400 font-normal">(optional, defaults to 5%)</span></label>
              <Dropdown
                value={newTaxRate}
                onChange={setNewTaxRate}
                placeholder="Select tax rate"
                options={taxRates.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-slate-600 mb-1.5 block">Food Type</label>
            <div className="flex gap-3">
              <button
                onClick={() => setNewFoodType('veg')}
                className={clsx('flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all', newFoodType === 'veg' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200')}
              >
                <span className="w-4 h-4 border-2 border-emerald-500 rounded-sm flex items-center justify-center">
                  <Leaf className="w-2.5 h-2.5 text-emerald-500" />
                </span>
                <span className="text-sm font-medium text-slate-700">Veg</span>
              </button>
              <button
                onClick={() => setNewFoodType('non_veg')}
                className={clsx('flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all', newFoodType === 'non_veg' ? 'border-red-500 bg-red-50' : 'border-slate-200')}
              >
                <span className="w-4 h-4 border-2 border-red-500 rounded-sm flex items-center justify-center">
                  <Drumstick className="w-2.5 h-2.5 text-red-500" />
                </span>
                <span className="text-sm font-medium text-slate-700">Non-Veg</span>
              </button>
            </div>
          </div>

          <label className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={newFavorite}
              onChange={(e) => setNewFavorite(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 accent-brand-600"
            />
            <span className="flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> Mark as favourite
              </span>
              <span className="block text-xs text-slate-400">Favourites are listed first on the New Order screen.</span>
            </span>
          </label>

          <SizeVariationsEditor enabled={sizesOn} onToggle={() => setSizesOn((v) => !v)} sizes={sizes} onChange={setSizes} />

          <Button onClick={handleAddItem} className="w-full" disabled={!newName || (!sizesOn && !newPrice) || !newCategory || submitting}>
            {submitting ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto" />
            ) : (
              <>
                <Plus className="w-4 h-4" /> Add Item
              </>
            )}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

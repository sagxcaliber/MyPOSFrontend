import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDownToLine, Boxes, Check, CheckCircle2, ChefHat,
  ClipboardCheck, History, Loader2, Plus, RefreshCw, Search, Settings2, X,
} from 'lucide-react';
import { ApiError, inventory, type InventoryImportPreview, type InventoryItem, type InventoryRecipe, type InventorySop } from '../api';
import { useStore } from '../store/useStore';
import { Button, Card, Modal } from '../components/ui';

type Tab = 'stock' | 'recipes' | 'sops' | 'history';

function messageFor(error: unknown): string {
  if (error instanceof ApiError && error.raw && typeof error.raw === 'object' && 'detail' in error.raw) {
    const detail = (error.raw as { detail: unknown }).detail;
    if (detail && typeof detail === 'object' && 'message' in detail) {
      const item = detail as { message: string; recipes?: string[]; opening_counts?: string[] };
      const gaps = [
        item.recipes?.length ? `Recipes needed: ${item.recipes.join(', ')}` : '',
        item.opening_counts?.length ? `Opening counts needed: ${item.opening_counts.join(', ')}` : '',
      ].filter(Boolean);
      return [item.message, ...gaps].join(' ');
    }
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600';

export function InventoryManagement() {
  const { menuItems, role } = useStore();
  const canManage = role === 'owner' || role === 'manager';
  const [tab, setTab] = useState<Tab>('stock');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [recipes, setRecipes] = useState<InventoryRecipe[]>([]);
  const [sops, setSops] = useState<InventorySop[]>([]);
  const [runs, setRuns] = useState<{ id: string; sop_id: string; sop_name: string; business_date: string; completed_at: string | null; total_steps: number; done_steps: number }[]>([]);
  const [movements, setMovements] = useState<{ id: string; inventory_item_name: string; base_unit: string; movement_type: string; quantity_delta: number; reason: string | null; created_at: string }[]>([]);
  const [deductionsEnabled, setDeductionsEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [query, setQuery] = useState('');
  const [itemModal, setItemModal] = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [countTarget, setCountTarget] = useState<InventoryItem | null>(null);
  const [sopModal, setSopModal] = useState(false);
  const [activeRun, setActiveRun] = useState<{
    id: string; sop_name: string; steps: { step_id: string; step_order: number; instruction: string; is_done: boolean; note: string | null }[];
  } | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [itemResult, recipeResult, sopResult, runResult, moveResult, settingsResult] = await Promise.all([
        inventory.listItems(), inventory.listRecipes(), inventory.listSops(), inventory.listSopRuns(),
        inventory.listMovements(), inventory.getSettings(),
      ]);
      setItems(itemResult.items);
      setRecipes(recipeResult.items);
      setSops(sopResult.items);
      setRuns(runResult.items);
      setMovements(moveResult.items);
      setDeductionsEnabled(settingsResult.kot_deductions_enabled);
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const filteredItems = useMemo(() => {
    const search = query.trim().toLowerCase();
    return search ? items.filter((item) => [item.name, item.sku, item.category].some((value) => value?.toLowerCase().includes(search))) : items;
  }, [items, query]);
  const lowCount = items.filter((item) => item.low_stock).length;
  const openingCount = items.filter((item) => item.opening_counted).length;
  const recipeTargetCount = menuItems.reduce((total, item) => total + 1 + (item.variants?.filter((variant) => variant.is_active).length ?? 0), 0);
  const recipeMappedCount = useMemo(() => {
    const keys = new Set(recipes.map((recipe) => `${recipe.menu_item_id}:${recipe.variant_id ?? ''}`));
    return menuItems.reduce((total, item) => total + (keys.has(`${item.id}:`) ? 1 : 0)
      + (item.variants?.filter((variant) => variant.is_active && keys.has(`${item.id}:${variant.id}`)).length ?? 0), 0);
  }, [menuItems, recipes]);

  const clearNotice = () => { setError(''); setSuccess(''); };
  const handleCount = async (quantity: number, note: string) => {
    if (!countTarget) return;
    setSaving(true); clearNotice();
    try {
      await inventory.recordOpeningCount({ inventory_item_id: countTarget.id, counted_quantity: quantity, note });
      setCountTarget(null);
      setSuccess(`Opening count saved for ${countTarget.name}.`);
      await refresh();
    } catch (err) { setError(messageFor(err)); }
    finally { setSaving(false); }
  };

  const handleToggleDeductions = async () => {
    setSaving(true); clearNotice();
    try {
      const result = await inventory.updateSettings(!deductionsEnabled);
      setDeductionsEnabled(result.kot_deductions_enabled);
      setSuccess(result.kot_deductions_enabled ? 'KOT stock deductions are enabled for this outlet.' : 'KOT stock deductions are paused.');
    } catch (err) { setError(messageFor(err)); }
    finally { setSaving(false); }
  };

  const startRun = async (sopId: string) => {
    setSaving(true); clearNotice();
    try {
      const run = await inventory.startSopRun(sopId);
      setActiveRun({ id: run.id, sop_name: run.sop_name, steps: run.steps });
      await refresh();
    } catch (err) { setError(messageFor(err)); }
    finally { setSaving(false); }
  };

  const openRun = async (runId: string) => {
    try {
      const run = await inventory.getSopRun(runId);
      setActiveRun({ id: run.id, sop_name: run.sop_name, steps: run.steps });
    } catch (err) { setError(messageFor(err)); }
  };

  const updateStep = async (stepId: string, done: boolean) => {
    if (!activeRun) return;
    setSaving(true);
    try {
      await inventory.updateSopStep(activeRun.id, stepId, { is_done: done });
      setActiveRun({ ...activeRun, steps: activeRun.steps.map((step) => step.step_id === stepId ? { ...step, is_done: done } : step) });
      await refresh();
    } catch (err) { setError(messageFor(err)); }
    finally { setSaving(false); }
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'stock', label: 'Stock', icon: <Boxes className="h-4 w-4" /> },
    ...(canManage ? [{ id: 'recipes' as const, label: 'Recipes', icon: <ChefHat className="h-4 w-4" /> }] : []),
    { id: 'sops', label: 'SOPs', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'history', label: 'History', icon: <History className="h-4 w-4" /> },
  ];

  return (
    <div className="h-full overflow-y-auto p-3 pb-24 sm:p-5 md:p-6">
      <div className="mx-auto max-w-7xl space-y-4 md:space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-brand-700"><Boxes className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-wider">Operations</span></div>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">Inventory</h1>
            <p className="mt-1 text-sm text-slate-500">Set up ingredients, opening stock, recipes, and daily SOP checks.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </header>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Summary label="Inventory items" value={String(items.length)} icon={<Boxes className="h-4 w-4" />} />
          <Summary label="Low stock" value={String(lowCount)} icon={<AlertTriangle className="h-4 w-4" />} tone={lowCount ? 'amber' : 'slate'} />
          <Summary label="Opening counts" value={`${openingCount}/${items.length}`} icon={<ArrowDownToLine className="h-4 w-4" />} />
          <Summary label="Recipes mapped" value={`${recipeMappedCount}/${recipeTargetCount}`} icon={<ChefHat className="h-4 w-4" />} />
        </div>

        {canManage && <Card className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className={`mt-0.5 rounded-lg p-2 ${deductionsEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}><Settings2 className="h-4 w-4" /></div>
            <div>
              <p className="text-sm font-semibold text-slate-800">KOT stock deductions <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${deductionsEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{deductionsEnabled ? 'On' : 'Off'}</span></p>
              <p className="mt-0.5 text-xs text-slate-500">Deduct mapped ingredients when a kitchen ticket is sent. Enable after every sellable recipe and opening count is set.</p>
            </div>
          </div>
          <Button size="sm" variant={deductionsEnabled ? 'outline' : 'primary'} onClick={() => void handleToggleDeductions()} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{deductionsEnabled ? 'Pause deductions' : 'Enable deductions'}
          </Button>
        </Card>}

        {(error || success) && (
          <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
            {error ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span className="min-w-0 flex-1">{error || success}</span>
            <button className="p-0.5 opacity-70" onClick={clearNotice} aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        )}

        <div className="border-b border-slate-200">
          <div className="flex gap-1 overflow-x-auto">
            {tabs.map((item) => (
              <button key={item.id} onClick={() => setTab(item.id)} className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${tab === item.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                {item.icon}{item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading inventory…</div>
        ) : tab === 'stock' ? (
          <StockTab canManage={canManage} items={filteredItems} query={query} setQuery={setQuery} onAdd={() => { setEditingItem(null); setItemModal(true); }} onImport={() => setImportModal(true)} onEdit={(item) => { setEditingItem(item); setItemModal(true); }} onCount={setCountTarget} />
        ) : tab === 'recipes' ? (
          <RecipesTab menuItems={menuItems} ingredients={items.filter((item) => item.is_active)} recipes={recipes} onSaved={refresh} setError={setError} setSuccess={setSuccess} />
        ) : tab === 'sops' ? (
          <SopsTab canManage={canManage} sops={sops} runs={runs} activeRun={activeRun} saving={saving} onAdd={() => setSopModal(true)} onStart={startRun} onOpenRun={openRun} onUpdateStep={updateStep} />
        ) : (
          <HistoryTab movements={movements} />
        )}
      </div>

      <ItemModal open={itemModal} item={editingItem} saving={saving} onClose={() => setItemModal(false)} onSave={async (values) => {
        setSaving(true); clearNotice();
        try {
          if (editingItem) await inventory.updateItem(editingItem.id, values);
          else await inventory.createItem(values);
          setItemModal(false); setSuccess(editingItem ? 'Inventory item updated.' : 'Inventory item added.'); await refresh();
        } catch (err) { setError(messageFor(err)); }
        finally { setSaving(false); }
      }} />
      <InventoryImportModal open={importModal} saving={saving} onClose={() => setImportModal(false)} onSave={async (csvText) => {
        setSaving(true); clearNotice();
        try {
          const result = await inventory.importItems(csvText);
          setImportModal(false); setSuccess(`${result.imported} inventory item${result.imported === 1 ? '' : 's'} imported.`); await refresh();
        } catch (err) { setError(messageFor(err)); }
        finally { setSaving(false); }
      }} />
      <OpeningCountModal item={countTarget} saving={saving} onClose={() => setCountTarget(null)} onSave={handleCount} />
      <SopModal open={sopModal} menuItems={menuItems} saving={saving} onClose={() => setSopModal(false)} onSave={async (values) => {
        setSaving(true); clearNotice();
        try { await inventory.createSop(values); setSopModal(false); setSuccess('SOP checklist created.'); await refresh(); }
        catch (err) { setError(messageFor(err)); }
        finally { setSaving(false); }
      }} />
    </div>
  );
}

function Summary({ label, value, icon, tone = 'brand' }: { label: string; value: string; icon: React.ReactNode; tone?: 'brand' | 'amber' | 'slate' }) {
  const color = tone === 'amber' ? 'bg-amber-50 text-amber-700' : tone === 'slate' ? 'bg-slate-100 text-slate-600' : 'bg-brand-50 text-brand-700';
  return <Card className="flex items-center gap-2.5 p-3"><div className={`rounded-lg p-2 ${color}`}>{icon}</div><div className="min-w-0"><p className="text-lg font-bold leading-5 text-slate-900">{value}</p><p className="mt-1 truncate text-[11px] text-slate-500">{label}</p></div></Card>;
}

function StockTab({ canManage, items, query, setQuery, onAdd, onImport, onEdit, onCount }: {
  canManage: boolean; items: InventoryItem[]; query: string; setQuery: (value: string) => void; onAdd: () => void; onImport: () => void;
  onEdit: (item: InventoryItem) => void; onCount: (item: InventoryItem) => void;
}) {
  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="relative min-w-[180px] flex-1 sm:max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${inputClass} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ingredients" /></div>
      {canManage && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={onImport}>Import CSV</Button><Button size="sm" onClick={onAdd}><Plus className="h-4 w-4" /> Add item</Button></div>}
    </div>
    {items.length === 0 ? <Empty title="No inventory items yet" body="Add your ingredients and supplies to start tracking stock." action={canManage ? <Button size="sm" onClick={onAdd}><Plus className="h-4 w-4" /> Add first item</Button> : undefined} /> : (
      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,2fr)_1fr_1fr_1.2fr_auto] gap-3 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 sm:grid"><span>Item</span><span>On hand</span><span>Reorder at</span><span>Opening count</span><span /></div>
        <div className="divide-y divide-slate-100">
          {items.map((item) => <div key={item.id} className="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_1.2fr_auto] sm:items-center sm:gap-3 sm:px-4">
            <div className="min-w-0"><div className="flex items-center gap-2"><p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>{item.low_stock && <span title="At or below reorder level" className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">Low</span>}</div><p className="truncate text-xs text-slate-500">{item.category}{item.sku ? ` · ${item.sku}` : ''} · {item.base_unit}</p></div>
            <div className="flex items-baseline justify-between text-sm sm:block"><span className="text-[11px] text-slate-500 sm:hidden">On hand </span><strong className={item.low_stock ? 'text-amber-700' : 'text-slate-800'}>{Number(item.stock_on_hand ?? 0).toLocaleString(undefined, { maximumFractionDigits: 3 })} <span className="text-xs font-normal text-slate-500">{item.base_unit}</span></strong></div>
            <div className="flex justify-between text-sm text-slate-600 sm:block"><span className="text-[11px] text-slate-500 sm:hidden">Reorder at </span>{Number(item.reorder_level).toLocaleString(undefined, { maximumFractionDigits: 3 })} {item.base_unit}</div>
            <div className="flex justify-between sm:block"><span className="text-[11px] text-slate-500 sm:hidden">Opening stock </span>{item.opening_counted ? <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Check className="h-3.5 w-3.5" /> Counted</span> : canManage ? <Button variant="outline" size="sm" onClick={() => onCount(item)}>Enter count</Button> : <span className="text-xs text-slate-400">Not counted</span>}</div>
            {canManage && <button className="justify-self-start rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:justify-self-end" onClick={() => onEdit(item)}>Edit</button>}
          </div>)}
        </div>
      </Card>
    )}
  </section>;
}

function RecipesTab({ menuItems, ingredients, recipes, onSaved, setError, setSuccess }: {
  menuItems: { id: string; name: string; variants?: { id: string; name: string; is_active: boolean }[] }[];
  ingredients: InventoryItem[]; recipes: InventoryRecipe[]; onSaved: () => Promise<void>;
  setError: (value: string) => void; setSuccess: (value: string) => void;
}) {
  const targets = useMemo(() => menuItems.flatMap((item) => [
    { itemId: item.id, itemName: item.name, variantId: null as string | null, variantName: null as string | null },
    ...(item.variants ?? []).filter((variant) => variant.is_active).map((variant) => ({ itemId: item.id, itemName: item.name, variantId: variant.id, variantName: variant.name })),
  ]), [menuItems]);
  const [selectedKey, setSelectedKey] = useState('');
  const [lines, setLines] = useState<{ inventory_item_id: string; quantity: string }[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (!selectedKey && targets.length) setSelectedKey(`${targets[0].itemId}:`); }, [selectedKey, targets]);
  const selected = targets.find((target) => `${target.itemId}:${target.variantId ?? ''}` === selectedKey);
  useEffect(() => {
    const recipeLines = selected ? recipes.filter((recipe) => recipe.menu_item_id === selected.itemId && recipe.variant_id === selected.variantId) : [];
    setLines(recipeLines.map((line) => ({ inventory_item_id: line.inventory_item_id, quantity: String(line.quantity) })));
  }, [selectedKey, recipes, selected?.itemId, selected?.variantId]);
  const mappedTargets = useMemo(() => new Set(recipes.map((recipe) => `${recipe.menu_item_id}:${recipe.variant_id ?? ''}`)), [recipes]);

  const save = async () => {
    if (!selected) return;
    if (!lines.length || lines.some((line) => !line.inventory_item_id || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0)) {
      setError('Add at least one ingredient with a quantity greater than zero.'); return;
    }
    setSaving(true); setError('');
    try {
      await inventory.replaceRecipe(selected.itemId, { variant_id: selected.variantId, lines: lines.map((line) => ({ inventory_item_id: line.inventory_item_id, quantity: Number(line.quantity) })) });
      setSuccess(`Recipe saved for ${selected.itemName}${selected.variantName ? ` · ${selected.variantName}` : ''}.`);
      await onSaved();
    } catch (err) { setError(messageFor(err)); }
    finally { setSaving(false); }
  };

  if (!targets.length) return <Empty title="Add menu items first" body="Menu items and their variants appear here for recipe mapping." />;
  return <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
    <Card className="p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-800">Recipe mapping</h2><p className="mt-1 text-xs text-slate-500">Enter ingredient quantities for one serving, in each ingredient's base unit.</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{mappedTargets.size}/{targets.length} mapped</span></div>
      <label className="mt-4 block"><span className={labelClass}>Menu item or variant</span><select className={inputClass} value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)}>{targets.map((target) => <option key={`${target.itemId}:${target.variantId ?? ''}`} value={`${target.itemId}:${target.variantId ?? ''}`}>{target.itemName}{target.variantName ? ` · ${target.variantName}` : ''}{mappedTargets.has(`${target.itemId}:${target.variantId ?? ''}`) ? ' ✓' : ' · needs recipe'}</option>)}</select></label>
      <div className="mt-4 space-y-2">
        {lines.map((line, index) => <div key={`${selectedKey}-${index}`} className="grid grid-cols-[minmax(0,1fr)_86px_36px] gap-2">
          <select className={inputClass} value={line.inventory_item_id} onChange={(e) => setLines(lines.map((value, i) => i === index ? { ...value, inventory_item_id: e.target.value } : value))} aria-label="Ingredient">
            <option value="">Choose ingredient</option>{ingredients.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.base_unit})</option>)}
          </select>
          <input className={inputClass} type="number" min="0.0001" step="any" inputMode="decimal" placeholder="Qty" value={line.quantity} onChange={(e) => setLines(lines.map((value, i) => i === index ? { ...value, quantity: e.target.value } : value))} aria-label="Ingredient quantity" />
          <button onClick={() => setLines(lines.filter((_, i) => i !== index))} className="flex items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove ingredient"><X className="h-4 w-4" /></button>
        </div>)}
        {ingredients.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Add inventory items before mapping recipes.</p>}
        <div className="flex flex-wrap gap-2 pt-1"><Button variant="outline" size="sm" onClick={() => setLines([...lines, { inventory_item_id: '', quantity: '' }])} disabled={!ingredients.length}><Plus className="h-4 w-4" /> Add ingredient</Button><Button size="sm" onClick={() => void save()} disabled={saving || !ingredients.length}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save recipe</Button></div>
      </div>
    </Card>
    <Card className="p-3 sm:p-4"><h2 className="text-sm font-bold text-slate-800">Mapping checklist</h2><p className="mt-1 text-xs text-slate-500">Every active menu item and variant needs a recipe before KOT deductions can be enabled.</p><div className="mt-3 max-h-80 space-y-1 overflow-y-auto">{targets.map((target) => { const key = `${target.itemId}:${target.variantId ?? ''}`; const mapped = mappedTargets.has(key); return <button key={key} onClick={() => setSelectedKey(key)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs ${selectedKey === key ? 'bg-brand-50 text-brand-800' : 'hover:bg-slate-50 text-slate-700'}`}><span className="min-w-0 truncate">{target.itemName}{target.variantName ? ` · ${target.variantName}` : ''}</span>{mapped ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <span className="shrink-0 text-amber-700">Needed</span>}</button>; })}</div></Card>
  </div>;
}

function SopsTab({ canManage, sops, runs, activeRun, saving, onAdd, onStart, onOpenRun, onUpdateStep }: {
  canManage: boolean;
  sops: InventorySop[]; runs: { id: string; sop_name: string; completed_at: string | null; total_steps: number; done_steps: number }[];
  activeRun: { id: string; sop_name: string; steps: { step_id: string; step_order: number; instruction: string; is_done: boolean }[] } | null;
  saving: boolean; onAdd: () => void; onStart: (id: string) => void;
  onOpenRun: (id: string) => void; onUpdateStep: (id: string, done: boolean) => void;
}) {
  return <div className="grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,.9fr)]">
    <Card className="p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-800">Standard operating procedures</h2><p className="mt-1 text-xs text-slate-500">Create repeatable opening, prep, storage, and cleaning checklists.</p></div>{canManage && <Button size="sm" onClick={onAdd}><Plus className="h-4 w-4" /> New SOP</Button>}</div>
      {sops.length === 0 ? <div className="py-8"><Empty title="No SOPs yet" body="Add a checklist to guide consistent daily prep and handling." action={canManage ? <Button size="sm" onClick={onAdd}><Plus className="h-4 w-4" /> Create SOP</Button> : undefined} /></div> : <div className="mt-3 divide-y divide-slate-100">{sops.map((sop) => <div key={sop.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{sop.name}</p><p className="mt-0.5 text-xs text-slate-500">{sop.station} · {sop.steps.length} checks{sop.menu_item_name ? ` · ${sop.menu_item_name}` : ''}</p></div><Button variant="outline" size="sm" onClick={() => onStart(sop.id)} disabled={saving}><ClipboardCheck className="h-4 w-4" /> Start</Button></div>)}</div>}
    </Card>
    <div className="space-y-3">
      {activeRun && <Card className="p-3 sm:p-4"><div className="mb-2 flex items-center justify-between gap-2"><div><h2 className="text-sm font-bold text-slate-800">{activeRun.sop_name}</h2><p className="text-xs text-slate-500">Today’s checklist</p></div><span className="text-xs font-semibold text-slate-500">{activeRun.steps.filter((step) => step.is_done).length}/{activeRun.steps.length}</span></div><div className="space-y-1">{activeRun.steps.map((step) => <label key={step.step_id} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-slate-50"><input type="checkbox" checked={step.is_done} disabled={saving} onChange={(e) => onUpdateStep(step.step_id, e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" /><span className={`text-sm ${step.is_done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{step.instruction}</span></label>)}</div></Card>}
      <Card className="p-3 sm:p-4"><h2 className="text-sm font-bold text-slate-800">Today’s checklist runs</h2><div className="mt-2 space-y-1">{runs.length ? runs.map((run) => <button key={run.id} onClick={() => onOpenRun(run.id)} className="flex w-full items-center justify-between gap-2 rounded-lg p-2 text-left hover:bg-slate-50"><span className="min-w-0 truncate text-xs font-medium text-slate-700">{run.sop_name}</span><span className={`shrink-0 text-xs ${run.completed_at ? 'text-emerald-700' : 'text-slate-500'}`}>{run.done_steps}/{run.total_steps}</span></button>) : <p className="py-3 text-xs text-slate-500">No checklist started today.</p>}</div></Card>
    </div>
  </div>;
}

function HistoryTab({ movements }: { movements: { id: string; inventory_item_name: string; base_unit: string; movement_type: string; quantity_delta: number; reason: string | null; created_at: string }[] }) {
  if (!movements.length) return <Empty title="No stock movements yet" body="Opening counts and future POS deductions will appear here." />;
  return <Card className="overflow-hidden"><div className="border-b border-slate-100 px-3 py-3 sm:px-4"><h2 className="text-sm font-bold text-slate-800">Recent stock movements</h2><p className="mt-0.5 text-xs text-slate-500">New records are appended to the inventory ledger.</p></div><div className="divide-y divide-slate-100">{movements.map((movement) => <div key={movement.id} className="flex items-center justify-between gap-3 px-3 py-3 sm:px-4"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{movement.inventory_item_name}</p><p className="truncate text-xs text-slate-500">{movement.movement_type.replaceAll('_', ' ')}{movement.reason ? ` · ${movement.reason}` : ''} · {new Date(movement.created_at).toLocaleString()}</p></div><strong className={`shrink-0 text-sm ${movement.quantity_delta < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{movement.quantity_delta > 0 ? '+' : ''}{Number(movement.quantity_delta).toLocaleString(undefined, { maximumFractionDigits: 3 })} {movement.base_unit}</strong></div>)}</div></Card>;
}

function ItemModal({ open, item, saving, onClose, onSave }: {
  open: boolean; item: InventoryItem | null; saving: boolean; onClose: () => void;
  onSave: (values: { name: string; sku: string | null; category: string; base_unit: string; reorder_level: number; conversions: { unit_name: string; to_base_factor: number }[] }) => void;
}) {
  const [name, setName] = useState(''); const [sku, setSku] = useState(''); const [category, setCategory] = useState('General');
  const [unit, setUnit] = useState('g'); const [reorder, setReorder] = useState(''); const [purchaseUnit, setPurchaseUnit] = useState(''); const [purchaseFactor, setPurchaseFactor] = useState('');
  const [formError, setFormError] = useState('');
  useEffect(() => {
    setName(item?.name ?? ''); setSku(item?.sku ?? ''); setCategory(item?.category ?? 'General'); setUnit(item?.base_unit ?? 'g');
    setReorder(item ? String(item.reorder_level) : '');
    const conversion = item?.conversions?.find((value) => value.unit_name.toLowerCase() !== item.base_unit.toLowerCase());
    setPurchaseUnit(conversion?.unit_name ?? ''); setPurchaseFactor(conversion ? String(conversion.to_base_factor) : ''); setFormError('');
  }, [item, open]);
  const submit = () => {
    if (!name.trim() || !category.trim() || !unit.trim()) { setFormError('Name, category, and base unit are required.'); return; }
    const conversions: { unit_name: string; to_base_factor: number }[] = [];
    if (purchaseUnit.trim()) {
      const factor = Number(purchaseFactor);
      if (!Number.isFinite(factor) || factor <= 0) { setFormError('Enter how many base units are in one purchase unit.'); return; }
      conversions.push({ unit_name: purchaseUnit.trim(), to_base_factor: factor });
    }
    onSave({ name: name.trim(), sku: sku.trim() || null, category: category.trim(), base_unit: unit.trim(), reorder_level: Math.max(0, Number(reorder) || 0), conversions });
  };
  return <Modal open={open} onClose={onClose} title={item ? 'Edit inventory item' : 'Add inventory item'}>
    <div className="space-y-3">
      <Field label="Ingredient or supply name"><input className={inputClass} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Basmati rice" /></Field>
      <div className="grid grid-cols-2 gap-2"><Field label="Category"><input className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Grains" /></Field><Field label="SKU (optional)"><input className={inputClass} value={sku} onChange={(e) => setSku(e.target.value)} placeholder="RICE-01" /></Field></div>
      <div className="grid grid-cols-2 gap-2"><Field label="Base unit"><input className={inputClass} value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="g, ml, pcs" /></Field><Field label="Low stock warning at"><input className={inputClass} type="number" min="0" step="any" inputMode="decimal" value={reorder} onChange={(e) => setReorder(e.target.value)} placeholder="0" /></Field></div>
      <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-700">Purchase unit conversion <span className="font-normal text-slate-500">(optional)</span></p><p className="mt-0.5 text-[11px] text-slate-500">How many base units are in one bag, case, bottle, etc. Example: 1 bag = 25,000 g.</p><div className="mt-2 grid grid-cols-[1fr_100px] gap-2"><input className={inputClass} value={purchaseUnit} onChange={(e) => setPurchaseUnit(e.target.value)} placeholder="Purchase unit (bag)" /><input className={inputClass} type="number" min="0" step="any" value={purchaseFactor} onChange={(e) => setPurchaseFactor(e.target.value)} placeholder={`× ${unit || 'unit'}`} aria-label="Base units per purchase unit" /></div></div>
      {formError && <p className="text-xs text-red-600">{formError}</p>}
      <div className="flex justify-end gap-2 pt-1"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save item</Button></div>
    </div>
  </Modal>;
}

function InventoryImportModal({ open, saving, onClose, onSave }: {
  open: boolean; saving: boolean; onClose: () => void; onSave: (csvText: string) => void;
}) {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<InventoryImportPreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (open) { setCsvText(''); setFileName(''); setPreview(null); setChecking(false); setError(''); } }, [open]);
  const chooseFile = async (file?: File) => {
    if (!file) return;
    setError(''); setPreview(null); setFileName(file.name);
    try { setCsvText(await file.text()); }
    catch { setError('Could not read that file. Choose a UTF-8 CSV file.'); }
  };
  const check = async () => {
    if (!csvText.trim()) { setError('Choose a CSV file first.'); return; }
    setChecking(true); setError('');
    try { setPreview(await inventory.previewImport(csvText)); }
    catch (err) { setError(messageFor(err)); }
    finally { setChecking(false); }
  };
  const downloadTemplate = () => {
    const content = 'name,sku,category,base_unit,reorder_level,purchase_unit,purchase_to_base\nBasmati Rice,RICE-01,Grains,g,5000,bag,25000\nCooking Oil,OIL-01,Pantry,ml,3000,can,15000\n';
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'inventory-template.csv'; anchor.click(); URL.revokeObjectURL(url);
  };
  return <Modal open={open} onClose={onClose} title="Import inventory items" size="lg">
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="max-w-xl text-xs text-slate-500">Upload a CSV with <strong>name</strong> and <strong>base_unit</strong>. SKU, category, reorder level, and purchase unit conversion are optional.</p><button className="text-xs font-semibold text-brand-700 hover:underline" onClick={downloadTemplate}>Download template</button></div>
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center hover:border-brand-400 hover:bg-brand-50/40"><input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void chooseFile(e.target.files?.[0])} /><span className="text-sm font-semibold text-slate-700">{fileName || 'Choose a CSV file'}</span><span className="mt-1 text-xs text-slate-500">The preview checks duplicate names and SKUs before saving.</span></label>
      {csvText && <div className="flex justify-end"><Button variant="outline" size="sm" onClick={() => void check()} disabled={checking}>{checking ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Preview import</Button></div>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {preview && <div className="rounded-xl border border-slate-200">
        <div className={`flex items-center justify-between gap-2 rounded-t-xl px-3 py-2 text-xs font-semibold ${preview.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}><span>{preview.valid ? `${preview.row_count} rows ready to import` : `${preview.errors.length} issue${preview.errors.length === 1 ? '' : 's'} found · nothing will be saved`}</span><span>{preview.valid ? 'All clear' : 'Fix CSV'}</span></div>
        {preview.errors.length > 0 && <ul className="max-h-32 space-y-1 overflow-y-auto border-b border-slate-100 px-3 py-2 text-xs text-red-700">{preview.errors.map((issue, index) => <li key={`${issue.row}-${index}`}>Row {issue.row} ({issue.name}): {issue.errors.join('; ')}</li>)}</ul>}
        <div className="max-h-40 overflow-auto"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-white text-slate-500"><tr><th className="px-3 py-2">Item</th><th className="px-3 py-2">Base unit</th><th className="px-3 py-2">Reorder at</th><th className="px-3 py-2">Purchase unit</th></tr></thead><tbody className="divide-y divide-slate-100">{preview.items.slice(0, 8).map((item) => <tr key={item.row}><td className="px-3 py-2 font-medium text-slate-800">{item.name}</td><td className="px-3 py-2 text-slate-600">{item.base_unit}</td><td className="px-3 py-2 text-slate-600">{item.reorder_level}</td><td className="px-3 py-2 text-slate-600">{item.purchase_unit ? `${item.purchase_unit} × ${item.purchase_to_base}` : '—'}</td></tr>)}</tbody></table></div>
      </div>}
      <div className="flex justify-end gap-2 pt-1"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onSave(csvText)} disabled={saving || !preview?.valid}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Import {preview?.valid ? preview.row_count : ''} items</Button></div>
    </div>
  </Modal>;
}

function OpeningCountModal({ item, saving, onClose, onSave }: { item: InventoryItem | null; saving: boolean; onClose: () => void; onSave: (quantity: number, note: string) => void }) {
  const [quantity, setQuantity] = useState(''); const [note, setNote] = useState(''); const [formError, setFormError] = useState('');
  useEffect(() => { setQuantity(''); setNote(''); setFormError(''); }, [item]);
  const submit = () => { const value = Number(quantity); if (quantity.trim() === '' || !Number.isFinite(value) || value < 0) { setFormError('Enter a stock count of zero or more.'); return; } onSave(value, note.trim()); };
  return <Modal open={!!item} onClose={onClose} title={`Opening count${item ? ` · ${item.name}` : ''}`} size="sm">
    <div className="space-y-3"><p className="text-xs text-slate-500">Count what is physically available at this outlet. Enter zero if none is on hand.</p><Field label={`Count (${item?.base_unit ?? ''})`}><input className={inputClass} type="number" min="0" step="any" inputMode="decimal" autoFocus value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" /></Field><Field label="Note (optional)"><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opening stock count" /></Field>{formError && <p className="text-xs text-red-600">{formError}</p>}<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save count</Button></div></div>
  </Modal>;
}

function SopModal({ open, menuItems, saving, onClose, onSave }: {
  open: boolean; menuItems: { id: string; name: string }[]; saving: boolean; onClose: () => void;
  onSave: (values: { name: string; description: string; station: string; menu_item_id: string | null; steps: string[] }) => void;
}) {
  const [name, setName] = useState(''); const [station, setStation] = useState('General'); const [description, setDescription] = useState(''); const [menuItemId, setMenuItemId] = useState(''); const [stepsText, setStepsText] = useState(''); const [formError, setFormError] = useState('');
  useEffect(() => { if (open) { setName(''); setStation('General'); setDescription(''); setMenuItemId(''); setStepsText(''); setFormError(''); } }, [open]);
  const submit = () => { const steps = stepsText.split('\n').map((line) => line.trim()).filter(Boolean); if (!name.trim() || !steps.length) { setFormError('Add a checklist name and at least one step.'); return; } onSave({ name: name.trim(), station: station.trim() || 'General', description: description.trim(), menu_item_id: menuItemId || null, steps }); };
  return <Modal open={open} onClose={onClose} title="Create SOP checklist" size="lg">
    <div className="space-y-3"><div className="grid gap-2 sm:grid-cols-2"><Field label="Checklist name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Opening prep" /></Field><Field label="Station"><input className={inputClass} value={station} onChange={(e) => setStation(e.target.value)} placeholder="Kitchen" /></Field></div><Field label="Description (optional)"><input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Daily checks before service" /></Field><Field label="Menu item link (optional)"><select className={inputClass} value={menuItemId} onChange={(e) => setMenuItemId(e.target.value)}><option value="">General checklist</option>{menuItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Checklist steps · one per line"><textarea className={`${inputClass} min-h-32 resize-y`} value={stepsText} onChange={(e) => setStepsText(e.target.value)} placeholder={'Wash hands and sanitize station\nCheck ingredient temperatures\nLabel and date prepared stock'} /></Field>{formError && <p className="text-xs text-red-600">{formError}</p>}<div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Save checklist</Button></div></div>
  </Modal>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className={labelClass}>{label}</span>{children}</label>; }
function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) { return <div className="flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center"><div className="mb-3 rounded-xl bg-slate-100 p-3 text-slate-500"><Boxes className="h-5 w-5" /></div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 max-w-sm text-xs text-slate-500">{body}</p>{action && <div className="mt-4">{action}</div>}</div>; }

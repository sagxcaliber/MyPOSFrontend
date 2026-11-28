import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Pencil, Minus } from 'lucide-react';
import { Modal, Button, Dropdown } from './ui';
import { useStore } from '../store/useStore';
import { combos as combosApi } from '../api/index';
import { ApiError } from '../api/client';
import type { Combo } from '../types';

interface Row {
  menu_item_id: string;
  variant_id: string | null;
  quantity: number;
}

/** Create, edit and delete combos (named bundles of menu items). */
export function ComboManager({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { menuItems, refreshCombos } = useStore();
  const [list, setList] = useState<Combo[]>([]);
  const [editing, setEditing] = useState<Combo | 'new' | null>(null);
  const [name, setName] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [pickItem, setPickItem] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const itemById = useMemo(() => Object.fromEntries(menuItems.map((m) => [m.id, m])), [menuItems]);

  const load = async () => {
    const res = await combosApi.list(true);
    setList(res.data);
  };

  useEffect(() => {
    if (open) {
      setEditing(null);
      setError('');
      load().catch(() => setError('Could not load combos.'));
    }
  }, [open]);

  const startEdit = (c: Combo | 'new') => {
    setEditing(c);
    setName(c === 'new' ? '' : c.name);
    setRows(c === 'new' ? [] : c.items.map((i) => ({ ...i })));
    setPickItem('');
    setError('');
  };

  const addRow = (itemId: string) => {
    if (!itemId || rows.some((r) => r.menu_item_id === itemId && r.variant_id === null)) return;
    setRows([...rows, { menu_item_id: itemId, variant_id: null, quantity: 1 }]);
    setPickItem('');
  };

  const setQty = (idx: number, q: number) =>
    setRows(rows.map((r, i) => (i === idx ? { ...r, quantity: Math.max(1, q) } : r)));

  const save = async () => {
    if (!name.trim()) return setError('Enter a combo name.');
    if (rows.length === 0) return setError('Add at least one item.');
    setSaving(true);
    setError('');
    try {
      const body = { name: name.trim(), items: rows };
      if (editing === 'new') await combosApi.create(body);
      else if (editing) await combosApi.update(editing.id, body);
      await Promise.all([load(), refreshCombos()]);
      setEditing(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not save the combo.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: Combo) => {
    if (!window.confirm(`Delete combo "${c.name}"? Past orders are not affected.`)) return;
    try {
      await combosApi.remove(c.id);
      await Promise.all([load(), refreshCombos()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not delete the combo.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? (editing === 'new' ? 'New Combo' : 'Edit Combo') : 'Combos'}>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {!editing ? (
        <div className="space-y-3">
          {list.length === 0 && <p className="text-sm text-slate-400">No combos yet.</p>}
          {list.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-800 truncate">{c.name}</p>
                <p className="text-xs text-slate-400">{c.items.length} items</p>
              </div>
              <div className="flex gap-1">
                <button onClick={() => startEdit(c)} aria-label="Edit combo" className="p-2 text-slate-400 hover:text-slate-700">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => remove(c)} aria-label="Delete combo" className="p-2 text-slate-300 hover:text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          <Button className="w-full" onClick={() => startEdit('new')}>
            <Plus className="w-4 h-4" /> New Combo
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Combo name (e.g. Class 1 Combo)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-brand-500"
          />

          <div className="rounded-xl border border-slate-100 divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {rows.length === 0 && <p className="p-3 text-sm text-slate-400">No items added.</p>}
            {rows.map((r, idx) => (
              <div key={`${r.menu_item_id}-${idx}`} className="flex items-center gap-2 px-3 py-2">
                <span className="flex-1 min-w-0 truncate text-sm text-slate-800">{itemById[r.menu_item_id]?.name ?? 'Unknown item'}</span>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-0.5">
                  <button onClick={() => setQty(idx, r.quantity - 1)} aria-label="Decrease" className="p-1"><Minus className="w-3.5 h-3.5" /></button>
                  <span className="w-6 text-center text-sm">{r.quantity}</span>
                  <button onClick={() => setQty(idx, r.quantity + 1)} aria-label="Increase" className="p-1"><Plus className="w-3.5 h-3.5" /></button>
                </div>
                <button onClick={() => setRows(rows.filter((_, i) => i !== idx))} aria-label="Remove item" className="p-1 text-slate-300 hover:text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <Dropdown
            value={pickItem}
            onChange={addRow}
            placeholder="Add an item…"
            options={menuItems.map((m) => ({ value: m.id, label: m.name }))}
          />

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setEditing(null)} disabled={saving}>Back</Button>
            <Button className="flex-1" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save Combo'}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

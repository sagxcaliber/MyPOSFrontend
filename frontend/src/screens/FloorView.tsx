import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Move, Sparkles, Plus, CheckCircle2, Pencil } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Card, Badge, Button, Modal } from '../components/ui';
import { formatINR, type Table, type TableStatus } from '../types';
import clsx from 'clsx';

const statusConfig: Record<TableStatus, { color: string; bg: string; border: string; label: string; badge: 'green' | 'red' | 'amber' | 'blue' }> = {
  free: { color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'Available', badge: 'green' },
  occupied: { color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', label: 'Occupied', badge: 'red' },
  reserved: { color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', label: 'Reserved', badge: 'blue' },
  needs_cleaning: { color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Needs Cleaning', badge: 'amber' },
};

export function FloorView() {
  const { tables, orders, updateTableStatus, moveOrderToTable, dineIn } = useStore();
  const navigate = useNavigate();
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [moveModal, setMoveModal] = useState<Table | null>(null);
  const [moveTarget, setMoveTarget] = useState<string | null>(null);

  // Group tables by section
  const sections = tables.reduce((acc, t) => {
    if (!acc[t.section_name]) acc[t.section_name] = [];
    acc[t.section_name].push(t);
    return acc;
  }, {} as Record<string, Table[]>);

  const getTableOrder = (tableId: string) => {
    const table = tables.find((t) => t.id === tableId);
    if (!table?.current_order_id) return null;
    return orders.find((o) => o.id === table.current_order_id);
  };

  const handleOpenOrder = async (table: Table) => {
    const order = getTableOrder(table.id);
    if (order) {
      // Navigate to billing for existing order
      navigate(`/billing?order=${order.id}`);
    } else {
      // Create new order
      useStore.getState().setTableId(table.id);
      useStore.getState().setOrderType('dine_in');
      navigate('/orders');
    }
    setSelectedTable(null);
  };

  const handleMove = async () => {
    if (moveModal && moveTarget) {
      const order = getTableOrder(moveModal.id);
      if (order) {
        await moveOrderToTable(order.id, moveTarget);
      }
      setMoveModal(null);
      setMoveTarget(null);
      setSelectedTable(null);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-3 md:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4 md:mb-6">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-800">Floor View</h1>
          <p className="text-sm text-slate-500 mt-1">Tap a table to open an order or view details</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {Object.entries(statusConfig).map(([status, cfg]) => {
            if (status === 'reserved' && !dineIn) return null;
            const count = tables.filter((t) => t.status === status).length;
            return (
              <Badge key={status} color={cfg.badge} dot>
                {cfg.label}: {count}
              </Badge>
            );
          })}
        </div>
      </div>

      {/* Floor sections */}
      <div className="space-y-8">
        {Object.entries(sections).map(([sectionName, sectionTables]) => (
          <div key={sectionName}>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">{sectionName}</h2>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-4 lg:grid-cols-6 gap-2 md:gap-4">
              {sectionTables.map((table) => {
                const cfg = statusConfig[table.status];
                const order = getTableOrder(table.id);
                const itemCount = order?.items?.length ?? order?.item_count ?? 0;
                return (
                  <Card
                    key={table.id}
                    onClick={() => setSelectedTable(table)}
                    className={clsx('p-2.5 md:p-4 text-center transition-all hover:scale-105', cfg.bg, cfg.border)}
                  >
                    <div className="flex items-center justify-between mb-1 md:mb-2">
                      <span className="text-sm md:text-lg font-bold text-slate-700">{table.name}</span>
                      {/* Mobile: dot only; Desktop: full badge */}
                      <span className="md:hidden">
                        <span className={clsx('w-2 h-2 rounded-full inline-block', {
                          'bg-emerald-500': table.status === 'free',
                          'bg-red-500': table.status === 'occupied',
                          'bg-amber-500': table.status === 'needs_cleaning',
                          'bg-blue-500': table.status === 'reserved',
                        })} />
                      </span>
                      <span className="hidden md:inline">
                        <Badge color={cfg.badge} dot>{cfg.label}</Badge>
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-1 text-slate-500 text-xs md:text-sm mb-1 md:mb-2">
                      <Users className="w-3 h-3" />
                      <span>{table.seats}</span>
                    </div>
                    {order && (
                      <div className="pt-1.5 md:pt-2 border-t border-slate-200/50">
                        <p className="text-xs text-slate-500">{itemCount} items</p>
                        <p className="text-xs font-medium text-slate-600">
                          {formatINR((order.items ?? []).reduce((sum, i) => sum + i.unit_price_paise * parseFloat(i.quantity), 0))}
                        </p>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Table detail modal */}
      <Modal
        open={!!selectedTable}
        onClose={() => setSelectedTable(null)}
        title={selectedTable ? `Table ${selectedTable.name}` : ''}
      >
        {selectedTable && (() => {
          const cfg = statusConfig[selectedTable.status];
          const order = getTableOrder(selectedTable.id);
          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge color={cfg.badge} dot>{cfg.label}</Badge>
                <div className="flex items-center gap-1 text-slate-500 text-sm">
                  <Users className="w-4 h-4" />
                  <span>{selectedTable.seats} seats · {selectedTable.section_name}</span>
                </div>
              </div>

              {order ? (
                <div className="bg-slate-50 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-600">Order</span>
                    <Badge color="blue">{order.status}</Badge>
                  </div>
                  <div className="space-y-1">
                    {(order.items ?? []).map((item) => (
                      <div key={item.id} className="flex justify-between text-sm">
                        <span className="text-slate-600">
                          {item.quantity}× {item.menu_item_name}
                          {item.variant_name ? ` (${item.variant_name})` : ''}
                        </span>
                        <span className="text-slate-500">{formatINR(item.unit_price_paise * parseFloat(item.quantity))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <span className="text-sm font-medium text-slate-700">Total</span>
                    <span className="text-sm font-bold text-slate-800">
                      {formatINR((order.items ?? []).reduce((s, i) => s + i.unit_price_paise * parseFloat(i.quantity), 0))}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 text-slate-400 text-sm">No active order</div>
              )}

              <div className="flex flex-col gap-2">
                {selectedTable.status === 'free' && (
                  <Button onClick={() => handleOpenOrder(selectedTable)}>
                    <Plus className="w-4 h-4" /> Open New Order
                  </Button>
                )}
                {selectedTable.status === 'occupied' && order && (
                  <>
                    <Button onClick={() => handleOpenOrder(selectedTable)}>
                    View / Bill Order
                    </Button>
                    <Button variant="outline" onClick={async () => { await useStore.getState().loadOrderForEdit(order.id); navigate('/orders'); setSelectedTable(null); }}>
                      <Pencil className="w-4 h-4" /> Edit Order
                    </Button>
                    <Button variant="ghost" onClick={() => { setMoveModal(selectedTable); setMoveTarget(null); }}>
                      <Move className="w-4 h-4" /> Move to Another Table
                    </Button>
                  </>
                )}
                {selectedTable.status === 'needs_cleaning' && (
                  <Button variant="success" onClick={() => { updateTableStatus(selectedTable.id, 'free'); setSelectedTable(null); }}>
                    <Sparkles className="w-4 h-4" /> Mark as Cleaned
                  </Button>
                )}
                {selectedTable.status === 'reserved' && (
                  <Button variant="outline" onClick={() => { updateTableStatus(selectedTable.id, 'free'); setSelectedTable(null); }}>
                    <CheckCircle2 className="w-4 h-4" /> Clear Reservation
                  </Button>
                )}
                {dineIn && (selectedTable.status === 'free' || selectedTable.status === 'needs_cleaning') && (
                  <Button variant="ghost" onClick={() => { updateTableStatus(selectedTable.id, 'reserved'); setSelectedTable(null); }}>
                    Set as Reserved
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Move table modal */}
      <Modal
        open={!!moveModal}
        onClose={() => { setMoveModal(null); setMoveTarget(null); }}
        title={moveModal ? `Move order from ${moveModal.name}` : ''}
      >
        {moveModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-500">Select a free table to move the order to:</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {tables
                .filter((t) => t.status === 'free' && t.id !== moveModal.id)
                .map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setMoveTarget(t.id)}
                    className={clsx(
                      'p-3 rounded-xl border-2 text-center transition-all',
                      moveTarget === t.id
                        ? 'border-brand-500 bg-brand-50'
                        : 'border-slate-200 bg-white hover:border-slate-300',
                    )}
                  >
                    <p className="font-semibold text-slate-700">{t.name}</p>
                    <p className="text-xs text-slate-400">{t.seats} seats</p>
                  </button>
                ))}
            </div>
            {moveTarget && (
              <Button onClick={handleMove} className="w-full">
                <Move className="w-4 h-4" /> Move Order
              </Button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

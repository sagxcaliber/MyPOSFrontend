import { useMemo } from 'react';
import { Flame, CheckCircle2, Clock, Bell, ChefHat } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Card, Badge } from '../components/ui';
import type { KOT, OrderItemStatus } from '../types';
import clsx from 'clsx';

const columns: { key: OrderItemStatus; label: string; icon: React.ReactNode; color: string; headerBg: string }[] = [
  { key: 'sent', label: 'New', icon: <Clock className="w-5 h-5" />, color: 'blue', headerBg: 'bg-blue-50' },
  { key: 'preparing', label: 'Preparing', icon: <Flame className="w-5 h-5" />, color: 'amber', headerBg: 'bg-amber-50' },
  { key: 'ready', label: 'Ready', icon: <CheckCircle2 className="w-5 h-5" />, color: 'green', headerBg: 'bg-emerald-50' },
];

export function KitchenScreen() {
  const { kots, updateOrderItemStatus } = useStore();

  // Group KOT items by status
  const grouped = useMemo(() => {
    const result: Record<string, KOT[]> = {
      sent: [],
      preparing: [],
      ready: [],
    };
    for (const kot of kots) {
      // Find the "worst" status among items to determine KOT column
      const statuses = kot.items.map((i) => i.status);
      let kotStatus: OrderItemStatus = 'sent';
      if (statuses.some((s) => s === 'ready')) kotStatus = 'ready';
      else if (statuses.some((s) => s === 'preparing')) kotStatus = 'preparing';
      else kotStatus = 'sent';
      result[kotStatus].push(kot);
    }
    return result;
  }, [kots]);

  const handleAdvance = async (kot: KOT) => {
    // Find first item that can be advanced
    for (const item of kot.items) {
      if (item.status === 'sent') {
        await updateOrderItemStatus(item.order_item_id, 'preparing');
        return;
      }
      if (item.status === 'preparing') {
        await updateOrderItemStatus(item.order_item_id, 'ready');
        return;
      }
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="px-4 py-3 md:px-6 md:py-4 bg-white border-b border-slate-200">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center flex-shrink-0">
              <ChefHat className="w-5 h-5 text-orange-600" />
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-bold text-slate-800">Kitchen Display</h1>
              <p className="text-xs md:text-sm text-slate-500">Live order queue — tap cards to advance</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Badge color="blue" dot>{grouped.sent.length} New</Badge>
            <Badge color="amber" dot>{grouped.preparing.length} Preparing</Badge>
            <Badge color="green" dot>{grouped.ready.length} Ready</Badge>
          </div>
        </div>
      </div>

      {/* 3-column board */}
      <div className="flex-1 flex gap-4 p-4 md:p-6 overflow-x-auto md:overflow-hidden">
        {columns.map((col) => (
          <div key={col.key} className="flex-1 min-w-[280px] md:min-w-0 flex flex-col">
            {/* Column header */}
            <div className={clsx('rounded-2xl px-4 py-3 mb-3 flex items-center justify-between', col.headerBg)}>
              <div className="flex items-center gap-2">
                <span className={clsx(
                  col.color === 'blue' && 'text-blue-600',
                  col.color === 'amber' && 'text-amber-600',
                  col.color === 'green' && 'text-emerald-600',
                )}>
                  {col.icon}
                </span>
                <h2 className="font-semibold text-slate-700">{col.label}</h2>
              </div>
              <span className={clsx(
                'text-sm font-bold px-2.5 py-1 rounded-full',
                col.color === 'blue' && 'bg-blue-100 text-blue-700',
                col.color === 'amber' && 'bg-amber-100 text-amber-700',
                col.color === 'green' && 'bg-emerald-100 text-emerald-700',
              )}>
                {grouped[col.key].length}
              </span>
            </div>

            {/* Cards */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {grouped[col.key].length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <p className="text-sm text-slate-300">No orders</p>
                </div>
              ) : (
                grouped[col.key].map((kot) => (
                  <KOTCard
                    key={kot.id}
                    kot={kot}
                    columnStatus={col.key}
                    onAdvance={() => handleAdvance(kot)}
                  />
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function KOTCard({ kot, columnStatus, onAdvance }: { kot: KOT; columnStatus: OrderItemStatus; onAdvance: () => void }) {
  const minutes = kot.minutes_since_created;
  const isUrgent = minutes > 10;
  const isWarning = minutes > 5 && minutes <= 10;

  const nextAction = columnStatus === 'sent' ? 'Start Preparing' : columnStatus === 'preparing' ? 'Mark Ready' : null;

  return (
    <Card
      className={clsx(
        'p-4 transition-all hover:shadow-md',
        isUrgent && 'border-red-300 bg-red-50',
        isWarning && !isUrgent && 'border-amber-300',
      )}
    >
      {/* Card header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {kot.order_type === 'dine_in' ? (
            <Badge color="purple">Table {kot.table_name}</Badge>
          ) : (
            <Badge color="gray">Takeaway</Badge>
          )}
          <span className={clsx(
            'text-xs font-medium flex items-center gap-1',
            isUrgent ? 'text-red-600' : isWarning ? 'text-amber-600' : 'text-slate-400',
          )}>
            <Clock className="w-3 h-3" />
            {minutes}m ago
          </span>
        </div>
      </div>

      {/* Items */}
      <div className="space-y-2">
        {kot.items.map((item) => (
          <div
            key={item.order_item_id}
            className={clsx(
              'flex items-start gap-2 text-sm',
              item.status === 'cancelled' && 'line-through opacity-50',
            )}
          >
            <span className="font-bold text-slate-700 min-w-[2rem]">{item.quantity}×</span>
            <div className="flex-1">
              <span className="text-slate-700">
                {item.menu_item_name}
                {item.variant_name && <span className="text-slate-400"> ({item.variant_name})</span>}
              </span>
              {item.notes && (
                <p className="text-xs text-amber-600 bg-amber-50 rounded px-1.5 py-0.5 mt-0.5">📝 {item.notes}</p>
              )}
            </div>
            {item.status === 'ready' && <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />}
          </div>
        ))}
      </div>

      {/* Action button */}
      {nextAction && (
        <button
          onClick={onAdvance}
          className={clsx(
            'w-full mt-3 py-2 rounded-xl text-sm font-medium transition-all active:scale-95',
            columnStatus === 'sent' && 'bg-amber-500 text-white hover:bg-amber-600',
            columnStatus === 'preparing' && 'bg-emerald-500 text-white hover:bg-emerald-600',
          )}
        >
          {columnStatus === 'sent' && <Flame className="w-4 h-4 inline mr-1" />}
          {columnStatus === 'preparing' && <Bell className="w-4 h-4 inline mr-1" />}
          {nextAction}
        </button>
      )}
    </Card>
  );
}

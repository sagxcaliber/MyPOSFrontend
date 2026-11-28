import { useState, useEffect } from 'react';
import { ScrollText, Search, Filter } from 'lucide-react';
import { Card, Badge, EmptyState, Dropdown } from '../components/ui';
import { audit as auditApi } from '../api/index';
import type { AuditLog as AuditLogType } from '../types';
import clsx from 'clsx';

const actionLabels: Record<string, string> = {
  'bill.void': 'Bill Voided',
  'bill.edit': 'Bill Edited',
  'bill.create': 'Bill Created',
  'discount.apply': 'Discount Applied',
  'day.close': 'Day Closed',
  'day.reopen': 'Day Reopened',
  'menu.price_change': 'Price Changed',
  'menu.availability_toggle': 'Availability Toggled',
  'menu.item_create': 'Menu Item Created',
  'menu.item_update': 'Menu Item Updated',
  'menu.item_delete': 'Menu Item Deleted',
  'order.create': 'Order Created',
  'order.cancel': 'Order Cancelled',
  'shift.open': 'Shift Opened',
  'shift.close': 'Shift Closed',
  'staff.create': 'Staff Created',
  'staff.update': 'Staff Updated',
  'settings.edit': 'Settings Updated',
  'outlet.backup': 'Backup Triggered',
};

const actionColors: Record<string, 'red' | 'amber' | 'green' | 'blue' | 'gray'> = {
  'bill.void': 'red',
  'discount.apply': 'amber',
  'day.close': 'green',
  'menu.price_change': 'blue',
  'menu.availability_toggle': 'gray',
};

export function AuditLog() {
  const [logs, setLogs] = useState<AuditLogType[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    auditApi
      .list({ limit: 100 })
      .then((res) => setLogs(res.items))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = logs.filter((log) => {
    if (actionFilter !== 'all' && log.action !== actionFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        log.actor_name.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entity_id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const actions = [...new Set(logs.map((l) => l.action))];

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-800">Audit Log</h1>
        <p className="text-slate-500 mt-1">Track all voids, discounts, price changes, and day closes</p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by staff, action, or entity ID..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-brand-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <div className="w-52">
            <Dropdown
              value={actionFilter}
              onChange={setActionFilter}
              options={[{ value: 'all', label: 'All actions' }, ...actions.map((a) => ({ value: a, label: actionLabels[a] ?? a }))]}
            />
          </div>
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Log entries */}
      {!loading && filtered.length === 0 && (
        <EmptyState
          icon={<ScrollText className="w-8 h-8" />}
          title="No audit entries found"
          description="Try adjusting your filters"
        />
      )}

      {!loading && filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((log) => (
            <Card key={log.id} className="p-4">
              <div className="flex items-start gap-4">
                <div
                  className={clsx(
                    'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                    actionColors[log.action] === 'red' && 'bg-red-50',
                    actionColors[log.action] === 'amber' && 'bg-amber-50',
                    actionColors[log.action] === 'green' && 'bg-emerald-50',
                    actionColors[log.action] === 'blue' && 'bg-blue-50',
                    (!actionColors[log.action] || actionColors[log.action] === 'gray') && 'bg-slate-100',
                  )}
                >
                  <ScrollText
                    className={clsx(
                      'w-5 h-5',
                      actionColors[log.action] === 'red' && 'text-red-500',
                      actionColors[log.action] === 'amber' && 'text-amber-500',
                      actionColors[log.action] === 'green' && 'text-emerald-500',
                      actionColors[log.action] === 'blue' && 'text-blue-500',
                      (!actionColors[log.action] || actionColors[log.action] === 'gray') && 'text-slate-400',
                    )}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge color={actionColors[log.action] ?? 'gray'}>
                        {actionLabels[log.action] ?? log.action}
                      </Badge>
                      <span className="text-sm text-slate-500">{log.actor_name}</span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(log.created_at).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {log.reason && (
                    <p className="text-sm text-slate-600 mt-1">Reason: {log.reason}</p>
                  )}
                  {log.old_values && log.new_values && (
                    <div className="mt-2 flex items-center gap-2 text-xs flex-wrap">
                      <span className="text-slate-400">Changes:</span>
                      {Object.entries(log.new_values).map(([key, val]) => (
                        <span key={key} className="bg-slate-100 rounded px-2 py-0.5 text-slate-600">
                          {key}:{' '}
                          <span className="font-medium">{String(val)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-slate-400 mt-1">
                    Entity: {log.entity_type} · {log.entity_id}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

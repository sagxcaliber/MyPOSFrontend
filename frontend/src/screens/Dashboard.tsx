import { formatINR } from '../types';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Users, Wallet, AlertTriangle, Clock, Sparkles } from 'lucide-react';
import { useStore } from '../store/useStore';
import { Badge } from '../components/ui';
import { reports as reportsApi, type SalesTrendPoint, type TodaySummary, type TopItem } from '../api/index';
import { useHideMoney, setHideMoney } from '../hooks/useHideMoney';
import { pickDailyLine } from '../utils/dailyLines';
import { orderItemLines } from '../utils/orderPreview';
import clsx from 'clsx';
import { toLocalISODate } from '../utils/date';
import { displayCustomerName } from '../utils/receipt';

const statusColors: Record<string, { bg: string; text: string; label: string }> = {
  occupied: { bg: 'bg-red-50', text: 'text-red-600', label: 'Occupied' },
  free: { bg: 'bg-emerald-50', text: 'text-emerald-600', label: 'Free' },
  needs_cleaning: { bg: 'bg-amber-50', text: 'text-amber-600', label: 'Cleaning' },
  reserved: { bg: 'bg-blue-50', text: 'text-blue-600', label: 'Reserved' },
};

/** Flat panel used on this screen: hairline border, no shadow. */
function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={clsx('bg-white rounded-2xl border border-slate-100', className)}>{children}</div>;
}

const MIX_COLORS = { Cash: 'bg-emerald-400', UPI: 'bg-brand-400', Card: 'bg-purple-400', Other: 'bg-amber-400' } as const;

/**
 * Today at a glance: sales with yesterday for reference, bills and average bill, a small sales-by-hour
 * chart up to now, the payment mix as one thin bar, and a single line of floor/order counts.
 */
function SalesSummary({ summary, hourly, yesterdayPaise, stats }: {
  summary: TodaySummary;
  hourly: SalesTrendPoint[];
  yesterdayPaise: number | null;
  stats: { label: string; value: string }[];
}) {
  const { money } = useHideMoney();
  const pb = summary.payment_breakdown;
  const otherPaise = (pb.other ?? []).reduce((sum, o) => sum + o.amount_paise, 0);
  const mix = [
    { label: 'Cash' as const, paise: pb.cash_paise },
    { label: 'UPI' as const, paise: pb.upi_paise },
    { label: 'Card' as const, paise: pb.card_paise },
    { label: 'Other' as const, paise: otherPaise },
  ].filter((m) => m.paise > 0);
  const mixTotal = mix.reduce((sum, m) => sum + m.paise, 0);

  // Hours from the first sale (or 9 am) up to the current hour.
  const nowHour = new Date().getHours();
  const firstSale = hourly.find((h) => h.sales_paise > 0)?.hour ?? 9;
  const hours = hourly.filter((h) => (h.hour ?? 0) >= Math.min(firstSale, 9) && (h.hour ?? 0) <= nowHour);
  const maxHour = Math.max(1, ...hours.map((h) => h.sales_paise));
  const change = yesterdayPaise && yesterdayPaise > 0 ? ((summary.total_sales_paise - yesterdayPaise) / yesterdayPaise) * 100 : null;

  return (
    <Card className="p-4 md:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            Sales today
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
              {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </p>
          <p className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 truncate">{money(summary.total_sales_paise)}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {summary.bill_count} bill{summary.bill_count !== 1 ? 's' : ''} · avg {money(summary.average_bill_paise)}
          </p>
        </div>
        {yesterdayPaise !== null && (
          <div className="text-right shrink-0">
            <p className="text-xs text-slate-400">Yesterday</p>
            <p className="text-sm font-medium text-slate-600">{money(yesterdayPaise)}</p>
            {change !== null && (
              <p className={clsx('text-[11px] font-medium', change >= 0 ? 'text-emerald-600' : 'text-rose-500')}>
                {change >= 0 ? '▲' : '▼'} {Math.abs(change).toFixed(0)}% so far
              </p>
            )}
          </div>
        )}
      </div>

      {hours.length > 1 && (
        <div className="mt-3 flex items-end gap-[3px] h-10" aria-label="Sales by hour today">
          {hours.map((h) => (
            <div
              key={h.hour}
              title={`${h.label}: ${money(h.sales_paise)}`}
              className={clsx('flex-1 rounded-sm', h.hour === nowHour ? 'bg-brand-500' : 'bg-brand-200')}
              style={{ height: `${Math.max(6, (h.sales_paise / maxHour) * 100)}%`, opacity: h.sales_paise > 0 ? 1 : 0.35 }}
            />
          ))}
        </div>
      )}

      {mixTotal > 0 && (
        <div className="mt-3">
          <div className="flex h-1.5 overflow-hidden rounded-full bg-slate-100">
            {mix.map((m) => (
              <div key={m.label} className={MIX_COLORS[m.label]} style={{ width: `${(m.paise / mixTotal) * 100}%` }} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
            {mix.map((m) => (
              <span key={m.label} className="inline-flex items-center gap-1">
                <span className={clsx('w-1.5 h-1.5 rounded-full', MIX_COLORS[m.label])} />
                {m.label} {Math.round((m.paise / mixTotal) * 100)}%
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
        {stats.map((st) => (
          <div key={st.label} className="min-w-0">
            <span className="text-slate-400">{st.label} </span>
            <span className="font-semibold text-slate-700">{st.value}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Greeting for the current time of day: morning 5 am–noon, afternoon until 5 pm, evening after that.
 *  ("Good night" is a goodbye, so late hours stay "Good evening".) */
export function greeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Dashboard() {
  const { money, hidden } = useHideMoney();
  const { orders, tables, dineIn, currentStaff } = useStore();
  const firstName = currentStaff?.full_name?.trim().split(/\s+/)[0] ?? '';
  // A new quote or food fact each time the Dashboard opens.
  const [dailyLine] = useState(pickDailyLine);
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  // Today's sales by hour (for the small chart) and yesterday's total (for reference).
  const [hourly, setHourly] = useState<SalesTrendPoint[]>([]);
  const [yesterdayPaise, setYesterdayPaise] = useState<number | null>(null);

  useEffect(() => {
    reportsApi
      .todaySummary()
      .then((res) => {
        const normalized: TodaySummary = {
          ...res,
          payment_breakdown: {
            cash_paise: res?.payment_breakdown?.cash_paise ?? 0,
            upi_paise: res?.payment_breakdown?.upi_paise ?? 0,
            card_paise: res?.payment_breakdown?.card_paise ?? 0,
            other: res?.payment_breakdown?.other ?? [],
          },
          total_sales_paise: res?.total_sales_paise ?? 0,
          bill_count: res?.bill_count ?? 0,
          average_bill_paise: res?.average_bill_paise ?? 0,
          discount_total_paise: res?.discount_total_paise ?? 0,
          tax_total_paise: res?.tax_total_paise ?? 0,
          void_count: res?.void_count ?? 0,
        };
        setSummary(normalized);
      })
      .catch(() => setSummary(null));

    const today = toLocalISODate();
    reportsApi
      .topItems({ from: today, to: today, metric: 'revenue' })
      .then((r) => setTopItems(Array.isArray(r?.items) ? r.items : []))
      .catch(() => setTopItems([]));

    reportsApi
      .salesTrend({ from: today, to: today })
      .then((r) => setHourly(r.type === 'hourly' ? r.points : []))
      .catch(() => setHourly([]));

    const y = new Date();
    y.setDate(y.getDate() - 1);
    const yesterday = toLocalISODate(y);
    reportsApi
      .salesTrend({ from: yesterday, to: yesterday })
      .then((r) => setYesterdayPaise(r.points.reduce((sum, p) => sum + p.sales_paise, 0)))
      .catch(() => setYesterdayPaise(null));
  }, []);

  const safeTables = Array.isArray(tables) ? tables : [];
  const safeOrders = Array.isArray(orders) ? orders : [];
  const occupiedTables = safeTables.filter((t) => t.status === 'occupied');
  const freeTables = safeTables.filter((t) => t.status === 'free');
  const cleaningTables = safeTables.filter((t) => t.status === 'needs_cleaning');
  const reservedTables = safeTables.filter((t) => t.status === 'reserved');
  const openOrders = safeOrders.filter((o) => o.status === 'open' || o.status === 'sent');

  // Per-section stats
  const sections = safeTables.reduce((acc, t) => {
    const sectionName = t.section_name || 'General';
    if (!acc[sectionName]) acc[sectionName] = { total: 0, occupied: 0, free: 0, cleaning: 0, reserved: 0, seats: 0, occupiedSeats: 0 };
    const s = acc[sectionName];
    s.total++;
    s.seats += Number(t.seats) || 0;
    if (t.status === 'occupied') { s.occupied++; s.occupiedSeats += Number(t.seats) || 0; }
    if (t.status === 'free') s.free++;
    if (t.status === 'needs_cleaning') s.cleaning++;
    if (t.status === 'reserved') s.reserved++;
    return acc;
  }, {} as Record<string, { total: number; occupied: number; free: number; cleaning: number; reserved: number; seats: number; occupiedSeats: number }>);

  const totalSeats = safeTables.reduce((s, t) => s + (Number(t.seats) || 0), 0);
  const occupiedSeats = occupiedTables.reduce((s, t) => s + (Number(t.seats) || 0), 0);

  const getTableOrder = (tableId: string) => {
    const table = safeTables.find((t) => t.id === tableId);
    if (!table?.current_order_id) return null;
    return safeOrders.find((o) => o.id === table.current_order_id);
  };

  const paymentBreakdown = summary?.payment_breakdown ?? {
    cash_paise: 0,
    upi_paise: 0,
    card_paise: 0,
    other: [] as { label: string; amount_paise: number }[],
  };

  return (
    <div className="h-full overflow-y-auto p-3 md:p-6 space-y-4 md:space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg md:text-xl font-semibold text-slate-800 truncate">👋 {greeting()}{firstName ? `, ${firstName}` : ''} 😊</h1>
          <p className="mt-0.5 text-[11px] md:text-xs leading-snug italic text-slate-400">{dailyLine.text}</p>
        </div>
        {/* Hide amounts: masks every money figure on this screen */}
        <button
          type="button"
          role="switch"
          aria-checked={hidden}
          onClick={() => setHideMoney(!hidden)}
          title={hidden ? 'Show amounts' : 'Hide amounts'}
          className="shrink-0 flex items-center gap-2 rounded-full border border-slate-200 bg-white pl-2.5 pr-1 py-1 text-xs text-slate-500 hover:border-slate-300"
        >
          {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">Hide amounts</span>
          <span className={clsx('relative w-8 h-[18px] rounded-full transition-colors', hidden ? 'bg-brand-600' : 'bg-slate-200')}>
            <span className={clsx('absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white shadow transition-all', hidden ? 'left-4' : 'left-0.5')} />
          </span>
        </button>
      </div>

      {/* Sales summary: compact, one card */}
      {summary ? (
        <SalesSummary
          summary={summary}
          hourly={hourly}
          yesterdayPaise={yesterdayPaise}
          stats={dineIn
            ? [
                { label: 'Tables', value: `${occupiedTables.length}/${safeTables.length}` },
                { label: 'Seats', value: `${occupiedSeats}/${totalSeats}` },
                { label: 'Cleaning', value: String(cleaningTables.length) },
                { label: 'Open', value: String(openOrders.length) },
              ]
            : [
                { label: 'Voids', value: String(summary.void_count) },
                { label: 'Open', value: String(openOrders.length) },
              ]}
        />
      ) : (
        <div className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
      )}


      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-5">
        {/* Left: Payment breakdown + top items */}
        <div className="lg:col-span-2 space-y-4 md:space-y-5">
          {/* Payment breakdown */}
          {summary && (
            <Card className="p-4 md:p-5">
              <h3 className="text-sm font-medium text-slate-500 mb-3">Payment Breakdown</h3>
              <div className="grid grid-cols-3 gap-4">
                <PaymentBreakdownCard label="Cash" amount={paymentBreakdown.cash_paise} total={summary.total_sales_paise} color="emerald" />
                <PaymentBreakdownCard label="UPI" amount={paymentBreakdown.upi_paise} total={summary.total_sales_paise} color="blue" />
                <PaymentBreakdownCard label="Card" amount={paymentBreakdown.card_paise} total={summary.total_sales_paise} color="purple" />
              </div>
              {(paymentBreakdown.other ?? []).length > 0 && (
                <div className="grid grid-cols-3 gap-4 mt-4">
                  {(paymentBreakdown.other ?? []).map((o) => (
                    <PaymentBreakdownCard key={o.label} label={o.label} amount={o.amount_paise} total={summary.total_sales_paise} color="amber" />
                  ))}
                </div>
              )}
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  <Wallet className="w-4 h-4" />
                  <span>Total Tax Collected</span>
                </div>
                <span className="font-semibold text-slate-700">{money(summary.tax_total_paise)}</span>
              </div>
            </Card>
          )}

          {/* Top items */}
          <Card className="p-4 md:p-5">
            <h3 className="text-sm font-medium text-slate-500 mb-3">Top Items by Revenue</h3>
            <div className="space-y-3">
              {topItems.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-4">No sales data yet today</p>
              ) : (
                topItems.slice(0, 5).map((item, idx) => {
                  const maxRevenue = topItems[0].revenue_paise;
                  const pct = maxRevenue > 0 ? (item.revenue_paise / maxRevenue) * 100 : 0;
                  return (
                    <div key={item.id}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-600">
                          <span className="text-slate-400 mr-2">#{idx + 1}</span>
                          {item.name}
                        </span>
                        <span className="text-sm font-medium text-slate-700">{money(item.revenue_paise)}</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-400 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>

        {/* Right: Floor status + alerts */}
        <div className="space-y-4 md:space-y-5">
          {dineIn ? (
            <>
              {/* Floor status overview */}
              <Card className="p-4 md:p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-slate-500">Floor Status</h3>
                  <Badge color="blue">{tables.length} tables</Badge>
                </div>

                {/* Overall progress */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="text-slate-500">Capacity</span>
                    <span className="font-medium text-slate-700">{occupiedSeats}/{totalSeats} seats</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden flex">
                    <div className="bg-red-400" style={{ width: `${totalSeats > 0 ? (occupiedSeats / totalSeats) * 100 : 0}%` }} />
                  </div>
                </div>

                {/* Status counts */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 mb-4">
                  <StatusChip label="Occupied" count={occupiedTables.length} color="red" />
                  <StatusChip label="Available" count={freeTables.length} color="green" />
                  <StatusChip label="Cleaning" count={cleaningTables.length} color="amber" />
                  {reservedTables.length > 0 && <StatusChip label="Reserved" count={reservedTables.length} color="blue" />}
                </div>

                {/* Section breakdown */}
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  {Object.entries(sections).map(([name, s]) => (
                    <div key={name} className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">{name}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-red-500">{s.occupied} occupied</span>
                        <span className="text-xs text-emerald-500">{s.free} free</span>
                        {s.cleaning > 0 && <span className="text-xs text-amber-500">{s.cleaning} cleaning</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Occupied table details */}
              <Card className="p-4 md:p-5">
                <h3 className="text-sm font-medium text-slate-500 mb-3">Occupied Tables</h3>
                <div className="space-y-0">
                  {occupiedTables.length === 0 ? (
                    <p className="text-sm text-slate-400 text-center py-4">No tables occupied</p>
                  ) : (
                    occupiedTables.map((table) => {
                      const order = getTableOrder(table.id);
                      return (
                        <div key={table.id} className="flex items-center justify-between py-2.5 border-b border-slate-100 last:border-0">
                          <div className="flex items-center gap-3">
                            <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold', statusColors[table.status].bg, statusColors[table.status].text)}>
                              {table.name}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-slate-700">{table.seats} seats</p>
                              {order && <p className="text-xs text-slate-400">{order.items?.length ?? 0} items</p>}
                            </div>
                          </div>
                          <div className="text-right">
                            {order && order.items && (
                              <p className="text-sm font-semibold text-slate-700">
                                {money(order.items.reduce((s, i) => s + i.unit_price_paise * parseFloat(i.quantity), 0))}
                              </p>
                            )}
                            {order && (
                              <p className="text-xs text-slate-400 flex items-center gap-1 justify-end">
                                <Clock className="w-3 h-3" />
                                {new Date(order.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Card>

              {/* Needs attention */}
              {(cleaningTables.length > 0 || reservedTables.length > 0) && (
                <Card className="p-4 md:p-5">
                  <h3 className="text-sm font-medium text-slate-500 mb-3">Needs Attention</h3>
                  <div className="space-y-2">
                    {cleaningTables.map((t) => (
                      <div key={t.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-amber-50">
                        <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-700">Table {t.name}</p>
                          <p className="text-xs text-slate-400">{t.section_name} · {t.seats} seats</p>
                        </div>
                        <Badge color="amber">Needs cleaning</Badge>
                      </div>
                    ))}
                    {reservedTables.map((t) => (
                      <div key={t.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-blue-50">
                        <Users className="w-4 h-4 text-blue-500 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-700">Table {t.name}</p>
                          <p className="text-xs text-slate-400">{t.section_name} · {t.seats} seats</p>
                        </div>
                        <Badge color="blue">Reserved</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </>
          ) : null}

          {/* Alerts */}
          {summary && summary.void_count > 0 && (
            <Card className="p-4 md:p-5">
              <h3 className="text-sm font-medium text-slate-500 mb-3">Alerts</h3>
              <div className="space-y-3">
                <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-amber-800">{summary.void_count} bills voided today</p>
                    <p className="text-xs text-amber-600 mt-0.5">Review in audit log</p>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function PaymentBreakdownCard({ label, amount, total, color }: { label: string; amount: number; total: number; color: string }) {
  const { money } = useHideMoney();
  const pct = total > 0 ? (amount / total) * 100 : 0;
  const bars: Record<string, string> = {
    emerald: 'bg-emerald-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
    amber: 'bg-amber-500',
  };
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="font-semibold text-slate-700 text-sm">{money(amount)}</p>
      <div className="h-1 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
        <div className={`h-full ${bars[color] ?? 'bg-slate-400'} rounded-full`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StatusChip({ label, count, color }: { label: string; count: number; color: 'red' | 'green' | 'amber' | 'blue' }) {
  const dots = { red: 'bg-red-400', green: 'bg-emerald-400', amber: 'bg-amber-400', blue: 'bg-blue-400' };
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={clsx('w-2 h-2 rounded-full shrink-0', dots[color])} />
      <span className="text-slate-500">{label}</span>
      <span className="ml-auto font-semibold text-slate-800">{count}</span>
    </div>
  );
}


/**
 * First 5 open orders (oldest first) from the store (already loaded and kept live over SSE).
 * Tapping an open order reopens it in the order screen; a paid or voided one opens in Billing (/billing?order=<id>); roles without Billing see a read-only list.
 */
export function RecentOrders({ limit = 5, returnTo = '/', showPrices = false }: { limit?: number; returnTo?: string; showPrices?: boolean } = {}) {
  const { money: hideAwareMoney } = useHideMoney();
  // The Dashboard's "Hide amounts" switch does not apply when showPrices is set (Open Orders screen).
  const money = showPrices ? formatINR : hideAwareMoney;
  const { orders, bills, role } = useStore();
  const navigate = useNavigate();
  const canOpenBilling = role === 'owner' || role === 'manager' || role === 'cashier';

  const billByOrder = useMemo(
    () => new Map((Array.isArray(bills) ? bills : []).map((b) => [b.order_id, b])),
    [bills],
  );
  // Open orders only (not cancelled, bill not paid or voided), oldest first.
  const recent = useMemo(
    () =>
      (Array.isArray(orders) ? orders : [])
        .filter((o) => {
          if (o.status === 'cancelled') return false;
          const billStatus = billByOrder.get(o.id)?.status;
          // A billed order whose bill isn't loaded (older or voided) is finished, not open.
          if (o.status === 'billed' && !billStatus) return false;
          return billStatus !== 'paid' && billStatus !== 'voided';
        })
        // Orders still in progress come first (oldest first); ready, then delivered, drop to the end.
        .sort((a, b) => {
          const rank = (o: typeof a) => (o.fulfillment_status === 'delivered' ? 2 : o.fulfillment_status === 'ready' ? 1 : 0);
          return rank(a) - rank(b) || new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }),
    [orders, billByOrder],
  );
  const allOpen = recent;
  const shownOrders = allOpen.slice(0, limit);
  const moreCount = allOpen.length - shownOrders.length;
  // Re-render every minute so the waiting times stay current.
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <Card className="p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="flex items-center gap-2 text-sm font-medium text-slate-500">
          Open Orders
          {allOpen.length > 0 && (
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">{allOpen.length}</span>
          )}
        </h3>
        {canOpenBilling && moreCount > 0 && returnTo === '/' && (
          <button onClick={() => navigate('/open-orders')} className="text-xs font-medium text-brand-600 hover:text-brand-700">
            {`+${moreCount} more · View all`}
          </button>
        )}
      </div>

      {allOpen.length === 0 ? (
        <p className="text-sm text-slate-400 text-center py-4">No open orders right now. All caught up.</p>
      ) : (
        // Ticket grid: every open order with its full item list, all visible at once (no expanding).
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
          {shownOrders.map((order, index) => {
            const bill = billByOrder.get(order.id);
            const where = order.table_name
              ? `T${order.table_name}`
              : order.order_type === 'delivery' ? 'Delivery' : 'Takeaway';
            // Bill total when there is a bill; otherwise the items total (before GST) so open orders show an amount too.
            const amountPaise = bill && bill.status !== 'voided'
              ? bill.total_paise
              : order.items?.length
                ? order.items
                    .filter((i) => i.status !== 'cancelled' && i.status !== 'voided')
                    .reduce((sum, i) => sum + i.unit_price_paise * parseFloat(i.quantity), 0)
                : order.subtotal_paise ?? 0;
            const lines = orderItemLines(order);
            // How long the order has been open: calm under 15 min, amber up to 30, red after that.
            const waitMin = Math.max(0, Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000));
            const wait = waitMin >= 30
              ? { bar: 'bg-rose-400', chip: 'bg-rose-50 text-rose-600' }
              : waitMin >= 15
                ? { bar: 'bg-amber-400', chip: 'bg-amber-50 text-amber-700' }
                : { bar: 'bg-emerald-400', chip: 'bg-emerald-50 text-emerald-700' };
            const waitLabel = waitMin < 1 ? 'now' : waitMin < 60 ? `${waitMin}m` : `${Math.floor(waitMin / 60)}h ${waitMin % 60}m`;

            const fStatus = order.fulfillment_status ?? 'in_progress';
            const fNext = fStatus === 'in_progress' ? 'ready' : fStatus === 'ready' ? 'delivered' : null;
            const fLabel = { in_progress: 'In progress', ready: 'Ready', delivered: 'Delivered' }[fStatus];
            const fDot = { in_progress: 'bg-amber-400', ready: 'bg-emerald-500', delivered: 'bg-slate-300' }[fStatus];
            const fulfillmentBtn = (
              <span className="ml-auto flex shrink-0 flex-col items-end leading-tight">
                <span className="flex items-center gap-1 text-[10px] text-slate-500">
                  <span className={clsx('h-1.5 w-1.5 rounded-full', fDot)} />
                  {fLabel}
                </span>
                {fNext && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void useStore.getState().setOrderFulfillment(order.id, fNext);
                      if (fNext === 'delivered' && canOpenBilling) navigate(`/billing?order=${encodeURIComponent(order.id)}`);
                    }}
                    className="text-[10px] font-medium text-brand-600 hover:text-brand-700"
                  >
                    {fNext === 'ready' ? 'Mark ready' : canOpenBilling ? 'Pay now' : 'Mark delivered'} →
                  </span>
                )}
              </span>
            );

            const content = (
              <>
                <span className={clsx('absolute inset-x-0 top-0 h-0.5', wait.bar)} />
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    title={`Priority ${index + 1}`}
                    className={clsx(
                      'w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0',
                      index === 0 ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {index + 1}
                  </span>
                  <p className="flex-1 min-w-0 text-[13px] font-semibold text-slate-800 truncate">
                    {where}{order.day_number ? ` · #${order.day_number}` : ''}
                  </p>
                  {fulfillmentBtn}
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-[11px] text-slate-500 min-w-0">
                  <span className="min-w-0 flex-1 break-words leading-snug">{displayCustomerName(order.customer_name)}</span>
                  <span className={clsx('ml-auto shrink-0 rounded px-1 py-px font-medium tabular-nums', wait.chip)} title="Waiting time">
                    {waitLabel}
                  </span>
                </div>

                <ul className="mt-2 space-y-0.5 text-[11px] leading-snug text-slate-600">
                  {lines.map((l, i) => (
                    <li key={`${l.name}-${i}`} className="flex gap-1">
                      <span className="font-semibold text-slate-700 tabular-nums">{l.quantity}×</span>
                      <span className="min-w-0 break-words">{l.name}</span>
                    </li>
                  ))}
                  {lines.length === 0 && <li className="text-slate-400">No items yet</li>}
                </ul>

                <div className="mt-auto pt-2 flex items-center justify-between border-t border-dashed border-slate-200">
                  <span className="text-[11px] text-slate-400">{lines.length} item{lines.length !== 1 ? 's' : ''}</span>
                  {amountPaise > 0 && <span className="text-xs font-semibold text-slate-800">{money(amountPaise)}</span>}
                </div>
              </>
            );

            const ticket = 'relative overflow-hidden flex flex-col rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 pt-3 text-left';
            return canOpenBilling ? (
              <button
                key={order.id}
                type="button"
                onClick={async () => {
                  // Open order: reopen it in the order screen instead of the bill.
                  try {
                    await useStore.getState().loadOrderForEdit(order.id, returnTo);
                    navigate('/orders');
                  } catch {
                    navigate(`/billing?order=${encodeURIComponent(order.id)}`);
                  }
                }}
                className={clsx(ticket, 'cursor-pointer transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:bg-white hover:shadow-sm active:translate-y-0')}
              >
                {content}
              </button>
            ) : (
              <div key={order.id} className={ticket}>{content}</div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

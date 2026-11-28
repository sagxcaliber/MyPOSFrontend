import { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Users,
  Download,
  FileSpreadsheet,
  PieChart as PieIcon,
  CreditCard,
  Banknote,
  Smartphone,
  Globe,
  Sparkles,
  Clock,
  Layers,
  Receipt,
  Calendar,
  CalendarDays,
  SlidersHorizontal,
  Loader2,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Card, Badge, Button, StatCard, Modal } from '../components/ui';
import {
  reports as reportsApi,
  type TodaySummary,
  type TopItem,
  type StaffSales,
  type SalesTrendPoint,
  type SalesTrendResponse,
  type CategorySalesItem,
} from '../api/index';
import { formatINR } from '../types';
import clsx from 'clsx';
import { toLocalISODate } from '../utils/date';

type RangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'all' | 'custom';

const PAYMENT_COLORS = {
  upi: '#6366f1',    // Indigo
  cash: '#10b981',   // Emerald
  card: '#8b5cf6',   // Purple
  wallet: '#f59e0b', // Amber
  other: '#94a3b8',  // Slate
};

const OTHER_PAYMENT_PALETTE = ['#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#14b8a6'];

const CATEGORY_PALETTE = [
  '#4f46e5', '#06b6d4', '#10b981', '#f59e0b',
  '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value: number;
    name: string;
    payload: SalesTrendPoint | Record<string, unknown>;
    color?: string;
  }>;
  label?: string;
}

function TrendTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload as SalesTrendPoint;
  const isHourly = typeof data.hour === 'number';

  return (
    <div className="bg-slate-900/95 backdrop-blur-sm text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1.5 z-50">
      <div className="font-semibold text-slate-200 flex items-center justify-between gap-4">
        <span>{isHourly ? (data.full_label ?? label) : label}</span>
        <span className="text-slate-400 font-normal">{data.bill_count} {data.bill_count === 1 ? 'bill' : 'bills'}</span>
      </div>
      <div className="pt-1 border-t border-slate-800 flex items-center justify-between gap-4">
        <span className="text-slate-400">Total Sales:</span>
        <span className="font-bold text-brand-300 text-sm">{formatINR(data.sales_paise)}</span>
      </div>
      {data.cash_paise !== undefined && (data.cash_paise > 0 || (data.upi_paise ?? 0) > 0 || (data.card_paise ?? 0) > 0) && (
        <div className="text-[11px] text-slate-400 space-y-0.5 pt-1 border-t border-slate-800/60">
          {(data.upi_paise ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>UPI:</span>
              <span className="text-slate-200">{formatINR(data.upi_paise!)}</span>
            </div>
          )}
          {(data.cash_paise ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>Cash:</span>
              <span className="text-slate-200">{formatINR(data.cash_paise!)}</span>
            </div>
          )}
          {(data.card_paise ?? 0) > 0 && (
            <div className="flex justify-between">
              <span>Card:</span>
              <span className="text-slate-200">{formatINR(data.card_paise!)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BarItemTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload as { name: string; quantity: number | string; revenue_paise: number };

  return (
    <div className="bg-slate-900/95 backdrop-blur-sm text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1 z-50">
      <p className="font-semibold text-slate-200">{item.name}</p>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Quantity sold:</span>
        <span className="font-bold">{item.quantity}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Revenue:</span>
        <span className="font-bold text-brand-300">{formatINR(item.revenue_paise)}</span>
      </div>
    </div>
  );
}

function StaffTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const s = payload[0].payload as unknown as StaffSales;

  return (
    <div className="bg-slate-900/95 backdrop-blur-sm text-white px-3.5 py-2.5 rounded-xl shadow-xl border border-slate-800 text-xs space-y-1.5 z-50">
      <p className="font-semibold text-slate-200 text-sm">{s.staff_name}</p>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Sales:</span>
        <span className="font-bold text-brand-300">{formatINR(s.total_sales_paise)}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Bills closed:</span>
        <span className="font-semibold">{s.bill_count}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Avg Bill:</span>
        <span className="font-semibold">{formatINR(s.average_bill_paise)}</span>
      </div>
    </div>
  );
}

/** Percent change from `previous` to `current`; null when there is no previous figure to compare with. */
function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function ChangeBadge({ change }: { change: number | null }) {
  if (change === null) return <span className="text-xs text-slate-400">No data last week</span>;
  const up = change >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={clsx('inline-flex items-center gap-1 text-xs font-semibold', up ? 'text-emerald-600' : 'text-rose-600')}>
      <Icon className="w-3.5 h-3.5" />
      {up ? '+' : ''}{change.toFixed(1)}%
    </span>
  );
}

/**
 * Last 7 days (ending today) against the 7 days before them: sales, bills and average bill,
 * plus a day-by-day bar comparison. Hidden if the report cannot be loaded (e.g. no reports access).
 */
function WeekOverWeek() {
  const [points, setPoints] = useState<SalesTrendPoint[] | null>(null);

  useEffect(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 13);
    reportsApi
      .salesTrend({ from: toLocalISODate(from), to: toLocalISODate(to) })
      .then((res) => setPoints(res.type === 'daily' ? res.points : null))
      .catch(() => setPoints(null));
  }, []);

  if (!points || points.length < 14) return null;

  const previous = points.slice(0, 7);
  const current = points.slice(7, 14);
  const totals = (week: SalesTrendPoint[]) => {
    const sales = week.reduce((sum, d) => sum + d.sales_paise, 0);
    const bills = week.reduce((sum, d) => sum + d.bill_count, 0);
    return { sales, bills, average: bills > 0 ? Math.round(sales / bills) : 0 };
  };
  const now = totals(current);
  const before = totals(previous);
  const maxDay = Math.max(1, ...points.map((d) => d.sales_paise));

  const rows = [
    { label: 'Sales', value: formatINR(now.sales), prev: formatINR(before.sales), change: percentChange(now.sales, before.sales) },
    { label: 'Bills', value: String(now.bills), prev: String(before.bills), change: percentChange(now.bills, before.bills) },
    { label: 'Avg Bill', value: formatINR(now.average), prev: formatINR(before.average), change: percentChange(now.average, before.average) },
  ];

  return (
    <Card className="p-3 md:p-6">
      <div className="flex items-center justify-between mb-2 md:mb-4">
        <h3 className="font-semibold text-sm md:text-base text-slate-800">Week-over-Week</h3>
        <span className="hidden md:inline text-xs text-slate-400">Last 7 days vs previous 7 days</span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 md:gap-4 mb-2 md:mb-5">
        {rows.map((row) => (
          <div key={row.label} className="rounded-lg md:rounded-xl bg-slate-50 p-2 md:p-3">
            <p className="text-[11px] md:text-xs text-slate-500">{row.label}</p>
            <p className="text-sm md:text-lg font-bold text-slate-800 truncate">{row.value}</p>
            <ChangeBadge change={row.change} />
            <p className="hidden md:block text-[11px] text-slate-400 mt-0.5">Prev {row.prev}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 md:gap-4 text-[11px] md:text-xs text-slate-500 mb-1 md:mb-2">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-brand-500" /> This week</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> Previous week</span>
      </div>
      <div className="grid grid-cols-7 gap-1.5 md:gap-3">
        {current.map((day, i) => {
          const prevDay = previous[i];
          const weekday = new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' });
          return (
            <div key={day.date} className="flex flex-col items-center gap-1">
              <div className="h-14 md:h-24 w-full flex items-end justify-center gap-1">
                <div
                  title={`${prevDay.label}: ${formatINR(prevDay.sales_paise)}`}
                  className="w-2.5 md:w-4 rounded-t bg-slate-300"
                  style={{ height: `${(prevDay.sales_paise / maxDay) * 100}%`, minHeight: prevDay.sales_paise > 0 ? 2 : 0 }}
                />
                <div
                  title={`${day.label}: ${formatINR(day.sales_paise)}`}
                  className="w-2.5 md:w-4 rounded-t bg-brand-500"
                  style={{ height: `${(day.sales_paise / maxDay) * 100}%`, minHeight: day.sales_paise > 0 ? 2 : 0 }}
                />
              </div>
              <span className="text-[11px] text-slate-500">{weekday}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export function Reports() {
  const [metric, setMetric] = useState<'revenue' | 'quantity'>('revenue');
  const [dateRange, setDateRange] = useState<RangePreset>('today');
  const [trendView, setTrendView] = useState<'revenue' | 'bills'>('revenue');
  const [topItemsView, setTopItemsView] = useState<'chart' | 'table'>('chart');

  // Custom date range inputs
  const default30d = new Date();
  default30d.setDate(default30d.getDate() - 29);
  const [customFrom, setCustomFrom] = useState(toLocalISODate(default30d));
  const [customTo, setCustomTo] = useState(toLocalISODate());

  // Export state
  const [downloading, setDownloading] = useState<'csv' | 'xlsx' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [modalExportType, setModalExportType] = useState<'transactions' | 'summary'>('transactions');
  const [modalScope, setModalScope] = useState<'current' | 'all' | 'custom'>('current');
  const [modalFrom, setModalFrom] = useState(customFrom);
  const [modalTo, setModalTo] = useState(customTo);

  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  const [staffSales, setStaffSales] = useState<StaffSales[]>([]);
  const [trendPoints, setTrendPoints] = useState<SalesTrendPoint[]>([]);
  const [trendType, setTrendType] = useState<'hourly' | 'daily'>('hourly');
  const [trendPayments, setTrendPayments] = useState<SalesTrendResponse['payment_breakdown'] | null>(null);
  const [categorySales, setCategorySales] = useState<CategorySalesItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Compute from/to based on selected range
  const getDateRange = useCallback((key: RangePreset): { from?: string; to?: string } => {
    const now = new Date();
    const todayStr = toLocalISODate(now);
    if (key === 'today') return { from: todayStr, to: todayStr };
    if (key === 'yesterday') {
      const d = new Date(now);
      d.setDate(d.getDate() - 1);
      const y = toLocalISODate(d);
      return { from: y, to: y };
    }
    if (key === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      return { from: toLocalISODate(d), to: todayStr };
    }
    if (key === '30d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      return { from: toLocalISODate(d), to: todayStr };
    }
    if (key === 'month') {
      const d = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toLocalISODate(d), to: todayStr };
    }
    if (key === 'all') {
      return { from: undefined, to: undefined };
    }
    return { from: customFrom || todayStr, to: customTo || todayStr };
  }, [customFrom, customTo]);

  const { from: activeFrom, to: activeTo } = getDateRange(dateRange);

  // Each effect only depends on what its data actually depends on, so changing the metric
  // refetches top items only, and changing the date range does not refetch the today summary.
  const loadSummary = useCallback(() => {
    reportsApi.todaySummary().then(setSummary).catch(() => undefined);
  }, []);

  const loadRangeData = useCallback(() => {
    setLoading(true);
    Promise.allSettled([
      reportsApi.salesByStaff({ from: activeFrom, to: activeTo }),
      reportsApi.salesTrend({ from: activeFrom, to: activeTo }),
      reportsApi.categorySales({ from: activeFrom, to: activeTo }),
    ])
      .then(([st, tr, cat]) => {
        if (st.status === 'fulfilled') setStaffSales(st.value.staff);
        if (tr.status === 'fulfilled') {
          setTrendPoints(tr.value.points);
          setTrendType(tr.value.type);
          setTrendPayments(tr.value.payment_breakdown ?? null);
        }
        if (cat.status === 'fulfilled') setCategorySales(cat.value.categories);
      })
      .finally(() => setLoading(false));
  }, [activeFrom, activeTo]);

  const loadTopItems = useCallback(() => {
    reportsApi
      .topItems({ from: activeFrom, to: activeTo, metric: metric === 'revenue' ? 'revenue' : 'qty' })
      .then((r) => setTopItems(r.items))
      .catch(() => undefined);
  }, [activeFrom, activeTo, metric]);

  const loadData = useCallback(() => {
    loadSummary();
    loadRangeData();
    loadTopItems();
  }, [loadSummary, loadRangeData, loadTopItems]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadRangeData(); }, [loadRangeData]);
  useEffect(() => { loadTopItems(); }, [loadTopItems]);


  // Direct export download handler
  const handleDirectExport = async (format: 'csv' | 'xlsx', type: 'transactions' | 'summary' = 'transactions') => {
    setDownloading(format);
    setExportError(null);
    try {
      await reportsApi.downloadExport({
        format,
        type,
        from: activeFrom,
        to: activeTo,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed. Please check permissions and try again.';
      setExportError(msg);
    } finally {
      setDownloading(null);
    }
  };

  // Modal download handler with custom configuration
  const handleModalDownload = async (format: 'csv' | 'xlsx') => {
    setDownloading(format);
    setExportError(null);
    try {
      let f: string | undefined;
      let t: string | undefined;

      if (modalScope === 'current') {
        f = activeFrom;
        t = activeTo;
      } else if (modalScope === 'custom') {
        f = modalFrom;
        t = modalTo;
      } else {
        // all
        f = undefined;
        t = undefined;
      }

      await reportsApi.downloadExport({
        format,
        type: modalExportType,
        from: f,
        to: t,
      });
      setExportModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed. Please try again.';
      setExportError(msg);
    } finally {
      setDownloading(null);
    }
  };

  // Computed summary metrics
  const totalTrendRevenue = trendPoints.reduce((acc, p) => acc + (p.sales_paise || 0), 0);
  const totalTrendBills = trendPoints.reduce((acc, p) => acc + (p.bill_count || 0), 0);

  // Best performing hour or day
  const peakPoint = trendPoints.reduce<SalesTrendPoint | null>((peak, p) => {
    if (!peak || p.sales_paise > peak.sales_paise) return p;
    return peak;
  }, null);

  // Payment Breakdown data for Donut Chart
  // Priority: use trendPayments (freshly fetched for the current range) when available — this
  // covers both single-day (hourly) and "yesterday" ranges. For multi-day ranges the backend
  // puts per-day cash/upi/card inside each trend point, so we sum those. We only fall back to
  // the today-summary payment_breakdown when trendPayments hasn't loaded yet for today's view.
  const useTrendPayments = trendType === 'hourly' && !!trendPayments;
  const useSummaryForPayments = !useTrendPayments && dateRange === 'today' && !!summary;
  const paymentTotals = useTrendPayments
    ? {
        upi_paise: trendPayments!.upi_paise || 0,
        cash_paise: trendPayments!.cash_paise || 0,
        card_paise: trendPayments!.card_paise || 0,
      }
    : useSummaryForPayments
    ? {
        upi_paise: summary!.payment_breakdown.upi_paise || 0,
        cash_paise: summary!.payment_breakdown.cash_paise || 0,
        card_paise: summary!.payment_breakdown.card_paise || 0,
      }
    : trendPoints.reduce(
        (acc, p) => ({
          upi_paise: acc.upi_paise + (p.upi_paise || 0),
          cash_paise: acc.cash_paise + (p.cash_paise || 0),
          card_paise: acc.card_paise + (p.card_paise || 0),
        }),
        { upi_paise: 0, cash_paise: 0, card_paise: 0 },
      );
  // Wallet, room-charge and platform ("Other") payments, merged by label.
  const otherPayments = (() => {
    const byLabel = new Map<string, number>();
    const source = useTrendPayments
      ? trendPayments!.other ?? []
      : useSummaryForPayments
      ? summary!.payment_breakdown.other ?? []
      : trendPoints.flatMap((p) => p.other ?? []);
    for (const o of source) byLabel.set(o.label, (byLabel.get(o.label) ?? 0) + o.amount_paise);
    return [...byLabel.entries()].map(([name, value]) => ({ name, value })).sort((x, y) => y.value - x.value);
  })();
  // Grand total shown in the badge and used for percentage calculations — always matches the
  // top KPI card so users see a consistent number across the page.
  const paymentGrandTotal = useSummaryForPayments
    ? summary!.total_sales_paise
    : totalTrendRevenue;

  const paymentBreakdownData = (() => {
    const pb = paymentTotals;
    const entries = [
      { name: 'UPI', value: pb.upi_paise, color: PAYMENT_COLORS.upi },
      { name: 'Cash', value: pb.cash_paise, color: PAYMENT_COLORS.cash },
      { name: 'Card', value: pb.card_paise, color: PAYMENT_COLORS.card },
      ...otherPayments.map((o, i) => ({ ...o, color: OTHER_PAYMENT_PALETTE[i % OTHER_PAYMENT_PALETTE.length] })),
    ].filter((item) => item.value > 0);
    if (paymentGrandTotal === 0) return [];

    // Percentages are computed against the sum of collected payments (not the bill total),
    // so they always add up to 100% regardless of tips/rounding differences.
    // The badge on the card separately shows the bill total matching the top KPI card.
    const paymentSum = entries.reduce((s, e) => s + e.value, 0);
    if (paymentSum === 0) return [];

    // Largest-remainder method: floor each percentage, then distribute remaining
    // percentage points to the entries with the biggest fractional parts.
    // This guarantees percentages always sum to exactly 100.
    const exact = entries.map((item) => (item.value / paymentSum) * 100);
    const floored = exact.map(Math.floor);
    const remainder = 100 - floored.reduce((s, v) => s + v, 0);
    const fractions = exact.map((v, i) => ({ i, frac: v - floored[i] }))
      .sort((a, b) => b.frac - a.frac);
    for (let k = 0; k < remainder; k++) floored[fractions[k].i]++;

    return entries.map((item, i) => ({ ...item, percentage: floored[i] }));
  })();

  const topItemsChartData = topItems.slice(0, 7).map((item) => ({
    name: item.name.length > 18 ? item.name.slice(0, 16) + '…' : item.name,
    fullName: item.name,
    quantity: Number(item.quantity) || 0,
    revenue_paise: item.revenue_paise,
    revenue_inr: Math.round(item.revenue_paise / 100),
  }));

  const staffChartData = staffSales.map((s) => ({
    ...s,
    sales_inr: Math.round(s.total_sales_paise / 100),
  }));

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-medium text-slate-500">Loading reporting analytics…</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-3 md:p-6 max-w-7xl mx-auto space-y-3 md:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 md:gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg md:text-2xl font-bold text-slate-800">Reports & Analytics</h1>
            <span className="hidden md:inline-flex"><Badge color="purple" dot>Live Insights</Badge></span>
          </div>
          <p className="hidden md:block text-slate-500 mt-1 text-sm">
            Interactive sales trends, item velocity, payment distribution, and transaction export
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="shadow-sm cursor-pointer"
            onClick={() => handleDirectExport('csv', 'transactions')}
            disabled={!!downloading}
          >
            {downloading === 'csv' ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
            ) : (
              <Download className="w-4 h-4 text-slate-500" />
            )}
            <span className="hidden md:inline">{downloading === 'csv' ? 'Downloading…' : 'Export CSV'}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="shadow-sm cursor-pointer"
            onClick={() => handleDirectExport('xlsx', 'transactions')}
            disabled={!!downloading}
          >
            {downloading === 'xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            )}
            <span className="hidden md:inline">{downloading === 'xlsx' ? 'Downloading…' : 'Export Excel'}</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="border border-slate-200 text-slate-600 cursor-pointer"
            onClick={() => {
              setModalFrom(customFrom);
              setModalTo(customTo);
              setExportModalOpen(true);
            }}
            title="Advanced export and date options"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Options</span>
          </Button>
        </div>
      </div>

      {/* Export Error Banner */}
      {exportError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center justify-between animate-fade-in">
          <span>{exportError}</span>
          <button
            onClick={() => setExportError(null)}
            className="p-1 rounded-md text-red-500 hover:text-red-800 hover:bg-red-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Date range picker pills + Custom Range controls */}
      <div className="bg-white p-2 md:p-3 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-xs space-y-2 md:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3">
          <div className="flex w-full md:w-auto flex-nowrap md:flex-wrap items-center gap-1 md:gap-1.5 overflow-x-auto md:overflow-visible">
            {[
              { key: 'today', label: 'Today', icon: Clock },
              { key: 'yesterday', label: 'Yesterday', icon: CalendarDays },
              { key: '7d', label: 'Last 7 days', icon: TrendingUp },
              { key: '30d', label: 'Last 30 days', icon: BarChart3 },
              { key: 'month', label: 'This Month', icon: CalendarDays },
              { key: 'all', label: 'All Transactions', icon: Layers },
              { key: 'custom', label: 'Custom Range', icon: Calendar },
            ].map((r) => {
              const Icon = r.icon;
              const active = dateRange === r.key;
              return (
                <button
                  key={r.key}
                  onClick={() => setDateRange(r.key as RangePreset)}
                  className={clsx(
                    'flex shrink-0 items-center gap-1.5 px-2.5 md:px-3 py-1 md:py-1.5 rounded-lg md:rounded-xl text-xs md:text-sm font-medium whitespace-nowrap transition-all cursor-pointer',
                    active
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/20'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80',
                  )}
                >
                  <Icon className={clsx('hidden md:block w-3.5 h-3.5', active ? 'text-white' : 'text-slate-400')} />
                  {r.label}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] md:text-xs text-slate-500 font-medium px-1 md:px-2 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>
              {dateRange === 'all'
                ? 'All Recorded Transactions'
                : `Period: ${activeFrom ?? 'Beginning'} to ${activeTo ?? 'Today'}`}
            </span>
          </div>
        </div>

        {/* Custom date range inputs when 'custom' is active */}
        {dateRange === 'custom' && (
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">From:</label>
              <input
                type="date"
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:border-brand-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-500">To:</label>
              <input
                type="date"
                value={customTo}
                min={customFrom || undefined}
                max={toLocalISODate()}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50 focus:bg-white focus:outline-none focus:border-brand-500"
              />
            </div>
            <button
              onClick={() => loadData()}
              className="px-3 py-1.5 rounded-xl bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 transition-colors cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        )}
      </div>

      {/* Summary KPI stats: compact strip on mobile, cards from md up */}
      {summary && (
        <>
          <div className="md:hidden grid grid-cols-3 divide-x divide-slate-100 rounded-xl border border-slate-200/80 bg-white py-2">
            {[
              { label: 'Sales', value: formatINR(dateRange === 'today' ? summary.total_sales_paise : totalTrendRevenue || summary.total_sales_paise) },
              { label: 'Bills', value: String(dateRange === 'today' ? summary.bill_count : totalTrendBills || summary.bill_count) },
              { label: 'Avg Bill', value: formatINR(summary.average_bill_paise) },
            ].map((k) => (
              <div key={k.label} className="px-2 text-center min-w-0">
                <p className="text-[10px] uppercase tracking-wide text-slate-400">{k.label}</p>
                <p className="text-sm font-bold text-slate-800 truncate">{k.value}</p>
              </div>
            ))}
          </div>
          <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <StatCard
            label={dateRange === 'today' ? "Today's Total Sales" : 'Period Sales'}
            value={formatINR(dateRange === 'today' ? summary.total_sales_paise : totalTrendRevenue || summary.total_sales_paise)}
            icon={<TrendingUp className="w-6 h-6" />}
            accent="brand"
          />
          <StatCard
            label="Bills Closed"
            value={String(dateRange === 'today' ? summary.bill_count : totalTrendBills || summary.bill_count)}
            icon={<Receipt className="w-6 h-6" />}
            accent="blue"
          />
          <StatCard
            label="Average Bill Value"
            value={formatINR(summary.average_bill_paise)}
            icon={<Users className="w-6 h-6" />}
            accent="green"
          />
          </div>
        </>
      )}

      {/* Main Interactive Trend Chart */}
      <Card className="p-3 md:p-6 space-y-2 md:space-y-4">
        <div className="flex items-center justify-between gap-2 md:gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800 text-sm md:text-lg">
                {trendType === 'hourly' ? 'Sales Velocity by Hour' : 'Daily Revenue Trajectory'}
              </h3>
              {peakPoint && peakPoint.sales_paise > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                  <Sparkles className="w-3 h-3" />
                  Peak: {peakPoint.label} ({formatINR(peakPoint.sales_paise)})
                </span>
              )}
            </div>
            <p className="hidden md:block text-slate-500 text-sm mt-0.5">
              {trendType === 'hourly'
                ? 'Spot peak meal times and revenue rushes across the day'
                : 'Day-by-day revenue progression and customer traffic pattern'}
            </p>
          </div>

          <div className="flex items-center gap-0.5 md:gap-1 bg-slate-100 p-0.5 md:p-1 rounded-lg md:rounded-xl shrink-0">
            <button
              onClick={() => setTrendView('revenue')}
              className={clsx(
                'px-2 md:px-3 py-1 md:py-1.5 rounded-md md:rounded-lg text-[11px] md:text-xs font-semibold transition-all cursor-pointer',
                trendView === 'revenue'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              Revenue (₹)
            </button>
            <button
              onClick={() => setTrendView('bills')}
              className={clsx(
                'px-2 md:px-3 py-1 md:py-1.5 rounded-md md:rounded-lg text-[11px] md:text-xs font-semibold transition-all cursor-pointer',
                trendView === 'bills'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              Bill Count
            </button>
          </div>
        </div>

        {/* Recharts Area Chart */}
        <div className="h-40 sm:h-72 w-full md:pt-2">
          {trendPoints.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
              No sales data available for this range
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendPoints} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="trendBillsGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  interval={trendType === 'hourly' ? 2 : 'preserveStartEnd'}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(val) => {
                    if (trendView === 'revenue') {
                      const inr = Math.round(val / 100);
                      if (inr >= 100000) return `₹${(inr / 100000).toFixed(1)}L`;
                      if (inr >= 1000) return `₹${Math.round(inr / 1000)}k`;
                      return `₹${inr}`;
                    }
                    return String(val);
                  }}
                />
                <Tooltip content={<TrendTooltip />} />
                {trendView === 'revenue' ? (
                  <Area
                    type="monotone"
                    dataKey="sales_paise"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#trendRevenueGradient)"
                    activeDot={{ r: 6, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                ) : (
                  <Area
                    type="monotone"
                    dataKey="bill_count"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#trendBillsGradient)"
                    activeDot={{ r: 6, fill: '#06b6d4', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Middle Row: Payment Methods & Category Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-6">
        {/* Payment Methods Donut */}
        <Card className="p-3 md:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2 md:mb-3">
            <div>
              <h3 className="font-bold text-slate-800 text-sm md:text-lg flex items-center gap-2">
                <PieIcon className="hidden md:block w-5 h-5 text-brand-600" />
                Payment Modes
              </h3>
              <p className="hidden md:block text-slate-500 text-sm">Tender distribution and collections</p>
            </div>
            {paymentGrandTotal > 0 && (
              <Badge color="green" dot>
                {formatINR(paymentGrandTotal)}
              </Badge>
            )}
          </div>

          {paymentBreakdownData.length === 0 ? (
            <div className="h-24 md:h-56 flex flex-col items-center justify-center text-slate-400 text-sm">
              <CreditCard className="w-8 h-8 text-slate-300 mb-2" />
              No payments recorded yet
            </div>
          ) : (
            <div className="grid grid-cols-2 items-center gap-2 md:gap-4 py-1 md:py-2">
              <div className="h-32 md:h-48 w-full relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentBreakdownData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={34}
                      outerRadius={52}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {paymentBreakdownData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [formatINR(Number(val) || 0), 'Amount']}
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderRadius: '0.75rem',
                        border: 'none',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center Callout */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="hidden md:block text-[10px] uppercase font-bold text-slate-400 tracking-wider">Top Mode</span>
                  <span className="text-xs md:text-sm font-bold text-slate-800">
                    {paymentBreakdownData[0]?.name || 'N/A'}
                  </span>
                </div>
              </div>

              {/* Legend with numbers */}
              <div className="space-y-1.5 md:space-y-2.5">
                {paymentBreakdownData.map((item) => {
                  let Icon = item.name === 'Card' ? CreditCard : Globe;
                  if (item.name === 'Cash') Icon = Banknote;
                  if (item.name === 'UPI') Icon = Smartphone;

                  return (
                    <div
                      key={item.name}
                      className="flex items-center justify-between p-1.5 md:p-2.5 rounded-lg md:rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className="hidden md:flex w-7 h-7 rounded-lg items-center justify-center text-white"
                          style={{ backgroundColor: item.color }}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-700">{item.name}</p>
                          <p className="text-[10px] md:text-[11px] text-slate-400">{item.percentage}%<span className="hidden md:inline"> of sales</span></p>
                        </div>
                      </div>
                      <span className="text-[11px] md:text-xs font-bold text-slate-800">{formatINR(item.value)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Category Sales Distribution */}
        <Card className="p-3 md:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2 md:mb-3">
            <div>
              <h3 className="font-bold text-slate-800 text-sm md:text-lg flex items-center gap-2">
                <Layers className="hidden md:block w-5 h-5 text-indigo-600" />
                Category Share
              </h3>
              <p className="hidden md:block text-slate-500 text-sm">Revenue mix across menu departments</p>
            </div>
            <span className="text-xs text-slate-400 font-medium">{categorySales.length} categories</span>
          </div>

          {categorySales.length === 0 ? (
            <div className="h-24 md:h-56 flex flex-col items-center justify-center text-slate-400 text-sm">
              <Layers className="w-8 h-8 text-slate-300 mb-2" />
              No category sales recorded for this period
            </div>
          ) : (
            <div className="space-y-2 md:space-y-3 py-1">
              {categorySales.slice(0, 5).map((cat, idx) => {
                const color = CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
                return (
                  <div key={cat.category_id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                        {cat.name}
                        <span className="text-[11px] text-slate-400 font-normal">({cat.quantity} sold)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{formatINR(cat.revenue_paise)}</span>
                        <span className="text-[11px] font-semibold text-slate-500 w-9 text-right">
                          {cat.percentage}%
                        </span>
                      </div>
                    </div>
                    {/* Progress Bar */}
                    <div className="h-1 md:h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(cat.percentage, 4)}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Top Items Section (Horizontal Bar Chart + Table View) */}
      <Card className="p-3 md:p-6 space-y-2 md:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 md:gap-3">
          <div>
            <h3 className="font-bold text-slate-800 text-sm md:text-lg flex items-center gap-2">
              <BarChart3 className="hidden md:block w-5 h-5 text-brand-600" />
              Top Performing Items
            </h3>
            <p className="hidden md:block text-slate-500 text-sm">Ranked by overall business impact</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View switcher: Chart vs Table */}
            <div className="flex bg-slate-100 rounded-xl p-1">
              <button
                onClick={() => setTopItemsView('chart')}
                className={clsx(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  topItemsView === 'chart' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500',
                )}
              >
                Chart
              </button>
              <button
                onClick={() => setTopItemsView('table')}
                className={clsx(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  topItemsView === 'table' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500',
                )}
              >
                Table
              </button>
            </div>

            {/* Metric switcher: Revenue vs Quantity */}
            <div className="flex bg-slate-100 rounded-xl p-1">
              <button
                onClick={() => setMetric('revenue')}
                className={clsx(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  metric === 'revenue' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500',
                )}
              >
                By Revenue
              </button>
              <button
                onClick={() => setMetric('quantity')}
                className={clsx(
                  'px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  metric === 'quantity' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-500',
                )}
              >
                By Quantity
              </button>
            </div>
          </div>
        </div>

        {topItems.length === 0 ? (
          <div className="py-6 md:py-12 text-center text-sm text-slate-400">
            No item sales data for this period
          </div>
        ) : topItemsView === 'chart' ? (
          /* Horizontal Bar Chart for top items */
          <div className="h-52 sm:h-72 w-full md:pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topItemsChartData}
                layout="vertical"
                margin={{ top: 2, right: 16, left: 0, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis
                  type="number"
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(val) =>
                    metric === 'revenue'
                      ? val >= 1000
                        ? `₹${Math.round(val / 1000)}k`
                        : `₹${val}`
                      : String(val)
                  }
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#334155', fontSize: 12, fontWeight: 500 }}
                  width={90}
                />
                <Tooltip content={<BarItemTooltip />} />
                <Bar
                  dataKey={metric === 'revenue' ? 'revenue_inr' : 'quantity'}
                  fill="#4f46e5"
                  radius={[0, 8, 8, 0]}
                  barSize={18}
                >
                  {topItemsChartData.map((_, index) => (
                    <Cell
                      key={`top-bar-${index}`}
                      fill={index === 0 ? '#4338ca' : index === 1 ? '#4f46e5' : '#6366f1'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          /* Table View */
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  <th className="text-left text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">#</th>
                  <th className="text-left text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Item</th>
                  <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Quantity</th>
                  <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {topItems.map((item, idx) => (
                  <tr key={item.id} className="border-b border-slate-50 hover:bg-slate-50/80">
                    <td className="py-2 md:py-3 px-2 text-xs text-slate-400 font-medium">{idx + 1}</td>
                    <td className="py-2 md:py-3 px-2 text-sm font-semibold text-slate-700">{item.name}</td>
                    <td className="py-2 md:py-3 px-2 text-sm text-right text-slate-600 font-medium">{item.quantity}</td>
                    <td className="py-2 md:py-3 px-2 text-sm text-right font-bold text-slate-800">
                      {formatINR(item.revenue_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Sales by Staff Member */}
      <Card className="p-3 md:p-6 space-y-2 md:space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-800 text-sm md:text-lg flex items-center gap-2">
              <Users className="hidden md:block w-5 h-5 text-emerald-600" />
              Staff Performance
            </h3>
            <p className="hidden md:block text-slate-500 text-sm">Revenue generated, bills served, and voids</p>
          </div>
          <span className="text-xs text-slate-400 font-medium">{staffSales.length} team members</span>
        </div>

        {staffSales.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            No staff sales recorded for this period
          </div>
        ) : (
          <div className="space-y-3 md:space-y-6">
            {/* Staff Bar comparison (hidden on mobile; the table below has the same numbers) */}
            {staffSales.length > 1 && (
              <div className="hidden md:block h-48 w-full pt-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={staffChartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="staff_name"
                      tickLine={false}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      tickFormatter={(val) => (val >= 1000 ? `₹${Math.round(val / 1000)}k` : `₹${val}`)}
                    />
                    <Tooltip content={<StaffTooltip />} />
                    <Bar dataKey="sales_inr" fill="#10b981" radius={[6, 6, 0, 0]} barSize={28}>
                      {staffChartData.map((_, index) => (
                        <Cell
                          key={`staff-bar-${index}`}
                          fill={index === 0 ? '#059669' : '#10b981'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="text-left text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Staff</th>
                    <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Bills</th>
                    <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Total Sales</th>
                    <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Avg Bill</th>
                    <th className="text-right text-xs font-semibold text-slate-500 py-2 md:py-3 px-2">Voids</th>
                  </tr>
                </thead>
                <tbody>
                  {staffSales.map((s) => (
                    <tr key={s.staff_id} className="border-b border-slate-50 hover:bg-slate-50/80">
                      <td className="py-2 md:py-3 px-2 text-sm font-semibold text-slate-700">{s.staff_name}</td>
                      <td className="py-2 md:py-3 px-2 text-sm text-right text-slate-600 font-medium">{s.bill_count}</td>
                      <td className="py-2 md:py-3 px-2 text-sm text-right font-bold text-slate-800">
                        {formatINR(s.total_sales_paise)}
                      </td>
                      <td className="py-2 md:py-3 px-2 text-sm text-right text-slate-600">
                        {formatINR(s.average_bill_paise)}
                      </td>
                      <td className="py-2 md:py-3 px-2 text-sm text-right">
                        {s.void_count > 0 ? (
                          <Badge color="red">{s.void_count}</Badge>
                        ) : (
                          <span className="text-slate-300">0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* Week-over-week comparison */}
      <WeekOverWeek />

      {/* Advanced Export Modal */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Download Report & Transactions"
        size="md"
      >
        <div className="space-y-4 text-sm">
          <p className="text-slate-500 text-xs">
            Export itemized transactions or daily sales summaries directly into CSV or Excel spreadsheet.
          </p>

          {/* Report Content Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Report Content
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModalExportType('transactions')}
                className={clsx(
                  'p-3 rounded-xl border text-left transition-all cursor-pointer',
                  modalExportType === 'transactions'
                    ? 'border-brand-600 bg-brand-50/50 text-brand-900 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700',
                )}
              >
                <div className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-brand-600" />
                  All Transactions
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Itemized line-by-line bills with bill ID, date/time, table, server, taxes, total, payment method & reference
                </div>
              </button>

              <button
                type="button"
                onClick={() => setModalExportType('summary')}
                className={clsx(
                  'p-3 rounded-xl border text-left transition-all cursor-pointer',
                  modalExportType === 'summary'
                    ? 'border-brand-600 bg-brand-50/50 text-brand-900 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700',
                )}
              >
                <div className="font-semibold text-xs text-slate-800 flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-brand-600" />
                  Daily Sales Summary
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Aggregated daily revenue, bill count, cash/UPI/card split, discounts, voids, and taxes
                </div>
              </button>
            </div>
          </div>

          {/* Date Scope */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Date Scope
            </label>
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'current', label: 'Active Period' },
                  { key: 'all', label: 'All Time' },
                  { key: 'custom', label: 'Custom Dates' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setModalScope(opt.key as 'current' | 'all' | 'custom')}
                    className={clsx(
                      'py-2 px-2.5 rounded-xl text-xs font-medium border text-center transition-all cursor-pointer',
                      modalScope === opt.key
                        ? 'border-brand-600 bg-brand-50 text-brand-800 font-semibold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {modalScope === 'current' && (
                <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  Will download records from{' '}
                  <strong className="text-slate-700">{activeFrom || 'beginning'}</strong> to{' '}
                  <strong className="text-slate-700">{activeTo || 'today'}</strong>.
                </p>
              )}

              {modalScope === 'all' && (
                <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100">
                  Will download <strong className="text-slate-700">all transactions</strong> ever recorded for this outlet without date limits.
                </p>
              )}

              {modalScope === 'custom' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="text-[11px] font-medium text-slate-500 block mb-1">From Date</label>
                    <input
                      type="date"
                      value={modalFrom}
                      onChange={(e) => setModalFrom(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500 block mb-1">To Date</label>
                    <input
                      type="date"
                      value={modalTo}
                      onChange={(e) => setModalTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Download Buttons in Modal */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleModalDownload('csv')}
              disabled={!!downloading}
              className="cursor-pointer"
            >
              {downloading === 'csv' ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
              ) : (
                <Download className="w-4 h-4 text-slate-600" />
              )}
              <span>Download CSV</span>
            </Button>
            <Button
              size="sm"
              onClick={() => handleModalDownload('xlsx')}
              disabled={!!downloading}
              className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              {downloading === 'xlsx' ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-white" />
              )}
              <span>Download Excel (.xlsx)</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

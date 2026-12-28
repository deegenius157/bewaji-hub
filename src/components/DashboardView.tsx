import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import {
  ArrowUpRight,
  ChevronRight,
  Package,
  Receipt,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { NavTab, Product, Retailer, SaleRecord } from '../types';
import { sortByNewest } from '../utils/export';
import {
  formatCompactNGN,
  formatDateTime,
  formatNGN,
  formatStockDisplay,
  getStockStatus,
  getUnitShortLabel,
} from '../utils/format';

interface DashboardMetrics {
  totalRevenue: number;
  ordersCount: number;
  inventoryValuation: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalRetailerDebt: number;
  owingRetailersCount: number;
  paymentBreakdown: {
    cashReceived: number;
    bankTransfer: number;
    creditOwed: number;
    cashPct: number;
    transferPct: number;
    creditPct: number;
  };
  dailySales: Array<{
    key: string;
    day: string;
    dateLabel: string;
    total: number;
    orders: number;
    isToday: boolean;
  }>;
  weeklySalesTotal: number;
  topProducts: Array<{
    product: Product;
    soldRevenue: number;
    soldUnits: number;
    soldOrders: number;
  }>;
  topRetailers: Retailer[];
}

interface DashboardViewProps {
  metrics: DashboardMetrics;
  sales: SaleRecord[];
  onNavigate: (tab: NavTab, options?: { stockFilter?: string; retailerId?: string }) => void;
}

const ACCENT_BG: Record<Product['accent'], string> = {
  blue: 'bg-blue-50 text-blue-600 ring-blue-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  violet: 'bg-violet-50 text-violet-600 ring-violet-100',
  rose: 'bg-rose-50 text-rose-600 ring-rose-100',
  cyan: 'bg-cyan-50 text-cyan-600 ring-cyan-100',
};

export function DashboardView({ metrics, sales, onNavigate }: DashboardViewProps) {
  const [retailerFilter, setRetailerFilter] = useState<'all' | 'top' | 'owing'>('all');
  const [salesHistoryOpen, setSalesHistoryOpen] = useState(false);

  const maxDailySale = useMemo(
    () => Math.max(...metrics.dailySales.map((d) => d.total), 1),
    [metrics.dailySales]
  );

  const productUnitMap = useMemo(() => {
    const map = new Map<string, Product['unit']>();
    for (const entry of metrics.topProducts) {
      map.set(entry.product.id, entry.product.unit);
    }
    return map;
  }, [metrics.topProducts]);

  const displayedRetailers = useMemo(() => {
    if (retailerFilter === 'owing') {
      return [...metrics.topRetailers]
        .filter((r) => r.total_owed > 0)
        .sort((a, b) => b.total_owed - a.total_owed);
    }
    if (retailerFilter === 'top') {
      return [...metrics.topRetailers].sort((a, b) => b.total_purchased - a.total_purchased);
    }
    return metrics.topRetailers;
  }, [metrics.topRetailers, retailerFilter]);

  const chartRetailers = useMemo(() => {
    const list = displayedRetailers.slice(0, 5);
    const maxVal = Math.max(
      ...list.map((r) => (retailerFilter === 'owing' ? r.total_owed : r.total_purchased)),
      1
    );
    return list.map((r, idx) => {
      const val = retailerFilter === 'owing' ? r.total_owed : r.total_purchased;
      return {
        ...r,
        shortName: r.name.split(' ').slice(0, 2).join(' '),
        metricValue: val,
        pct: Math.max(14, Math.round((val / maxVal) * 100)),
        isLeader: idx === 0 && val > 0,
      };
    });
  }, [displayedRetailers, retailerFilter]);

  const spotlightRetailer = displayedRetailers[0];

  const todaySales = metrics.dailySales[metrics.dailySales.length - 1];

  return (
    <div className="space-y-5">
      {/* TOP BENTO ROW */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* 1. Sales Revenue + Dark Orders Pill Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] xl:col-span-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#2563EB]" />
              <h2 className="text-sm font-bold text-[#111315]">Sales Revenue</h2>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              Live Ledger
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-stretch">
            {/* Big Naira Revenue Figure */}
            <div className="flex flex-col justify-between sm:col-span-6">
              <div>
                <div className="text-3xl font-extrabold tracking-tight text-[#111315] tabular-nums sm:text-[34px]">
                  {formatCompactNGN(metrics.totalRevenue)}
                </div>
                <div className="mt-1 text-xs font-semibold text-slate-600 tabular-nums">
                  {formatNGN(metrics.totalRevenue)}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  Total wholesale revenue across recorded sales.
                </p>
              </div>
              <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Today: {formatNGN(todaySales?.total ?? 0)}</span>
              </div>
            </div>

            {/* Dark Charcoal Orders Recorded Sub-Card */}
            <div className="relative flex flex-col justify-between rounded-2xl bg-[#1A1D1F] p-4 text-white shadow-md sm:col-span-6">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium leading-tight text-zinc-300">
                  Orders
                  <br />
                  Recorded
                </span>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-zinc-100">
                  <Receipt className="h-4 w-4" />
                </div>
              </div>

              <div className="my-3">
                <div className="text-3xl font-extrabold tracking-tight tabular-nums">
                  {metrics.ordersCount}
                </div>
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                  <span>{todaySales?.orders ?? 0} today</span>
                  <ArrowUpRight className="h-3 w-3" />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onNavigate('record-sale')}
                  className="text-[11px] font-semibold text-blue-300 transition hover:text-blue-200"
                >
                  + Record Sale
                </button>
                <button
                  type="button"
                  onClick={() => setSalesHistoryOpen(true)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                  title="View recorded orders"
                  aria-label="View recorded orders"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Total Sales Vertical Bar Chart Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-[#111315]" />
                <h2 className="text-sm font-bold text-[#111315]">Total Sales</h2>
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
                <span className="font-bold text-slate-800">
                  {formatCompactNGN(metrics.weeklySalesTotal)}
                </span>{' '}
                in last 7 days
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sales-history')}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
            >
              View all
            </button>
          </div>

          <div className="mt-4 h-[155px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.dailySales}
                margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
                barCategoryGap="24%"
              >
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 11, fontWeight: 600 }}
                  dy={6}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(37, 99, 235, 0.06)', radius: 10 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as DashboardMetrics['dailySales'][number];
                    return (
                      <div className="rounded-xl border border-slate-200 bg-[#111315] px-3 py-2 text-xs text-white shadow-xl">
                        <div className="font-semibold text-zinc-300">
                          {item.day} • {item.dateLabel}
                        </div>
                        <div className="mt-0.5 text-sm font-extrabold text-white tabular-nums">
                          {formatNGN(item.total)}
                        </div>
                        <div className="text-[11px] text-blue-300">
                          {item.orders} {item.orders === 1 ? 'order' : 'orders'}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="total" radius={[8, 8, 8, 8]} maxBarSize={26}>
                  {metrics.dailySales.map((entry) => {
                    const isPeak = entry.total === maxDailySale && entry.total > 0;
                    const fill = entry.isToday
                      ? '#2563EB'
                      : isPeak
                      ? '#3B82F6'
                      : '#E2E8F0';
                    return <Cell key={entry.key} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Inventory Valuation Electric Blue Hero Card + 4 Color-Coded Status Pills */}
        <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200/75 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)] xl:col-span-4">
          {/* Electric Blue Valuation Hero */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#2563EB] to-[#1D4ED8] p-4 text-white shadow-md shadow-blue-600/20">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100/90">
                  Inventory Valuation
                </div>
                <div className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums sm:text-[28px]">
                  {formatNGN(metrics.inventoryValuation)}
                </div>
              </div>
              {/* Crisp Sparkline SVG */}
              <svg
                viewBox="0 0 84 36"
                className="h-9 w-20 shrink-0 text-blue-200/90"
                fill="none"
              >
                <path
                  d="M2 28C10 26 14 14 24 18C34 22 39 9 49 12C59 15 64 21 72 10C76 5 79 4 82 5"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="82" cy="5" r="2.5" fill="#FFFFFF" />
              </svg>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-blue-100">
              <span>Live stock value (cartons, packs &amp; bags)</span>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="inline-flex items-center gap-0.5 font-bold text-white hover:underline"
              >
                Stock <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* 4 Color-Coded Mini Status Pills */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavigate('inventory', { stockFilter: 'in_stock' })}
              className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-emerald-500 to-green-500 px-3 py-2.5 text-left text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
            >
              <span className="text-lg font-extrabold leading-none tabular-nums">
                {metrics.inStockCount}
              </span>
              <span className="mt-1.5 text-[11px] font-semibold leading-tight text-emerald-50">
                In Stock
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('inventory', { stockFilter: 'low_stock' })}
              className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 px-3 py-2.5 text-left text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
            >
              <span className="text-lg font-extrabold leading-none tabular-nums">
                {metrics.lowStockCount}
              </span>
              <span className="mt-1.5 text-[11px] font-semibold leading-tight text-violet-50">
                Low Stock
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('inventory', { stockFilter: 'out_of_stock' })}
              className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 px-3 py-2.5 text-left text-white shadow-xs transition hover:brightness-105 active:scale-[0.98]"
            >
              <span className="text-lg font-extrabold leading-none tabular-nums">
                {metrics.outOfStockCount}
              </span>
              <span className="mt-1.5 text-[11px] font-semibold leading-tight text-rose-50">
                Out of Stock
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('retailers')}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-left text-slate-900 transition hover:bg-slate-200/80 active:scale-[0.98]"
            >
              <span className="truncate text-sm font-extrabold leading-tight tabular-nums">
                {formatCompactNGN(metrics.totalRetailerDebt)}
              </span>
              <span className="mt-1.5 text-[11px] font-semibold leading-tight text-slate-600">
                Retailer Debt
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* MIDDLE / BOTTOM BENTO ROW */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Stack: Payment Breakdown + Top Products */}
        <div className="flex flex-col gap-5 xl:col-span-5">
          {/* Payment Breakdown Card */}
          <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Wallet className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[#111315]">Payment Breakdown</h2>
                  <p className="text-[11px] font-medium text-slate-500">
                    Cash, Transfer &amp; Outstanding Credit Split
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                All Time
              </span>
            </div>

            {/* 3 Rounded Horizontal Gradient Progress Bars */}
            <div className="mt-5 space-y-4">
              {/* Cash Received */}
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-slate-600">
                      Cash Received
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-sm font-extrabold text-[#111315]">
                      {formatNGN(metrics.paymentBreakdown.cashReceived)}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      {metrics.paymentBreakdown.cashPct}%
                    </span>
                  </div>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 to-green-600 transition-all duration-500"
                    style={{
                      width: `${Math.max(
                        metrics.paymentBreakdown.cashReceived > 0 ? 6 : 0,
                        metrics.paymentBreakdown.cashPct
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Bank Transfer */}
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                    <span className="text-xs font-semibold text-slate-600">
                      Bank Transfer
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-sm font-extrabold text-[#111315]">
                      {formatNGN(metrics.paymentBreakdown.bankTransfer)}
                    </span>
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                      {metrics.paymentBreakdown.transferPct}%
                    </span>
                  </div>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 via-violet-500 to-indigo-600 transition-all duration-500"
                    style={{
                      width: `${Math.max(
                        metrics.paymentBreakdown.bankTransfer > 0 ? 6 : 0,
                        metrics.paymentBreakdown.transferPct
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Credit / Balance Owed */}
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-slate-600">
                      Credit / Balance Owed
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-sm font-extrabold text-rose-600">
                      {formatNGN(metrics.paymentBreakdown.creditOwed)}
                    </span>
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                      {metrics.paymentBreakdown.creditPct}%
                    </span>
                  </div>
                </div>
                <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100 p-0.5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-400 via-rose-500 to-red-600 transition-all duration-500"
                    style={{
                      width: `${Math.max(
                        metrics.paymentBreakdown.creditOwed > 0 ? 6 : 0,
                        metrics.paymentBreakdown.creditPct
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Top Products Card */}
          <div className="flex-1 rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-[#2563EB]" />
                <h2 className="text-sm font-bold text-[#111315]">Top Products</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                View all
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {metrics.topProducts.slice(0, 5).map(({ product, soldOrders }) => {
                const status = getStockStatus(product);
                return (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ring-1 ${
                          ACCENT_BG[product.accent]
                        }`}
                      >
                        <Package className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-[#111315] sm:text-sm">
                          {product.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-slate-500">
                          <span>
                            {formatStockDisplay(
                              product.current_stock_pieces,
                              product.pieces_per_carton,
                              false,
                              product.unit
                            )}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                              status === 'out_of_stock'
                                ? 'bg-rose-50 text-rose-600'
                                : status === 'low_stock'
                                ? 'bg-violet-50 text-violet-600'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {status === 'out_of_stock'
                              ? 'Out'
                              : status === 'low_stock'
                              ? 'Low'
                              : 'In Stock'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-xs font-extrabold text-[#111315] sm:text-sm">
                        {formatNGN(product.carton_price)}
                        <span className="text-[10px] font-medium text-slate-400">
                          {' '}
                          /{getUnitShortLabel(product.unit)}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                        {soldOrders} {soldOrders === 1 ? 'order' : 'orders'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Top Retailers Card (mirrors Retail-X Top Market Demand) */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] xl:col-span-7">
          <div>
            {/* Header + Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-[#2563EB]" />
                <h2 className="text-sm font-bold text-[#111315]">Top Retailers</h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Retailers' },
                    { id: 'top', label: 'Top Buyers' },
                    { id: 'owing', label: `Owing (${metrics.owingRetailersCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRetailerFilter(tab.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      retailerFilter === tab.id
                        ? 'bg-[#111315] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onNavigate('retailers')}
                  className="ml-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  View all
                </button>
              </div>
            </div>

            {/* Spotlight Retailer Strip */}
            {spotlightRetailer && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F4F5F7] px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2563EB] text-xs font-extrabold text-white shadow-sm">
                    {spotlightRetailer.name
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#111315] sm:text-sm">
                      {spotlightRetailer.name}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {retailerFilter === 'owing'
                        ? 'Highest outstanding balance'
                        : 'Highest wholesale buyer'}{' '}
                      • {spotlightRetailer.orders_count}{' '}
                      {spotlightRetailer.orders_count === 1 ? 'order' : 'orders'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="text-right tabular-nums">
                    <div className="text-[11px] font-medium text-slate-500">
                      {retailerFilter === 'owing' ? 'Balance Owed' : 'Total Bought'}
                    </div>
                    <div
                      className={`text-sm font-extrabold ${
                        retailerFilter === 'owing' ? 'text-rose-600' : 'text-[#2563EB]'
                      }`}
                    >
                      {formatNGN(
                        retailerFilter === 'owing'
                          ? spotlightRetailer.total_owed
                          : spotlightRetailer.total_purchased
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Retail-X Signature Wide Vertical Bar Chart Comparison */}
            {chartRetailers.length > 0 ? (
              <div className="mt-5 grid grid-cols-5 items-end gap-2.5 sm:gap-3.5 h-[168px] pt-4">
                {chartRetailers.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onNavigate('retailers', { retailerId: r.id })}
                    className="group flex h-full flex-col items-center justify-end gap-2 focus:outline-none"
                    title={`${r.name}: ${formatNGN(r.metricValue)}`}
                  >
                    <span className="text-[10px] font-bold text-slate-500 tabular-nums transition group-hover:text-[#111315]">
                      {formatCompactNGN(r.metricValue)}
                    </span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        className={`w-full rounded-2xl transition-all duration-500 ${
                          r.isLeader
                            ? retailerFilter === 'owing'
                              ? 'bg-gradient-to-t from-rose-600 to-rose-400 shadow-md shadow-rose-500/20'
                              : 'bg-gradient-to-t from-[#1D4ED8] to-[#3B82F6] shadow-md shadow-blue-600/20'
                            : 'bg-slate-100 group-hover:bg-slate-200'
                        }`}
                        style={{ height: `${r.pct}%` }}
                      />
                    </div>
                    <span className="w-full truncate text-center text-[11px] font-semibold text-slate-600 group-hover:text-[#111315]">
                      {r.shortName}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-200 py-10 text-center text-xs font-medium text-slate-500">
                No retailers currently owe a balance — all accounts settled!
              </div>
            )}
          </div>

          {/* Ranked Retailer Ledger Table */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Retailer Account</span>
              <span>Volume &amp; Debt Status</span>
            </div>
            <div className="divide-y divide-slate-100">
              {displayedRetailers.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#111315] sm:text-sm">
                      {r.name}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {r.location ?? r.phone ?? 'Wholesale Customer'} • {r.orders_count}{' '}
                      {r.orders_count === 1 ? 'order' : 'orders'}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 tabular-nums">
                    <div className="hidden text-right sm:block">
                      <div className="text-xs font-bold text-slate-900">
                        {formatNGN(r.total_purchased)}
                      </div>
                      <div className="text-[10px] font-medium text-slate-400">Purchased</div>
                    </div>
                    {r.total_owed > 0 ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('retailers', { retailerId: r.id })}
                        className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200/70 transition hover:bg-rose-100"
                      >
                        Owes {formatNGN(r.total_owed)}
                      </button>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                        Settled
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* RECENT SALES HISTORY MODAL */}
      {salesHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setSalesHistoryOpen(false)}
          />
          <div className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-[#111315]">
                  Recorded Wholesale Sales ({sales.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Latest transactions saved in browser storage
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSalesHistoryOpen(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close sales history"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-6 py-2">
              {sortByNewest(sales).map((sale) => (
                <div key={sale.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {sale.receipt_no}
                      </span>
                      <span className="text-sm font-bold text-[#111315]">
                        {sale.retailer_name}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-slate-400">
                      {formatDateTime(sale.created_at)}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1">
                    {sale.items.map((item, idx) => {
                      const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
                      return (
                        <div
                          key={`${sale.id}-${idx}`}
                          className="flex items-center justify-between text-xs text-slate-600"
                        >
                          <span>
                            {item.product_name} —{' '}
                            <span className="font-semibold text-slate-800">
                              {formatStockDisplay(item.cartons, 1, true, unit)}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {formatNGN(item.line_total)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F5F7] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          sale.payment_method === 'Cash'
                            ? 'bg-emerald-100 text-emerald-700'
                            : sale.payment_method === 'Transfer'
                            ? 'bg-violet-100 text-violet-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {sale.payment_method}
                      </span>
                      <span className="font-medium text-slate-600 tabular-nums">
                        Paid: <strong className="text-slate-900">{formatNGN(sale.amount_paid)}</strong>
                      </span>
                      {sale.balance_due > 0 && (
                        <span className="font-bold text-rose-600 tabular-nums">
                          • Bal: {formatNGN(sale.balance_due)}
                        </span>
                      )}
                    </div>
                    <span className="font-extrabold text-[#111315] tabular-nums">
                      Total: {formatNGN(sale.grand_total)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

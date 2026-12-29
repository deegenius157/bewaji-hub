import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  Download,
  Loader2,
  Receipt,
  Search,
} from 'lucide-react';
import type { Product, SaleRecord } from '../types';
import type { MutationResult } from '../hooks/useStore';
import {
  buildProductUnitMap,
  exportSalesCSV,
  isDateInRange,
  sortByNewest,
  type DateRangePreset,
} from '../utils/export';
import { formatDateTime, formatNGN, formatStockDisplay } from '../utils/format';
import { ReceiptModal } from './ReceiptModal';

interface SalesHistoryViewProps {
  sales: SaleRecord[];
  products: Product[];
  onCancelSale: (saleId: string) => Promise<MutationResult>;
}

const DATE_PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'custom', label: 'Custom Date' },
];

export function SalesHistoryView({
  sales,
  products,
  onCancelSale,
}: SalesHistoryViewProps) {
  const [preset, setPreset] = useState<DateRangePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [query, setQuery] = useState('');
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

  const [cancelTarget, setCancelTarget] = useState<SaleRecord | null>(null);
  const [cancellingSale, setCancellingSale] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancellingSale(true);
    setCancelError('');
    try {
      const res = await onCancelSale(cancelTarget.id);
      if (!res.ok) {
        setCancelError(res.error ?? 'Could not cancel sale.');
        return;
      }
      setCancelTarget(null);
    } finally {
      setCancellingSale(false);
    }
  };

  const productUnitMap = useMemo(() => buildProductUnitMap(products), [products]);

  const filteredSales = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortByNewest(sales).filter((s) => {
      if (!isDateInRange(s.created_at, preset, customFrom, customTo)) return false;
      if (!q) return true;
      return (
        s.receipt_no.toLowerCase().includes(q) ||
        s.retailer_name.toLowerCase().includes(q) ||
        s.items.some((item) => item.product_name.toLowerCase().includes(q))
      );
    });
  }, [sales, preset, customFrom, customTo, query]);

  const summary = useMemo(() => {
    let totalRevenue = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    for (const s of filteredSales) {
      totalRevenue += s.grand_total;
      totalPaid += s.amount_paid;
      totalBalance += s.balance_due;
    }
    return { count: filteredSales.length, totalRevenue, totalPaid, totalBalance };
  }, [filteredSales]);

  return (
    <div className="space-y-5">
      {/* Filtered KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl bg-[#111315] p-4 text-white">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Orders Shown
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">
            {summary.count}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">Newest first</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Revenue
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#111315] tabular-nums sm:text-2xl">
            {formatNGN(summary.totalRevenue)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            For selected dates
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">
            Amount Collected
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-emerald-700 tabular-nums sm:text-2xl">
            {formatNGN(summary.totalPaid)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">Cash &amp; Transfer</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-500">
            Balance Due
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-rose-600 tabular-nums sm:text-2xl">
            {formatNGN(summary.totalBalance)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">On credit orders</div>
        </div>
      </div>

      {/* Filters + Sales List */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Date Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  preset === p.id
                    ? 'bg-[#111315] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Search + Export CSV */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search receipt or customer..."
                className="w-52 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => exportSalesCSV(filteredSales, productUnitMap)}
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {preset === 'custom' && (
          <div className="mt-3.5 flex flex-wrap items-center gap-3 rounded-2xl bg-[#F4F5F7] p-3 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              <Calendar className="h-4 w-4 text-[#2563EB]" />
              <span>Custom Range:</span>
            </div>
            <label className="flex items-center gap-2 font-medium text-slate-600">
              <span>From</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#2563EB] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2 font-medium text-slate-600">
              <span>To</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#2563EB] focus:outline-none"
              />
            </label>
            {(customFrom || customTo) && (
              <button
                type="button"
                onClick={() => {
                  setCustomFrom('');
                  setCustomTo('');
                }}
                className="text-xs font-bold text-[#2563EB] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Sales List */}
        <div className="mt-5 space-y-3">
          {filteredSales.map((sale) => (
            <div
              key={sale.id}
              className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-4 transition hover:border-slate-300"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#111315] ring-1 ring-slate-200 tabular-nums">
                    {sale.receipt_no}
                  </span>
                  <span className="text-sm font-bold text-[#111315]">
                    {sale.retailer_name}
                  </span>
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
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {formatDateTime(sale.created_at)}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                {sale.items.map((item, idx) => {
                  const unit = item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
                  return (
                    <div
                      key={`${sale.id}-${idx}`}
                      className="flex items-center justify-between text-xs text-slate-600"
                    >
                      <span>
                        {item.product_name} —{' '}
                        <strong className="text-slate-800">
                          {formatStockDisplay(item.cartons, 1, true, unit)}
                        </strong>
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatNGN(item.line_total)}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                  <span className="text-slate-600">
                    Total: <strong className="text-[#111315]">{formatNGN(sale.grand_total)}</strong>
                  </span>
                  <span className="text-slate-600">
                    Paid: <strong className="text-emerald-700">{formatNGN(sale.amount_paid)}</strong>
                  </span>
                  {sale.balance_due > 0 && (
                    <span className="font-bold text-rose-600">
                      Bal: {formatNGN(sale.balance_due)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSale(sale)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-slate-800 ring-1 ring-slate-200 transition hover:bg-blue-50 hover:text-[#2563EB] hover:ring-blue-200"
                  >
                    <Receipt className="h-3.5 w-3.5" />
                    <span>Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCancelError('');
                      setCancelTarget(sale);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Cancel Sale</span>
                  </button>
                </div>
              </div>
            </div>
          ))}

          {filteredSales.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center text-xs font-medium text-slate-500">
              No sales found for the selected date filter or search query.
            </div>
          )}
        </div>
      </div>

      {selectedSale && (
        <ReceiptModal
          sale={selectedSale}
          products={products}
          onClose={() => setSelectedSale(null)}
        />
      )}

      {/* CANCEL SALE CONFIRMATION MODAL */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => {
              if (!cancellingSale) setCancelTarget(null);
            }}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Ban className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-[#111315]">
              Cancel sale {cancelTarget.receipt_no}?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              Stock will be added back and any balance owed for this sale will be
              removed.
            </p>

            {cancelError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={cancellingSale}
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Keep Sale
              </button>
              <button
                type="button"
                disabled={cancellingSale}
                onClick={() => void handleConfirmCancel()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {cancellingSale ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <span>Cancel Sale</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

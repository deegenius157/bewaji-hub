import { useState } from 'react';
import { AlertTriangle, PackagePlus, RotateCcw } from 'lucide-react';
import type { RestockRecord } from '../types';
import { sortByNewest } from '../utils/export';
import { formatNGN, formatStockDisplay } from '../utils/format';

interface SettingsViewProps {
  restockLogs: RestockRecord[];
  onResetDemoData: () => void;
}

export function SettingsView({ restockLogs, onResetDemoData }: SettingsViewProps) {
  const [confirmText, setConfirmText] = useState('');
  const canReset = confirmText.trim() === 'RESET';

  const sortedLogs = sortByNewest(restockLogs);

  const handleReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canReset) return;
    onResetDemoData();
    setConfirmText('');
  };

  return (
    <div className="space-y-5">
      {/* Restock History Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <PackagePlus className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#111315]">
              Restock History ({sortedLogs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Logged supplier deliveries, quantities &amp; amounts paid
            </p>
          </div>
        </div>

        <div className="mt-4">
          {sortedLogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
              No restock entries logged yet. Use <strong>Restock</strong> in Inventory to log deliveries.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#111315]">
                      {log.product_name}{' '}
                      <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        +{formatStockDisplay(log.quantity_added, 1, false, log.unit)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {log.date}
                      {log.supplier_name ? ` • Supplier: ${log.supplier_name}` : ''}
                    </div>
                  </div>
                  {log.amount_paid !== undefined && (
                    <span className="font-extrabold text-[#111315] tabular-nums">
                      {formatNGN(log.amount_paid)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Danger Zone: Typed Confirmation for Reset */}
      <div className="rounded-3xl border border-rose-200 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-extrabold text-rose-950">
              Danger Zone — Reset Demo Data
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              This will permanently erase any recorded sales, custom products,
              restock logs, and retailer debt changes stored in this browser and
              restore the default <strong>Zaib</strong> wholesale dataset.
            </p>

            <form
              onSubmit={handleReset}
              className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 max-w-xs">
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Type <span className="font-mono text-rose-600">RESET</span> to confirm
                </label>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="RESET"
                  autoComplete="off"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold tracking-wider uppercase focus:border-rose-500 focus:outline-none focus:ring-4 focus:ring-rose-500/10"
                />
              </div>

              <button
                type="submit"
                disabled={!canReset}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset Demo Data</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

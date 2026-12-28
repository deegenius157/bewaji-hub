import { LogOut, PackagePlus } from 'lucide-react';
import type { RestockRecord } from '../types';
import { sortByNewest } from '../utils/export';
import { formatNGN, formatStockDisplay } from '../utils/format';

interface SettingsViewProps {
  restockLogs: RestockRecord[];
  userEmail?: string;
  onSignOut: () => void;
}

export function SettingsView({
  restockLogs,
  userEmail,
  onSignOut,
}: SettingsViewProps) {
  const sortedLogs = sortByNewest(restockLogs);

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

      {/* Account Session Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#111315]">Account Session</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {userEmail ? `Signed in as ${userEmail}` : 'Authenticated Zaib staff session'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}

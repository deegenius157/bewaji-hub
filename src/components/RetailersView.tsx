import { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  MapPin,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type { DebtPaymentRecord, Product, Retailer, SaleRecord } from '../types';
import type { MutationResult } from '../hooks/useStore';
import {
  buildProductUnitMap,
  exportLedgerCSV,
  isDateInRange,
  sortByNewest,
  type DateRangePreset,
} from '../utils/export';
import { formatDateTime, formatNGN, formatStockDisplay } from '../utils/format';

interface RetailersViewProps {
  retailers: Retailer[];
  products: Product[];
  sales: SaleRecord[];
  debtPayments: DebtPaymentRecord[];
  initialRetailerId?: string;
  onAddRetailer: (input: {
    name: string;
    phone?: string;
    location?: string;
  }) => Promise<MutationResult<Retailer>>;
  onRecordDebtPayment: (input: {
    retailer_id: string;
    amount: number;
    payment_method: 'Cash' | 'Transfer';
    note?: string;
  }) => Promise<MutationResult>;
  onStartSaleForRetailer: (retailerId: string) => void;
}

export function RetailersView({
  retailers,
  products,
  sales,
  debtPayments,
  initialRetailerId,
  onAddRetailer,
  onRecordDebtPayment,
  onStartSaleForRetailer,
}: RetailersViewProps) {
  const [filter, setFilter] = useState<'all' | 'owing' | 'settled'>('all');
  const [query, setQuery] = useState('');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [savingRetailer, setSavingRetailer] = useState(false);

  const [settleTarget, setSettleTarget] = useState<Retailer | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState<'Cash' | 'Transfer'>('Transfer');
  const [settleNote, setSettleNote] = useState('');
  const [settleError, setSettleError] = useState('');
  const [savingSettle, setSavingSettle] = useState(false);

  const [ledgerRetailerId, setLedgerRetailerId] = useState<string | null>(
    initialRetailerId ?? null
  );
  const [ledgerPreset, setLedgerPreset] = useState<DateRangePreset>('all');
  const [ledgerFrom, setLedgerFrom] = useState('');
  const [ledgerTo, setLedgerTo] = useState('');

  const summary = useMemo(() => {
    const totalOwed = retailers.reduce((sum, r) => sum + r.total_owed, 0);
    const totalVolume = retailers.reduce((sum, r) => sum + r.total_purchased, 0);
    const owingCount = retailers.filter((r) => r.total_owed > 0).length;
    const settledCount = retailers.length - owingCount;
    return { totalOwed, totalVolume, owingCount, settledCount };
  }, [retailers]);

  const filteredRetailers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...retailers]
      .filter((r) => {
        if (filter === 'owing' && r.total_owed <= 0) return false;
        if (filter === 'settled' && r.total_owed > 0) return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          (r.phone ?? '').toLowerCase().includes(q) ||
          (r.location ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.total_owed - a.total_owed || b.total_purchased - a.total_purchased);
  }, [retailers, filter, query]);

  const productUnitMap = useMemo(() => buildProductUnitMap(products), [products]);

  const ledgerRetailer = useMemo(
    () => retailers.find((r) => r.id === ledgerRetailerId) ?? null,
    [retailers, ledgerRetailerId]
  );

  const ledgerSales = useMemo(
    () =>
      ledgerRetailer
        ? sortByNewest(
            sales.filter(
              (s) =>
                s.retailer_id === ledgerRetailer.id &&
                isDateInRange(s.created_at, ledgerPreset, ledgerFrom, ledgerTo)
            )
          )
        : [],
    [ledgerRetailer, sales, ledgerPreset, ledgerFrom, ledgerTo]
  );

  const ledgerPayments = useMemo(
    () =>
      ledgerRetailer
        ? sortByNewest(
            debtPayments.filter(
              (d) =>
                d.retailer_id === ledgerRetailer.id &&
                isDateInRange(d.created_at, ledgerPreset, ledgerFrom, ledgerTo)
            )
          )
        : [],
    [ledgerRetailer, debtPayments, ledgerPreset, ledgerFrom, ledgerTo]
  );

  const handleCreateRetailer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingRetailer(true);
    try {
      const res = await onAddRetailer({
        name: newName,
        phone: newPhone,
        location: newLocation,
      });
      if (res.ok) {
        setNewName('');
        setNewPhone('');
        setNewLocation('');
        setAddModalOpen(false);
      }
    } finally {
      setSavingRetailer(false);
    }
  };

  const openSettleModal = (retailer: Retailer) => {
    setSettleTarget(retailer);
    setSettleAmount(String(retailer.total_owed));
    setSettleMethod('Transfer');
    setSettleNote('');
    setSettleError('');
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    const amt = parseInt(settleAmount, 10) || 0;
    setSavingSettle(true);
    setSettleError('');
    try {
      const res = await onRecordDebtPayment({
        retailer_id: settleTarget.id,
        amount: amt,
        payment_method: settleMethod,
        note: settleNote,
      });
      if (!res.ok) {
        setSettleError(res.error ?? 'Could not record payment.');
        return;
      }
      setSettleTarget(null);
    } finally {
      setSavingSettle(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 p-4 text-white shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-100">
            Total Credit Debt Owed
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums sm:text-2xl">
            {formatNGN(summary.totalOwed)}
          </div>
          <div className="mt-1 text-[11px] text-rose-100/90">
            Across {summary.owingCount}{' '}
            {summary.owingCount === 1 ? 'retailer' : 'retailers'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Retailer Volume
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#111315] tabular-nums sm:text-2xl">
            {formatNGN(summary.totalVolume)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-500">
            {retailers.length} registered accounts
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFilter('owing')}
          className={`rounded-2xl border p-4 text-left transition ${
            filter === 'owing'
              ? 'border-rose-400 bg-rose-50/70 ring-2 ring-rose-400/20'
              : 'border-slate-200/80 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
            Credit Debt
          </span>
          <div className="mt-2 text-2xl font-extrabold text-[#111315] tabular-nums">
            {summary.owingCount}
          </div>
          <div className="text-[11px] font-medium text-slate-500">Accounts with balance</div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('settled')}
          className={`rounded-2xl border p-4 text-left transition ${
            filter === 'settled'
              ? 'border-slate-400 bg-slate-100/80 ring-2 ring-slate-400/20'
              : 'border-slate-200/80 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
            Settled
          </span>
          <div className="mt-2 text-2xl font-extrabold text-[#111315] tabular-nums">
            {summary.settledCount}
          </div>
          <div className="text-[11px] font-medium text-slate-500">Zero balance owed</div>
        </button>
      </div>

      {/* Directory Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All Retailers (${retailers.length})` },
                { id: 'owing', label: `Owing (${summary.owingCount})` },
                { id: 'settled', label: `Settled (${summary.settledCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  filter === tab.id
                    ? 'bg-[#111315] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search retailer or phone..."
                className="w-52 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Retailer</span>
            </button>
          </div>
        </div>

        {/* Retailer Grid */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRetailers.map((r) => {
            const owing = r.total_owed > 0;
            return (
              <div
                key={r.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-4 transition hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold text-white ${
                          owing ? 'bg-rose-500' : 'bg-[#1A1D1F]'
                        }`}
                      >
                        {r.name
                          .split(' ')
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-[#111315]">{r.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-500">
                          {r.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {r.phone}
                            </span>
                          )}
                          {r.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> {r.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        owing
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-200/80 text-slate-700'
                      }`}
                    >
                      {owing ? 'Credit Debt' : 'Settled'}
                    </span>
                  </div>

                  {/* Stats Box */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white p-3 text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-slate-400">
                        Orders
                      </div>
                      <div className="mt-0.5 text-sm font-extrabold text-[#111315]">
                        {r.orders_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-slate-400">
                        Purchased
                      </div>
                      <div className="mt-0.5 text-sm font-extrabold text-[#111315]">
                        {formatNGN(r.total_purchased)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">
                        Balance Owed
                      </div>
                      <div
                        className={`mt-0.5 text-sm font-extrabold ${
                          owing ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatNGN(r.total_owed)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Row */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLedgerRetailerId(r.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Ledger</span>
                  </button>

                  <div className="flex items-center gap-2">
                    {owing && (
                      <button
                        type="button"
                        onClick={() => openSettleModal(r)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Settle Debt</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStartSaleForRetailer(r.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#111315] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-zinc-800"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      <span>New Sale</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredRetailers.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs font-medium text-slate-500">
              No retailers match this filter.
            </div>
          )}
        </div>
      </div>

      {/* ADD RETAILER MODAL */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setAddModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#2563EB]" />
                <h3 className="text-base font-extrabold text-[#111315]">
                  Add Wholesale Retailer
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={handleCreateRetailer} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Retailer / Shop Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Oga Emeka Stores"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Phone Number (Optional)
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="e.g. 0803 123 4567"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Market / Location (Optional)
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. Balogun Market, Lagos"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRetailer}
                  className="rounded-xl bg-[#2563EB] px-5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {savingRetailer ? 'Saving...' : 'Save Retailer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SETTLE DEBT MODAL */}
      {settleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setSettleTarget(null)}
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">
                Record Debt Repayment
              </h3>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {settleTarget.name} • Outstanding Balance:{' '}
              <strong className="text-rose-600 tabular-nums">
                {formatNGN(settleTarget.total_owed)}
              </strong>
            </p>

            <form onSubmit={handleConfirmSettle} className="mt-4 space-y-4">
              {settleError && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                  {settleError}
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700">
                    Repayment Amount (₦)
                  </label>
                  <button
                    type="button"
                    onClick={() => setSettleAmount(String(settleTarget.total_owed))}
                    className="text-[11px] font-bold text-[#2563EB] hover:underline"
                  >
                    Full Balance
                  </button>
                </div>
                <input
                  type="number"
                  min={1}
                  max={settleTarget.total_owed}
                  required
                  value={settleAmount}
                  onChange={(e) => setSettleAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base font-extrabold text-[#111315] tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Received Via
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSettleMethod('Cash')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
                      settleMethod === 'Cash'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Banknote className="h-4 w-4" />
                    <span>Cash</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettleMethod('Transfer')}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold ${
                      settleMethod === 'Transfer'
                        ? 'border-violet-500 bg-violet-50 text-violet-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Building2 className="h-4 w-4" />
                    <span>Bank Transfer</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Reference Note (Optional)
                </label>
                <input
                  type="text"
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder="e.g. GTBank transfer ref / POS"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettle}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{savingSettle ? 'Recording...' : 'Confirm Repayment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RETAILER ACCOUNT LEDGER MODAL */}
      {ledgerRetailer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setLedgerRetailerId(null)}
          />
          <div className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">
                  {ledgerRetailer.name} — Ledger
                </h3>
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  Total Purchased: {formatNGN(ledgerRetailer.total_purchased)} • Owed:{' '}
                  <strong
                    className={
                      ledgerRetailer.total_owed > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }
                  >
                    {formatNGN(ledgerRetailer.total_owed)}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportLedgerCSV(
                      ledgerRetailer.name,
                      ledgerSales,
                      ledgerPayments,
                      productUnitMap
                    )
                  }
                  disabled={ledgerSales.length === 0 && ledgerPayments.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerRetailerId(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Ledger Date Filters */}
            <div className="border-b border-slate-100 bg-[#F9FAFB] px-6 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'today', label: 'Today' },
                    { id: '7d', label: 'Last 7 Days' },
                    { id: '30d', label: 'Last 30 Days' },
                    { id: 'custom', label: 'Custom Date' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setLedgerPreset(p.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      ledgerPreset === p.id
                        ? 'bg-[#111315] text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {ledgerPreset === 'custom' && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <input
                    type="date"
                    value={ledgerFrom}
                    onChange={(e) => setLedgerFrom(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="date"
                    value={ledgerTo}
                    onChange={(e) => setLedgerTo(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {ledgerPayments.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    Debt Repayments ({ledgerPayments.length})
                  </div>
                  <div className="space-y-2">
                    {ledgerPayments.map((dp) => (
                      <div
                        key={dp.id}
                        className="flex items-center justify-between rounded-2xl bg-emerald-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-bold text-emerald-950">
                            Repayment via {dp.payment_method}
                          </div>
                          <div className="text-[11px] text-emerald-700">
                            {formatDateTime(dp.created_at)}
                            {dp.note ? ` • ${dp.note}` : ''}
                          </div>
                        </div>
                        <span className="font-extrabold text-emerald-700 tabular-nums">
                          +{formatNGN(dp.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Sales Orders ({ledgerSales.length})
                </div>
                {ledgerSales.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                    No sales recorded for this retailer yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {ledgerSales.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-[#111315]">
                            {s.receipt_no}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(s.created_at)}
                          </span>
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-slate-600">
                          {s.items.map((item, idx) => {
                            const unit =
                              item.unit ?? productUnitMap.get(item.product_id) ?? 'carton';
                            return (
                              <div key={idx} className="flex justify-between">
                                <span>
                                  {item.product_name} (
                                  {formatStockDisplay(item.cartons, 1, true, unit)})
                                </span>
                                <span className="font-semibold tabular-nums">
                                  {formatNGN(item.line_total)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2 tabular-nums">
                          <span>
                            Paid <strong>{formatNGN(s.amount_paid)}</strong> ({s.payment_method})
                          </span>
                          {s.balance_due > 0 ? (
                            <span className="font-bold text-rose-600">
                              Bal: {formatNGN(s.balance_due)}
                            </span>
                          ) : (
                            <span className="font-bold text-emerald-700">Paid Full</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

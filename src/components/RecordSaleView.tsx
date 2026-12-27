import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Plus,
  Receipt,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { PaymentMethod, Product, Retailer, SaleRecord } from '../types';
import type { RecordSaleInput, RecordSaleResult } from '../hooks/useStore';
import { formatNGN, formatStockDisplay, getUnitShortLabel } from '../utils/format';

interface RecordSaleViewProps {
  products: Product[];
  retailers: Retailer[];
  preselectedRetailerId?: string;
  onAddRetailer: (input: { name: string; phone?: string; location?: string }) => Retailer;
  onRecordSale: (input: RecordSaleInput) => RecordSaleResult;
  onGoToDashboard: () => void;
}

interface DraftLine {
  uid: string;
  product_id: string;
  cartons: string;
  pieces: string;
}

function makeLine(defaultProductId = ''): DraftLine {
  return {
    uid: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: defaultProductId,
    cartons: '1',
    pieces: '0',
  };
}

export function RecordSaleView({
  products,
  retailers,
  preselectedRetailerId,
  onAddRetailer,
  onRecordSale,
  onGoToDashboard,
}: RecordSaleViewProps) {
  const firstAvailableProduct = useMemo(
    () => products.find((p) => p.current_stock_pieces > 0) ?? products[0],
    [products]
  );

  const [selectedRetailerId, setSelectedRetailerId] = useState<string>(
    preselectedRetailerId || retailers[0]?.id || ''
  );
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [newRetailerName, setNewRetailerName] = useState('');
  const [newRetailerPhone, setNewRetailerPhone] = useState('');
  const [newRetailerLocation, setNewRetailerLocation] = useState('');

  const [lines, setLines] = useState<DraftLine[]>(() => [
    makeLine(firstAvailableProduct?.id ?? ''),
  ]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [depositChannel, setDepositChannel] = useState<'Cash' | 'Transfer'>('Cash');
  const [amountPaidText, setAmountPaidText] = useState<string>('');
  const [amountDirty, setAmountDirty] = useState<boolean>(false);

  const [submitError, setSubmitError] = useState<string>('');
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null);

  useEffect(() => {
    if (preselectedRetailerId) {
      setSelectedRetailerId(preselectedRetailerId);
    }
  }, [preselectedRetailerId]);

  useEffect(() => {
    if (!selectedRetailerId && retailers[0]) {
      setSelectedRetailerId(retailers[0].id);
    }
  }, [retailers, selectedRetailerId]);

  const selectedRetailer = useMemo(
    () => retailers.find((r) => r.id === selectedRetailerId) ?? null,
    [retailers, selectedRetailerId]
  );

  // Compute live line totals and aggregate stock checks across all rows
  const lineDetails = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const requestedTotals = new Map<string, number>();

    const preliminaries = lines.map((line) => {
      const product = productMap.get(line.product_id) ?? null;
      const cartons = Math.max(0, parseInt(line.cartons, 10) || 0);
      const pieces = Math.max(0, parseInt(line.pieces, 10) || 0);
      const totalPieces = product ? cartons * product.pieces_per_carton + pieces : 0;
      const lineTotal = product
        ? cartons * product.carton_price + pieces * product.piece_price
        : 0;

      if (product && totalPieces > 0) {
        requestedTotals.set(
          product.id,
          (requestedTotals.get(product.id) ?? 0) + totalPieces
        );
      }

      return { line, product, cartons, pieces, totalPieces, lineTotal };
    });

    return preliminaries.map((item) => {
      const cumulative = item.product
        ? requestedTotals.get(item.product.id) ?? 0
        : 0;
      const exceedsStock = Boolean(
        item.product && cumulative > item.product.current_stock_pieces
      );
      const isOutOfStock = Boolean(
        item.product && item.product.current_stock_pieces === 0
      );
      return {
        ...item,
        cumulativeRequested: cumulative,
        exceedsStock,
        isOutOfStock,
      };
    });
  }, [lines, products]);

  const grandTotal = useMemo(
    () => lineDetails.reduce((sum, d) => sum + d.lineTotal, 0),
    [lineDetails]
  );

  const hasStockError = useMemo(
    () => lineDetails.some((d) => d.exceedsStock || d.isOutOfStock),
    [lineDetails]
  );

  const hasAnyValidLine = useMemo(
    () => lineDetails.some((d) => d.product && d.totalPieces > 0),
    [lineDetails]
  );

  // Keep amountPaid synced automatically until manager explicitly edits it
  useEffect(() => {
    if (paymentMethod === 'Credit') {
      if (!amountDirty) setAmountPaidText('0');
    } else if (!amountDirty) {
      setAmountPaidText(String(grandTotal));
    }
  }, [grandTotal, paymentMethod, amountDirty]);

  const parsedAmountPaid = Math.min(
    grandTotal,
    Math.max(0, parseInt(amountPaidText, 10) || 0)
  );
  const balanceDue = Math.max(0, grandTotal - parsedAmountPaid);

  const handlePaymentMethodChange = (method: PaymentMethod) => {
    setPaymentMethod(method);
    setAmountDirty(false);
    if (method === 'Credit') {
      setAmountPaidText('0');
    } else {
      setAmountPaidText(String(grandTotal));
    }
  };

  const handleQuickAddRetailer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRetailerName.trim()) return;
    const created = onAddRetailer({
      name: newRetailerName,
      phone: newRetailerPhone,
      location: newRetailerLocation,
    });
    setSelectedRetailerId(created.id);
    setNewRetailerName('');
    setNewRetailerPhone('');
    setNewRetailerLocation('');
    setQuickAddOpen(false);
  };

  const updateLine = (uid: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
    setSubmitError('');
  };

  const addLineRow = () => {
    const usedIds = new Set(lines.map((l) => l.product_id));
    const nextProduct =
      products.find((p) => p.current_stock_pieces > 0 && !usedIds.has(p.id)) ??
      firstAvailableProduct;
    setLines((prev) => [...prev, makeLine(nextProduct?.id ?? '')]);
  };

  const removeLineRow = (uid: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.uid !== uid) : prev));
    setSubmitError('');
  };

  const handleSubmitSale = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!selectedRetailerId) {
      setSubmitError('Select an existing retailer or quick-add a new one.');
      return;
    }
    if (hasStockError) {
      setSubmitError(
        'One or more items exceed available stock. Adjust quantities before submitting.'
      );
      return;
    }

    const validItems = lineDetails
      .filter((d) => d.product && d.totalPieces > 0)
      .map((d) => ({
        product_id: d.product!.id,
        cartons: d.cartons,
        pieces: d.pieces,
      }));

    if (!validItems.length) {
      setSubmitError('Enter cartons or loose pieces for at least one product.');
      return;
    }

    const res = onRecordSale({
      retailer_id: selectedRetailerId,
      items: validItems,
      payment_method: paymentMethod,
      deposit_channel: paymentMethod === 'Credit' ? depositChannel : undefined,
      amount_paid: parsedAmountPaid,
    });

    if (!res.ok) {
      setSubmitError(res.error ?? 'Could not record sale.');
      return;
    }

    if (res.sale) {
      setCompletedSale(res.sale);
      setLines([makeLine(firstAvailableProduct?.id ?? '')]);
      setPaymentMethod('Cash');
      setAmountDirty(false);
      setAmountPaidText('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Sale Confirmation Banner */}
      {completedSale && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold text-emerald-950">
                    Sale Recorded — Receipt {completedSale.receipt_no}
                  </h3>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                    Stock Deducted &amp; Dashboard Updated
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-emerald-800 tabular-nums">
                  {completedSale.retailer_name} • Grand Total:{' '}
                  <strong>{formatNGN(completedSale.grand_total)}</strong> • Paid:{' '}
                  <strong>{formatNGN(completedSale.amount_paid)}</strong> ({completedSale.payment_method})
                  {completedSale.balance_due > 0 && (
                    <span className="ml-1 font-bold text-rose-700">
                      • Balance Added to Debt: {formatNGN(completedSale.balance_due)}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onGoToDashboard}
                className="rounded-xl bg-[#111315] px-4 py-2 text-xs font-bold text-white transition hover:bg-zinc-800"
              >
                View Live Dashboard
              </button>
              <button
                type="button"
                onClick={() => setCompletedSale(null)}
                className="rounded-xl p-2 text-emerald-700 hover:bg-emerald-100"
                aria-label="Dismiss confirmation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmitSale} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* LEFT COLUMN: Retailer Selection + Line Items */}
        <div className="space-y-5 xl:col-span-8">
          {/* Step 1: Retailer Selection */}
          <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#111315] text-[11px] font-extrabold text-white">
                  1
                </span>
                <h2 className="text-sm font-bold text-[#111315]">
                  Select Retailer / Customer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#2563EB] transition hover:border-blue-200 hover:bg-blue-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{quickAddOpen ? 'Cancel Quick Add' : '+ Quick-Add Retailer'}</span>
              </button>
            </div>

            {quickAddOpen ? (
              <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
                <div className="text-xs font-bold text-blue-950">
                  Quick-Add New Wholesale Retailer
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={newRetailerName}
                    onChange={(e) => setNewRetailerName(e.target.value)}
                    placeholder="Shop / Retailer Name *"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={newRetailerPhone}
                    onChange={(e) => setNewRetailerPhone(e.target.value)}
                    placeholder="Phone (Optional)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newRetailerLocation}
                    onChange={(e) => setNewRetailerLocation(e.target.value)}
                    placeholder="Market / Area (Optional)"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={handleQuickAddRetailer}
                    disabled={!newRetailerName.trim()}
                    className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-40"
                  >
                    Save &amp; Select Retailer
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-7">
                  <select
                    value={selectedRetailerId}
                    onChange={(e) => setSelectedRetailerId(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-[#111315] transition focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
                  >
                    {retailers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.total_owed > 0 ? ` — Owes ${formatNGN(r.total_owed)}` : ' — Settled'}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedRetailer && (
                  <div className="flex items-center justify-between rounded-2xl bg-[#F4F5F7] px-4 py-2.5 sm:col-span-5">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Current Balance Owed
                      </div>
                      <div
                        className={`text-sm font-extrabold tabular-nums ${
                          selectedRetailer.total_owed > 0
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {selectedRetailer.total_owed > 0
                          ? formatNGN(selectedRetailer.total_owed)
                          : '₦0 (Settled)'}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      {selectedRetailer.phone ?? 'No phone'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Step 2: Select Products & Quantities */}
          <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#111315] text-[11px] font-extrabold text-white">
                  2
                </span>
                <h2 className="text-sm font-bold text-[#111315]">
                  Wholesale Order Items (Cartons &amp; Loose Pieces)
                </h2>
              </div>
              <button
                type="button"
                onClick={addLineRow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-200/80"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Product Row</span>
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {lineDetails.map((detail, idx) => {
                const { line, product, totalPieces, lineTotal, exceedsStock, isOutOfStock } =
                  detail;
                return (
                  <div
                    key={line.uid}
                    className={`rounded-2xl border p-4 transition ${
                      exceedsStock || isOutOfStock
                        ? 'border-rose-300 bg-rose-50/50'
                        : 'border-slate-200/80 bg-[#F9FAFB]'
                    }`}
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                      {/* Product Selector */}
                      <div className="md:col-span-5">
                        <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
                          <span>Item #{idx + 1}</span>
                          {product && (
                            <span className="text-[10px] font-semibold text-slate-400">
                              {product.pieces_per_carton} pcs/{getUnitShortLabel(product.unit)}
                            </span>
                          )}
                        </label>
                        <select
                          value={line.product_id}
                          onChange={(e) =>
                            updateLine(line.uid, { product_id: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-[#111315] focus:border-[#2563EB] focus:outline-none"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatStockDisplay(p.current_stock_pieces, p.pieces_per_carton, true, p.unit)})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Cartons Input */}
                      <div className="grid grid-cols-2 gap-2.5 md:col-span-4">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Cartons
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={line.cartons}
                            onChange={(e) =>
                              updateLine(line.uid, { cartons: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-extrabold text-[#111315] tabular-nums focus:border-[#2563EB] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-600">
                            Loose Pcs
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={line.pieces}
                            onChange={(e) =>
                              updateLine(line.uid, { pieces: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-extrabold text-[#111315] tabular-nums focus:border-[#2563EB] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Line Total + Delete */}
                      <div className="flex items-center justify-between gap-2 md:col-span-3 md:justify-end">
                        <div className="text-left md:text-right tabular-nums">
                          <div className="text-[10px] font-semibold uppercase text-slate-400">
                            Line Total
                          </div>
                          <div className="text-base font-extrabold text-[#111315]">
                            {formatNGN(lineTotal)}
                          </div>
                        </div>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLineRow(line.uid)}
                            className="rounded-xl p-2 text-slate-400 transition hover:bg-rose-100 hover:text-rose-600"
                            aria-label="Remove product row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Stock Info & Validation Feedback */}
                    {product && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 text-[11px]">
                        <div className="font-medium text-slate-500 tabular-nums">
                          Rates: <strong>{formatNGN(product.carton_price)}</strong>/{getUnitShortLabel(product.unit)} •{' '}
                          <strong>{formatNGN(product.piece_price)}</strong>/pc • Deducting{' '}
                          <strong className="text-slate-800">{totalPieces} pcs</strong>
                        </div>
                        <div
                          className={`font-bold tabular-nums ${
                            exceedsStock || isOutOfStock
                              ? 'text-rose-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {isOutOfStock
                            ? 'Out of stock (0 pcs available)'
                            : exceedsStock
                            ? `Exceeds stock! Only ${formatStockDisplay(
                                product.current_stock_pieces,
                                product.pieces_per_carton,
                                true,
                                product.unit
                              )} (${product.current_stock_pieces} pcs) left`
                            : `Available: ${formatStockDisplay(
                                product.current_stock_pieces,
                                product.pieces_per_carton,
                                true,
                                product.unit
                              )}`}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Payment & Part-Payment Checkout Summary */}
        <div className="xl:col-span-4">
          <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] xl:sticky xl:top-24">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-extrabold text-white">
                3
              </span>
              <h2 className="text-sm font-bold text-[#111315]">
                Payment &amp; Part-Payment
              </h2>
            </div>

            {/* Grand Total Hero Box */}
            <div className="mt-4 rounded-2xl bg-[#111315] p-4 text-white">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Order Grand Total</span>
                <Receipt className="h-4 w-4 text-blue-400" />
              </div>
              <div className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums">
                {formatNGN(grandTotal)}
              </div>
              <div className="mt-1 text-[11px] text-zinc-400">
                {lineDetails.filter((d) => d.totalPieces > 0).length} item(s) •{' '}
                {lineDetails.reduce((s, d) => s + d.totalPieces, 0)} total pcs
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="mt-4">
              <label className="mb-2 block text-xs font-bold text-slate-700">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'Cash',
                      label: 'Cash',
                      icon: Banknote,
                      activeClass:
                        'border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500/20',
                    },
                    {
                      id: 'Transfer',
                      label: 'Transfer',
                      icon: Building2,
                      activeClass:
                        'border-violet-500 bg-violet-50 text-violet-700 ring-2 ring-violet-500/20',
                    },
                    {
                      id: 'Credit',
                      label: 'Credit',
                      icon: CreditCard,
                      activeClass:
                        'border-rose-500 bg-rose-50 text-rose-700 ring-2 ring-rose-500/20',
                    },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handlePaymentMethodChange(m.id)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-3 text-xs font-bold transition ${
                        active
                          ? m.activeClass
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount Paid Input + Quick Fill Pills */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  Amount Paid Now (₦)
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAmountDirty(true);
                      setAmountPaidText(String(grandTotal));
                    }}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                  >
                    Full
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAmountDirty(true);
                      setAmountPaidText(String(Math.round(grandTotal / 2)));
                    }}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAmountDirty(true);
                      setAmountPaidText('0');
                    }}
                    className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-600 hover:bg-rose-100"
                  >
                    ₦0
                  </button>
                </div>
              </div>
              <input
                type="number"
                min={0}
                max={grandTotal}
                value={amountPaidText}
                onChange={(e) => {
                  setAmountDirty(true);
                  setAmountPaidText(e.target.value);
                }}
                placeholder="0"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-extrabold text-[#111315] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
              />
            </div>

            {/* Deposit Channel helper if Credit selected with a partial upfront deposit */}
            {paymentMethod === 'Credit' && parsedAmountPaid > 0 && (
              <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[11px]">
                <span className="font-semibold text-slate-600">Part-payment received via:</span>
                <div className="flex gap-1">
                  {(['Cash', 'Transfer'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setDepositChannel(ch)}
                      className={`rounded-lg px-2.5 py-1 font-bold ${
                        depositChannel === ch
                          ? 'bg-[#111315] text-white'
                          : 'bg-white text-slate-600 ring-1 ring-slate-200'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Auto-Calculated Balance Due */}
            <div
              className={`mt-4 rounded-2xl border p-3.5 ${
                balanceDue > 0
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-emerald-200 bg-emerald-50/70'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Balance Due</span>
                <span
                  className={`text-lg font-extrabold tabular-nums ${
                    balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {formatNGN(balanceDue)}
                </span>
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                {balanceDue > 0
                  ? `${formatNGN(balanceDue)} will be added to ${
                      selectedRetailer?.name ?? 'retailer'
                    }'s credit balance.`
                  : 'Paid in full — no debt added to retailer account.'}
              </p>
            </div>

            {submitError && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!hasAnyValidLine || hasStockError || grandTotal <= 0}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
            >
              <ShoppingCart className="h-4.5 w-4.5" />
              <span>Complete Sale &amp; Deduct Stock</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

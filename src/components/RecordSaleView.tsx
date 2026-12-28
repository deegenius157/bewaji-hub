import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Loader2,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  WALK_IN_RETAILER_ID,
  WALK_IN_RETAILER_NAME,
  type PaymentMethod,
  type Product,
  type Retailer,
  type SaleRecord,
} from '../types';
import type {
  MutationResult,
  RecordSaleInput,
  RecordSaleResult,
} from '../hooks/useStore';
import { formatNGN, formatStockDisplay, getUnitLabel, getUnitShortLabel } from '../utils/format';
import { ReceiptModal } from './ReceiptModal';

interface SearchableProductPickerProps {
  products: Product[];
  value: string;
  onChange: (productId: string) => void;
}

function SearchableProductPicker({
  products,
  value,
  onChange,
}: SearchableProductPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => products.find((p) => p.id === value) ?? null,
    [products, value]
  );

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q));
  }, [products, search]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleOpen = () => {
    setOpen(true);
    setSearch('');
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : handleOpen())}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-bold text-[#111315] transition hover:border-slate-300 focus:border-[#2563EB] focus:outline-none focus:ring-4 focus:ring-blue-600/10"
      >
        <span className="truncate">
          {selected
            ? `${selected.name} (${formatStockDisplay(
                selected.current_stock_pieces,
                selected.pieces_per_carton,
                true,
                selected.unit
              )})`
            : 'Select a product...'}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="relative border-b border-slate-100 p-2">
            <Search className="pointer-events-none absolute left-4.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false);
              }}
              placeholder="Type to search products..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto">
            {matches.map((p) => {
              const isSelected = p.id === value;
              const isOut = p.current_stock_pieces <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition ${
                    isSelected
                      ? 'bg-blue-50 text-[#1D4ED8]'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold">{p.name}</div>
                    <div
                      className={`text-[11px] ${
                        isOut ? 'font-semibold text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      {isOut
                        ? 'Out of stock'
                        : formatStockDisplay(
                            p.current_stock_pieces,
                            p.pieces_per_carton,
                            false,
                            p.unit
                          )}
                    </div>
                  </div>
                  <span className="shrink-0 font-extrabold tabular-nums text-slate-900">
                    {formatNGN(p.carton_price)}
                    <span className="text-[10px] font-medium text-slate-400">
                      /{getUnitShortLabel(p.unit)}
                    </span>
                  </span>
                </button>
              );
            })}
            {matches.length === 0 && (
              <div className="px-3.5 py-6 text-center text-xs text-slate-500">
                No products match &ldquo;{search}&rdquo;.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface RecordSaleViewProps {
  products: Product[];
  retailers: Retailer[];
  preselectedRetailerId?: string;
  onAddRetailer: (input: {
    name: string;
    phone?: string;
    location?: string;
  }) => Promise<MutationResult<Retailer>>;
  onRecordSale: (input: RecordSaleInput) => Promise<RecordSaleResult>;
  onGoToDashboard: () => void;
}

interface DraftLine {
  uid: string;
  product_id: string;
  quantity: string;
}

function makeLine(defaultProductId = ''): DraftLine {
  return {
    uid: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: defaultProductId,
    quantity: '1',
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
    preselectedRetailerId || WALK_IN_RETAILER_ID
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
  const [submittingSale, setSubmittingSale] = useState<boolean>(false);
  const [addingRetailer, setAddingRetailer] = useState<boolean>(false);
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null);
  const [receiptModalSale, setReceiptModalSale] = useState<SaleRecord | null>(null);

  useEffect(() => {
    if (preselectedRetailerId) {
      setSelectedRetailerId(preselectedRetailerId);
    }
  }, [preselectedRetailerId]);

  const isWalkIn = selectedRetailerId === WALK_IN_RETAILER_ID;

  const selectedRetailer = useMemo(
    () =>
      isWalkIn ? null : retailers.find((r) => r.id === selectedRetailerId) ?? null,
    [isWalkIn, retailers, selectedRetailerId]
  );

  // Compute live line totals and aggregate stock checks across all rows
  const lineDetails = useMemo(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const requestedTotals = new Map<string, number>();

    const preliminaries = lines.map((line) => {
      const product = productMap.get(line.product_id) ?? null;
      const cartons = Math.max(0, parseInt(line.quantity, 10) || 0);
      const totalPieces = product ? cartons * product.pieces_per_carton : 0;
      const lineTotal = product ? cartons * product.carton_price : 0;

      if (product && totalPieces > 0) {
        requestedTotals.set(
          product.id,
          (requestedTotals.get(product.id) ?? 0) + totalPieces
        );
      }

      return { line, product, cartons, totalPieces, lineTotal };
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

  const handleQuickAddRetailer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRetailerName.trim()) return;
    setAddingRetailer(true);
    try {
      const res = await onAddRetailer({
        name: newRetailerName,
        phone: newRetailerPhone,
        location: newRetailerLocation,
      });
      if (res.ok && res.data) {
        setSelectedRetailerId(res.data.id);
        setNewRetailerName('');
        setNewRetailerPhone('');
        setNewRetailerLocation('');
        setQuickAddOpen(false);
      } else if (!res.ok) {
        setSubmitError(res.error ?? 'Could not add retailer.');
      }
    } finally {
      setAddingRetailer(false);
    }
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

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!selectedRetailerId) {
      setSubmitError('Select Walk-in Customer or a saved retailer.');
      return;
    }
    if (isWalkIn && balanceDue > 0) {
      setSubmitError(
        'Credit sales and balances owed require a saved retailer. Pay in full or select/add a retailer.'
      );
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
        pieces: 0,
      }));

    if (!validItems.length) {
      setSubmitError('Enter a quantity for at least one product.');
      return;
    }

    setSubmittingSale(true);
    try {
      const res = await onRecordSale({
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
        setReceiptModalSale(res.sale);
        setLines([makeLine(firstAvailableProduct?.id ?? '')]);
        setPaymentMethod('Cash');
        setAmountDirty(false);
        setAmountPaidText('');
      }
    } finally {
      setSubmittingSale(false);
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
                onClick={() => setReceiptModalSale(completedSale)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                Share Receipt
              </button>
              <button
                type="button"
                onClick={onGoToDashboard}
                className="rounded-xl bg-[#111315] px-4 py-2 text-xs font-bold text-white transition hover:bg-zinc-800"
              >
                Dashboard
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
                    disabled={!newRetailerName.trim() || addingRetailer}
                    className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#1D4ED8] disabled:opacity-40"
                  >
                    {addingRetailer ? 'Saving...' : 'Save & Select Retailer'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-7">
                  <select
                    value={selectedRetailerId}
                    onChange={(e) => {
                      setSelectedRetailerId(e.target.value);
                      setSubmitError('');
                    }}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-[#111315] transition focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-600/10"
                  >
                    <option value={WALK_IN_RETAILER_ID}>
                      {WALK_IN_RETAILER_NAME} — Pay in full
                    </option>
                    {retailers.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.total_owed > 0 ? ` — Owes ${formatNGN(r.total_owed)}` : ' — Settled'}
                      </option>
                    ))}
                  </select>
                </div>

                {isWalkIn ? (
                  <div className="flex items-center justify-between rounded-2xl bg-[#F4F5F7] px-4 py-2.5 sm:col-span-5">
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Account Type
                      </div>
                      <div className="text-sm font-extrabold text-emerald-700">
                        Walk-in (Instant Sale)
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      Full payment only
                    </span>
                  </div>
                ) : (
                  selectedRetailer && (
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
                  )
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
                  Wholesale Order Items (Cartons, Packs &amp; Bags)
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
                const { line, product, cartons, lineTotal, exceedsStock, isOutOfStock } =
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
                      <div className="md:col-span-6">
                        <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
                          <span>Item #{idx + 1}</span>
                        </label>
                        <SearchableProductPicker
                          products={products}
                          value={line.product_id}
                          onChange={(productId) =>
                            updateLine(line.uid, { product_id: productId })
                          }
                        />
                      </div>

                      {/* Wholesale Unit Quantity Input */}
                      <div className="md:col-span-3">
                        <label className="mb-1 block text-[11px] font-bold text-slate-600">
                          {getUnitLabel(product?.unit, 2)}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={line.quantity}
                          onChange={(e) =>
                            updateLine(line.uid, { quantity: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-extrabold text-[#111315] tabular-nums focus:border-[#2563EB] focus:outline-none"
                        />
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
                          Rate: <strong>{formatNGN(product.carton_price)}</strong>/{getUnitShortLabel(product.unit)} • Deducting{' '}
                          <strong className="text-slate-800">
                            {cartons} {getUnitShortLabel(product.unit)}
                          </strong>
                        </div>
                        <div
                          className={`font-bold tabular-nums ${
                            exceedsStock || isOutOfStock
                              ? 'text-rose-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {isOutOfStock
                            ? 'Out of stock (0 available)'
                            : exceedsStock
                            ? `Exceeds stock! Only ${formatStockDisplay(
                                product.current_stock_pieces,
                                product.pieces_per_carton,
                                false,
                                product.unit
                              )} left`
                            : `Available: ${formatStockDisplay(
                                product.current_stock_pieces,
                                product.pieces_per_carton,
                                false,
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
                {lineDetails.filter((d) => d.cartons > 0).length} item(s) •{' '}
                {lineDetails.reduce((s, d) => s + d.cartons, 0)} total unit(s)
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
                  ? isWalkIn
                    ? 'Walk-in sales must be paid in full. Select or quick-add a saved retailer to record credit.'
                    : `${formatNGN(balanceDue)} will be added to ${
                        selectedRetailer?.name ?? 'retailer'
                      }'s credit balance.`
                  : 'Paid in full — no debt added.'}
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
              disabled={
                submittingSale ||
                !hasAnyValidLine ||
                hasStockError ||
                grandTotal <= 0 ||
                (isWalkIn && balanceDue > 0)
              }
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1D4ED8] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
            >
              {submittingSale ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  <span>Recording Sale...</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="h-4.5 w-4.5" />
                  <span>Complete Sale &amp; Deduct Stock</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {receiptModalSale && (
        <ReceiptModal
          sale={receiptModalSale}
          products={products}
          title={`Receipt ${receiptModalSale.receipt_no}`}
          badgeText="Sale saved • Stock updated"
          onClose={() => setReceiptModalSale(null)}
        />
      )}
    </div>
  );
}

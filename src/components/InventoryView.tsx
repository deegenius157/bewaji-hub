import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  Loader2,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Product, ProductCategory, ProductUnit } from '../types';
import type { MutationResult } from '../hooks/useStore';
import { getTodayDateInput } from '../utils/export';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  formatNGN,
  formatStockDisplay,
  getProductValuation,
  getStockStatus,
  getUnitLabel,
  getUnitShortLabel,
  splitStock,
} from '../utils/format';

interface InventoryViewProps {
  products: Product[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  initialFilter?: string;
  onAddProduct: (input: Omit<Product, 'id'>) => Promise<MutationResult<Product>>;
  onUpdateProduct: (
    id: string,
    updates: Partial<Omit<Product, 'id'>>
  ) => Promise<MutationResult>;
  onRestockProduct: (
    id: string,
    addPieces: number,
    meta?: { supplier_name?: string; amount_paid?: number; date?: string }
  ) => Promise<MutationResult>;
  onDeleteProduct: (id: string) => Promise<MutationResult>;
}

const CATEGORIES: ProductCategory[] = [
  'Dairy & Beverages',
  'Noodles & Pasta',
  'Snacks & Biscuits',
  'Sugar & Staples',
  'Detergents & Care',
  'Cooking Oil',
  'Drinks',
];

const UNITS: Array<{ value: ProductUnit; label: string }> = [
  { value: 'carton', label: 'Carton' },
  { value: 'pack', label: 'Pack' },
  { value: 'bag', label: 'Bag' },
];

const ACCENTS: Product['accent'][] = ['blue', 'amber', 'emerald', 'violet', 'rose', 'cyan'];

interface ProductFormState {
  name: string;
  sku: string;
  category: ProductCategory;
  unit: ProductUnit;
  wholesale_price: string;
  cost_price: string;
  quantity: string;
  reorder_level: string;
  accent: Product['accent'];
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  sku: '',
  category: 'Dairy & Beverages',
  unit: 'carton',
  wholesale_price: '',
  cost_price: '',
  quantity: '5',
  reorder_level: String(DEFAULT_LOW_STOCK_THRESHOLD),
  accent: 'blue',
};

export function InventoryView({
  products,
  searchQuery,
  onSearchChange,
  initialFilter = 'all',
  onAddProduct,
  onUpdateProduct,
  onRestockProduct,
  onDeleteProduct,
}: InventoryViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>(
    initialFilter === 'in_stock' ||
      initialFilter === 'low_stock' ||
      initialFilter === 'out_of_stock'
      ? initialFilter
      : 'all'
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const [savingProduct, setSavingProduct] = useState(false);

  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restockSupplier, setRestockSupplier] = useState('');
  const [restockAmountPaid, setRestockAmountPaid] = useState('');
  const [restockDate, setRestockDate] = useState(getTodayDateInput);
  const [savingRestock, setSavingRestock] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    setDeleteError('');
    try {
      const res = await onDeleteProduct(deleteTarget.id);
      if (!res.ok) {
        setDeleteError(
          res.error ?? 'This product has past sales and cannot be deleted.'
        );
        return;
      }
      setDeleteTarget(null);
    } finally {
      setDeletingProduct(false);
    }
  };

  const openRestockModal = (product: Product) => {
    setRestockTarget(product);
    setRestockQty('5');
    setRestockSupplier('');
    setRestockAmountPaid('');
    setRestockDate(getTodayDateInput());
  };

  const counts = useMemo(() => {
    let in_stock = 0;
    let low_stock = 0;
    let out_of_stock = 0;
    let totalValue = 0;
    for (const p of products) {
      const s = getStockStatus(p);
      if (s === 'in_stock') in_stock++;
      else if (s === 'low_stock') low_stock++;
      else out_of_stock++;
      totalValue += getProductValuation(p);
    }
    return { all: products.length, in_stock, low_stock, out_of_stock, totalValue };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'all' && getStockStatus(p) !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, statusFilter]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    const { cartons } = splitStock(
      product.current_stock_pieces,
      product.pieces_per_carton
    );
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      unit: product.unit ?? 'carton',
      wholesale_price: String(product.carton_price),
      cost_price: product.cost_price !== undefined ? String(product.cost_price) : '',
      quantity: String(cartons),
      reorder_level: String(product.reorder_level_pieces),
      accent: product.accent,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const wholesalePrice = Math.max(0, parseInt(form.wholesale_price, 10) || 0);
    const rawCostPrice = form.cost_price.trim();
    const costPrice =
      rawCostPrice !== '' ? Math.max(0, parseInt(rawCostPrice, 10) || 0) : undefined;
    const quantity = Math.max(0, parseInt(form.quantity, 10) || 0);
    const rawReorder = form.reorder_level.trim();
    const parsedReorder = parseInt(rawReorder, 10);
    const reorder =
      rawReorder !== '' && Number.isFinite(parsedReorder) && parsedReorder >= 0
        ? parsedReorder
        : DEFAULT_LOW_STOCK_THRESHOLD;

    if (!name) {
      setFormError('Product name is required.');
      return;
    }
    if (wholesalePrice <= 0) {
      setFormError(`Enter a valid wholesale price per ${form.unit} in ₦.`);
      return;
    }

    const sku =
      form.sku.trim() ||
      name
        .split(' ')
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 4) +
        '-' +
        String(Math.floor(100 + Math.random() * 900));

    setSavingProduct(true);
    setFormError('');
    try {
      const res = editingProduct
        ? await onUpdateProduct(editingProduct.id, {
            name,
            sku,
            category: form.category,
            unit: form.unit,
            pieces_per_carton: 1,
            carton_price: wholesalePrice,
            cost_price: costPrice,
            piece_price: 0,
            current_stock_pieces: quantity,
            reorder_level_pieces: reorder,
            accent: form.accent,
          })
        : await onAddProduct({
            name,
            sku,
            category: form.category,
            unit: form.unit,
            pieces_per_carton: 1,
            carton_price: wholesalePrice,
            cost_price: costPrice,
            piece_price: 0,
            current_stock_pieces: quantity,
            reorder_level_pieces: reorder,
            accent: form.accent,
          });

      if (!res.ok) {
        setFormError(res.error ?? 'Could not save product.');
        return;
      }
      setModalOpen(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = Math.max(0, parseInt(restockQty, 10) || 0);
    if (qty <= 0) return;
    const rawPaid = restockAmountPaid.trim();

    setSavingRestock(true);
    try {
      const res = await onRestockProduct(restockTarget.id, qty, {
        supplier_name: restockSupplier.trim() || undefined,
        amount_paid: rawPaid !== '' ? Math.max(0, parseInt(rawPaid, 10) || 0) : undefined,
        date: restockDate || getTodayDateInput(),
      });
      if (res.ok) {
        setRestockTarget(null);
      }
    } finally {
      setSavingRestock(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] p-4 text-white shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-100">
            Total Stock Value
          </div>
          <div className="mt-1.5 text-xl font-extrabold tabular-nums sm:text-2xl">
            {formatNGN(counts.totalValue)}
          </div>
          <div className="mt-1 text-[11px] text-blue-100/90">
            Across {counts.all} products
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStatusFilter('in_stock')}
          className={`rounded-2xl border p-4 text-left transition ${
            statusFilter === 'in_stock'
              ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20'
              : 'border-slate-200/80 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
            In Stock
          </span>
          <div className="mt-2 text-2xl font-extrabold text-[#111315] tabular-nums">
            {counts.in_stock}
          </div>
          <div className="text-[11px] font-medium text-slate-500">Good stock level</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('low_stock')}
          className={`rounded-2xl border p-4 text-left transition ${
            statusFilter === 'low_stock'
              ? 'border-violet-500 bg-violet-50/70 ring-2 ring-violet-500/20'
              : 'border-slate-200/80 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
            Low Stock
          </span>
          <div className="mt-2 text-2xl font-extrabold text-[#111315] tabular-nums">
            {counts.low_stock}
          </div>
          <div className="text-[11px] font-medium text-slate-500">Running low</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('out_of_stock')}
          className={`rounded-2xl border p-4 text-left transition ${
            statusFilter === 'out_of_stock'
              ? 'border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/20'
              : 'border-slate-200/80 bg-white hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
            Out of Stock
          </span>
          <div className="mt-2 text-2xl font-extrabold text-[#111315] tabular-nums">
            {counts.out_of_stock}
          </div>
          <div className="text-[11px] font-medium text-slate-500">None left</div>
        </button>
      </div>

      {/* Toolbar + Product List Card */}
      <div className="rounded-3xl border border-slate-200/75 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'in_stock', label: `In Stock (${counts.in_stock})` },
                { id: 'low_stock', label: `Low Stock (${counts.low_stock})` },
                { id: 'out_of_stock', label: `Out of Stock (${counts.out_of_stock})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  statusFilter === f.id
                    ? 'bg-[#111315] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search products..."
                className="w-52 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/20 transition hover:bg-[#1D4ED8] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="pb-3 pr-4">Product</th>
                <th className="pb-3 px-3">Stock</th>
                <th className="pb-3 px-3 text-right">Wholesale Price</th>
                <th className="pb-3 px-3 text-right">Stock Value</th>
                <th className="pb-3 px-3">Status</th>
                <th className="pb-3 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p) => {
                const status = getStockStatus(p);
                return (
                  <tr key={p.id} className="group hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                          <Package className="h-4 w-4" />
                        </div>
                        <div className="font-bold text-[#111315]">{p.name}</div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="text-xs font-bold text-[#111315] tabular-nums">
                        {formatStockDisplay(p.current_stock_pieces, p.pieces_per_carton, false, p.unit)}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs font-bold text-[#111315] tabular-nums">
                      {formatNGN(p.carton_price)}
                      <span className="ml-0.5 text-[10px] font-medium text-slate-400">
                        /{getUnitShortLabel(p.unit)}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-right text-xs font-bold text-[#2563EB] tabular-nums">
                      {formatNGN(getProductValuation(p))}
                    </td>
                    <td className="px-3 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          status === 'out_of_stock'
                            ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/70'
                            : status === 'low_stock'
                            ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/70'
                            : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                        }`}
                      >
                        {status === 'out_of_stock'
                          ? 'Out of Stock'
                          : status === 'low_stock'
                          ? 'Low Stock'
                          : 'In Stock'}
                      </span>
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openRestockModal(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          title="Restock product"
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                          <span>Restock</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                          title="Edit product"
                          aria-label={`Edit ${p.name}`}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget(p);
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete product"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs font-medium text-slate-500">
                    No products match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List */}
        <div className="mt-4 space-y-3 md:hidden">
          {filteredProducts.map((p) => {
            const status = getStockStatus(p);
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200/80 bg-[#F9FAFB] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-[#111315]">{p.name}</div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      status === 'out_of_stock'
                        ? 'bg-rose-100 text-rose-700'
                        : status === 'low_stock'
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {status === 'out_of_stock'
                      ? 'Out of Stock'
                      : status === 'low_stock'
                      ? 'Low Stock'
                      : 'In Stock'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                      Current Stock
                    </div>
                    <div className="mt-0.5 font-bold text-[#111315] tabular-nums">
                      {formatStockDisplay(p.current_stock_pieces, p.pieces_per_carton, false, p.unit)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-semibold uppercase text-slate-400">
                      Wholesale Price
                    </div>
                    <div className="mt-0.5 font-bold text-[#111315] tabular-nums">
                      {formatNGN(p.carton_price)}/{getUnitShortLabel(p.unit)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#2563EB] tabular-nums">
                    Val: {formatNGN(getProductValuation(p))}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openRestockModal(p)}
                      className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200"
                    >
                      + Restock
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="rounded-xl bg-[#111315] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget(p);
                      }}
                      className="rounded-xl bg-white p-1.5 text-slate-500 ring-1 ring-slate-200 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="py-10 text-center text-xs text-slate-500">
              No products found matching your filter.
            </div>
          )}
        </div>
      </div>

      {/* ADD / EDIT PRODUCT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#111315]">
                  {editingProduct ? 'Edit Product' : 'Add Product'}
                </h3>
                <p className="text-xs text-slate-500">
                  Set the unit, price, and current stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-5 space-y-4">
              {formError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Peak Milk Refill (350g)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium focus:border-[#2563EB] focus:outline-none focus:ring-4 focus:ring-blue-600/10"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ProductCategory })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Code / SKU (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Unit Type
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) =>
                      setForm({ ...form, unit: e.target.value as ProductUnit })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-[#2563EB] focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Selling Price (₦)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.wholesale_price}
                    onChange={(e) => setForm({ ...form, wholesale_price: e.target.value })}
                    placeholder="e.g. 7700"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Cost Price (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.cost_price}
                    onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                    placeholder="₦ / unit"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#F4F5F7] p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Stock &amp; Low-Stock Alert
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Quantity ({getUnitLabel(form.unit, 2)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.quantity}
                      onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Alert when at or below
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.reorder_level}
                      onChange={(e) =>
                        setForm({ ...form, reorder_level: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Badge Accent
                </label>
                <div className="flex items-center gap-2">
                  {ACCENTS.map((accent) => (
                    <button
                      key={accent}
                      type="button"
                      onClick={() => setForm({ ...form, accent })}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        form.accent === accent
                          ? 'scale-110 border-[#111315]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      } ${
                        accent === 'blue'
                          ? 'bg-blue-500'
                          : accent === 'amber'
                          ? 'bg-amber-500'
                          : accent === 'emerald'
                          ? 'bg-emerald-500'
                          : accent === 'violet'
                          ? 'bg-violet-500'
                          : accent === 'rose'
                          ? 'bg-rose-500'
                          : 'bg-cyan-500'
                      }`}
                      aria-label={`Accent ${accent}`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="rounded-xl bg-[#2563EB] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {savingProduct
                    ? 'Saving...'
                    : editingProduct
                    ? 'Save Changes'
                    : 'Add to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK RESTOCK MODAL */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setRestockTarget(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">Quick Restock</h3>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <p className="mt-1 text-xs font-medium text-slate-500">
              {restockTarget.name}
            </p>
            <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
              Current Stock:{' '}
              {formatStockDisplay(
                restockTarget.current_stock_pieces,
                restockTarget.pieces_per_carton,
                false,
                restockTarget.unit
              )}
            </div>

            <form onSubmit={handleConfirmRestock} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Add {getUnitLabel(restockTarget.unit, 2)} *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Supplier Name (Optional)
                </label>
                <input
                  type="text"
                  value={restockSupplier}
                  onChange={(e) => setRestockSupplier(e.target.value)}
                  placeholder="e.g. Oke-Arin Depot"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Amount Paid (₦)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={restockAmountPaid}
                    onChange={(e) => setRestockAmountPaid(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Date
                  </label>
                  <input
                    type="date"
                    value={restockDate}
                    onChange={(e) => setRestockDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRestock}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingRestock ? 'Restocking...' : 'Confirm Restock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE PRODUCT CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => {
              if (!deletingProduct) setDeleteTarget(null);
            }}
          />
          <div className="relative z-10 w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-[#111315]">
              Delete {deleteTarget.name}?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              This cannot be undone.
            </p>

            {deleteError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingProduct ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Product</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
